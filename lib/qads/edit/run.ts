// Qads Editor — server side: read the media being edited, show it to Claude for a plan, and run our
// own steps with ffmpeg + libass. Pure rules live in ./model.ts; the AI photo edit goes through the
// normal Higgsfield path (submit → webhook / sweep → applyProviderResult) from the route.
import 'server-only'
import { execFile } from 'child_process'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { anthropic, MODELS, messageText } from '@/lib/claude'
import { ffmpegBin, QADS_FONTS_DIR } from '@/lib/qads/voice/run'
import { markAiOutput } from '@/lib/qads/provenance/mark'
import {
  EDIT_SCHEMA, EDIT_SYSTEM, buildAss, buildEditArgs, cropFor, editUserText, frameTimes, normalizeEditPlan, parseProbe,
  planDuration, type EditContext, type EditPlan, type Probe,
} from './model'

const FFMPEG_TIMEOUT_MS = 50_000
const PLAN_TIMEOUT_MS = 45_000
export const FONTS_DIR = QADS_FONTS_DIR

function ffmpeg(bin: string, args: string[]): Promise<{ stderr: string; failed: boolean }> {
  return new Promise((done) => {
    execFile(bin, args, { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: 8 << 20 }, (err, _out, stderr) => {
      done({ stderr: String(stderr ?? ''), failed: !!err })
    })
  })
}

export async function probeFile(bin: string, file: string): Promise<Probe | null> {
  const { stderr } = await ffmpeg(bin, ['-hide_banner', '-i', file])
  return parseProbe(stderr)
}

export interface EditSource { bucket: string; path: string; kind: 'image' | 'video' }

const extOf = (path: string, kind: 'image' | 'video') => {
  const m = /\.([a-z0-9]{2,4})$/i.exec(path)
  return m ? m[1].toLowerCase() : kind === 'video' ? 'mp4' : 'png'
}

/** Downloads the media into a fresh temp dir. The caller removes the dir. */
export async function downloadSource(src: EditSource): Promise<{ dir: string; file: string } | null> {
  const { data, error } = await supabaseAdmin.storage.from(src.bucket).download(src.path)
  if (error || !data) return null
  const dir = await mkdtemp(join(tmpdir(), 'qads-edit-'))
  const file = join(dir, `in.${extOf(src.path, src.kind)}`)
  await writeFile(file, Buffer.from(await data.arrayBuffer()))
  return { dir, file }
}

/** What Claude sees: the photo, or a few frames of the video — JPEG, at most 1024 px. */
async function framesFor(bin: string, dir: string, file: string, kind: 'image' | 'video', times: number[]): Promise<string[]> {
  const shots = kind === 'video' ? times : [0]
  const out: string[] = []
  for (let i = 0; i < shots.length; i++) {
    const frame = join(dir, `f${i}.jpg`)
    const seek = kind === 'video' ? ['-ss', String(shots[i])] : []
    const r = await ffmpeg(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...seek, '-i', file, '-frames:v', '1', '-vf', 'scale=1024:1024:force_original_aspect_ratio=decrease', '-q:v', '4', frame])
    if (!r.failed) out.push((await readFile(frame)).toString('base64'))
  }
  return out
}

export type PlanResult = { ok: true; plan: EditPlan } | { ok: false; error: string }

export async function planEdit(input: {
  source: EditSource
  ctx: Omit<EditContext, 'durationSeconds'>
  instruction: string
  point?: { x: number; y: number } | null
  time?: number | null
}): Promise<PlanResult & { durationSeconds?: number }> {
  const bin = await ffmpegBin()
  if (!bin) return { ok: false, error: 'The editor is not available right now.' }
  const got = await downloadSource(input.source)
  if (!got) return { ok: false, error: 'Could not open this ad.' }
  try {
    const probe = await probeFile(bin, got.file)
    if (!probe) return { ok: false, error: 'Could not read this ad.' }
    const ctx: EditContext = { ...input.ctx, durationSeconds: input.ctx.kind === 'video' ? probe.duration : 0 }
    const times = input.ctx.kind === 'video' ? frameTimes(probe.duration, input.time) : []
    const frames = await framesFor(bin, got.dir, got.file, input.ctx.kind, times)
    if (!frames.length) return { ok: false, error: 'Could not read this ad.' }

    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), PLAN_TIMEOUT_MS)
    try {
      const msg = await anthropic.messages.create(
        {
          model: MODELS.intake,
          max_tokens: 3000,
          system: EDIT_SYSTEM,
          messages: [{
            role: 'user',
            content: [
              ...frames.map((data) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } })),
              { type: 'text' as const, text: editUserText({ instruction: input.instruction, ctx, point: input.point, time: input.time, frameTimes: times }) },
            ],
          }],
          output_config: { format: { type: 'json_schema', schema: EDIT_SCHEMA as unknown as Record<string, unknown> } },
        },
        { signal: ctrl.signal, maxRetries: 0 },
      )
      if ((msg.stop_reason as string) === 'refusal') return { ok: false, error: 'This change cannot be made here.' }
      let parsed: unknown
      try {
        parsed = JSON.parse(messageText(msg).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim())
      } catch {
        return { ok: false, error: 'The plan came back unreadable. Try again.' }
      }
      const plan = normalizeEditPlan(parsed, ctx)
      if (!plan.steps.length) return { ok: false, error: plan.summary || 'Nothing to change was found in the wish. Try saying it differently.' }
      return { ok: true, plan, durationSeconds: ctx.durationSeconds }
    } catch (err) {
      if (ctrl.signal.aborted) return { ok: false, error: 'Planning took too long. Try again.' }
      console.error('[qads/edit] plan call failed:', err instanceof Error ? err.message : err)
      return { ok: false, error: 'Planning failed. Try again in a moment.' }
    } finally {
      clearTimeout(timer)
    }
  } finally {
    await rm(got.dir, { recursive: true, force: true }).catch(() => {})
  }
}

/** Fetches the store logo (the owner's own brand-kit URL, already validated by the kit). */
async function fetchLogo(url: string, dir: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 5 << 20) return null
    const file = join(dir, 'logo.img')
    await writeFile(file, buf)
    return file
  } catch {
    return null
  }
}

export type OwnEditResult =
  | { ok: true; bucket: string; path: string; mimeType: string }
  | { ok: false; error: string }

/** Runs our own steps and stores the result as the new item's file. */
export async function runOwnEdit(input: {
  source: EditSource
  plan: EditPlan
  ctx: EditContext
  logoUrl: string | null
  out: { userId: string; generationId: string; itemId: string }
}): Promise<OwnEditResult> {
  const bin = await ffmpegBin()
  if (!bin) return { ok: false, error: 'no ffmpeg binary' }
  const got = await downloadSource(input.source)
  if (!got) return { ok: false, error: 'source download failed' }
  try {
    const video = input.source.kind === 'video'
    const probe = await probeFile(bin, got.file)
    if (!probe) return { ok: false, error: 'could not read the media' }
    const reframe = input.plan.steps.find((s) => s.op === 'reframe')
    const dims = reframe && reframe.op === 'reframe'
      ? cropFor(probe.width, probe.height, reframe.format, reframe.focusX, reframe.focusY)
      : { w: probe.width, h: probe.height }
    const ass = buildAss(input.plan, { width: dims.w, height: dims.h, duration: probe.duration, video })
    const assFile = ass ? join(got.dir, 'edit.ass') : undefined
    if (ass && assFile) await writeFile(assFile, ass)
    const wantsLogo = input.plan.steps.some((s) => s.op === 'logo')
    const logo = wantsLogo && input.logoUrl ? await fetchLogo(input.logoUrl, got.dir) : null
    if (wantsLogo && !logo) return { ok: false, error: 'logo unavailable' }
    const ext = video ? 'mp4' : 'jpg'
    const outFile = join(got.dir, `out.${ext}`)
    const args = buildEditArgs(input.plan, probe, { input: got.file, output: outFile, ass: assFile, logo: logo ?? undefined, fontsDir: FONTS_DIR }, video)
    const r = await ffmpeg(bin, args)
    if (r.failed) return { ok: false, error: r.stderr.slice(-300) || 'ffmpeg failed' }
    if (video) {
      const outProbe = await probeFile(bin, outFile)
      const expected = planDuration(input.plan, probe.duration)
      if (!outProbe || Math.abs(outProbe.duration - expected) > 1) return { ok: false, error: 'the edited video came out wrong' }
    }
    const mimeType = video ? 'video/mp4' : 'image/jpeg'
    const path = `${input.out.userId}/${input.out.generationId}/${input.out.itemId}-edit.${ext}`
    // AI media + our own text / logo / cuts: marked as a composite with AI media (AI Act Art. 50(2)).
    const marked = await markAiOutput(await readFile(outFile), mimeType, 'composite')
    const { error } = await supabaseAdmin.storage.from(input.source.bucket).upload(path, marked, { contentType: mimeType, upsert: true })
    if (error) return { ok: false, error: error.message }
    return { ok: true, bucket: input.source.bucket, path, mimeType }
  } finally {
    await rm(got.dir, { recursive: true, force: true }).catch(() => {})
  }
}
