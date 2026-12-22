// Content Creator — media work with ffmpeg (server-only): read uploads, take frames for Fable and the
// text check, crop a 3:4 render to 4:5, cut the cover. Reuses the Qads ffmpeg binary and probe.
import 'server-only'
import { execFile } from 'child_process'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { ffmpegBin } from '@/lib/qads/voice/run'
import { parseProbe, type Probe } from '@/lib/qads/edit/model'
import { cropTo, type CreatorFormat } from './model'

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

/**
 * Crops a render to the format (4:5 out of 3:4; 9:16 stays) and scales it to `targetWidth` when
 * given. Video: x264 veryfast, audio copied. Image: high-quality JPEG.
 */
export async function shape(bin: string, dir: string, file: string, p: Probe, fmt: CreatorFormat, video: boolean, targetWidth?: number): Promise<string | null> {
  const c = fmt.crop ? cropTo(p.width, p.height, fmt) : { w: p.width - (p.width % 2), h: p.height - (p.height % 2), x: 0, y: 0 }
  const scale = targetWidth ? `,scale=${targetWidth}:-2:flags=lanczos` : ''
  const vf = `crop=${c.w}:${c.h}:${c.x}:${c.y}${scale}`
  const out = join(dir, video ? 'shaped.mp4' : 'shaped.jpg')
  const args = video
    ? ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'copy', out]
    : ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-vf', vf, '-q:v', '2', out]
  const r = await run(bin, args)
  return r.failed ? null : out
}

/** The cover: one full-quality frame at `time`, as JPEG. */
export async function cover(bin: string, dir: string, file: string, time: number): Promise<string | null> {
  const out = join(dir, 'cover.jpg')
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(Math.max(0, time)), '-i', file, '-frames:v', '1', '-q:v', '2', out], 30_000)
  return r.failed ? null : out
}
