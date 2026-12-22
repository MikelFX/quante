// Content Creator — the job pipeline (server-only).
//
//   queued → analyzing (Fable 5.2 reads the upload, writes the prompt + caption)
//          → generating (Seedance 2.5 draft / photos, through the shared Qads Higgsfield path)
//          → checking (crop, cover, OCR text check; one automatic fixed re-render)
//          → completed | failed
//
// Every step is claimed with a conditional update, so the job route's after(), the Higgsfield webhook
// and the sweep can all call advanceJob() without doing a step twice. Credits are reserved when the
// job is created (ledger ref = its qads_generations id) and the remainder is refunded whenever the
// job fails — the user pays only for a delivered result. What the job really cost us is logged in
// creator_jobs.cost.
import 'server-only'
import { randomUUID } from 'crypto'
import { join } from 'path'
import { readFile, writeFile } from 'fs/promises'
import type Anthropic from '@anthropic-ai/sdk'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { anthropic, MODELS, messageText } from '@/lib/claude'
import { getHiggsfieldCredentialsFromEnv, createHiggsfieldProvider } from '@/lib/qads/media/providers/higgsfield'
import { buildQadsWebhookUrl } from '@/lib/qads/webhook-token'
import { applyProviderResult, ACTIVE_ITEM_STATUSES, type QadsItemRef } from '@/lib/qads/items'
import { reserveGeneratorCredits, refundGeneratorCredits } from '@/lib/qads/credits'
import { markAiOutput } from '@/lib/qads/provenance/mark'
import { HIGGSFIELD_MODELS } from '@/lib/qads/pricing'
import type { MediaGenerationInput } from '@/lib/qads/media/types'
import { CREATOR_FORMATS, CREATOR_INPUT_BUCKET, designPromptBlock, type Design, type JobSettings } from './model'
import {
  CREATOR_SYSTEM, CREATOR_SCHEMA, assemblePrompt, textsInPrompt, createUserText, fixNote, iterateUserText, normalizeAnswer, sampleTimes,
  type PromptParts,
} from './prompt'
import { checkShape, checkText, textIssues, OCR_SCHEMA, OCR_SYSTEM, type CheckIssue, type ObservedFrame } from './check'
import { FABLE, CHECK_USD, actualUsd, creatorQuote, renderUsd } from './pricing'
import { cover, download, frames, probe, shape, withTemp } from './media'

const OUTPUT_BUCKET = 'qads-outputs'
// A claimed step older than this died with its function (job routes run ≤ 300 s).
const STALE_MS = 290_000
// Abort the Fable stream well before the route's 300 s so the job can be retried / refunded.
const FABLE_DEADLINE_MS = 235_000
const OCR_TIMEOUT_MS = 60_000
const MAX_RETRIES = 1

export interface InputFile { path: string; kind: 'video' | 'image' | 'file'; mime: string; bytes: number; duration: number; width: number; height: number }

export interface JobRow {
  id: string; user_id: string; root_id: string | null; parent_id: string | null; version_no: number
  step: 'create' | 'iterate' | 'rerender' | 'final'
  design_id: string | null; design_snapshot: Design | null
  format: JobSettings['format']; kind: JobSettings['kind']; seconds: number; slides: number
  intent: string; instruction: string; language: string; inputs: InputFile[]; consent: boolean
  analysis: unknown; prompt_parts: PromptParts | null; prompt: string | null; caption: string | null; hashtags: string[]
  cover_time: number | null; status: string; claimed_at: string | null; attempt: number; retries: number; error: string | null
  generation_id: string | null; output: Record<string, unknown> | null; check: Record<string, unknown> | null
  credits: number; cost: Record<string, number>; created_at: string; completed_at: string | null
}

export const settingsOf = (j: Pick<JobRow, 'format' | 'kind' | 'seconds' | 'slides'>): JobSettings => ({ format: j.format, kind: j.kind, seconds: j.seconds, slides: j.slides })
const hasVideo = (j: Pick<JobRow, 'inputs'>) => j.inputs.some((i) => i.kind === 'video')

export async function loadJob(id: string): Promise<JobRow | null> {
  const { data } = await supabaseAdmin.from('creator_jobs').select('*').eq('id', id).maybeSingle()
  return (data as JobRow | null) ?? null
}

async function claim(id: string, from: string[], to: string): Promise<JobRow | null> {
  const cutoff = new Date(Date.now() - STALE_MS).toISOString()
  const { data } = await supabaseAdmin
    .from('creator_jobs')
    .update({ status: to, claimed_at: new Date().toISOString() })
    .eq('id', id)
    .in('status', from)
    .or(`claimed_at.is.null,claimed_at.lt.${cutoff}`)
    .select('*')
    .maybeSingle()
  return (data as JobRow | null) ?? null
}

async function patch(id: string, values: Record<string, unknown>): Promise<void> {
  await supabaseAdmin.from('creator_jobs').update(values).eq('id', id)
}

/** Fails the job (once) and refunds whatever of its reservation is left. */
export async function failJob(job: Pick<JobRow, 'id' | 'user_id' | 'generation_id'>, message: string, reason = 'creator_failed'): Promise<void> {
  const { data: won } = await supabaseAdmin
    .from('creator_jobs')
    .update({ status: 'failed', error: message.slice(0, 500), claimed_at: null, completed_at: new Date().toISOString() })
    .eq('id', job.id)
    .not('status', 'in', '(completed,failed)')
    .select('id')
    .maybeSingle()
  if (!won || !job.generation_id) return
  await refundGeneratorCredits({ userId: job.user_id, generationId: job.generation_id, reason })
  await supabaseAdmin.from('qads_generations').update({ status: 'failed', completed_at: new Date().toISOString() }).eq('id', job.generation_id)
}

// ─── Creating a job ──────────────────────────────────────────────────────────────────────────────

export type CreateJobResult =
  | { ok: true; jobId: string; credits: number }
  | { ok: false; status: number; error: string; code: string; balance?: number; needed?: number }

export async function createJob(p: {
  userId: string
  step: JobRow['step']
  settings: JobSettings
  intent: string
  instruction?: string
  inputs: InputFile[]
  consent: boolean
  design: { id: string | null; snapshot: Design } | null
  language: string
  parent?: JobRow | null
  promptOverride?: string | null
}): Promise<CreateJobResult> {
  const quote = creatorQuote(p.step, p.settings, p.inputs.some((i) => i.kind === 'video'))
  const generationId = randomUUID()
  const jobId = randomUUID()
  const { error: genErr } = await supabaseAdmin.from('qads_generations').insert({
    id: generationId,
    user_id: p.userId,
    product_name: (p.intent || p.parent?.intent || 'Content').slice(0, 120),
    product_description: '',
    input_photo_urls: [],
    output_types: [p.settings.kind],
    formats: [CREATOR_FORMATS[p.settings.format].itemFormat],
    style: 'creator',
    variants_per_format: Math.max(1, Math.min(4, p.settings.slides)),
    video_duration_s: p.settings.kind === 'video' ? p.settings.seconds : null,
    language: p.language,
    total_credits_reserved: quote.credits,
    status: 'queued',
  })
  if (genErr) return { ok: false, status: 500, error: 'Could not start.', code: 'db_error' }

  const reserve = await reserveGeneratorCredits({ userId: p.userId, amount: quote.credits, generationId })
  if (!reserve.ok) {
    await supabaseAdmin.from('qads_generations').delete().eq('id', generationId)
    if (reserve.error === 'insufficient_credits') return { ok: false, status: 402, error: 'insufficient_credits', code: 'insufficient_credits', balance: reserve.balance, needed: quote.credits }
    if (reserve.error === 'billing_hold') return { ok: false, status: 402, error: 'Your account is on hold.', code: 'billing_hold' }
    return { ok: false, status: 500, error: 'Could not reserve credits.', code: 'db_error' }
  }

  const parent = p.parent ?? null
  let versionNo = 1
  if (parent) {
    const { data: last } = await supabaseAdmin.from('creator_jobs').select('version_no').eq('root_id', parent.root_id ?? parent.id).order('version_no', { ascending: false }).limit(1).maybeSingle()
    versionNo = Math.max(parent.version_no, (last?.version_no as number | undefined) ?? 1) + 1
  }
  const { error } = await supabaseAdmin.from('creator_jobs').insert({
    id: jobId,
    user_id: p.userId,
    root_id: parent ? parent.root_id ?? parent.id : jobId,
    parent_id: parent?.id ?? null,
    version_no: versionNo,
    step: p.step,
    design_id: p.design?.id ?? null,
    design_snapshot: p.design?.snapshot ?? null,
    format: p.settings.format,
    kind: p.settings.kind,
    seconds: p.settings.seconds,
    slides: p.settings.slides,
    intent: p.intent,
    instruction: p.instruction ?? '',
    language: p.language,
    inputs: p.inputs,
    consent: p.consent,
    analysis: parent?.analysis ?? null,
    prompt_parts: parent?.prompt_parts ?? null,
    prompt: p.promptOverride ?? (p.step === 'final' ? parent?.prompt ?? null : null),
    caption: parent?.caption ?? null,
    hashtags: parent?.hashtags ?? [],
    cover_time: parent?.cover_time ?? null,
    status: 'queued',
    generation_id: generationId,
    credits: quote.credits,
    cost: {},
  })
  if (error) {
    await refundGeneratorCredits({ userId: p.userId, generationId, reason: 'creator_failed' })
    await supabaseAdmin.from('qads_generations').update({ status: 'failed' }).eq('id', generationId)
    return { ok: false, status: 500, error: 'Could not start.', code: 'db_error' }
  }
  return { ok: true, jobId, credits: quote.credits }
}

// ─── Advancing a job ─────────────────────────────────────────────────────────────────────────────

/** Moves a job forward as far as it can go right now. Safe to call from anywhere, any number of times. */
export async function advanceJob(id: string): Promise<void> {
  const job = await loadJob(id)
  if (!job) return
  if (job.status === 'queued' || job.status === 'analyzing') {
    const c = await claim(id, ['queued', 'analyzing'], 'analyzing')
    if (!c) return
    try {
      await prepareAndSubmit(c)
    } catch (err) {
      console.error('[creator] prepare failed:', err instanceof Error ? err.message : err)
      await failJob(c, 'Something went wrong while preparing. Your credits were returned.')
    }
    return
  }
  if (job.status === 'generating' || job.status === 'checking') {
    const items = await itemsOf(job.generation_id)
    if (!items.length) return
    if (items.some((i) => (ACTIVE_ITEM_STATUSES as readonly string[]).includes(i.status))) {
      await pollItems(items)
      const again = await itemsOf(job.generation_id)
      if (again.some((i) => (ACTIVE_ITEM_STATUSES as readonly string[]).includes(i.status))) return
    }
    const c = await claim(id, ['generating', 'checking'], 'checking')
    if (!c) return
    try {
      await finish(c)
    } catch (err) {
      console.error('[creator] finish failed:', err instanceof Error ? err.message : err)
      await failJob(c, 'Something went wrong while checking the result. Your credits were returned.')
    }
  }
}

/** The webhook / sweep entry: the job whose render belongs to this generation, if any. */
export async function advanceJobForGeneration(generationId: string): Promise<void> {
  const { data, error } = await supabaseAdmin.from('creator_jobs').select('id').eq('generation_id', generationId).maybeSingle()
  if (error || !data) return
  await advanceJob(data.id as string)
}

/** Jobs nobody is watching (tab closed): picked up by the Qads sweep cron. */
export async function advanceStaleJobs(limit = 5): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_MS).toISOString()
  const { data, error } = await supabaseAdmin
    .from('creator_jobs')
    .select('id')
    .in('status', ['queued', 'analyzing', 'generating', 'checking'])
    .or(`claimed_at.is.null,claimed_at.lt.${cutoff}`)
    .lt('created_at', new Date(Date.now() - 120_000).toISOString())
    .order('created_at', { ascending: true })
    .limit(limit)
  if (error || !data) return 0
  for (const r of data) await advanceJob(r.id as string)
  return data.length
}

// ─── Step 1: Fable → prompt, then submit ─────────────────────────────────────────────────────────

async function prepareAndSubmit(job: JobRow): Promise<void> {
  const settings = settingsOf(job)
  let parts = job.prompt_parts
  let prompt = job.prompt

  if (job.step === 'create' || job.step === 'iterate') {
    const effort = job.attempt > 0 ? 'high' : 'max'
    const res = await askFable(job, effort)
    if (res.kind === 'timeout') {
      if (job.attempt >= 1) return failJob(job, 'Preparing took too long. Your credits were returned — try a shorter clip.')
      // One more try at a lower effort, in the next invocation.
      await patch(job.id, { status: 'queued', claimed_at: null, attempt: job.attempt + 1 })
      return
    }
    if (res.kind === 'error') return failJob(job, res.message)
    const a = res.answer
    if (a.refused) return failJob(job, a.refusalReason || 'This request cannot be made here. Your credits were returned.', 'creator_refused')
    parts = a.prompt
    prompt = assemblePrompt(parts, settings)
    const cost = { ...job.cost, fable_in: (job.cost.fable_in ?? 0) + res.usage.in, fable_out: (job.cost.fable_out ?? 0) + res.usage.out }
    await patch(job.id, {
      analysis: job.step === 'create' ? a.analysis : job.analysis ?? a.analysis,
      prompt_parts: parts,
      prompt,
      caption: a.caption.text,
      hashtags: a.caption.hashtags,
      cover_time: a.coverTime,
      cost,
    })
    job = { ...job, prompt_parts: parts, prompt, caption: a.caption.text, hashtags: a.caption.hashtags, cover_time: a.coverTime, cost }
  }
  if (!prompt || !parts) return failJob(job, 'No prompt to render. Your credits were returned.')
  await submitRender(job, prompt, parts)
}

type FableResult =
  | { kind: 'ok'; answer: ReturnType<typeof normalizeAnswer>; usage: { in: number; out: number } }
  | { kind: 'timeout' }
  | { kind: 'error'; message: string }

async function askFable(job: JobRow, effort: 'max' | 'high'): Promise<FableResult> {
  const settings = settingsOf(job)
  const content = await withTemp(async (dir, bin) => {
    const blocks: Anthropic.ContentBlockParam[] = []
    const times: number[] = []
    const files = job.step === 'iterate' ? job.inputs.slice(0, 1) : job.inputs
    const videos = files.filter((f) => f.kind === 'video').length
    blocks.push({ type: 'text', text: 'The customer\'s upload (video frames in time order, photos, documents):' })
    for (let i = 0; i < files.length; i++) {
      const f = files[i]
      const local = await download(CREATOR_INPUT_BUCKET, f.path, dir, `in${i}.${f.path.split('.').pop()}`)
      if (!local) continue
      if (f.kind === 'file') {
        if (job.step === 'iterate') continue
        blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: (await readFile(local)).toString('base64') } })
        continue
      }
      const max = job.step === 'iterate' ? 4 : Math.max(4, Math.floor(16 / Math.max(1, videos)))
      const t = f.kind === 'video' ? sampleTimes(f.duration, max) : null
      const shots = await frames(bin, dir, local, t, 1024, `i${i}-`)
      if (t) times.push(...t.slice(0, shots.length))
      for (const data of shots) blocks.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })
    }
    // The design's own reference pictures / clips (style only), labelled so they are not taken as content.
    const refs = (job.design_snapshot?.references ?? []).slice(0, 3)
    if (refs.length) blocks.push({ type: 'text', text: 'The next pictures are the DESIGN\'s style references — copy their look, not their content:' })
    for (let i = 0; i < refs.length; i++) {
      const ext = refs[i].split('.').pop() ?? 'jpg'
      if (ext === 'pdf') continue
      const local = await download(CREATOR_INPUT_BUCKET, refs[i], dir, `ref${i}.${ext}`)
      if (!local) continue
      const isVid = ['mp4', 'mov', 'webm'].includes(ext)
      const p = isVid ? await probe(bin, local) : null
      for (const data of await frames(bin, dir, local, isVid ? sampleTimes(p?.duration ?? 3, 3) : null, 768, `d${i}-`)) {
        blocks.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })
      }
    }
    if (refs.length) blocks.push({ type: 'text', text: 'End of design references. The customer\'s upload is above them.' })
    return { blocks, times }
  })
  if (!content || content.blocks.length < 2) return { kind: 'error', message: 'Could not read your upload. Your credits were returned.' }

  const designBlock = job.design_snapshot ? designPromptBlock(job.design_snapshot) : null
  const inputKind = job.inputs.map((i) => i.kind).join(' + ')
  const text = job.step === 'iterate' && job.prompt_parts
    ? iterateUserText({ parts: job.prompt_parts, caption: job.caption ?? '', instruction: job.instruction, settings, designBlock, language: job.language })
    : createUserText({ intent: job.intent, settings, designBlock, frameTimes: content.times, inputKind, language: job.language })

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FABLE_DEADLINE_MS)
  try {
    // Fable 5.2: thinking is always on (no `thinking` param), depth via effort; JSON via structured
    // output; server-side fallback on a refusal (beta), so a false-positive decline is re-run.
    const params = {
      model: FABLE.model,
      max_tokens: 64_000,
      system: CREATOR_SYSTEM,
      messages: [{ role: 'user', content: [...content.blocks, { type: 'text', text }] }],
      output_config: { effort, format: { type: 'json_schema', schema: CREATOR_SCHEMA } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    }
    const stream = anthropic.beta.messages.stream(params as never, { signal: ctrl.signal, maxRetries: 1 })
    const msg = (await stream.finalMessage()) as unknown as Anthropic.Message
    const usage = { in: (msg.usage?.input_tokens ?? 0) + (msg.usage?.cache_read_input_tokens ?? 0) + (msg.usage?.cache_creation_input_tokens ?? 0), out: msg.usage?.output_tokens ?? 0 }
    const stop = msg.stop_reason as string
    if (stop === 'refusal') return { kind: 'error', message: 'This request cannot be made here. Your credits were returned.' }
    if (stop === 'max_tokens' || stop === 'schema_enforcement_failed') return { kind: 'error', message: 'The plan came back incomplete. Your credits were returned — please try again.' }
    let parsed: unknown
    try {
      parsed = JSON.parse(messageText(msg))
    } catch {
      return { kind: 'error', message: 'The plan came back unreadable. Your credits were returned — please try again.' }
    }
    return { kind: 'ok', answer: normalizeAnswer(parsed, settings), usage }
  } catch (err) {
    if (ctrl.signal.aborted) return { kind: 'timeout' }
    console.error('[creator] Fable call failed:', err instanceof Error ? err.message : err)
    return { kind: 'error', message: 'Preparing failed. Your credits were returned — please try again in a moment.' }
  } finally {
    clearTimeout(timer)
  }
}

async function signInputs(job: JobRow): Promise<{ videos: string[]; images: string[] }> {
  const out = { videos: [] as string[], images: [] as string[] }
  for (const f of job.inputs) {
    if (f.kind === 'file') continue
    const { data } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).createSignedUrl(f.path, 6 * 3600)
    if (data?.signedUrl) (f.kind === 'video' ? out.videos : out.images).push(data.signedUrl)
  }
  return out
}

/** A frame of the first video as a reference picture (photos made from a clip). */
async function frameAsReference(job: JobRow): Promise<string | null> {
  const v = job.inputs.find((i) => i.kind === 'video')
  if (!v) return null
  const path = await withTemp(async (dir, bin) => {
    const local = await download(CREATOR_INPUT_BUCKET, v.path, dir, 'ref.' + v.path.split('.').pop())
    if (!local) return null
    const c = await cover(bin, dir, local, Math.min(v.duration * 0.4, job.cover_time ?? v.duration * 0.4))
    if (!c) return null
    const p = `${job.user_id}/creator/${randomUUID()}.jpg`
    const { error } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).upload(p, await readFile(c), { contentType: 'image/jpeg' })
    return error ? null : p
  })
  if (!path) return null
  const { data } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).createSignedUrl(path, 6 * 3600)
  return data?.signedUrl ?? null
}

async function draftRequestOf(job: JobRow): Promise<string | null> {
  if (!job.parent_id) return null
  const parent = await loadJob(job.parent_id)
  if (!parent?.generation_id) return null
  const { data } = await supabaseAdmin.from('qads_items').select('higgsfield_request_id').eq('generation_id', parent.generation_id).eq('status', 'completed').order('created_at', { ascending: false }).limit(1).maybeSingle()
  return (data?.higgsfield_request_id as string | undefined) ?? null
}

async function submitRender(job: JobRow, prompt: string, parts: PromptParts, extra = ''): Promise<void> {
  const creds = getHiggsfieldCredentialsFromEnv()
  if (!creds) return failJob(job, 'Generation is not set up yet. Your credits were returned.')
  const provider = createHiggsfieldProvider(creds)
  const settings = settingsOf(job)
  const fmt = CREATOR_FORMATS[settings.format]

  type Plan = { input: Omit<MediaGenerationInput, 'webhookUrl'>; model: string; idx: number }
  const plans: Plan[] = []
  if (settings.kind === 'video') {
    if (job.step === 'final') {
      const draftId = await draftRequestOf(job)
      if (!draftId) return failJob(job, 'The draft to finalise was not found. Your credits were returned.')
      plans.push({ idx: 0, model: 'bytedance/seedance-2.5/finalize-draft', input: { kind: 'video', mode: 'finalizeDraft', prompt, format: fmt.itemFormat, referenceImageUrl: '', draftRequestId: draftId, durationSeconds: settings.seconds } })
    } else {
      const refs = await signInputs(job)
      if (!refs.videos.length && !refs.images.length) return failJob(job, 'Could not read your upload. Your credits were returned.')
      plans.push({ idx: 0, model: 'bytedance/seedance-2.5/reference-to-video', input: {
        kind: 'video', mode: 'creator', prompt: prompt + extra, format: fmt.itemFormat, referenceImageUrl: '',
        referenceVideoUrls: refs.videos, referenceImageUrls: refs.images, draft: true, creatorAspect: fmt.renderAspect, durationSeconds: settings.seconds,
      } })
    }
  } else {
    const refs = await signInputs(job)
    const ref = refs.images[0] ?? (await frameAsReference(job))
    if (!ref) return failJob(job, 'Could not read your upload. Your credits were returned.')
    for (let i = 0; i < settings.slides; i++) {
      plans.push({ idx: i, model: HIGGSFIELD_MODELS.image.slug, input: {
        kind: 'image', mode: 'ad',
        prompt: (settings.slides > 1
          ? (job.step === 'rerender' ? `${prompt}\nSlide ${i + 1} of ${settings.slides}.` : assemblePrompt(parts, settings, i))
          : prompt) + extra,
        format: fmt.itemFormat, referenceImageUrl: ref, ...(refs.images[1] ? { modelImageUrl: refs.images[1] } : {}),
      } })
    }
  }

  const rows = plans.map((p) => ({
    id: randomUUID(), generation_id: job.generation_id, user_id: job.user_id, kind: p.input.kind, format: fmt.itemFormat,
    variant_idx: p.idx, prompt_used: JSON.stringify({ creatorJob: job.id, prompt: p.input.prompt.slice(0, 6000) }), higgsfield_model: p.model,
    status: 'queued', credits_charged: 0,
  }))
  const { error } = await supabaseAdmin.from('qads_items').insert(rows)
  if (error) return failJob(job, 'Could not start the render. Your credits were returned.')
  await patch(job.id, { status: 'generating', claimed_at: null })
  await supabaseAdmin.from('qads_generations').update({ status: 'generating' }).eq('id', job.generation_id)

  for (let i = 0; i < plans.length; i++) {
    try {
      const handle = await provider.submit({ ...plans[i].input, webhookUrl: buildQadsWebhookUrl(rows[i].id) })
      await supabaseAdmin.from('qads_items').update({
        higgsfield_request_id: handle.providerRequestId, higgsfield_status_url: handle.statusUrl, higgsfield_cancel_url: handle.cancelUrl ?? null, status: 'generating',
      }).eq('id', rows[i].id)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'submit failed'
      console.error('[creator] render submit failed:', message)
      await supabaseAdmin.from('qads_items').update({ status: 'failed', error_message: message.slice(0, 500), completed_at: new Date().toISOString() }).eq('id', rows[i].id)
    }
  }
}

// ─── Step 2: provider status ─────────────────────────────────────────────────────────────────────

interface ItemRow extends QadsItemRef { status: string; variant_idx: number; kind: string; created_at: string; higgsfield_status_url: string | null; storage_bucket: string | null; storage_path: string | null; error_message: string | null }

async function itemsOf(generationId: string | null): Promise<ItemRow[]> {
  if (!generationId) return []
  const { data } = await supabaseAdmin
    .from('qads_items')
    .select('id, generation_id, user_id, credits_charged, status, variant_idx, kind, created_at, higgsfield_status_url, storage_bucket, storage_path, error_message')
    .eq('generation_id', generationId)
    .order('created_at', { ascending: true })
  return (data ?? []) as ItemRow[]
}

const lastPoll = new Map<string, number>()
/** Asks Higgsfield directly about renders that have been running a while (the webhook is the fast path). */
async function pollItems(items: ItemRow[]): Promise<void> {
  const creds = getHiggsfieldCredentialsFromEnv()
  if (!creds) return
  const provider = createHiggsfieldProvider(creds)
  for (const it of items) {
    if (!(ACTIVE_ITEM_STATUSES as readonly string[]).includes(it.status) || !it.higgsfield_status_url) continue
    if (Date.now() - Date.parse(it.created_at) < 45_000) continue
    if (Date.now() - (lastPoll.get(it.id) ?? 0) < 20_000) continue
    lastPoll.set(it.id, Date.now())
    try {
      await applyProviderResult(it, await provider.getStatus(it.higgsfield_status_url))
    } catch (err) {
      console.warn('[creator] status poll failed:', err instanceof Error ? err.message : err)
    }
  }
}

// ─── Step 3: check and deliver ───────────────────────────────────────────────────────────────────

/** Reads the written text in frames with a vision model. null = the check could not run. */
async function readText(images: string[], times: number[]): Promise<{ observed: ObservedFrame[]; usd: number } | null> {
  if (!images.length) return { observed: [], usd: 0 }
  try {
    const msg = await anthropic.messages.create(
      {
        model: MODELS.intake,
        max_tokens: 4000,
        system: OCR_SYSTEM,
        messages: [{ role: 'user', content: [
          ...images.flatMap((data, i) => [
            { type: 'text' as const, text: `Image ${i}:` },
            { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } },
          ]),
          { type: 'text' as const, text: `List the text of each of the ${images.length} images by index.` },
        ] }],
        output_config: { format: { type: 'json_schema', schema: OCR_SCHEMA as unknown as Record<string, unknown> } },
      },
      { signal: AbortSignal.timeout(OCR_TIMEOUT_MS), maxRetries: 1 },
    )
    const parsed = JSON.parse(messageText(msg)) as { frames?: { index: number; lines: string[] }[] }
    const observed = images.map((_, i) => ({
      time: times[i] ?? i,
      lines: (parsed.frames?.find((f) => f.index === i)?.lines ?? []).filter((l) => typeof l === 'string').slice(0, 30),
    }))
    const usd = ((msg.usage?.input_tokens ?? 0) * 3 + (msg.usage?.output_tokens ?? 0) * 15) / 1_000_000
    return { observed, usd }
  } catch (err) {
    console.warn('[creator] OCR failed:', err instanceof Error ? err.message : err)
    return null
  }
}

async function finish(job: JobRow): Promise<void> {
  const items = await itemsOf(job.generation_id)
  const settings = settingsOf(job)
  const fmt = CREATOR_FORMATS[settings.format]
  // Only the latest round of renders counts (an earlier round may be a failed text check).
  const round = items.slice(-Math.max(1, settings.kind === 'video' ? 1 : settings.slides))
  const done = round.filter((i) => i.status === 'completed' && i.storage_bucket && i.storage_path).sort((a, b) => a.variant_idx - b.variant_idx)
  if (done.length < round.length) {
    const nsfw = round.some((i) => i.status === 'nsfw')
    return failJob(job, nsfw ? 'The video model refused this content. Your credits were returned.' : 'The render failed. Your credits were returned.', nsfw ? 'creator_nsfw' : 'creator_failed')
  }

  const video = settings.kind === 'video'
  const isFinal = job.step === 'final'
  const result = await withTemp(async (dir, bin) => {
    const outs: { file: string; mime: string }[] = []
    const ocrImages: string[] = []
    const ocrTimes: number[] = []
    const shapeIssues: CheckIssue[] = []
    let coverFile: string | null = null
    for (const it of done) {
      const ext = (it.storage_path as string).split('.').pop() ?? (video ? 'mp4' : 'jpg')
      const local = await download(it.storage_bucket as string, it.storage_path as string, dir, `r${it.variant_idx}.${ext}`)
      if (!local) return { error: 'Could not read the render.' }
      const p = await probe(bin, local)
      if (!p) return { error: 'Could not read the render.' }
      const shaped = await shape(bin, dir, local, p, fmt, video, isFinal || !video ? fmt.width : undefined)
      if (!shaped) return { error: 'Could not crop the render.' }
      const named = join(dir, `out${it.variant_idx}.${video ? 'mp4' : 'jpg'}`)
      await writeFile(named, await readFile(shaped))
      const sp = await probe(bin, named)
      if (!sp) return { error: 'Could not read the render.' }
      shapeIssues.push(...checkShape(sp, { width: fmt.width, height: fmt.height, seconds: video ? settings.seconds : 0 }))
      outs.push({ file: named, mime: video ? 'video/mp4' : 'image/jpeg' })
      if (video) {
        const t = sampleTimes(sp.duration, 6)
        const shots = await frames(bin, dir, named, t, 1024, `o${it.variant_idx}-`)
        ocrImages.push(...shots)
        ocrTimes.push(...t.slice(0, shots.length))
        const c = await cover(bin, dir, named, Math.min(Math.max(0, job.cover_time ?? sp.duration * 0.3), Math.max(0, sp.duration - 0.2)))
        if (c) coverFile = c
      } else {
        ocrImages.push(...(await frames(bin, dir, named, null, 1024, `o${it.variant_idx}-`)))
        ocrTimes.push(it.variant_idx)
      }
    }
    return { outs, ocrImages, ocrTimes, coverFile, shapeIssues }
  })
  if (!result) return failJob(job, 'The result could not be processed. Your credits were returned.')
  if ('error' in result) return failJob(job, `${result.error} Your credits were returned.`)

  // Text check (the final re-renders a draft that already passed: shape only).
  let issues: CheckIssue[] = [...result.shapeIssues]
  let checkUsd = 0
  if (!isFinal) {
    const expected = textsInPrompt(job.prompt ?? '')
    const read = await readText(result.ocrImages, result.ocrTimes)
    const runs = Number((job.check as { ocrRuns?: number } | null)?.ocrRuns ?? 0) + 1
    if (!read) {
      if (runs >= 3) return failJob(job, 'The text check could not run. Your credits were returned.')
      await patch(job.id, { status: 'checking', claimed_at: null, check: { ...(job.check ?? {}), ocrRuns: runs } })
      return
    }
    checkUsd = read.usd || CHECK_USD
    issues = [...issues, ...checkText(expected, read.observed, `${job.intent} ${job.instruction}`)]
  }
  const cost: Record<string, number> = { ...job.cost, check_usd: Number(((job.cost.check_usd ?? 0) + checkUsd).toFixed(4)) }

  const blocking = textIssues(issues)
  if (blocking.length) {
    if (job.retries < MAX_RETRIES && job.prompt && job.prompt_parts) {
      // One fixed re-render, on us.
      const note = `\n${fixNote(blocking.map((i) => i.detail))}`
      await patch(job.id, { retries: job.retries + 1, check: { issues, retried: true }, cost, claimed_at: null })
      return submitRender({ ...job, retries: job.retries + 1, cost }, job.prompt, job.prompt_parts, note)
    }
    await patch(job.id, { check: { issues }, cost })
    return failJob(job, `The text in the result was not right (${blocking.slice(0, 2).map((i) => i.detail).join('; ')}). Your credits were returned — try again or change the text.`, 'creator_check_failed')
  }

  // Deliver: AI-marked copies under qads-outputs/<user>/creator/<job>/.
  const base = `${job.user_id}/creator/${job.id}`
  const slides: string[] = []
  for (let i = 0; i < result.outs.length; i++) {
    const o = result.outs[i]
    const name = video ? 'video.mp4' : `slide-${i + 1}.jpg`
    const marked = await markAiOutput(await readFile(o.file), o.mime, 'generated')
    const { error } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).upload(`${base}/${name}`, marked, { contentType: o.mime, upsert: true })
    if (error) return failJob(job, 'Could not save the result. Your credits were returned.')
    slides.push(`${base}/${name}`)
  }
  let coverPath: string | null = null
  if (result.coverFile) {
    const marked = await markAiOutput(await readFile(result.coverFile), 'image/jpeg', 'generated')
    const { error } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).upload(`${base}/cover.jpg`, marked, { contentType: 'image/jpeg', upsert: true })
    if (!error) coverPath = `${base}/cover.jpg`
  }
  const rounds = 1 + job.retries
  const rUsd = renderUsd(settings, hasVideo(job), isFinal ? 'final' : 'draft') * rounds
  const finalCost = { ...cost, render_usd: Number(rUsd.toFixed(4)), usd: actualUsd({ fableIn: cost.fable_in, fableOut: cost.fable_out, renderUsd: rUsd, checkUsd: cost.check_usd }) }
  const { data: won } = await supabaseAdmin.from('creator_jobs').update({
    status: 'completed',
    claimed_at: null,
    completed_at: new Date().toISOString(),
    output: { bucket: OUTPUT_BUCKET, path: slides[0], slides, cover_path: coverPath, mime: video ? 'video/mp4' : 'image/jpeg', quality: isFinal ? 'final' : video ? 'draft' : 'final' },
    check: { issues, passed: true },
    cost: finalCost,
  }).eq('id', job.id).eq('status', 'checking').select('id').maybeSingle()
  if (!won) return
  await supabaseAdmin.from('qads_generations').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', job.generation_id)
  if (job.design_id && job.step === 'create') {
    const { data: d } = await supabaseAdmin.from('creator_designs').select('uses').eq('id', job.design_id).maybeSingle()
    if (d) await supabaseAdmin.from('creator_designs').update({ uses: ((d.uses as number) ?? 0) + 1 }).eq('id', job.design_id)
  }
}

/** Signed URLs (1 h) for a job's delivered files. */
export async function signOutputs(job: Pick<JobRow, 'output'>): Promise<{ media: string[]; cover: string | null } | null> {
  const o = job.output as { bucket?: string; slides?: string[]; cover_path?: string | null } | null
  if (!o?.bucket || !o.slides?.length) return null
  const sign = async (p: string) => (await supabaseAdmin.storage.from(o.bucket as string).createSignedUrl(p, 3600)).data?.signedUrl ?? null
  const media = (await Promise.all(o.slides.map(sign))).filter((u): u is string => !!u)
  return { media, cover: o.cover_path ? await sign(o.cover_path) : null }
}

/** Uploads are kept only as long as they are useful for new versions: older than this they are deleted
 *  from storage and their row removed (a job that still points at one can no longer be re-run). */
export const UPLOAD_RETENTION_DAYS = 30

export async function sweepCreatorUploads(limit = 200): Promise<number> {
  const cutoff = new Date(Date.now() - UPLOAD_RETENTION_DAYS * 86_400_000).toISOString()
  const { data, error } = await supabaseAdmin.from('creator_uploads').select('path').lt('created_at', cutoff).limit(limit)
  if (error || !data?.length) return 0
  const paths = data.map((r) => r.path as string)
  const { error: rmErr } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).remove(paths)
  if (rmErr) return 0
  await supabaseAdmin.from('creator_uploads').delete().in('path', paths)
  return paths.length
}
