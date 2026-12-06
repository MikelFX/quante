// POST /api/qads/generations/[id]/edit — the Qads Editor (owner 2026-12-06: "the user only writes
// what and where, Claude does it"). Two steps on one finished photo or video:
//
//   { action: 'plan',  itemId, voiceoverId?, instruction, point?, time? }
//     → Claude looks at the media and answers a plan made only of allowlisted steps
//       (lib/qads/edit/model.ts) + its price. Free, but counted against an hourly cap.
//   { action: 'apply', itemId, voiceoverId?, plan, durationSeconds? }
//     → the plan is cleaned AGAIN here (a plan from the browser is data, never trusted), credits
//       are reserved, a NEW item is created next to the original (the original always stays):
//       our own steps run at once with ffmpeg; an AI photo edit goes to Higgsfield and finishes
//       through the usual webhook / sweep. Any failure refunds the item.

import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { getHiggsfieldCredentialsFromEnv, createHiggsfieldProvider } from '@/lib/qads/media/providers/higgsfield'
import {
  reserveGeneratorCredits,
  refundGeneratorCredits,
  countRecentReserves,
  QADS_RESERVES_PER_HOUR,
  QADS_BILLING_HOLD_MESSAGE,
} from '@/lib/qads/credits'
import { failItemAndRefund } from '@/lib/qads/items'
import { reserveAgencyRenders } from '@/lib/qads/fair-use'
import { isAgencyUser } from '@/lib/tier'
import { buildQadsWebhookUrl } from '@/lib/qads/webhook-token'
import { HIGGSFIELD_MODELS, QADS_EDIT_MODEL, editCredits } from '@/lib/qads/pricing'
import { CHARACTER_STYLE } from '@/lib/qads/tiktoker'
import { getBrandKit } from '@/lib/brand-kit/store'
import { EDIT_FORMATS, MAX_INSTRUCTION, cleanInstruction, isAiPlan, normalizeEditPlan, planFormat, type EditFormat } from '@/lib/qads/edit/model'
import { planEdit, runOwnEdit, type EditSource } from '@/lib/qads/edit/run'

export const maxDuration = 60

// Plans + applies per user per hour (each plan is a model call; each apply runs ffmpeg).
const EDITS_PER_HOUR = 60

const BODY = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('plan'),
    itemId: z.string().uuid(),
    voiceoverId: z.string().uuid().optional(),
    instruction: z.string().min(2).max(MAX_INSTRUCTION),
    point: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).nullable().optional(),
    time: z.number().min(0).max(120).nullable().optional(),
  }),
  z.object({
    action: z.literal('apply'),
    itemId: z.string().uuid(),
    voiceoverId: z.string().uuid().optional(),
    plan: z.unknown(),
    durationSeconds: z.number().min(0).max(120).optional(),
  }),
])

async function underHourlyCap(userId: string, generationId: string): Promise<boolean | null> {
  const { error } = await supabaseAdmin.from('quante_request_attempts').insert({ user_id: userId, route: 'qads_edit', ref_id: generationId })
  if (error) return null
  const { count, error: e } = await supabaseAdmin
    .from('quante_request_attempts').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('route', 'qads_edit').gte('created_at', new Date(Date.now() - 3600_000).toISOString())
  if (e) return null
  return (count ?? 0) <= EDITS_PER_HOUR
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id: generationId } = await ctx.params
  if (!z.string().uuid().safeParse(generationId).success) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  let body: z.infer<typeof BODY>
  try {
    body = BODY.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  const [{ data: generation }, { data: item }] = await Promise.all([
    supabaseAdmin.from('qads_generations').select('id, style, project_id').eq('id', generationId).eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('qads_items').select('*').eq('id', body.itemId).eq('generation_id', generationId).eq('user_id', userId).maybeSingle(),
  ])
  if (!generation || !item) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (generation.style === CHARACTER_STYLE) return NextResponse.json({ error: 'Character sheets cannot be edited here' }, { status: 400 })
  if (item.status !== 'completed' || !item.storage_bucket || !item.storage_path) {
    return NextResponse.json({ error: 'This ad is not ready yet' }, { status: 409 })
  }
  const kind = item.kind === 'video' ? 'video' : 'image'
  const format = (EDIT_FORMATS as readonly string[]).includes(item.format as string) ? (item.format as EditFormat) : '9:16'

  // The media the user sees: the voiced cut when they are looking at it, else the item's own file.
  let source: EditSource = { bucket: item.storage_bucket as string, path: item.storage_path as string, kind }
  if (body.voiceoverId) {
    const { data: vo } = await supabaseAdmin
      .from('qads_voiceovers').select('status, storage_bucket, storage_path')
      .eq('id', body.voiceoverId).eq('item_id', item.id).eq('user_id', userId).maybeSingle()
    if (!vo || vo.status !== 'completed' || !vo.storage_bucket || !vo.storage_path) {
      return NextResponse.json({ error: 'This voice-over is not ready' }, { status: 409 })
    }
    source = { bucket: vo.storage_bucket as string, path: vo.storage_path as string, kind }
  }

  const logoUrl = generation.project_id ? (await getBrandKit(generation.project_id as string, userId)).kit.logoUrl : null

  const cap = await underHourlyCap(userId, generationId)
  if (cap === null) return NextResponse.json({ error: 'The editor is not available right now.' }, { status: 503 })
  if (!cap) return NextResponse.json({ error: `Limit reached — at most ${EDITS_PER_HOUR} edits an hour.` }, { status: 429 })
  const agency = await isAgencyUser(userId)

  // ── Plan: free, nothing is changed ──
  if (body.action === 'plan') {
    const res = await planEdit({
      source,
      ctx: { kind, format, hasLogo: !!logoUrl },
      instruction: cleanInstruction(body.instruction),
      point: body.point ?? null,
      time: body.time ?? null,
    })
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 422 })
    return NextResponse.json({
      plan: res.plan,
      durationSeconds: res.durationSeconds ?? 0,
      credits: editCredits(isAiPlan(res.plan)),
      agency,
    })
  }

  // ── Apply: the plan is checked again, then paid, then made ──
  const durationSeconds = kind === 'video' ? Math.max(0, body.durationSeconds ?? 0) : 0
  const plan = normalizeEditPlan(body.plan, { kind, format, durationSeconds, hasLogo: !!logoUrl })
  if (!plan.steps.length) return NextResponse.json({ error: 'Nothing to apply' }, { status: 400 })
  const ai = isAiPlan(plan)
  const cost = editCredits(ai)

  const creds = ai ? getHiggsfieldCredentialsFromEnv() : null
  if (ai && !creds) return NextResponse.json({ error: 'Provider not configured' }, { status: 500 })

  if (agency && ai) {
    const fair = await reserveAgencyRenders(userId, generationId, 0, 1)
    if (!fair.ok) return NextResponse.json({ error: fair.message, code: fair.error }, { status: fair.error === 'fair_use' ? 429 : 503 })
  }
  const reserve = agency ? ({ ok: true } as const) : await reserveGeneratorCredits({ userId, amount: cost, generationId })
  if (!reserve.ok) {
    if (reserve.error === 'billing_hold') {
      return NextResponse.json({ error: 'billing_hold', code: 'billing_hold', message: QADS_BILLING_HOLD_MESSAGE }, { status: 402 })
    }
    return NextResponse.json({ error: reserve.error, balance: reserve.balance, needed: reserve.needed }, { status: reserve.error === 'insufficient_credits' ? 402 : 500 })
  }
  if (!agency && (await countRecentReserves(userId)) > QADS_RESERVES_PER_HOUR) {
    await refundGeneratorCredits({ userId, amount: cost, generationId, reason: 'qads_rate_limited' })
    return NextResponse.json({ error: `Rate limit reached — max ${QADS_RESERVES_PER_HOUR} Qads renders per hour.` }, { status: 429 })
  }
  const charged = agency ? 0 : cost

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('qads_items')
    .insert({
      generation_id: generationId,
      user_id: userId,
      kind,
      format: planFormat(plan, format),
      variant_idx: item.variant_idx,
      prompt_used: JSON.stringify({ edit: plan, from: item.id, voiceoverId: body.voiceoverId ?? null }),
      higgsfield_model: ai ? HIGGSFIELD_MODELS.imageEdit.slug : QADS_EDIT_MODEL,
      status: 'queued',
      credits_charged: charged,
    })
    .select('id')
    .single()
  if (insertError || !inserted) {
    if (charged > 0) await refundGeneratorCredits({ userId, amount: charged, generationId, reason: 'qads_item_submit_failed' })
    return NextResponse.json({ error: 'Failed to create the edit' }, { status: 500 })
  }
  const editId = inserted.id as string
  const itemRef = { id: editId, generation_id: generationId, user_id: userId, credits_charged: charged }

  if (ai) {
    const step = plan.steps[0]
    const { data: signed } = await supabaseAdmin.storage.from(source.bucket).createSignedUrl(source.path, 60 * 60)
    if (!signed?.signedUrl || step.op !== 'aiEdit') {
      await failItemAndRefund(itemRef, { errorMessage: 'source unavailable', refundReason: 'qads_item_submit_failed' })
      return NextResponse.json({ error: 'Could not open this photo' }, { status: 500 })
    }
    try {
      const handle = await createHiggsfieldProvider(creds!).submit({
        kind: 'image',
        mode: 'edit',
        prompt: step.prompt,
        format,
        referenceImageUrl: signed.signedUrl,
        webhookUrl: buildQadsWebhookUrl(editId),
      })
      await supabaseAdmin.from('qads_items').update({
        higgsfield_request_id: handle.providerRequestId,
        higgsfield_status_url: handle.statusUrl,
        higgsfield_cancel_url: handle.cancelUrl ?? null,
        status: 'generating',
      }).eq('id', editId).eq('status', 'queued')
      return NextResponse.json({ ok: true, itemId: editId, credits: charged, done: false })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'submit_failed'
      console.error(`[qads/edit] Higgsfield submit failed for item ${editId}:`, message)
      await failItemAndRefund(itemRef, { errorMessage: message, refundReason: 'qads_item_submit_failed' })
      return NextResponse.json({ error: 'Submit failed' }, { status: 502 })
    }
  }

  await supabaseAdmin.from('qads_items').update({ status: 'generating' }).eq('id', editId).eq('status', 'queued')
  let result: Awaited<ReturnType<typeof runOwnEdit>>
  try {
    result = await runOwnEdit({
      source,
      plan,
      ctx: { kind, format, durationSeconds, hasLogo: !!logoUrl },
      logoUrl,
      out: { userId, generationId, itemId: editId },
    })
  } catch (err) {
    result = { ok: false, error: err instanceof Error ? err.message : 'edit failed' }
  }
  if (!result.ok) {
    console.error(`[qads/edit] own edit failed for item ${editId}:`, result.error)
    await failItemAndRefund(itemRef, { errorMessage: result.error, refundReason: 'qads_item_generation_failed' })
    return NextResponse.json({ error: 'The edit failed. Your credit was returned.' }, { status: 502 })
  }
  await supabaseAdmin.from('qads_items').update({
    status: 'completed',
    storage_bucket: result.bucket,
    storage_path: result.path,
    mime_type: result.mimeType,
    error_message: null,
    completed_at: new Date().toISOString(),
  }).eq('id', editId).in('status', ['queued', 'generating'])
  return NextResponse.json({ ok: true, itemId: editId, credits: charged, done: true })
}
