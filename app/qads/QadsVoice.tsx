'use client'

// Qads voice-over UI (lib/qads/voice), redesigned 2026-12-06 (owner: „uživatel neuvidí, co to
// nastavení dělá… celé UI hnus“):
//   • VoiceOptions — the composer's Voice row: voices as avatar chips you can hear, music beds you can
//     hear, and the captions switch with a tiny animated phone showing what captions + CTA look like.
//   • VoiceStudio — the right side of the studio sheet (QadsResults → Sheet): the narrator's words with
//     a fit meter, voices, music, captions + the end card's words typed straight into a look-alike of
//     the end card. The stage on the left (QadsStage) draws all of it live over the video.
//   • VoiceStatus — one compact line on a result card (who speaks, captions, change / add).
// White-label: nothing here names the voice provider.

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Captions, Mic, MicOff, Music2, Play, RotateCcw, VolumeX } from 'lucide-react'
import {
  checkVoiceText,
  countWords,
  MAX_VOICE_CHARS,
  type MusicBed,
  type QadsVoice,
  type VoiceLanguage,
} from '@/lib/qads/voice/model'
import { CAPTION_LOOK, CTA_MAX, TITLE_MAX } from '@/lib/qads/captions/model'
import { Field } from './QadsKit'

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

export interface VoicesInfo { configured: boolean; voices: QadsVoice[]; credits: number }

const MUSIC: Array<{ id: MusicBed; label: string; note: string }> = [
  { id: 'drive', label: 'Drive', note: 'Upbeat' },
  { id: 'calm', label: 'Calm', note: 'Light, airy' },
  { id: 'luxe', label: 'Luxe', note: 'Deep, slow' },
  { id: 'none', label: 'None', note: 'Voice only' },
]
const MUSIC_LABEL = Object.fromEntries(MUSIC.map(m => [m.id, m.label])) as Record<MusicBed, string>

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

/** The burned look's colours for the little end-card look-alikes (video content, from lib). */
const LOOK = {
  '--qv-hl': CAPTION_LOOK.highlight,
  '--qv-pill': CAPTION_LOOK.pill,
  '--qv-pt': CAPTION_LOOK.pillText,
  '--qv-t': CAPTION_LOOK.text,
} as CSSProperties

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

// ─── One shared audio player for the samples ────────────────────────────

let player: HTMLAudioElement | null = null
const previewCache = new Map<string, string>()

function usePreview() {
  const [playing, setPlaying] = useState<string | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  useEffect(() => () => { if (player) player.pause() }, [])
  const toggle = async (key: string, resolve: () => Promise<string | null>) => {
    if (playing === key) { player?.pause(); setPlaying(null); return }
    player?.pause()
    // A sample and the stage's preview never play over each other.
    document.querySelectorAll<HTMLVideoElement>('.qy-frame video').forEach(v => v.pause())
    setLoading(key)
    const src = previewCache.get(key) ?? (await resolve())
    setLoading(null)
    if (!src) return
    previewCache.set(key, src)
    player = new Audio(src)
    player.onended = () => setPlaying(p => (p === key ? null : p))
    player.onpause = () => setPlaying(p => (p === key ? null : p))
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

/** Play / pause with a small equaliser while it plays. */
function PlayButton({ on, busy, label, onClick }: { on: boolean; busy: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={'qv-play' + (on ? ' on' : '') + (busy ? ' busy' : '')} aria-label={label} aria-pressed={on} onClick={e => { e.stopPropagation(); onClick() }} disabled={busy}>
      {on ? <span className="qv-eq" aria-hidden="true"><i /><i /><i /></span> : <Play aria-hidden="true" />}
    </button>
  )
}

/** The voice's initial in a tinted circle (tint picked from the id, so it stays the same). */
export function VoiceAvatar({ name, id, size = 'md' }: { name: string; id: string; size?: 'sm' | 'md' }) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return <span className={'qv-av t' + (h % 4) + (size === 'sm' ? ' sm' : '')} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
}

/** Little bars that look like the bed: busy for Drive, sparse for Calm, slow and low for Luxe. */
function Wave({ bed, live }: { bed: MusicBed; live: boolean }) {
  if (bed === 'none') return <span className="qv-wave none" aria-hidden="true"><VolumeX /></span>
  return <span className={'qv-wave ' + bed + (live ? ' live' : '')} aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>
}

// ─── Captions: a switch with a tiny phone that shows what it does ───────

/** A 9:16 thumbnail: words light up one by one, then the end card with the button pops in. */
export function CaptionsDemo({ photo, cta = 'Shop now' }: { photo?: string | null; cta?: string }) {
  return (
    <span className="qv-demo" style={LOOK} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" /> : <span className="qv-demo-bg" />}
      <span className="qv-demo-cap"><i>Words</i> <i>light</i> <i>up</i></span>
      <span className="qv-demo-end"><b>{cta}</b></span>
    </span>
  )
}

export function CaptionsTile({ on, onChange, photo }: { on: boolean; onChange: (on: boolean) => void; photo?: string | null }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={'qv-cct' + (on ? ' on' : '')} onClick={() => onChange(!on)}>
      <CaptionsDemo photo={photo} />
      <span className="qv-cct-t">
        <b><Captions aria-hidden="true" /> Captions + call to action</b>
        <small>Each word lights up as it is spoken, and a button with your call to action closes the video. Free with the voice.</small>
      </span>
      <span className="qv-knob" aria-hidden="true" />
    </button>
  )
}

// ─── Composer: pick a voice + music for every video ─────────────────────

export function VoiceOptions({ info, language, voiceId, music, onChange, captions, onCaptions, photo }: {
  info: VoicesInfo | null
  language: VoiceLanguage
  voiceId: string | null
  music: MusicBed
  onChange: (next: { voiceId: string | null; music: MusicBed }) => void
  captions: boolean
  onCaptions: (on: boolean) => void
  /** The uploaded product photo, shown in the captions thumbnail. */
  photo?: string | null
}) {
  const { playing, loading, toggle } = usePreview()
  if (!info) return <p className="qv-note">Loading voices…</p>
  if (!info.configured || info.voices.length === 0) return <p className="qv-note">Voice-over is coming soon.</p>
  return (
    <div className="qv-opts">
      <div className="qv-chips" role="radiogroup" aria-label="Narrator voice">
        <button type="button" role="radio" aria-checked={!voiceId} className={'qv-chip off' + (!voiceId ? ' on' : '')} onClick={() => onChange({ voiceId: null, music })}>
          <span className="qv-av none" aria-hidden="true"><MicOff /></span>
          <span className="qv-chip-t"><b>No voice</b><small>Silent video</small></span>
        </button>
        {info.voices.map(v => {
          const key = `v:${v.id}:${language}`
          return (
            <div key={v.id} className={'qv-chip' + (voiceId === v.id ? ' on' : '')}>
              <button type="button" role="radio" aria-checked={voiceId === v.id} className="qv-chip-pick" onClick={() => onChange({ voiceId: v.id, music })}>
                <VoiceAvatar name={v.name} id={v.id} />
                <span className="qv-chip-t"><b>{v.name}</b><small>{GENDER[v.gender]} · {TONE[v.tone]}</small></span>
              </button>
              <PlayButton on={playing === key} busy={loading === key} label={`Hear ${v.name}`} onClick={() => void toggle(key, voicePreview(v.id, language))} />
            </div>
          )
        })}
      </div>
      {voiceId && (
        <div className="qv-beds" role="radiogroup" aria-label="Music under the voice">
          {MUSIC.map(m => {
            const key = `m:${m.id}`
            return (
              <div key={m.id} className={'qv-bed' + (music === m.id ? ' on' : '')}>
                <button type="button" role="radio" aria-checked={music === m.id} className="qv-bed-pick" onClick={() => onChange({ voiceId, music: m.id })}>
                  <Wave bed={m.id} live={playing === key} />
                  <span className="qv-bed-t"><b>{m.label}</b><small>{m.note}</small></span>
                </button>
                {m.id !== 'none' && <PlayButton on={playing === key} busy={false} label={`Hear the ${m.label} music`} onClick={() => void toggle(key, musicPreview(m.id))} />}
              </div>
            )
          })}
        </div>
      )}
      {voiceId && <CaptionsTile on={captions} onChange={onCaptions} photo={photo} />}
      {voiceId && <p className="qv-note">The narrator reads a line written for each clip. Change the words, voice or captions later in the video&rsquo;s studio.</p>}
    </div>
  )
}

// ─── The studio: what the narrator says, how it looks ───────────────────

export interface VoiceDraft { text: string; voiceId: string | null; music: MusicBed; captions: boolean; cta: string; title: string }

/** Starts from the newest voice-over (or Claude's line + the ad copy) and follows them until edited. */
export function useVoiceDraft(p: { info: VoicesInfo | null; voiceovers: VoiceoverView[]; suggested: string | null; suggestedCta: string | null; productName: string | null }) {
  const latest = p.voiceovers[0] ?? null
  const [edits, setEdits] = useState<Partial<VoiceDraft>>({})
  const { info, suggested, suggestedCta } = p
  const product = p.productName ?? ''
  const draft: VoiceDraft = useMemo(() => {
    const known = !!latest && !!info?.voices.some(v => v.id === latest.voiceId)
    return {
      text: edits.text ?? latest?.text ?? suggested ?? '',
      voiceId: edits.voiceId ?? (known ? latest!.voiceId : info?.voices[0]?.id ?? null),
      music: edits.music ?? ((latest?.music as MusicBed | undefined) ?? 'drive'),
      captions: edits.captions ?? (latest ? latest.captions : true),
      cta: edits.cta ?? latest?.cta ?? suggestedCta ?? '',
      title: edits.title ?? latest?.endTitle ?? (product.length <= TITLE_MAX ? product : ''),
    }
  }, [edits, latest, info, suggested, suggestedCta, product])
  const set = (patch: Partial<VoiceDraft>) => setEdits(e => ({ ...e, ...patch }))
  const reset = () => setEdits({})
  return { draft, set, reset, edited: Object.keys(edits).length > 0 }
}

export function VoiceStudio({ generationId, itemId, seconds, language, info, draft, set, voiceovers, agency, fits, onFocusCard, onFocusText, onDone }: {
  generationId: string
  itemId: string
  seconds: number
  language: VoiceLanguage
  info: VoicesInfo | null
  draft: VoiceDraft
  set: (patch: Partial<VoiceDraft>) => void
  voiceovers: VoiceoverView[]
  agency: boolean
  /** From the stage's preview: false when the words can't fit even sped up. */
  fits: boolean
  onFocusCard: () => void
  onFocusText: () => void
  onDone: (credits: number) => void
}) {
  const { playing, loading, toggle } = usePreview()
  const latest = voiceovers[0] ?? null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = busy || latest?.status === 'pending' || latest?.status === 'working'
  const check = checkVoiceText(draft.text, seconds, language)
  const words = countWords(draft.text)
  const budget = check.budget
  const over = words > budget
  const fill = Math.min(100, Math.round((words / Math.max(1, budget)) * 100))
  const failed = latest?.status === 'failed' && !busy ? (FAIL[latest.errorCode ?? ''] ?? FAIL.mix) : null

  const submit = async () => {
    if (!draft.voiceId || !check.ok || running) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/qads/generations/${generationId}/voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, text: draft.text, voiceId: draft.voiceId, music: draft.music, language, captions: draft.captions, cta: draft.cta, endTitle: draft.title }),
      })
      const data = await res.json().catch(() => ({})) as { code?: string; error?: string; balance?: number; needed?: number; credits?: number }
      if (!res.ok) {
        if (data.code === 'insufficient_credits') setError(`Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`)
        else if (data.code?.startsWith('voice_')) setError(FAIL[data.code.slice(6)] ?? FAIL.mix)
        else setError(data.error ?? 'The voice-over failed. Please try again.')
        // A failed run left a row (refunded) — refresh so the card shows it.
        if (data.code?.startsWith('voice_')) onDone(0)
      } else {
        onDone(data.credits ?? 0)
      }
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (info && (!info.configured || info.voices.length === 0)) {
    return <div className="qy-body"><p className="qv-note">Voice-over is coming soon.</p></div>
  }

  return (
    <>
      <div className="qy-body">
        {latest?.status === 'completed' && (
          <p className="qv-now"><Mic aria-hidden="true" /> On the video now: {latest.voiceName ?? 'Voice'} · {MUSIC_LABEL[latest.music as MusicBed] ?? 'Music'}{latest.plainUrl ? ' · captions' : ''}</p>
        )}
        {failed && <p className="qv-err" role="alert">{failed}</p>}

        <Field
          label="What the narrator says"
          htmlFor={`qv-t-${itemId}`}
          hint={<span className={'qv-fit' + (over || !fits ? ' over' : '')}>{words} / {budget} words</span>}
        >
          <textarea
            id={`qv-t-${itemId}`}
            className="qv-text"
            value={draft.text}
            maxLength={MAX_VOICE_CHARS}
            rows={4}
            placeholder="What should the narrator say?"
            onFocus={onFocusText}
            onChange={e => set({ text: e.currentTarget.value })}
          />
          <div className={'qv-meter' + (over || !fits ? ' over' : '')} aria-hidden="true"><span style={{ width: `${fill}%` }} /></div>
          <p className="qv-meter-t">
            {!fits
              ? 'Too long for this video — shorten it, or it will not fit.'
              : over
                ? `A little long for ${seconds} s — it will be read slightly faster.`
                : `Fits the ${seconds} s video. Press play on the video to see the captions.`}
          </p>
        </Field>

        <Field label="Voice">
          <div className="qv-grid" role="radiogroup" aria-label="Narrator voice">
            {(info?.voices ?? []).map(v => {
              const key = `v:${v.id}:${language}`
              const on = draft.voiceId === v.id
              return (
                <div key={v.id} className={'qv-chip' + (on ? ' on' : '')}>
                  <button type="button" role="radio" aria-checked={on} className="qv-chip-pick" onClick={() => set({ voiceId: v.id })}>
                    <VoiceAvatar name={v.name} id={v.id} />
                    <span className="qv-chip-t"><b>{v.name}</b><small>{GENDER[v.gender]} · {TONE[v.tone]}</small></span>
                  </button>
                  <PlayButton on={playing === key} busy={loading === key} label={`Hear ${v.name}`} onClick={() => void toggle(key, voicePreview(v.id, language))} />
                </div>
              )
            })}
          </div>
        </Field>

        <Field label="Music under the voice" hint={<span className="qk-hint-i"><Music2 aria-hidden="true" /> plays with the preview</span>}>
          <div className="qv-beds" role="radiogroup" aria-label="Music under the voice">
            {MUSIC.map(m => (
              <div key={m.id} className={'qv-bed' + (draft.music === m.id ? ' on' : '')}>
                <button type="button" role="radio" aria-checked={draft.music === m.id} className="qv-bed-pick" onClick={() => set({ music: m.id })}>
                  <Wave bed={m.id} live={false} />
                  <span className="qv-bed-t"><b>{m.label}</b><small>{m.note}</small></span>
                </button>
              </div>
            ))}
          </div>
        </Field>

        <div className={'qv-ccbox' + (draft.captions ? ' on' : '')}>
          <button type="button" role="switch" aria-checked={draft.captions} className="qv-ccrow" onClick={() => set({ captions: !draft.captions })}>
            <Captions aria-hidden="true" />
            <span><b>Captions + call to action</b><small>{draft.captions ? 'Shown on the video, exactly as they will be burned in.' : 'Off — the video gets the voice only.'}</small></span>
            <span className="qv-knob" aria-hidden="true" />
          </button>
          {draft.captions && (
            <div className="qv-end" style={LOOK}>
              <p className="qv-end-k">End card <small>· the last {seconds >= 10 ? '2' : '1–2'} seconds</small></p>
              <label className="vh" htmlFor={`qv-title-${itemId}`}>Line above the button</label>
              <input
                id={`qv-title-${itemId}`}
                className="qv-end-title"
                value={draft.title}
                maxLength={TITLE_MAX}
                placeholder="Your product"
                onFocus={onFocusCard}
                onChange={e => set({ title: e.currentTarget.value })}
              />
              <label className="vh" htmlFor={`qv-cta-${itemId}`}>Call to action on the button</label>
              <span className="qv-end-pill">
                <input
                  id={`qv-cta-${itemId}`}
                  value={draft.cta}
                  maxLength={CTA_MAX}
                  placeholder="Shop now"
                  onFocus={onFocusCard}
                  onChange={e => set({ cta: e.currentTarget.value })}
                  size={Math.max(8, Math.min(CTA_MAX, (draft.cta || 'Shop now').length + 1))}
                />
              </span>
              <p className="qv-end-n">{draft.cta.trim() ? 'Click a line to change it.' : 'Without a call to action the video ends with captions only.'}</p>
            </div>
          )}
        </div>
        {error && <p className="qv-err" role="alert">{error}</p>}
      </div>
      <div className="qy-foot">
        <button type="button" className="qz-go qy-go" disabled={!draft.voiceId || !check.ok || running} onClick={() => void submit()}>
          {running ? 'Adding the voice…' : latest?.status === 'completed' ? 'Voice it again' : 'Voice this video'}
          <span className="cr">{agency ? 'Included' : `${info?.credits ?? 2} cr`}</span>
        </button>
        <p className="qy-foot-n">About 20 seconds. The silent original stays.</p>
      </div>
    </>
  )
}

// ─── On the result card: who speaks, and a way in ───────────────────────

export function VoiceStatus({ voiceovers, onOpen }: { voiceovers: VoiceoverView[]; onOpen: () => void }) {
  const latest = voiceovers[0] ?? null
  const working = latest?.status === 'pending' || latest?.status === 'working'
  if (working) {
    return <div className="qv-status work"><span className="qv-pulse" aria-hidden="true" /> {latest?.status === 'pending' ? 'Voice follows when the video is ready' : 'Adding the voice…'}</div>
  }
  if (latest?.status === 'failed') {
    return (
      <div className="qv-status fail">
        <span>Voice-over failed · credits returned</span>
        <button type="button" onClick={onOpen}><RotateCcw aria-hidden="true" /> Try again</button>
      </div>
    )
  }
  const done = voiceovers.find(v => v.status === 'completed') ?? null
  if (done) {
    return (
      <div className="qv-status ok">
        <VoiceAvatar name={done.voiceName ?? 'V'} id={done.voiceId} size="sm" />
        <span className="qv-status-t">{done.voiceName ?? 'Voice'} · {MUSIC_LABEL[done.music as MusicBed] ?? 'Music'}{done.plainUrl ? ' · captions' : ''}</span>
        <button type="button" onClick={onOpen}>Change</button>
      </div>
    )
  }
  return null
}

