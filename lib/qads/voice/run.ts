// Runs one Qads voice-over end to end. Server-only.
//
//   qads_voiceovers row 'pending'  ──claim (atomic)──►  'working'
//     → the finished silent video from qads-outputs
//     → speech from the provider (lib/qads/voice/provider.ts)
//     → fit to the clip (sped up ≤ 12 %, else refused) → ffmpeg mix with a ducked music bed
//     → qads-outputs/<user>/<generation>/<item>-voice-<id>.mp4  → 'completed'
//
// Any failure after the claim → 'failed' + the row's credits refunded against the generation's
// reservation (the ledger caps refunds at what was reserved; only the call that flips the row
// refunds). The original silent video is never touched.

import { execFile } from 'child_process'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { refundGeneratorCredits } from '@/lib/qads/credits'
import { fitTempo, isMusicBed, mixArgs, musicFile, parseDuration, type VoiceLanguage } from './model'
import { synthesize, VoiceProviderError } from './provider'

const FFMPEG_TIMEOUT_MS = 60_000
// A voice-over left in 'working' longer than this died with its function; GET /generations/[id]
// fails + refunds it so the user can try again.
export const VOICE_STALE_MS = 4 * 60 * 1000

export async function ffmpegBin(): Promise<string | null> {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
  try {
    const mod = (await import('ffmpeg-static')) as unknown as { default?: string | null }
    return mod.default ?? null
  } catch {
    return null
  }
}

function ffmpeg(bin: string, args: string[]): Promise<{ stderr: string; failed: boolean }> {
  return new Promise(done => {
    execFile(bin, args, { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: 4 << 20 }, (err, _out, stderr) => {
      done({ stderr: String(stderr ?? ''), failed: !!err })
    })
  })
}

/** Media length in seconds via `ffmpeg -i` (exits non-zero by design; we only read the banner). */
async function mediaSeconds(bin: string, file: string): Promise<number | null> {
  const { stderr } = await ffmpeg(bin, ['-hide_banner', '-i', file])
  return parseDuration(stderr)
}

export type VoiceRunOutcome = 'completed' | 'failed' | 'skipped'

interface VoiceRow {
  id: string
  user_id: string
  generation_id: string
  item_id: string
  language: VoiceLanguage
  text: string
  voice_id: string
  music: string
  credits_charged: number
}

/** User-facing reason (English; the UI translates by code). */
export type VoiceFailCode = 'too_long' | 'provider' | 'video_missing' | 'mix' | 'storage'

async function fail(row: VoiceRow, code: VoiceFailCode, detail: string): Promise<VoiceRunOutcome> {
  const { data: won } = await supabaseAdmin
    .from('qads_voiceovers')
    .update({ status: 'failed', error_code: code, error_message: detail.slice(0, 300), completed_at: new Date().toISOString() })
    .eq('id', row.id)
    .in('status', ['pending', 'working'])
    .select('id')
    .maybeSingle()
  if (won && row.credits_charged > 0) {
    await refundGeneratorCredits({ userId: row.user_id, generationId: row.generation_id, amount: row.credits_charged, reason: 'qads_voice_failed' })
  }
  return 'failed'
}

/** Fails + refunds a row (used for stale 'working' rows and for rows whose video never finished). */
export async function failVoiceover(row: VoiceRow, code: VoiceFailCode, detail: string) {
  return fail(row, code, detail)
}

export async function runVoiceover(voiceoverId: string): Promise<VoiceRunOutcome> {
  const { data: claimed } = await supabaseAdmin
    .from('qads_voiceovers')
    .update({ status: 'working', started_at: new Date().toISOString() })
    .eq('id', voiceoverId)
    .eq('status', 'pending')
    .select('id, user_id, generation_id, item_id, language, text, voice_id, music, credits_charged')
    .maybeSingle()
  if (!claimed) return 'skipped'
  const row = claimed as unknown as VoiceRow

  const { data: item } = await supabaseAdmin
    .from('qads_items')
    .select('kind, status, storage_bucket, storage_path')
    .eq('id', row.item_id)
    .eq('user_id', row.user_id)
    .maybeSingle()
  if (!item || item.kind !== 'video' || item.status !== 'completed' || !item.storage_bucket || !item.storage_path) {
    return fail(row, 'video_missing', 'the video is not ready')
  }

  const bin = await ffmpegBin()
  if (!bin) return fail(row, 'mix', 'no ffmpeg binary')

  const dir = await mkdtemp(join(tmpdir(), 'qads-voice-'))
  try {
    const videoPath = join(dir, 'in.mp4')
    const voicePath = join(dir, 'voice.mp3')
    const outPath = join(dir, 'out.mp4')

    const [video, speech] = await Promise.all([
      supabaseAdmin.storage.from(item.storage_bucket as string).download(item.storage_path as string),
      synthesize({ text: row.text, voiceId: row.voice_id, language: row.language }).then(
        b => ({ ok: true as const, b }),
        (e: unknown) => ({ ok: false as const, e }),
      ),
    ])
    if (!speech.ok) {
      const msg = speech.e instanceof VoiceProviderError ? speech.e.message : 'voice provider error'
      return fail(row, 'provider', msg)
    }
    if (video.error || !video.data) return fail(row, 'video_missing', video.error?.message ?? 'download failed')
    await Promise.all([
      writeFile(videoPath, Buffer.from(await video.data.arrayBuffer())),
      writeFile(voicePath, speech.b),
    ])

    const [clipSeconds, speechSeconds] = await Promise.all([mediaSeconds(bin, videoPath), mediaSeconds(bin, voicePath)])
    if (!clipSeconds || !speechSeconds) return fail(row, 'mix', 'could not read media length')
    const tempo = fitTempo(speechSeconds, clipSeconds)
    if (tempo === null) return fail(row, 'too_long', `speech ${speechSeconds.toFixed(1)} s > clip ${clipSeconds.toFixed(1)} s`)

    const bed = isMusicBed(row.music) ? musicFile(row.music) : null
    const music = bed ? join(process.cwd(), bed) : null
    const mixed = await ffmpeg(bin, mixArgs({ video: videoPath, voice: voicePath, music, out: outPath, clipSeconds, tempo }))
    if (mixed.failed) return fail(row, 'mix', mixed.stderr.slice(-200) || 'ffmpeg failed')

    const path = `${row.user_id}/${row.generation_id}/${row.item_id}-voice-${row.id}.mp4`
    const { error: upErr } = await supabaseAdmin.storage
      .from(item.storage_bucket as string)
      .upload(path, await readFile(outPath), { contentType: 'video/mp4', upsert: true })
    if (upErr) return fail(row, 'storage', upErr.message)

    const { data: done } = await supabaseAdmin
      .from('qads_voiceovers')
      .update({
        status: 'completed',
        storage_bucket: item.storage_bucket,
        storage_path: path,
        speech_seconds: Math.round(speechSeconds * 100) / 100,
        tempo,
        error_code: null,
        error_message: null,
        completed_at: new Date().toISOString(),
      })
      .eq('id', row.id)
      .eq('status', 'working')
      .select('id')
      .maybeSingle()
    return done ? 'completed' : 'skipped'
  } catch (err) {
    return fail(row, 'mix', err instanceof Error ? err.message : 'unexpected error')
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
