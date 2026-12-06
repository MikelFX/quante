// POST /api/qads/generations/[id]/finalize-item — "Make the final": the cheap 720p preview of an
// ad video (Wan 3.0) is rendered again in 1080p (Seedance 2.5) with the same prompt, photo, length
// and format (owner 2026-12-06: "levný náhled, drahý finál"). The final is a NEW item next to the
// preview — the preview stays — charged at the final price (lib/qads/pricing.ts), refunded when
// the submit fails; the webhook / sweep path is the same as for every other item.
//
// Concurrency: one open (or finished) final per preview slot. The check below plus the insert is
// not one transaction, so two clicks in the same instant could both pass — the button is disabled
// on the first click, and each final is still a real, paid render the user receives.
//
// Also the final of an AI video change (Qads Editor phase 2): the 480p draft is finalized by the
// provider itself (finalize-draft) — the SAME edit and motion in 1080p, priced per second
// (videoEditFinalCredits), only within the draft's window (draftStillFinalizable). One final per draft.
//
// { itemId, voiceoverId? } — when the card shows a voiced version, that voice-over (text, voice,
// music, captions, end card) comes along to the final as a pending row (+ its price, refunded if
// the final fails), so the 1080p video arrives voiced like the preview.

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
import { HIGGSFIELD_MODELS, creditsPerItem, draftStillFinalizable, videoEditFinalCredits, videoEditSeconds, videoQualityOfModel } from '@/lib/qads/pricing'
import { CHARACTER_STYLE, TIKTOKER_STYLE } from '@/lib/qads/tiktoker'
import type { MediaGenerationInput } from '@/lib/qads/media/types'
import { QADS_VOICE_CREDITS } from '@/lib/qads/voice/model'
import { carriedVoiceover, carryVoiceover, dropCarriedVoiceover } from '@/lib/qads/voice/carry'

export const maxDuration = 30

const BODY_SCHEMA = z.object({ itemId: z.string().uuid(), voiceoverId: z.string().uuid().optional() })

/** The draft item an AI-change final belongs to (stored in its prompt_used). */
function finalOf(promptUsed: unknown): string | null {
  if (typeof promptUsed !== 'string' || !promptUsed.startsWith('{')) return null
  try {
    const v = (JSON.parse(promptUsed) as { finalOf?: unknown }).finalOf
    return typeof v === 'string' ? v : null
  } catch {
    return null
  }
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id: generationId } = await ctx.params
  if (!z.string().uuid().safeParse(generationId).success) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  let itemId: string
  let voiceoverId: string | undefined
  try {
    ({ itemId, voiceoverId } = BODY_SCHEMA.parse(await request.json()))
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
  const model = item.higgsfield_model as string | null
  const editDraft = model === HIGGSFIELD_MODELS.videoEdit.slug
  if (item.kind !== 'video' || (!editDraft && videoQualityOfModel(model) !== 'preview')) {
    return NextResponse.json({ error: 'This video is already the final' }, { status: 400 })
  }
  if (item.status !== 'completed') {
    return NextResponse.json({ error: 'The preview is not ready yet' }, { status: 409 })
  }
  if (editDraft && (!item.higgsfield_request_id || !draftStillFinalizable(item.created_at as string))) {
    return NextResponse.json({ error: 'This draft is too old to finalize — make the change again.', code: 'draft_expired' }, { status: 410 })
  }

  if (editDraft) {
    // One final per draft, unless the earlier one failed.
    const { data: finals } = await supabaseAdmin
      .from('qads_items')
      .select('id, prompt_used')
      .eq('generation_id', generationId)
      .eq('user_id', userId)
      .eq('higgsfield_model', HIGGSFIELD_MODELS.videoEditFinal.slug)
      .in('status', ['queued', 'generating', 'completed'])
    const mine = (finals ?? []).find(f => finalOf(f.prompt_used) === item.id)
    if (mine) return NextResponse.json({ error: 'The final is already being made', itemId: mine.id }, { status: 409 })
  } else {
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
  }

  const durationSeconds = Number(generation.video_duration_s ?? 0)
  const finalCost = editDraft ? videoEditFinalCredits(durationSeconds) : creditsPerItem('video', durationSeconds, 'final')

  const creds = getHiggsfieldCredentialsFromEnv()
  if (!creds) return NextResponse.json({ error: 'Provider not configured' }, { status: 500 })
  const provider = createHiggsfieldProvider(creds)

  // A preview's final is rendered again from the photo; a draft's final needs only the draft.
  let signed: string[] = []
  if (!editDraft) {
    const paths = ((generation.input_photo_urls as string[] | null) ?? []).slice(0, 2)
    if (paths.length === 0 || !paths.every(p => isOwnQadsInputPath(userId, p))) {
      return NextResponse.json({ error: 'Original photo unavailable' }, { status: 400 })
    }
    const s = await signQadsInputPaths(paths)
    if (!s) return NextResponse.json({ error: 'Failed to load input photo' }, { status: 500 })
    signed = s
  }

  // ── Agency: included, behind the daily fair-use cap ──
  const agency = await isAgencyUser(userId)
  if (agency) {
    const fair = await reserveAgencyRenders(userId, generationId, editDraft ? videoEditSeconds(durationSeconds) : durationSeconds, 0)
    if (!fair.ok) return NextResponse.json({ error: fair.message, code: fair.error }, { status: fair.error === 'fair_use' ? 429 : 503 })
  }

  // The voice-over the card shows comes along (+ its price).
  const carried = voiceoverId ? await carriedVoiceover(voiceoverId, item.id as string, userId) : null
  const voiceCredits = carried && !agency ? QADS_VOICE_CREDITS : 0
  const cost = finalCost + voiceCredits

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
  const itemCharged = agency ? 0 : finalCost

  // ── The final item, next to its preview / draft ──
  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('qads_items')
    .insert({
      generation_id: generationId,
      user_id: userId,
      kind: 'video',
      format: item.format,
      variant_idx: item.variant_idx,
      // A draft's final keeps the edit plan and says which draft it finalizes.
      prompt_used: editDraft ? finalPromptOf(item.prompt_used, item.id as string) : item.prompt_used,
      higgsfield_model: editDraft ? HIGGSFIELD_MODELS.videoEditFinal.slug : HIGGSFIELD_MODELS.video.slug,
      status: 'queued',
      credits_charged: itemCharged,
    })
    .select('id')
    .single()
  if (insertError || !inserted) {
    if (charged > 0) await refundGeneratorCredits({ userId, amount: charged, generationId, reason: 'qads_item_submit_failed' })
    return NextResponse.json({ error: 'Failed to create the final' }, { status: 500 })
  }
  const finalId = inserted.id as string
  const itemRef = { id: finalId, generation_id: generationId, user_id: userId, credits_charged: itemCharged }

  // The voice-over waits for the final as a pending row (refunded if the final fails).
  const voiceRow = carried ? await carryVoiceover(carried, { itemId: finalId, credits: voiceCredits }) : null
  if (carried && !voiceRow && voiceCredits > 0) {
    await refundGeneratorCredits({ userId, amount: voiceCredits, generationId, reason: 'qads_voice_failed' })
  }

  const submitInput: MediaGenerationInput = editDraft
    ? {
      kind: 'video',
      mode: 'finalizeDraft',
      prompt: '',
      format: item.format as '1:1' | '4:5' | '9:16' | '16:9',
      referenceImageUrl: '',
      draftRequestId: item.higgsfield_request_id as string,
      webhookUrl: buildQadsWebhookUrl(finalId),
    }
    : {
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
    return NextResponse.json({ ok: true, itemId: finalId, credits: itemCharged + (voiceRow ? voiceCredits : 0) })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'submit_failed'
    console.error(`[qads/finalize-item] Higgsfield submit failed for item ${finalId}:`, message)
    await failItemAndRefund(itemRef, { errorMessage: message, refundReason: 'qads_item_submit_failed' })
    if (voiceRow) await dropCarriedVoiceover(voiceRow)
    return NextResponse.json({ error: 'Submit failed' }, { status: 502 })
  }
}

/** prompt_used of a draft's final: the draft's edit record + `finalOf` = the draft item. */
function finalPromptOf(draftPrompt: unknown, draftId: string): string {
  let base: Record<string, unknown> = {}
  if (typeof draftPrompt === 'string' && draftPrompt.startsWith('{')) {
    try { base = JSON.parse(draftPrompt) as Record<string, unknown> } catch { base = {} }
  }
  return JSON.stringify({ ...base, finalOf: draftId })
}
