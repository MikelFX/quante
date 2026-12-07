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
//
// Phase 2 — an AI change inside a video (Seedance 2.5 video edit): always a 480p draft of the
// item's own SILENT file (never the voiced cut: burned captions would be re-rendered into the
// picture), priced by its length; "Make the 1080p final" (finalize-item) renders exactly that
// draft in 1080p. When the user was looking at the voiced cut, its voice-over (text, voice, music,
// captions, end card) comes along as a pending row that runs when the draft lands (+ its price).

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
import { HIGGSFIELD_MODELS, QADS_EDIT_MODEL, aiVideoEditable, editCredits, videoEditFinalCredits, videoEditSeconds } from '@/lib/qads/pricing'
import { CHARACTER_STYLE } from '@/lib/qads/tiktoker'
import { getBrandKit } from '@/lib/brand-kit/store'
import { isOwnQadsInputPath, signQadsInputPaths } from '@/lib/qads/inputs'
import { EDIT_FORMATS, MAX_INSTRUCTION, cleanInstruction, normalizeEditPlan, planFormat, planKind, videoEditPrompt, type EditFormat } from '@/lib/qads/edit/model'
import { planEdit, runOwnEdit, type EditSource } from '@/lib/qads/edit/run'
import { QADS_VOICE_CREDITS } from '@/lib/qads/voice/model'
import { carriedVoiceover, carryVoiceover, dropCarriedVoiceover } from '@/lib/qads/voice/carry'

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
    supabaseAdmin.from('qads_generations').select('id, style, project_id, video_duration_s, input_photo_urls').eq('id', generationId).eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('qads_items').select('*').eq('id', body.itemId).eq('generation_id', generationId).eq('user_id', userId).maybeSingle(),
  ])
  if (!generation || !item) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (generation.style === CHARACTER_STYLE) return NextResponse.json({ error: 'Character sheets cannot be edited here' }, { status: 400 })
  if (item.status !== 'completed' || !item.storage_bucket || !item.storage_path) {
    return NextResponse.json({ error: 'This ad is not ready yet' }, { status: 409 })
  }
  const kind = item.kind === 'video' ? 'video' : 'image'
  const format = (EDIT_FORMATS as readonly string[]).includes(item.format as string) ? (item.format as EditFormat) : '9:16'
  const aiVideo = aiVideoEditable({ kind, model: item.higgsfield_model as string | null }, generation.style as string | null)
  // The clip length the generation was paid for: the floor for an AI video change's price (the
  // browser's probed length can only raise it, never lower it).
  const nominalSeconds = Number(generation.video_duration_s ?? 0)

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

  // An AI video change re-renders the silent original; the voiced cut's voice-over comes along.
  const carried = kind === 'video' && aiVideo && body.voiceoverId ? await carriedVoiceover(body.voiceoverId, item.id as string, userId) : null
  const voiceCredits = carried && !agency ? QADS_VOICE_CREDITS : 0

  // ── Plan: free, nothing is changed ──
  if (body.action === 'plan') {
    const res = await planEdit({
      source,
      ctx: { kind, format, hasLogo: !!logoUrl, aiVideo },
      instruction: cleanInstruction(body.instruction),
      point: body.point ?? null,
      time: body.time ?? null,
    })
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 422 })
    const pk = planKind(res.plan, kind)
    const seconds = Math.max(nominalSeconds, res.durationSeconds ?? 0)
    return NextResponse.json({
      plan: res.plan,
      durationSeconds: res.durationSeconds ?? 0,
      credits: editCredits(pk, seconds) + (pk === 'aiVideo' ? voiceCredits : 0),
      // An AI video change: what its 1080p final will cost later, and whether the voice comes along.
      ...(pk === 'aiVideo' ? { finalCredits: videoEditFinalCredits(seconds), billedSeconds: videoEditSeconds(seconds), voiceCarried: !!carried, voiceCredits } : {}),
      agency,
    })
  }

  // ── Apply: the plan is checked again, then paid, then made ──
  const durationSeconds = kind === 'video' ? Math.max(0, body.durationSeconds ?? 0) : 0
  const plan = normalizeEditPlan(body.plan, { kind, format, durationSeconds, hasLogo: !!logoUrl, aiVideo })
  if (!plan.steps.length) return NextResponse.json({ error: 'Nothing to apply' }, { status: 400 })
  const pk = planKind(plan, kind)
  const ai = pk !== 'own'
  const videoSeconds = Math.max(nominalSeconds, durationSeconds)
  const editCost = editCredits(pk, videoSeconds)
  const carry = pk === 'aiVideo' ? carried : null
  const cost = editCost + (carry ? voiceCredits : 0)

  const creds = ai ? getHiggsfieldCredentialsFromEnv() : null
  if (ai && !creds) return NextResponse.json({ error: 'Provider not configured' }, { status: 500 })

  if (agency && ai) {
    const fair = pk === 'aiVideo'
      ? await reserveAgencyRenders(userId, generationId, videoEditSeconds(videoSeconds), 0)
      : await reserveAgencyRenders(userId, generationId, 0, 1)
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
  const itemCharged = agency ? 0 : editCost

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('qads_items')
    .insert({
      generation_id: generationId,
      user_id: userId,
      kind,
      format: planFormat(plan, format),
      variant_idx: item.variant_idx,
      prompt_used: JSON.stringify({ edit: plan, from: item.id, voiceoverId: body.voiceoverId ?? null }),
      higgsfield_model: pk === 'aiVideo' ? HIGGSFIELD_MODELS.videoEdit.slug : pk === 'aiImage' ? HIGGSFIELD_MODELS.imageEdit.slug : QADS_EDIT_MODEL,
      status: 'queued',
      credits_charged: itemCharged,
    })
    .select('id')
    .single()
  if (insertError || !inserted) {
    if (charged > 0) await refundGeneratorCredits({ userId, amount: charged, generationId, reason: 'qads_item_submit_failed' })
    return NextResponse.json({ error: 'Failed to create the edit' }, { status: 500 })
  }
  const editId = inserted.id as string
  const itemRef = { id: editId, generation_id: generationId, user_id: userId, credits_charged: itemCharged }

  if (pk === 'aiVideo') {
    const step = plan.steps[0]
    // The silent original of the item, never the voiced cut (see the header).
    const { data: signedVideo } = await supabaseAdmin.storage.from(item.storage_bucket as string).createSignedUrl(item.storage_path as string, 6 * 60 * 60)
    if (!signedVideo?.signedUrl || step.op !== 'aiEdit') {
      await failItemAndRefund(itemRef, { errorMessage: 'source unavailable', refundReason: 'qads_item_submit_failed' })
      if (carry && voiceCredits > 0) await refundGeneratorCredits({ userId, amount: voiceCredits, generationId, reason: 'qads_voice_failed' })
      return NextResponse.json({ error: 'Could not open this video' }, { status: 500 })
    }
    // The product photo keeps the re-rendered product true to its label (optional).
    const photoPath = ((generation.input_photo_urls as string[] | null) ?? [])[0]
    const photo = photoPath && isOwnQadsInputPath(userId, photoPath) ? (await signQadsInputPaths([photoPath]))?.[0] ?? '' : ''
    // The voice-over rides along as a pending row: it runs by itself once the draft lands
    // (webhook / results poll → kickVoiceovers) and is refunded if the draft fails.
    const voiceRow = carry ? await carryVoiceover(carry, { itemId: editId, credits: voiceCredits }) : null
    if (carry && !voiceRow && voiceCredits > 0) {
      await refundGeneratorCredits({ userId, amount: voiceCredits, generationId, reason: 'qads_voice_failed' })
    }
    try {
      const handle = await createHiggsfieldProvider(creds!).submit({
        kind: 'video',
        mode: 'videoEdit',
        prompt: videoEditPrompt(step.prompt, !!photo),
        format,
        referenceImageUrl: photo,
        sourceVideoUrl: signedVideo.signedUrl,
        webhookUrl: buildQadsWebhookUrl(editId),
      })
      await supabaseAdmin.from('qads_items').update({
        higgsfield_request_id: handle.providerRequestId,
        higgsfield_status_url: handle.statusUrl,
        higgsfield_cancel_url: handle.cancelUrl ?? null,
        status: 'generating',
      }).eq('id', editId).eq('status', 'queued')
      return NextResponse.json({ ok: true, itemId: editId, credits: itemCharged + (voiceRow ? voiceCredits : 0), done: false })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'submit_failed'
      console.error(`[qads/edit] Higgsfield video edit submit failed for item ${editId}:`, message)
      await failItemAndRefund(itemRef, { errorMessage: message, refundReason: 'qads_item_submit_failed' })
      if (voiceRow) await dropCarriedVoiceover(voiceRow)
      return NextResponse.json({ error: 'Submit failed' }, { status: 502 })
    }
  }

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
