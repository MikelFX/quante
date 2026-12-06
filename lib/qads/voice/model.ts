// Qads voice-over — pure rules (no I/O, safe on server and client, tested in
// __tests__/qads-voice.test.mjs).
//
// A finished Qads video gets a narrator: the text (written by Claude with the ad, editable by the
// user) is spoken by a text-to-speech voice, laid over the clip together with one of our own music
// beds that ducks under the voice, and saved as a new MP4 next to the silent original.
//
// White-label rule (owner + the voice provider's OEM terms): nothing the user sees names the
// voice provider. Voices are shown by their first name and our own descriptors only.

export const VOICE_LANGUAGES = ['cs', 'en', 'sk', 'de'] as const
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]

// ─── Price ──────────────────────────────────────────────────────────────
// Speech costs $0.08 per 1,000 characters (elevenlabs.io/pricing/api, checked 2026-12-04, model
// eleven_v4). A 30 s ad is ~450 characters ≈ $0.04; MAX_VOICE_CHARS (900) ≈ $0.07. One flat
// price per voice-over, re-voicing included, so the user never does character maths.
export const VOICE_USD_PER_1000_CHARS = 0.08
export const QADS_VOICE_CREDITS = 2
export const MAX_VOICE_CHARS = 900
export const MIN_VOICE_CHARS = 2
// Per user per hour, all voice-overs together (each one is a paid provider call + an ffmpeg run).
export const VOICE_PER_HOUR = 30

export function voiceUsd(chars: number): number {
  return (Math.max(0, chars) / 1000) * VOICE_USD_PER_1000_CHARS
}

// ─── Fitting the text to the clip ───────────────────────────────────────
// Calm ad narration, measured on the voices we use: ~2.4 words/s in Czech/Slovak/German,
// ~2.7 in English. The budget leaves the first 0.4 s and the last ~0.8 s quiet.
const WORDS_PER_SECOND: Record<VoiceLanguage, number> = { cs: 2.3, sk: 2.3, de: 2.3, en: 2.6 }
export const VOICE_LEAD_IN_S = 0.4
export const VOICE_TAIL_S = 0.8

export function wordBudget(seconds: number, language: VoiceLanguage): number {
  const s = Number.isFinite(seconds) ? Math.max(0, seconds - VOICE_LEAD_IN_S - VOICE_TAIL_S) : 0
  return Math.max(3, Math.floor(s * (WORDS_PER_SECOND[language] ?? 2.3)))
}

/** How long the narrator takes to say `text` at the calm ad pace above (the browser's preview). */
export function speechSecondsEstimate(text: string, language: VoiceLanguage): number {
  return countWords(text) / (WORDS_PER_SECOND[language] ?? 2.3)
}

export function countWords(text: string): number {
  const t = text.trim()
  return t ? t.split(/\s+/u).length : 0
}

/** Clean user / model text: one line breaks kept as pauses, no control characters, no markup. */
export function cleanVoiceText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/gu, '')
    .replace(/<[^>]*>/gu, ' ')         // no SSML / tags reach the provider
    .replace(/[ \t]+/gu, ' ')
    .replace(/\n{3,}/gu, '\n\n')
    .trim()
}

export type VoiceTextCheck =
  | { ok: true; text: string; words: number; budget: number; tooLong: boolean }
  | { ok: false; error: 'empty' | 'too_long'; budget: number }

/** tooLong = over the word budget (a warning: the audio is sped up a little to fit, then refused). */
export function checkVoiceText(raw: string, seconds: number, language: VoiceLanguage): VoiceTextCheck {
  const text = cleanVoiceText(raw)
  const budget = wordBudget(seconds, language)
  if (text.length < MIN_VOICE_CHARS) return { ok: false, error: 'empty', budget }
  if (text.length > MAX_VOICE_CHARS) return { ok: false, error: 'too_long', budget }
  const words = countWords(text)
  return { ok: true, text, words, budget, tooLong: words > budget }
}

// The speech may be sped up by at most this much to fit the clip; beyond it the voice-over fails
// (refunded) and the user is asked to shorten the text. Above ~12 % it starts to sound rushed.
export const MAX_TEMPO = 1.12

/** Tempo factor (1 = untouched) so `speechSeconds` fits into the clip, or null when it can't. */
export function fitTempo(speechSeconds: number, clipSeconds: number): number | null {
  const room = clipSeconds - VOICE_LEAD_IN_S - 0.25
  if (!(speechSeconds > 0) || !(room > 0)) return null
  if (speechSeconds <= room) return 1
  const t = speechSeconds / room
  return t <= MAX_TEMPO ? Math.ceil(t * 1000) / 1000 : null
}

// ─── Voices ─────────────────────────────────────────────────────────────
// The provider's own voice list is the source (its old default voices expire on 2026-12-31 and
// are being replaced, so no voice id is hard-coded). pickVoices() chooses a small, balanced set;
// QADS_VOICE_IDS (env, comma-separated) pins the exact voices instead. A voice-over request may
// only use a voice from the current set — never an arbitrary id (no cloned or famous voices).

export interface ProviderVoice {
  voice_id: string
  name?: string | null
  category?: string | null
  description?: string | null
  labels?: Record<string, string> | null
  preview_url?: string | null
  verified_languages?: { language?: string | null }[] | null
}

export type VoiceGender = 'female' | 'male' | 'neutral'
export type VoiceTone = 'calm' | 'energetic' | 'deep' | 'warm' | 'bright'

export interface QadsVoice {
  id: string
  name: string
  gender: VoiceGender
  tone: VoiceTone
  previewUrl: string | null
}

export const MAX_VOICES = 8
const NAME_RE = /^[\p{L}][\p{L} .'-]{0,30}$/u

function gender(v: ProviderVoice): VoiceGender {
  const g = (v.labels?.gender ?? '').toLowerCase()
  return g === 'female' ? 'female' : g === 'male' ? 'male' : 'neutral'
}

function tone(v: ProviderVoice): VoiceTone {
  const s = `${v.labels?.description ?? ''} ${v.labels?.descriptive ?? ''} ${v.description ?? ''}`.toLowerCase()
  if (/deep|resonant|gravel|husky|low/.test(s)) return 'deep'
  if (/energetic|upbeat|excited|confident|lively|hyped|intense/.test(s)) return 'energetic'
  if (/warm|friendly|soft|gentle|sweet/.test(s)) return 'warm'
  if (/bright|crisp|clear|young|playful/.test(s)) return 'bright'
  return 'calm'
}

/** Short first name only, so a long marketing title never reaches the UI. */
function shortName(raw: string | null | undefined): string | null {
  const n = (raw ?? '').split(/[-–—|(,:]/u)[0].trim()
  return NAME_RE.test(n) ? n : null
}

const PREFERRED_USE = /advert|narrat|social|commercial|promo|conversational|characters/i

export function toQadsVoice(v: ProviderVoice): QadsVoice | null {
  if (!v || typeof v.voice_id !== 'string' || !/^[A-Za-z0-9]{8,40}$/.test(v.voice_id)) return null
  const name = shortName(v.name)
  if (!name) return null
  const preview = typeof v.preview_url === 'string' && v.preview_url.startsWith('https://') ? v.preview_url : null
  return { id: v.voice_id, name, gender: gender(v), tone: tone(v), previewUrl: preview }
}

/**
 * A balanced shortlist from the provider's list: only premade / provider-made voices (never
 * cloned or community ones), ad-friendly use cases first, women and men alternating, every tone
 * at most twice. `pinned` (QADS_VOICE_IDS) wins outright and keeps its order.
 */
export function pickVoices(list: ProviderVoice[], pinned: string[] = []): QadsVoice[] {
  const usable = list.filter(v => v && (!v.category || ['premade', 'high_quality', 'default'].includes(String(v.category))))
  if (pinned.length) {
    const byId = new Map(list.map(v => [v.voice_id, v]))
    return pinned.map(id => byId.get(id)).map(v => (v ? toQadsVoice(v) : null)).filter((v): v is QadsVoice => !!v).slice(0, MAX_VOICES)
  }
  const ranked = [...usable].sort((a, b) => {
    const pa = PREFERRED_USE.test(a.labels?.use_case ?? a.labels?.use_cases ?? '') ? 0 : 1
    const pb = PREFERRED_USE.test(b.labels?.use_case ?? b.labels?.use_cases ?? '') ? 0 : 1
    return pa - pb || String(a.name ?? '').localeCompare(String(b.name ?? ''))
  })
  const voices = ranked.map(toQadsVoice).filter((v): v is QadsVoice => !!v)
  const women = voices.filter(v => v.gender === 'female')
  const men = voices.filter(v => v.gender !== 'female')
  const out: QadsVoice[] = []
  const toneCount = new Map<VoiceTone, number>()
  const seen = new Set<string>()
  const take = (pool: QadsVoice[]) => {
    for (const v of pool) {
      if (seen.has(v.id) || seen.has(v.name.toLowerCase())) continue
      if ((toneCount.get(v.tone) ?? 0) >= 2) continue
      seen.add(v.id); seen.add(v.name.toLowerCase())
      toneCount.set(v.tone, (toneCount.get(v.tone) ?? 0) + 1)
      out.push(v)
      return true
    }
    return false
  }
  for (let i = 0; out.length < MAX_VOICES && i < MAX_VOICES * 2; i++) {
    const a = take(i % 2 === 0 ? women : men)
    const b = out.length < MAX_VOICES && take(i % 2 === 0 ? men : women)
    if (!a && !b) break
  }
  return out
}

// ─── Music beds ─────────────────────────────────────────────────────────
// Our own tracks (synthesised by scripts/qads-music.py, no third-party licence): files in
// public/qads/music/<id>.m4a, shown with a play button and mixed under the voice.
export const MUSIC_BEDS = ['none', 'drive', 'calm', 'luxe'] as const
export type MusicBed = (typeof MUSIC_BEDS)[number]

export function isMusicBed(v: unknown): v is MusicBed {
  return typeof v === 'string' && (MUSIC_BEDS as readonly string[]).includes(v)
}

export function musicFile(bed: MusicBed): string | null {
  return bed === 'none' ? null : `public/qads/music/${bed}.m4a`
}

// ─── The ffmpeg mix ─────────────────────────────────────────────────────
// Video stream copied untouched (no re-encode, no quality loss), the clip's own audio (if any)
// dropped, voice delayed by the lead-in, music looped, faded and side-chain ducked under the voice,
// the whole mix loudness-normalised for social feeds (-14 LUFS) and limited.
export function mixArgs(p: {
  video: string
  voice: string
  music: string | null
  out: string
  clipSeconds: number
  tempo: number
}): string[] {
  const d = Math.max(1, Math.round(p.clipSeconds * 1000) / 1000)
  const delay = Math.round(VOICE_LEAD_IN_S * 1000)
  const tempo = p.tempo > 1 ? `atempo=${p.tempo.toFixed(3)},` : ''
  const voiceChain = `[1:a]${tempo}aresample=48000,adelay=${delay}|${delay},apad,atrim=0:${d}`
  const fadeOut = Math.max(0, d - 1.2).toFixed(3)
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', p.video, '-i', p.voice]
  let filter: string
  if (p.music) {
    args.push('-stream_loop', '-1', '-i', p.music)
    filter = [
      `${voiceChain},asplit=2[vo][key]`,
      `[2:a]aresample=48000,atrim=0:${d},volume=0.32,afade=t=in:d=0.6,afade=t=out:st=${fadeOut}:d=1.2[bed]`,
      `[bed][key]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=450:makeup=1[duck]`,
      `[vo][duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.89[a]`,
    ].join(';')
  } else {
    filter = `${voiceChain},loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.89[a]`
  }
  args.push(
    '-filter_complex', filter,
    '-map', '0:v:0', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-t', String(d), '-movflags', '+faststart', p.out,
  )
  return args
}

/** Reads "Duration: 00:00:12.34" from ffmpeg's banner (there is no ffprobe in ffmpeg-static). */
export function parseDuration(ffmpegStderr: string): number | null {
  const m = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(ffmpegStderr)
  if (!m) return null
  const s = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  return Number.isFinite(s) && s > 0 ? s : null
}
