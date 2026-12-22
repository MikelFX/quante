// Content Creator — media work with ffmpeg (server-only): read uploads, take frames for Fable and the
// text check, cut the cover. Reuses the Qads ffmpeg binary and probe.
import 'server-only'
import { execFile } from 'child_process'
import { randomUUID } from 'crypto'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { ffmpegBin } from '@/lib/qads/voice/run'
import { parseProbe, type Probe } from '@/lib/qads/edit/model'
import type { Pixels } from './key'

const TIMEOUT_MS = 90_000

export function run(bin: string, args: string[], timeout = TIMEOUT_MS): Promise<{ stderr: string; failed: boolean }> {
  return new Promise((done) => {
    execFile(bin, args, { timeout, maxBuffer: 8 << 20 }, (err, _o, stderr) => done({ stderr: String(stderr ?? ''), failed: !!err }))
  })
}

export async function withTemp<T>(fn: (dir: string, bin: string) => Promise<T>): Promise<T | null> {
  const bin = await ffmpegBin()
  if (!bin) return null
  const dir = await mkdtemp(join(tmpdir(), 'creator-'))
  try {
    return await fn(dir, bin)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

export async function download(bucket: string, path: string, dir: string, name: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.storage.from(bucket).download(path)
  if (error || !data) return null
  const file = join(dir, name)
  await writeFile(file, Buffer.from(await data.arrayBuffer()))
  return file
}

export async function probe(bin: string, file: string): Promise<Probe | null> {
  const { stderr } = await run(bin, ['-hide_banner', '-i', file], 20_000)
  return parseProbe(stderr)
}

/** JPEG frames (≤ maxSide px) as base64, at the given times (videos) or the picture itself. */
export async function frames(bin: string, dir: string, file: string, times: number[] | null, maxSide = 1024, tag = 'f'): Promise<string[]> {
  const shots = times ?? [-1]
  const out: string[] = []
  for (let i = 0; i < shots.length; i++) {
    const f = join(dir, `${tag}${i}.jpg`)
    const seek = shots[i] >= 0 ? ['-ss', String(shots[i])] : []
    const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...seek, '-i', file, '-frames:v', '1', '-vf', `scale=${maxSide}:${maxSide}:force_original_aspect_ratio=decrease`, '-q:v', '4', f], 30_000)
    if (!r.failed) {
      try { out.push((await readFile(f)).toString('base64')) } catch { /* frame past the end */ }
    }
  }
  return out
}

/** The cover: one full-quality frame at `time`, as JPEG. */
export async function cover(bin: string, dir: string, file: string, time: number): Promise<string | null> {
  const out = join(dir, 'cover.jpg')
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(Math.max(0, time)), '-i', file, '-frames:v', '1', '-q:v', '2', out], 30_000)
  return r.failed ? null : out
}

// ─── Pixels in and out of ffmpeg ─────────────────────────────────────────────────────────────────

/** A picture as plain RGBA, no bigger than `max` on its longer side. */
export async function pixels(bin: string, dir: string, file: string, max: number, extra: string[] = []): Promise<Pixels | null> {
  const p = await probe(bin, file)
  if (!p || !(p.width > 0) || p.width * p.height > 60_000_000) return null
  const k = Math.min(1, max / Math.max(p.width, p.height))
  const w = Math.max(1, Math.round(p.width * k))
  const h = Math.max(1, Math.round(p.height * k))
  const out = join(dir, `px-${randomUUID()}.raw`)
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...extra, '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=lanczos,format=rgba`, '-f', 'rawvideo', out], 40_000)
  if (r.failed) return null
  const data = new Uint8Array(await readFile(out))
  return data.length === w * h * 4 ? { data, w, h } : null
}

/** RGBA back into a file: PNG, or with `max` a light webp of that size. */
export async function writePng(bin: string, dir: string, p: Pixels, name: string, max?: number): Promise<Buffer | null> {
  const raw = join(dir, `${name}.raw`)
  const out = join(dir, `${name}.${max ? 'webp' : 'png'}`)
  await writeFile(raw, p.data)
  const k = max ? Math.min(1, max / Math.max(p.w, p.h)) : 1
  const vf = k < 1 ? ['-vf', `scale=${Math.max(1, Math.round(p.w * k))}:-1:flags=lanczos`] : []
  const enc = max ? ['-c:v', 'libwebp', '-quality', '86', '-pix_fmt', 'yuva420p'] : []
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${p.w}x${p.h}`, '-i', raw, ...vf, '-frames:v', '1', ...enc, out], 40_000)
  return r.failed ? null : readFile(out)
}
