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
//
// Captions + call to action (lib/qads/captions, 2026-12-06): when the row asks for them, the speech
// comes with per-character timings, and one more ffmpeg pass burns word-by-word captions and the
// end card into the mixed video → storage_path; the clean mix is kept as plain_path. A failed burn
// never fails the voice-over: it completes without captions.

import { execFile } from 'child_process'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { refundGeneratorCredits } from '@/lib/qads/credits'
import { buildCaptionAss, captionBurnArgs, estimateWords, toClipTimeline, wordsFromAlignment } from '@/lib/qads/captions/model'
import { parseProbe } from '@/lib/qads/edit/model'
import { markAiOutput } from '@/lib/qads/provenance/mark'
import { fitTempo, isMusicBed, mixArgs, musicFile, parseDuration, VOICE_LEAD_IN_S, type VoiceLanguage } from './model'
import { synthesize, synthesizeTimed, VoiceProviderError } from './provider'

const FFMPEG_TIMEOUT_MS = 60_000
// Re-encoding a 30 s 1080p clip with the captions (veryfast) takes ~20 s on one vCPU.
const BURN_TIMEOUT_MS = 75_000
/** The bundled Inter fonts (OFL) every Qads text overlay is drawn with — traced into each route. */
export const QADS_FONTS_DIR = join(process.cwd(), 'public', 'qads', 'fonts')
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

function ffmpeg(bin: string, args: string[], timeout = FFMPEG_TIMEOUT_MS): Promise<{ stderr: string; failed: boolean }> {
  return new Promise(done => {
    execFile(bin, args, { timeout, maxBuffer: 4 << 20 }, (err, _out, stderr) => {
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
  // supabase/migration-qads-captions.sql — absent until it has run (then: no captions).
  captions?: boolean | null
  cta?: string | null
  end_title?: string | null
  plain_path?: string | null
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
    // '*' so the caption columns are read when the migration has run and never break the claim when not.
    .select('*')
    .maybeSingle()
  if (!claimed) return 'skipped'
  const row = claimed as unknown as VoiceRow
  const wantCaptions = row.captions === true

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

    const say = { text: row.text, voiceId: row.voice_id, language: row.language }
    const [video, speech] = await Promise.all([
      supabaseAdmin.storage.from(item.storage_bucket as string).download(item.storage_path as string),
      speak(say, wantCaptions).then(
        r => ({ ok: true as const, ...r }),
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
      writeFile(voicePath, speech.audio),
    ])

    const [clipSeconds, speechSeconds] = await Promise.all([mediaSeconds(bin, videoPath), mediaSeconds(bin, voicePath)])
    if (!clipSeconds || !speechSeconds) return fail(row, 'mix', 'could not read media length')
    const tempo = fitTempo(speechSeconds, clipSeconds)
    if (tempo === null) return fail(row, 'too_long', `speech ${speechSeconds.toFixed(1)} s > clip ${clipSeconds.toFixed(1)} s`)

    const bed = isMusicBed(row.music) ? musicFile(row.music) : null
    const music = bed ? join(process.cwd(), bed) : null
    const mixed = await ffmpeg(bin, mixArgs({ video: videoPath, voice: voicePath, music, out: outPath, clipSeconds, tempo }))
    if (mixed.failed) return fail(row, 'mix', mixed.stderr.slice(-200) || 'ffmpeg failed')

    // Captions + end card over the mix; the clean mix stays as the "without captions" file.
    const captioned = wantCaptions
      ? await burnCaptions(bin, dir, outPath, {
          alignment: speech.alignment, text: row.text, speechSeconds, tempo, clipSeconds,
          cta: row.cta ?? null, title: row.end_title ?? null,
        })
      : null

    const base = `${row.user_id}/${row.generation_id}/${row.item_id}-voice-${row.id}`
    const path = `${base}.mp4`
    const bucket = item.storage_bucket as string
    // AI video + a synthetic voice + our music: both files are marked as composites with AI media
    // (AI Act Art. 50(2)).
    const { error: upErr } = await supabaseAdmin.storage
      .from(bucket)
      .upload(path, await markAiOutput(await readFile(captioned ?? outPath), 'video/mp4', 'composite'), { contentType: 'video/mp4', upsert: true })
    if (upErr) return fail(row, 'storage', upErr.message)
    let plainPath: string | null = null
    if (captioned) {
      const { error: plainErr } = await supabaseAdmin.storage
        .from(bucket)
        .upload(`${base}-plain.mp4`, await markAiOutput(await readFile(outPath), 'video/mp4', 'composite'), { contentType: 'video/mp4', upsert: true })
      if (!plainErr) plainPath = `${base}-plain.mp4`
    }

    const { data: done } = await supabaseAdmin
      .from('qads_voiceovers')
      .update({
        status: 'completed',
        storage_bucket: item.storage_bucket,
        storage_path: path,
        ...('plain_path' in row ? { plain_path: plainPath } : {}),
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

/** The narrator's speech; with captions also its per-character timing (plain speech if that fails). */
async function speak(
  say: { text: string; voiceId: string; language: VoiceLanguage },
  timed: boolean,
): Promise<{ audio: Buffer; alignment: unknown | null }> {
  if (timed) {
    try {
      return await synthesizeTimed(say)
    } catch (err) {
      console.error('[qads/voice] timed speech failed, using plain speech:', err instanceof Error ? err.message : err)
    }
  }
  return { audio: await synthesize(say), alignment: null }
}

/**
 * Burns captions (word timings from the provider, else an even estimate) and the call-to-action
 * end card into the mixed video. Returns the new file, or null when there is nothing to draw or
 * the burn failed — the voice-over then completes without captions.
 */
async function burnCaptions(bin: string, dir: string, mixedPath: string, p: {
  alignment: unknown | null
  text: string
  speechSeconds: number
  tempo: number
  clipSeconds: number
  cta: string | null
  title: string | null
}): Promise<string | null> {
  try {
    const probe = parseProbe((await ffmpeg(bin, ['-hide_banner', '-i', mixedPath])).stderr)
    if (!probe) return null
    const spoken = wordsFromAlignment(p.alignment) ?? estimateWords(p.text, p.speechSeconds)
    const words = toClipTimeline(spoken, { leadIn: VOICE_LEAD_IN_S, tempo: p.tempo, clipSeconds: p.clipSeconds })
    const ass = buildCaptionAss({
      width: probe.width,
      height: probe.height,
      duration: p.clipSeconds,
      words,
      endCard: p.cta ? { cta: p.cta, title: p.title } : null,
    })
    if (!ass) return null
    const assPath = join(dir, 'captions.ass')
    const out = join(dir, 'captioned.mp4')
    await writeFile(assPath, ass)
    const burned = await ffmpeg(bin, captionBurnArgs({ input: mixedPath, output: out, ass: assPath, fontsDir: QADS_FONTS_DIR }), BURN_TIMEOUT_MS)
    if (burned.failed) {
      console.error('[qads/voice] captions failed:', burned.stderr.slice(-200) || 'ffmpeg failed')
      return null
    }
    return out
  } catch (err) {
    console.error('[qads/voice] captions failed:', err instanceof Error ? err.message : err)
    return null
  }
}
