// Content Creator — the job pipeline (server-only).
//
//   queued → analyzing (Fable 5.2 reads the upload, writes the prompt + caption)
//          → generating (Seedance 2.5 draft / photos, through the shared Qads Higgsfield path)
//          → checking (no stray writing? one automatic fixed re-render; then deliver.ts sets the
//            design's words, logo and graphics on it)
//          → completed | failed
//
// Every step is claimed with a conditional update, so the job route's after(), the Higgsfield webhook
// and the cron can all call advanceJob() without doing a step twice. Credits are reserved when the
// job is created (ledger ref = its qads_generations id) and the remainder is refunded whenever the
// job fails — the user pays only for a delivered result. What the job really cost us is logged in
// creator_jobs.cost.
import 'server-only'
import { randomUUID } from 'crypto'
import { readFile } from 'fs/promises'
import type Anthropic from '@anthropic-ai/sdk'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { anthropic, messageText } from '@/lib/claude'
import { getHiggsfieldCredentialsFromEnv, createHiggsfieldProvider } from '@/lib/qads/media/providers/higgsfield'
import { buildQadsWebhookUrl } from '@/lib/qads/webhook-token'
import { applyProviderResult, failItemAndRefund, ACTIVE_ITEM_STATUSES } from '@/lib/qads/items'
import { reserveGeneratorCredits, refundGeneratorCredits } from '@/lib/qads/credits'
import { HIGGSFIELD_MODELS } from '@/lib/qads/pricing'
import type { MediaGenerationInput } from '@/lib/qads/media/types'
import { KIT_BUCKET } from './asset-store'
import { finish } from './deliver'
import type { JobDesign } from './designs'
import { GIVE_UP_MS, UNAVAILABLE, UNSENT_MS, renderFailure } from './failure'
import { STALE_MS, claim, failJob, formatOf, itemsOf, kitOf, loadJob, patch, planOf, settingsOf, type InputFile, type ItemRow, type JobRow } from './job'
import { kitCharacter, kitPromptNote } from './kit'
import { CREATOR_FORMATS, CREATOR_INPUT_BUCKET, designPromptBlock, type JobSettings } from './model'
import { CREATOR_SYSTEM, CREATOR_SCHEMA, assemblePrompt, createUserText, iterateUserText, normalizeAnswer, sampleTimes, type PromptParts } from './prompt'
import { FABLE, creatorQuote } from './pricing'
import { cover, download, frames, probe, run, withTemp } from './media'

// Abort the Fable stream well before the route's 300 s so the job can be retried / refunded.
const FABLE_DEADLINE_MS = 235_000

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
  design: JobDesign | null
  language: string
  parent?: JobRow | null
  /** „Another one like this“: a new piece of its own that starts from this one's look (askFable). */
  like?: Pick<JobRow, 'id'> | null
  promptOverride?: string | null
}): Promise<CreateJobResult> {
  const quote = creatorQuote(p.step, p.settings, p.inputs.some((i) => i.kind === 'video'))
  // A design paid per use is paid once per piece; new versions of the piece are not a new use.
  const listing = p.design?.listing
  const fee = p.step === 'create' ? listing?.fee ?? 0 : 0
  const credits = quote.credits + fee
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
    total_credits_reserved: credits,
    status: 'queued',
  })
  if (genErr) return { ok: false, status: 500, error: 'Could not start.', code: 'db_error' }

  const reserve = await reserveGeneratorCredits({ userId: p.userId, amount: credits, generationId })
  if (!reserve.ok) {
    await supabaseAdmin.from('qads_generations').delete().eq('id', generationId)
    if (reserve.error === 'insufficient_credits') return { ok: false, status: 402, error: 'insufficient_credits', code: 'insufficient_credits', balance: reserve.balance, needed: credits }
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
    parent_id: parent?.id ?? p.like?.id ?? null,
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
    credits,
    cost: {},
    ...(listing ? { listing_id: listing.id, design_fee: fee } : {}),
  })
  if (error) {
    await refundGeneratorCredits({ userId: p.userId, generationId, reason: 'creator_failed' })
    await supabaseAdmin.from('qads_generations').update({ status: 'failed' }).eq('id', generationId)
    return { ok: false, status: 500, error: 'Could not start.', code: 'db_error' }
  }
  return { ok: true, jobId, credits }
}

// ─── Advancing a job ─────────────────────────────────────────────────────────────────────────────

/** Open for far too long, and no function is working on it right now. */
const overdue = (j: JobRow) => !['completed', 'failed'].includes(j.status) && Date.now() - Date.parse(j.created_at) > GIVE_UP_MS && !(j.claimed_at && Date.now() - Date.parse(j.claimed_at) < STALE_MS)

/** Moves a job forward as far as it can go right now. Safe to call from anywhere, any number of times. */
export async function advanceJob(id: string): Promise<void> {
  const job = await loadJob(id)
  if (!job) return
  if (overdue(job)) return callOff(job, UNAVAILABLE)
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
      const note = await finish(c)
      if (note && c.prompt && c.prompt_parts) await submitRender({ ...c, retries: c.retries + 1 }, c.prompt, c.prompt_parts, `\n${note}`)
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

/** Jobs nobody is watching (tab closed): picked up by the Creator cron. */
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

/** What the design's own layer asks of the picture. */
const noteOf = (job: JobRow) => { const { kit, assets } = kitOf(job); return kitPromptNote(kit, assets, { characterRef: !!sceneCharacter(job) }) }
/** The design's character when it plays in the scene itself (as a sticker it is laid over later). */
function sceneCharacter(job: JobRow): string | null {
  const { kit, assets } = kitOf(job)
  const id = kitCharacter(kit)
  return id ? assets[id]?.path ?? null : null
}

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
    prompt = assemblePrompt(parts, settings, noteOf(job))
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
  const before = job.step === 'create' && job.parent_id ? await loadJob(job.parent_id) : null
  const like = before?.user_id === job.user_id && before.prompt_parts ? { parts: before.prompt_parts, caption: before.caption ?? '' } : null
  const inputKind = job.inputs.map((i) => i.kind).join(' + ')
  const text = job.step === 'iterate' && job.prompt_parts
    ? iterateUserText({ parts: job.prompt_parts, caption: job.caption ?? '', instruction: job.instruction, settings, designBlock, language: job.language })
    : createUserText({ intent: job.intent, settings, designBlock, frameTimes: content.times, inputKind, language: job.language, character: !!sceneCharacter(job), like })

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
    return { kind: 'ok', answer: normalizeAnswer(parsed, settings, planOf(job)), usage }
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

/** Stores a picture made for the render model next to the uploads, where the cron clears it away. */
async function putReference(job: JobRow, data: Buffer): Promise<string | null> {
  const path = `${job.user_id}/creator/${randomUUID()}.jpg`
  const { error } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).upload(path, data, { contentType: 'image/jpeg' })
  if (error) return null
  await supabaseAdmin.from('creator_uploads').insert({ path, user_id: job.user_id, kind: 'image', mime: 'image/jpeg', bytes: data.length })
  const { data: signed } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).createSignedUrl(path, 6 * 3600)
  return signed?.signedUrl ?? null
}

/** A frame of the first video as a reference picture (photos made from a clip). */
async function frameAsReference(job: JobRow): Promise<string | null> {
  const v = job.inputs.find((i) => i.kind === 'video')
  if (!v) return null
  const data = await withTemp(async (dir, bin) => {
    const local = await download(CREATOR_INPUT_BUCKET, v.path, dir, 'ref.' + v.path.split('.').pop())
    const c = local && (await cover(bin, dir, local, Math.min(v.duration * 0.4, job.cover_time ?? v.duration * 0.4)))
    return c ? readFile(c) : null
  })
  return data ? putReference(job, data) : null
}

/** The design's character on plain white, as the last reference picture. */
async function characterReference(job: JobRow): Promise<string | null> {
  const path = sceneCharacter(job)
  if (!path) return null
  const data = await withTemp(async (dir, bin) => {
    const local = await download(KIT_BUCKET, path, dir, 'character.png')
    if (!local) return null
    const out = `${dir}/character.jpg`
    const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', local, '-filter_complex', '[0:v]format=rgba,pad=iw*1.2:ih*1.2:(ow-iw)/2:(oh-ih)/2:color=white@0[c];color=white:s=16x16[w];[w][c]scale2ref[bg][fg];[bg][fg]overlay=format=auto,format=yuvj444p', '-frames:v', '1', '-q:v', '2', out], 30_000)
    return r.failed ? null : readFile(out)
  })
  return data ? putReference(job, data) : null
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
  const fmt = formatOf(job)
  const character = job.step === 'final' ? null : await characterReference(job)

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
        referenceVideoUrls: refs.videos, referenceImageUrls: character ? [...refs.images, character] : refs.images, draft: true, creatorAspect: fmt.renderAspect, durationSeconds: settings.seconds,
      } })
    }
  } else {
    const refs = await signInputs(job)
    const ref = refs.images[0] ?? (await frameAsReference(job))
    const second = character ?? refs.images[1]
    if (!ref) return failJob(job, 'Could not read your upload. Your credits were returned.')
    for (let i = 0; i < settings.slides; i++) {
      plans.push({ idx: i, model: HIGGSFIELD_MODELS.image.slug, input: {
        kind: 'image', mode: 'ad',
        prompt: (settings.slides > 1
          ? (job.step === 'rerender' ? `${prompt}\nSlide ${i + 1} of ${settings.slides}.` : assemblePrompt(parts, settings, noteOf(job), i))
          : prompt) + extra,
        format: fmt.itemFormat, referenceImageUrl: ref, ...(second ? { modelImageUrl: second } : {}),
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
      // One missing picture or clip fails the whole piece, so nothing more is sent and the credits go
      // back at once. The provider's own words are kept with the render.
      await supabaseAdmin.from('qads_items').update({ error_message: message.slice(0, 500) }).eq('id', rows[i].id)
      return callOff(job, renderFailure(message))
    }
  }
}

/** Fails a piece whose renders may still be with the provider: those not started yet are cancelled
 *  there and none is waited for. */
async function callOff(job: JobRow, message: string): Promise<void> {
  await failJob(job, message)
  if (!job.generation_id) return
  const { data } = await supabaseAdmin.from('qads_items').update({ status: 'failed', completed_at: new Date().toISOString() })
    .eq('generation_id', job.generation_id).in('status', [...ACTIVE_ITEM_STATUSES]).select('higgsfield_cancel_url')
  const creds = getHiggsfieldCredentialsFromEnv()
  const urls = ((data ?? []) as { higgsfield_cancel_url: string | null }[]).flatMap((i) => i.higgsfield_cancel_url ?? [])
  if (creds) await Promise.all(urls.map((u) => createHiggsfieldProvider(creds).cancel(u)))
}

// ─── Step 2: provider status ─────────────────────────────────────────────────────────────────────

const lastPoll = new Map<string, number>()
/** Asks Higgsfield directly about renders that have been running a while (the webhook is the fast path). */
async function pollItems(items: ItemRow[]): Promise<void> {
  for (const it of items) {
    if (it.status === 'queued' && !it.higgsfield_status_url && Date.now() - Date.parse(it.created_at) > UNSENT_MS) await failItemAndRefund(it, { errorMessage: 'The render was never sent.', refundReason: 'creator_failed' })
  }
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
