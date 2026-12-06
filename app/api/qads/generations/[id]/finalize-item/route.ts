// POST /api/qads/generations/[id]/finalize-item — "Make the final": the cheap 720p preview of an
// ad video (Wan 3.0) is rendered again in 1080p (Seedance 2.5) with the same prompt, photo, length
// and format (owner 2026-12-06: "levný náhled, drahý finál"). The final is a NEW item next to the
// preview — the preview stays — charged at the final price (lib/qads/pricing.ts), refunded when
// the submit fails; the webhook / sweep path is the same as for every other item.
//
// Concurrency: one open (or finished) final per preview slot. The check below plus the insert is
// not one transaction, so two clicks in the same instant could both pass — the button is disabled
// on the first click, and each final is still a real, paid render the user receives.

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
import { isOwnQadsInputPath, signQadsInputPaths } from '@/lib/qads/inputs'
import { HIGGSFIELD_MODELS, creditsPerItem, videoQualityOfModel } from '@/lib/qads/pricing'
import { CHARACTER_STYLE, TIKTOKER_STYLE } from '@/lib/qads/tiktoker'
import type { MediaGenerationInput } from '@/lib/qads/media/types'

export const maxDuration = 30

const BODY_SCHEMA = z.object({ itemId: z.string().uuid() })

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id: generationId } = await ctx.params
  if (!z.string().uuid().safeParse(generationId).success) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  let itemId: string
  try {
    itemId = BODY_SCHEMA.parse(await request.json()).itemId
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  const [{ data: generation }, { data: item }] = await Promise.all([
    supabaseAdmin.from('qads_generations').select('*').eq('id', generationId).eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('qads_items').select('*').eq('id', itemId).eq('generation_id', generationId).eq('user_id', userId).maybeSingle(),
  ])
  if (!generation || !item) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (generation.style === CHARACTER_STYLE || generation.style === TIKTOKER_STYLE) {
    return NextResponse.json({ error: 'Only ad videos have a preview' }, { status: 400 })
  }
  if (item.kind !== 'video' || videoQualityOfModel(item.higgsfield_model as string | null) !== 'preview') {
    return NextResponse.json({ error: 'This video is already the final' }, { status: 400 })
  }
  if (item.status !== 'completed') {
    return NextResponse.json({ error: 'The preview is not ready yet' }, { status: 409 })
  }

  // One final per preview slot (same format + variant), unless the earlier one failed.
  const { data: existing } = await supabaseAdmin
    .from('qads_items')
    .select('id, status')
    .eq('generation_id', generationId)
    .eq('user_id', userId)
    .eq('kind', 'video')
    .eq('format', item.format as string)
    .eq('variant_idx', item.variant_idx as number)
    .eq('higgsfield_model', HIGGSFIELD_MODELS.video.slug)
    .in('status', ['queued', 'generating', 'completed'])
    .limit(1)
  if (existing && existing.length > 0) {
    return NextResponse.json({ error: 'The final is already being made', itemId: existing[0].id }, { status: 409 })
  }

  const durationSeconds = Number(generation.video_duration_s ?? 0)
  const cost = creditsPerItem('video', durationSeconds, 'final')

  const creds = getHiggsfieldCredentialsFromEnv()
  if (!creds) return NextResponse.json({ error: 'Provider not configured' }, { status: 500 })
  const provider = createHiggsfieldProvider(creds)

  const paths = ((generation.input_photo_urls as string[] | null) ?? []).slice(0, 2)
  if (paths.length === 0 || !paths.every(p => isOwnQadsInputPath(userId, p))) {
    return NextResponse.json({ error: 'Original photo unavailable' }, { status: 400 })
  }
  const signed = await signQadsInputPaths(paths)
  if (!signed) return NextResponse.json({ error: 'Failed to load input photo' }, { status: 500 })

  // ── Agency: included, behind the daily fair-use cap ──
  const agency = await isAgencyUser(userId)
  if (agency) {
    const fair = await reserveAgencyRenders(userId, generationId, durationSeconds, 0)
    if (!fair.ok) return NextResponse.json({ error: fair.message, code: fair.error }, { status: fair.error === 'fair_use' ? 429 : 503 })
  }

  // ── Atomic debit before any paid work ──
  const reserve = agency ? ({ ok: true } as const) : await reserveGeneratorCredits({ userId, amount: cost, generationId })
  if (!reserve.ok) {
    if (reserve.error === 'billing_hold') {
      return NextResponse.json({ error: 'billing_hold', code: 'billing_hold', message: QADS_BILLING_HOLD_MESSAGE }, { status: 402 })
    }
    return NextResponse.json(
      { error: reserve.error, balance: reserve.balance, needed: reserve.needed },
      { status: reserve.error === 'insufficient_credits' ? 402 : 500 },
    )
  }
  if (!agency && (await countRecentReserves(userId)) > QADS_RESERVES_PER_HOUR) {
    await refundGeneratorCredits({ userId, amount: cost, generationId, reason: 'qads_rate_limited' })
    return NextResponse.json({ error: `Rate limit reached — max ${QADS_RESERVES_PER_HOUR} Qads renders per hour.` }, { status: 429 })
  }
  const charged = agency ? 0 : cost

  // ── The final item, next to its preview ──
  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('qads_items')
    .insert({
      generation_id: generationId,
      user_id: userId,
      kind: 'video',
      format: item.format,
      variant_idx: item.variant_idx,
      prompt_used: item.prompt_used,
      higgsfield_model: HIGGSFIELD_MODELS.video.slug,
      status: 'queued',
      credits_charged: charged,
    })
    .select('id')
    .single()
  if (insertError || !inserted) {
    if (charged > 0) await refundGeneratorCredits({ userId, amount: charged, generationId, reason: 'qads_item_submit_failed' })
    return NextResponse.json({ error: 'Failed to create the final' }, { status: 500 })
  }
  const finalId = inserted.id as string
  const itemRef = { id: finalId, generation_id: generationId, user_id: userId, credits_charged: charged }

  const submitInput: MediaGenerationInput = {
    kind: 'video',
    mode: 'ad',
    prompt: item.prompt_used as string,
    format: item.format as '1:1' | '4:5' | '9:16' | '16:9',
    referenceImageUrl: signed[0],
    modelImageUrl: signed[1],
    durationSeconds,
    quality: 'final',
    webhookUrl: buildQadsWebhookUrl(finalId),
  }
  try {
    const handle = await provider.submit(submitInput)
    await supabaseAdmin.from('qads_items').update({
      higgsfield_request_id: handle.providerRequestId,
      higgsfield_status_url: handle.statusUrl,
      higgsfield_cancel_url: handle.cancelUrl ?? null,
      status: 'generating',
    }).eq('id', finalId).eq('status', 'queued')
    return NextResponse.json({ ok: true, itemId: finalId, credits: charged })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'submit_failed'
    console.error(`[qads/finalize-item] Higgsfield submit failed for item ${finalId}:`, message)
    await failItemAndRefund(itemRef, { errorMessage: message, refundReason: 'qads_item_submit_failed' })
    return NextResponse.json({ error: 'Submit failed' }, { status: 502 })
  }
}
