'use client'

// Qads voice-over UI (lib/qads/voice): the "Voice" row in the composer's options and the voice
// panel under every finished video. A narrator reads the ad's line over the clip with one of our
// music beds ducking under it. White-label: nothing here names the voice provider.

import { useEffect, useState } from 'react'
import { Captions, Mic, MicOff, Pause, Play } from 'lucide-react'
import {
  checkVoiceText,
  countWords,
  MAX_VOICE_CHARS,
  type MusicBed,
  type QadsVoice,
  type VoiceLanguage,
} from '@/lib/qads/voice/model'
import { CTA_MAX, TITLE_MAX } from '@/lib/qads/captions/model'

export interface VoiceoverView {
  id: string
  itemId: string
  status: 'pending' | 'working' | 'completed' | 'failed'
  language: string
  text: string
  voiceId: string
  voiceName: string | null
  music: string
  errorCode: string | null
  createdAt: string
  downloadUrl: string | null
  captions: boolean
  cta: string | null
  endTitle: string | null
  plainUrl: string | null
}

interface VoicesInfo { configured: boolean; voices: QadsVoice[]; credits: number }

const MUSIC: Array<{ id: MusicBed; label: string; note: string }> = [
  { id: 'drive', label: 'Drive', note: 'Upbeat, 112 BPM' },
  { id: 'calm', label: 'Calm', note: 'Light and airy' },
  { id: 'luxe', label: 'Luxe', note: 'Deep and slow' },
  { id: 'none', label: 'No music', note: 'Voice only' },
]

const TONE: Record<QadsVoice['tone'], string> = {
  calm: 'calm', energetic: 'energetic', deep: 'deep', warm: 'warm', bright: 'bright',
}
const GENDER: Record<QadsVoice['gender'], string> = { female: 'Female', male: 'Male', neutral: 'Neutral' }

const FAIL: Record<string, string> = {
  too_long: 'The text is longer than the video. Shorten it and try again — the credits were returned.',
  provider: 'The voice could not be made right now. The credits were returned — try again in a moment.',
  video_missing: 'The video is not available. The credits were returned.',
  mix: 'Mixing the voice into the video failed. The credits were returned — try again.',
  storage: 'Saving the video failed. The credits were returned — try again.',
}

// ─── Voices list (fetched once per page) ────────────────────────────────

let voicesPromise: Promise<VoicesInfo> | null = null
function fetchVoices(): Promise<VoicesInfo> {
  voicesPromise ??= fetch('/api/qads/voices')
    .then(r => (r.ok ? r.json() : { configured: false, voices: [], credits: 2 }))
    .catch(() => ({ configured: false, voices: [], credits: 2 }))
  return voicesPromise
}

export function useQadsVoices(enabled: boolean): VoicesInfo | null {
  const [info, setInfo] = useState<VoicesInfo | null>(null)
  useEffect(() => {
    if (!enabled) return
    let live = true
    void fetchVoices().then(i => { if (live) setInfo(i) })
    return () => { live = false }
  }, [enabled])
  return info
}

// ─── One shared audio player for previews ───────────────────────────────

let player: HTMLAudioElement | null = null
const previewCache = new Map<string, string>()

function usePreview() {
  const [playing, setPlaying] = useState<string | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  useEffect(() => () => { if (player) player.pause() }, [])
  const toggle = async (key: string, resolve: () => Promise<string | null>) => {
    if (playing === key) { player?.pause(); setPlaying(null); return }
    player?.pause()
    setLoading(key)
    const src = previewCache.get(key) ?? (await resolve())
    setLoading(null)
    if (!src) return
    previewCache.set(key, src)
    player = new Audio(src)
    player.onended = () => setPlaying(p => (p === key ? null : p))
    setPlaying(key)
    void player.play().catch(() => setPlaying(null))
  }
  return { playing, loading, toggle }
}

const voicePreview = (voiceId: string, lang: VoiceLanguage) => async () => {
  const res = await fetch(`/api/qads/voices/preview?voice=${encodeURIComponent(voiceId)}&lang=${lang}`).catch(() => null)
  if (!res?.ok) return null
  return ((await res.json()) as { url?: string }).url ?? null
}
const musicPreview = (bed: MusicBed) => async () => (bed === 'none' ? null : `/qads/music/${bed}.m4a`)

function PlayButton({ on, busy, label, onClick }: { on: boolean; busy: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={'qv-play' + (on ? ' on' : '')} aria-label={label} aria-pressed={on} onClick={onClick} disabled={busy}>
      {on ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
    </button>
  )
}

/** Captions + call to action: on by default, free, part of the voice-over. */
export function CaptionsSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={'qv-cc' + (on ? ' on' : '')} onClick={() => onChange(!on)}>
      <Captions aria-hidden="true" />
      <span className="qv-cc-t">
        <span className="qv-vn">Captions + call to action</span>
        <span className="qv-cc-n">Words light up as they are spoken; the call to action closes the video.</span>
      </span>
      <span className="qv-cc-k" aria-hidden="true" />
    </button>
  )
}

// ─── Composer: pick a voice + music for every video ─────────────────────

export function VoiceOptions({ info, language, voiceId, music, onChange, allowNone = true, captions, onCaptions }: {
  info: VoicesInfo | null
  allowNone?: boolean
  language: VoiceLanguage
  voiceId: string | null
  music: MusicBed
  onChange: (next: { voiceId: string | null; music: MusicBed }) => void
  /** Shown with a voice when given (the composer); the panel under a video has its own. */
  captions?: boolean
  onCaptions?: (on: boolean) => void
}) {
  const { playing, loading, toggle } = usePreview()
  if (!info) return <p className="qv-note">Loading voices…</p>
  if (!info.configured || info.voices.length === 0) return <p className="qv-note">Voice-over is coming soon.</p>
  return (
    <div className="qv-opts">
      <div className="qv-voices" role="radiogroup" aria-label="Narrator voice">
        {allowNone && (
          <button type="button" role="radio" aria-checked={!voiceId} className={'qv-voice off' + (!voiceId ? ' on' : '')} onClick={() => onChange({ voiceId: null, music })}>
            <MicOff aria-hidden="true" />
            <span className="qv-vn">No voice</span>
            <span className="qv-vt">Silent video</span>
          </button>
        )}
        {info.voices.map(v => {
          const key = `v:${v.id}:${language}`
          return (
            <div key={v.id} className={'qv-voice' + (voiceId === v.id ? ' on' : '')}>
              <button type="button" role="radio" aria-checked={voiceId === v.id} className="qv-pick" onClick={() => onChange({ voiceId: v.id, music })}>
                <span className="qv-vn">{v.name}</span>
                <span className="qv-vt">{GENDER[v.gender]} · {TONE[v.tone]}</span>
              </button>
              <PlayButton on={playing === key} busy={loading === key} label={`Hear ${v.name}`} onClick={() => void toggle(key, voicePreview(v.id, language))} />
            </div>
          )
        })}
      </div>
      {voiceId && (
        <div className="qv-music" role="radiogroup" aria-label="Music under the voice">
          {MUSIC.map(m => {
            const key = `m:${m.id}`
            return (
              <div key={m.id} className={'qv-bed' + (music === m.id ? ' on' : '')}>
                <button type="button" role="radio" aria-checked={music === m.id} className="qv-pick" title={m.note} onClick={() => onChange({ voiceId, music: m.id })}>
                  {m.label}
                </button>
                {m.id !== 'none' && (
                  <PlayButton on={playing === key} busy={false} label={`Hear the ${m.label} music`} onClick={() => void toggle(key, musicPreview(m.id))} />
                )}
              </div>
            )
          })}
        </div>
      )}
      {voiceId && onCaptions && <CaptionsSwitch on={captions !== false} onChange={onCaptions} />}
      {voiceId && allowNone && <p className="qv-note">The narrator reads a line written for each clip. You can change the words afterwards.</p>}
    </div>
  )
}

// ─── Under a finished video: hear it, edit the words, voice again ───────

export function VoicePanel({ generationId, itemId, seconds, language, suggested, suggestedCta, productName, voiceovers, agency, onDone }: {
  generationId: string
  itemId: string
  seconds: number
  language: VoiceLanguage
  /** Claude's narrator line for this clip (ad copy), used when there is no voice-over yet. */
  suggested: string | null
  /** The ad copy's call to action and the product's name: the end card's defaults. */
  suggestedCta: string | null
  productName: string | null
  voiceovers: VoiceoverView[]
  agency: boolean
  onDone: (credits: number) => void
}) {
  const info = useQadsVoices(true)
  const latest = voiceovers[0] ?? null
  const [open, setOpen] = useState(false)
  // null = not edited yet: follow the newest voice-over / the suggested line as they arrive.
  const [edited, setEdited] = useState<string | null>(null)
  const text = edited ?? latest?.text ?? suggested ?? ''
  const [picked, setPicked] = useState<string | null>(null)
  const voiceId = picked ?? latest?.voiceId ?? info?.voices[0]?.id ?? null
  const [music, setMusic] = useState<MusicBed>((latest?.music as MusicBed) ?? 'drive')
  // Captions + end card: like the newest voice-over, on for a first one. null = not touched yet.
  const [captionsPick, setCaptionsPick] = useState<boolean | null>(null)
  const captions = captionsPick ?? (latest ? latest.captions : true)
  const [ctaEdited, setCtaEdited] = useState<string | null>(null)
  const cta = ctaEdited ?? latest?.cta ?? suggestedCta ?? ''
  const [titleEdited, setTitleEdited] = useState<string | null>(null)
  const endTitle = titleEdited ?? latest?.endTitle ?? ((productName ?? '').length <= TITLE_MAX ? (productName ?? '') : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (info && !info.configured && !latest) return null
  const running = busy || latest?.status === 'pending' || latest?.status === 'working'
  const check = checkVoiceText(text, seconds, language)
  const words = countWords(text)
  const budget = check.budget
  const over = words > budget
  const failed = latest?.status === 'failed' && !busy ? (FAIL[latest.errorCode ?? ''] ?? FAIL.mix) : null

  const submit = async () => {
    if (!voiceId || !check.ok || running) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/qads/generations/${generationId}/voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, text, voiceId, music, language, captions, cta, endTitle }),
      })
      const data = await res.json().catch(() => ({})) as { code?: string; error?: string; balance?: number; needed?: number; credits?: number }
      if (!res.ok) {
        if (data.code === 'insufficient_credits') setError(`Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`)
        else if (data.code?.startsWith('voice_')) setError(FAIL[data.code.slice(6)] ?? FAIL.mix)
        else setError(data.error ?? 'The voice-over failed. Please try again.')
        // A failed run left a row (refunded) — refresh so the panel shows it.
        if (data.code?.startsWith('voice_')) onDone(0)
      } else {
        setOpen(false)
        onDone(data.credits ?? 0)
      }
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="qv-panel">
      <div className="qv-head">
        <span className="qv-h"><Mic aria-hidden="true" /> Voice-over</span>
        {running
          ? <span className="qv-state work">Adding the voice…</span>
          : latest?.status === 'completed'
            ? <span className="qv-state ok">{latest.voiceName ?? 'Voice'} · on the video{latest.plainUrl ? ' · captions' : ''}</span>
            : null}
        {!running && (
          <button type="button" className="qv-link" aria-expanded={open} onClick={() => setOpen(o => !o)}>
            {open ? 'Close' : latest?.status === 'completed' ? 'Change words or voice' : 'Add a voice'}
          </button>
        )}
      </div>
      {failed && !open && <p className="qv-err" role="alert">{failed}</p>}
      {open && (
        <div className="qv-edit">
          <label className="vh" htmlFor={`qv-t-${itemId}`}>What the narrator says</label>
          <textarea
            id={`qv-t-${itemId}`}
            className="qv-text"
            value={text}
            maxLength={MAX_VOICE_CHARS}
            rows={4}
            placeholder="What should the narrator say?"
            onChange={e => setEdited(e.currentTarget.value)}
          />
          <div className={'qv-count' + (over ? ' over' : '')}>
            {words} / {budget} words for {seconds} s{over ? ' — a little long, it may not fit' : ''}
          </div>
          {info?.voices.length ? (
            <VoiceOptions
              info={info}
              language={language}
              voiceId={voiceId}
              music={music}
              allowNone={false}
              onChange={n => { if (n.voiceId) setPicked(n.voiceId); setMusic(n.music) }}
            />
          ) : null}
          <CaptionsSwitch on={captions} onChange={setCaptionsPick} />
          {captions && (
            <div className="qv-card">
              <label className="qv-field">
                <span>Line above the button</span>
                <input type="text" value={endTitle} maxLength={TITLE_MAX} placeholder="Your product" onChange={e => setTitleEdited(e.currentTarget.value)} />
              </label>
              <label className="qv-field">
                <span>Call to action at the end</span>
                <input type="text" value={cta} maxLength={CTA_MAX} placeholder="Shop now" onChange={e => setCtaEdited(e.currentTarget.value)} />
              </label>
              {!cta.trim() && <p className="qv-note">Without a call to action the video ends with captions only.</p>}
            </div>
          )}
          <button type="button" className="qv-go" disabled={!voiceId || !check.ok || running} onClick={() => void submit()}>
            {running ? 'Adding the voice…' : 'Voice this video'}
            <span className="cr">{agency ? 'Included' : `${info?.credits ?? 2} cr`}</span>
          </button>
          {error && <p className="qv-err" role="alert">{error}</p>}
        </div>
      )}
    </div>
  )
}
