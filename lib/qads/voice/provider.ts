// Text-to-speech provider for Qads voice-overs. Server-only: the key (ELEVENLABS_API_KEY, Vercel
// env) never reaches a browser, and this is the only file that talks to the provider.
//
// Model eleven_v4: Czech, Slovak, German and English, $0.08 / 1,000 characters
// (elevenlabs.io/docs/overview/models + /pricing/api, checked 2026-12-04).

import { pickVoices, type ProviderVoice, type QadsVoice, type VoiceLanguage } from './model'

const BASE = 'https://api.elevenlabs.io'
export const VOICE_MODEL = 'eleven_v4'
const TIMEOUT_MS = 45_000
const MAX_AUDIO_BYTES = 8 * 1024 * 1024

export function voiceKey(): string | null {
  const k = process.env.ELEVENLABS_API_KEY?.trim()
  return k ? k : null
}

export function voiceConfigured(): boolean {
  return voiceKey() !== null
}

function pinnedIds(): string[] {
  return (process.env.QADS_VOICE_IDS ?? '').split(',').map(s => s.trim()).filter(s => /^[A-Za-z0-9]{8,40}$/.test(s))
}

// The shortlist changes rarely; one fetch per instance per hour.
let cache: { at: number; voices: QadsVoice[] } | null = null
const CACHE_MS = 60 * 60 * 1000

/** The voices users may pick from. Empty when the provider is not configured or unreachable. */
export async function listQadsVoices(): Promise<QadsVoice[]> {
  const key = voiceKey()
  if (!key) return []
  if (cache && Date.now() - cache.at < CACHE_MS && cache.voices.length) return cache.voices
  const url = new URL('/v2/voices', BASE)
  url.searchParams.set('page_size', '100')
  url.searchParams.set('voice_type', 'default')
  url.searchParams.set('include_total_count', 'false')
  try {
    const res = await fetch(url, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(10_000), cache: 'no-store' })
    if (!res.ok) {
      console.error('[qads/voice] voice list failed:', res.status)
      return cache?.voices ?? []
    }
    const body = (await res.json()) as { voices?: ProviderVoice[] }
    const voices = pickVoices(Array.isArray(body.voices) ? body.voices : [], pinnedIds())
    if (voices.length) cache = { at: Date.now(), voices }
    return voices
  } catch (err) {
    console.error('[qads/voice] voice list error:', err instanceof Error ? err.message : err)
    return cache?.voices ?? []
  }
}

export class VoiceProviderError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message)
  }
}

interface SpeakInput { text: string; voiceId: string; language: VoiceLanguage }

function speakBody(p: SpeakInput): string {
  return JSON.stringify({
    text: p.text,
    model_id: VOICE_MODEL,
    language_code: p.language,
    apply_text_normalization: 'on',
    voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true, speed: 1 },
  })
}

async function speakRequest(p: SpeakInput, timed: boolean, accept: string): Promise<Response> {
  const key = voiceKey()
  if (!key) throw new VoiceProviderError('voice provider not configured', false)
  const url = new URL(`/v1/text-to-speech/${encodeURIComponent(p.voiceId)}${timed ? '/with-timestamps' : ''}`, BASE)
  url.searchParams.set('output_format', 'mp3_44100_128')
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept },
      body: speakBody(p),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch (err) {
    throw new VoiceProviderError(`voice request failed: ${err instanceof Error ? err.message : 'network'}`, true)
  }
  if (!res.ok) {
    // Never log the body verbatim (it can echo the text); status + provider code is enough.
    let code = ''
    try { code = String(((await res.json()) as { detail?: { status?: string } })?.detail?.status ?? '') } catch { /* not json */ }
    throw new VoiceProviderError(`voice provider ${res.status}${code ? ` ${code}` : ''}`, res.status >= 500 || res.status === 429)
  }
  return res
}

function usableAudio(buf: Buffer): Buffer {
  if (buf.length < 512 || buf.length > MAX_AUDIO_BYTES) throw new VoiceProviderError('voice provider returned no usable audio', true)
  return buf
}

/** Speaks `text` with one voice; returns MP3 bytes (44.1 kHz, 128 kbps). */
export async function synthesize(p: SpeakInput): Promise<Buffer> {
  const res = await speakRequest(p, false, 'audio/mpeg')
  return usableAudio(Buffer.from(await res.arrayBuffer()))
}

/**
 * Same speech (same price), plus the provider's timing of every character of the ORIGINAL text —
 * what lets the captions follow the narrator word by word (lib/qads/captions). `alignment` is null
 * when the provider sent none; the captions then fall back to an even estimate.
 */
export async function synthesizeTimed(p: SpeakInput): Promise<{ audio: Buffer; alignment: unknown | null }> {
  const res = await speakRequest(p, true, 'application/json')
  let body: { audio_base64?: unknown; alignment?: unknown; normalized_alignment?: unknown }
  try {
    body = (await res.json()) as typeof body
  } catch {
    throw new VoiceProviderError('voice provider returned no usable audio', true)
  }
  const b64 = typeof body.audio_base64 === 'string' ? body.audio_base64 : ''
  if (b64.length > MAX_AUDIO_BYTES * 1.4) throw new VoiceProviderError('voice provider returned no usable audio', true)
  return { audio: usableAudio(Buffer.from(b64, 'base64')), alignment: body.alignment ?? body.normalized_alignment ?? null }
}
