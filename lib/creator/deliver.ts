// Content Creator — from a finished render to a finished piece (server-only): check the clean picture
// for stray writing, set the design's words, logo and graphics on it, cut the cover, mark it as made
// with AI and store it. Changing the words later runs the same steps on the same render, for free.
import 'server-only'
import { readFile } from 'fs/promises'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { anthropic, MODELS, messageText } from '@/lib/claude'
import { markAiOutput } from '@/lib/qads/provenance/mark'
import { checkShape, strayText, OCR_SCHEMA, OCR_SYSTEM, type CheckIssue, type ObservedFrame } from './check'
import { composite } from './composite'
import { OUTPUT_BUCKET, STALE_MS, failJob, formatOf, hasVideo, itemsOf, kitOf, lastRound, loadJob, patch, planOf, settingsOf, type ItemRow, type JobOutput, type JobRow } from './job'
import { renderFailure } from './failure'
import { outputsKept } from './keep'
import { shownTexts } from './kit-layout'
import { planTexts, type OverlayText } from './kit-text'
import { bookUse } from './library'
import { cover, download, frames, probe, withTemp } from './media'
import { CHECK_USD, actualUsd, renderUsd } from './pricing'
import { cropTo } from './model'
import { fixNote, sampleTimes } from './prompt'

const OCR_TIMEOUT_MS = 60_000
const MAX_RETRIES = 1
/** Drafts are 480p; at this width our own words are crisp and the file stays light. */
const DRAFT_WIDTH = 720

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
    const parsed = JSON.parse(messageText(msg)) as { frames?: { index: number; over: string[] }[] }
    const observed = images.map((_, i) => ({
      time: times[i] ?? i,
      lines: (parsed.frames?.find((f) => f.index === i)?.over ?? []).filter((l) => typeof l === 'string').slice(0, 30),
    }))
    const usd = ((msg.usage?.input_tokens ?? 0) * 3 + (msg.usage?.output_tokens ?? 0) * 15) / 1_000_000
    return { observed, usd }
  } catch (err) {
    console.warn('[creator] OCR failed:', err instanceof Error ? err.message : err)
    return null
  }
}

/** The moment a cover is cut from: the one Fable chose, moved to where a headline is fully there. */
export function coverMoment(wanted: number | null, texts: OverlayText[], seconds: number): number {
  const t = Math.min(Math.max(0, wanted ?? seconds * 0.3), Math.max(0, seconds - 0.2))
  const heads = texts.filter((x) => x.role === 'headline').map((x) => ({ from: x.start + 0.6, to: Math.max(x.start + 0.6, x.end - 0.35) }))
  if (!heads.length || heads.some((h) => t >= h.from && t <= h.to)) return t
  const near = heads.map((h) => (t < h.from ? h.from : h.to)).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0]
  return Math.min(near, Math.max(0, seconds - 0.2))
}

interface Composed { files: { data: Buffer; mime: string }[]; cover: Buffer | null; issues: CheckIssue[] }

/** Frames of the clean renders for the check. */
async function cleanFrames(renders: ItemRow[], video: boolean): Promise<{ shots: string[]; times: number[] } | null> {
  return withTemp(async (dir, bin) => {
    const shots: string[] = []
    const times: number[] = []
    for (const it of renders) {
      const local = await download(it.storage_bucket as string, it.storage_path as string, dir, `c${it.variant_idx}`)
      if (!local) return null
      const p = video ? await probe(bin, local) : null
      const t = video ? sampleTimes(p?.duration ?? 0, 6) : null
      const got = await frames(bin, dir, local, t, 1024, `o${it.variant_idx}-`)
      shots.push(...got)
      times.push(...(t ? t.slice(0, got.length) : [it.variant_idx]))
    }
    return { shots, times }
  })
}

/** The clean renders with the design on them, in the format's exact shape. */
async function compose(job: JobRow, renders: ItemRow[], texts: OverlayText[]): Promise<Composed | null> {
  const s = settingsOf(job)
  const fmt = formatOf(job)
  const video = s.kind === 'video'
  const { kit, assets } = kitOf(job)
  return withTemp(async (dir, bin): Promise<Composed | null> => {
    const out: Composed = { files: [], cover: null, issues: [] }
    for (const it of renders) {
      const local = await download(it.storage_bucket as string, it.storage_path as string, dir, `r${it.variant_idx}`)
      const p = local ? await probe(bin, local) : null
      if (!local || !p) return null
      const slide = it.variant_idx + 1
      const seconds = video ? p.duration || s.seconds : 0
      const made = await composite({
        bin, dir, file: local, video, kit, assets, fmt, texts, seconds, slide, name: `out${it.variant_idx}`,
        width: video && job.step !== 'final' ? DRAFT_WIDTH : fmt.width, crop: fmt.crop ? cropTo(p.width, p.height, fmt) : null,
      })
      const after = made ? await probe(bin, made.file) : null
      if (!made || !after) return null
      const mine = video ? texts : texts.filter((t) => t.slide === slide)
      const shown = new Set(shownTexts(made.layers, { texts: mine }))
      for (const t of mine) if (!shown.has(t.text)) out.issues.push({ code: 'missing', detail: t.text })
      out.issues.push(...checkShape(after, { width: fmt.width, height: fmt.height, seconds: video ? s.seconds : 0 }))
      out.files.push({ data: await readFile(made.file), mime: video ? 'video/mp4' : 'image/jpeg' })
      if (video) {
        const c = await cover(bin, dir, made.file, coverMoment(job.cover_time, texts, after.duration))
        if (c) out.cover = await readFile(c)
      }
    }
    return out
  })
}

/** AI-marked copies under qads-outputs/<user>/creator/<job>/. New names every time, so a link to the
 *  version before never shows the new one half-way. */
async function store(job: JobRow, c: Composed): Promise<JobOutput | null> {
  const base = `${job.user_id}/creator/${job.id}/${Date.now().toString(36)}`
  const put = async (name: string, data: Buffer, mime: string) => {
    const marked = await markAiOutput(data, mime, 'generated')
    const { error } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).upload(`${base}-${name}`, marked, { contentType: mime, upsert: true })
    return error ? null : `${base}-${name}`
  }
  const video = job.kind === 'video'
  const slides: string[] = []
  for (let i = 0; i < c.files.length; i++) {
    const path = await put(video ? 'video.mp4' : `slide-${i + 1}.jpg`, c.files[i].data, c.files[i].mime)
    if (!path) return null
    slides.push(path)
  }
  return {
    slides, cover_path: c.cover ? await put('cover.jpg', c.cover, 'image/jpeg') : null,
    mime: video ? 'video/mp4' : 'image/jpeg', quality: video && job.step !== 'final' ? 'draft' : 'final',
  }
}

const filesOf = (o: JobOutput | null) => [...(o?.slides ?? []), ...(o?.cover_path ? [o.cover_path] : [])]

/** Delivers a claimed job whose renders are in. Returns a note when it has to be rendered once more. */
export async function finish(job: JobRow): Promise<string | null> {
  const s = settingsOf(job)
  const round = lastRound(await itemsOf(job.generation_id), s)
  const renders = round.filter((i) => i.status === 'completed' && i.storage_bucket && i.storage_path)
  if (!renders.length || renders.length < round.length) {
    const nsfw = round.some((i) => i.status === 'nsfw')
    await failJob(job, nsfw ? 'The video model refused this content. Your credits were returned.' : renderFailure(round.find((i) => i.status !== 'completed')?.error_message), nsfw ? 'creator_nsfw' : 'creator_failed')
    return null
  }

  // The final is the draft that already passed, only sharper.
  const cost: Record<string, number> = { ...job.cost }
  if (job.step !== 'final') {
    const look = await cleanFrames(renders, s.kind === 'video')
    const read = look && (await readText(look.shots, look.times))
    const runs = Number((job.check as { ocrRuns?: number } | null)?.ocrRuns ?? 0) + 1
    if (!read) {
      if (runs >= 3) { await failJob(job, 'The check of the result could not run. Your credits were returned.'); return null }
      await patch(job.id, { status: 'checking', claimed_at: null, check: { ...(job.check ?? {}), ocrRuns: runs } })
      return null
    }
    cost.check_usd = Number(((cost.check_usd ?? 0) + (read.usd || CHECK_USD)).toFixed(4))
    const stray = strayText(read.observed)
    if (stray.length) {
      const again = job.retries < MAX_RETRIES
      await patch(job.id, { check: { issues: stray, retried: again }, cost, ...(again ? { retries: job.retries + 1, claimed_at: null } : {}) })
      if (again) return fixNote(stray.map((i) => i.detail))
      await failJob(job, `The picture came back with writing in it (${stray.slice(0, 2).map((i) => i.detail).join('; ')}). Your credits were returned. Try again or change the scene.`, 'creator_check_failed')
      return null
    }
  }

  const made = await compose(job, renders, job.prompt_parts?.text ?? [])
  const output = made && (await store(job, made))
  if (!made || !output) { await failJob(job, 'The result could not be put together. Your credits were returned.'); return null }

  const rUsd = renderUsd(s, hasVideo(job), job.step === 'final' ? 'final' : 'draft') * (1 + job.retries)
  const { data: won } = await supabaseAdmin.from('creator_jobs').update({
    status: 'completed', claimed_at: null, completed_at: new Date().toISOString(), output, check: { issues: made.issues, passed: true },
    cost: { ...cost, render_usd: Number(rUsd.toFixed(4)), usd: actualUsd({ fableIn: cost.fable_in, fableOut: cost.fable_out, renderUsd: rUsd, checkUsd: cost.check_usd }) },
  }).eq('id', job.id).eq('status', 'checking').select('id').maybeSingle()
  if (!won) return null
  await supabaseAdmin.from('qads_generations').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', job.generation_id)
  await bookUse(job)
  if (job.design_id && !job.listing_id && job.step === 'create') {
    const { data: d } = await supabaseAdmin.from('creator_designs').select('uses').eq('id', job.design_id).maybeSingle()
    if (d) await supabaseAdmin.from('creator_designs').update({ uses: ((d.uses as number) ?? 0) + 1 }).eq('id', job.design_id)
  }
  return null
}

export type RetextResult = 'ok' | 'gone' | 'busy' | 'failed'

/** New words on a finished piece: the same render, set again. Nothing is charged; if it fails, the
 *  piece stays as it was. */
export async function retext(job: JobRow, raw: unknown): Promise<RetextResult> {
  if (job.status !== 'completed' || !job.prompt_parts || !outputsKept(job)) return 'gone'
  const s = settingsOf(job)
  const renders = lastRound(await itemsOf(job.generation_id), s).filter((i) => i.storage_bucket && i.storage_path)
  if (!renders.length) return 'gone'
  const texts = planTexts(raw, planOf(job))
  const cutoff = new Date(Date.now() - STALE_MS).toISOString()
  const { data: won } = await supabaseAdmin.from('creator_jobs').update({ claimed_at: new Date().toISOString() }).eq('id', job.id).eq('status', 'completed').or(`claimed_at.is.null,claimed_at.lt.${cutoff}`).select('id').maybeSingle()
  if (!won) return 'busy'
  const made = await compose(job, renders, texts).catch((err) => { console.error('[creator] new words failed:', err instanceof Error ? err.message : err); return null })
  const output = made && (await store(job, made))
  if (!output) { await patch(job.id, { claimed_at: null }); return 'failed' }
  const before = filesOf((await loadJob(job.id))?.output ?? null)
  await patch(job.id, { output, prompt_parts: { ...job.prompt_parts, text: texts }, claimed_at: null })
  if (before.length) await supabaseAdmin.storage.from(OUTPUT_BUCKET).remove(before)
  return 'ok'
}
