'use client'

// The studio's stage (owner 2026-12-06: „uživatel neuvidí, co to nastavení dělá“): the ad big, and on
// a video the captions + end card drawn LIVE over it while the user types — the same layout, sizes
// and animation as the burn (lib/qads/captions/preview.ts), with the picked music playing along.
// Below it a transport: play, time, a timeline that marks where the narrator speaks and where the end
// card sits, and two jumps (Captions / End card). In the Edit tab the stage takes the tapped spot.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { captionAt, captionPreview, endCardFrame, type CaptionPreview } from '@/lib/qads/captions/preview'
import { CAPTION_LOOK } from '@/lib/qads/captions/model'
import type { MusicBed, VoiceLanguage } from '@/lib/qads/voice/model'

export type StageFormat = '9:16' | '4:5' | '1:1' | '16:9'
export interface StagePoint { x: number; y: number }
export interface StageOverlay { text: string; language: VoiceLanguage; captions: boolean; cta: string; title: string }

const RATIO: Record<StageFormat, [number, number]> = { '9:16': [9, 16], '4:5': [4, 5], '1:1': [1, 1], '16:9': [16, 9] }

const fmt = (s: number) => {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

/** The burned look's colours as CSS variables on the overlay (video content, from lib). */
const LOOK = {
  '--qy-t': CAPTION_LOOK.text,
  '--qy-hl': CAPTION_LOOK.highlight,
  '--qy-ol': CAPTION_LOOK.outline,
  '--qy-pill': CAPTION_LOOK.pill,
  '--qy-pt': CAPTION_LOOK.pillText,
  '--qy-dim': String(CAPTION_LOOK.dim),
  '--qy-sh': String(CAPTION_LOOK.shadow),
} as CSSProperties

export function Stage({ kind, src, format, clipSeconds, videoRef, overlay, music, hasSound = false, picking = false, point = null, onPoint, onPreview }: {
  kind: 'video' | 'image'
  src: string
  format: StageFormat
  /** Clip length before the video's metadata arrives. */
  clipSeconds: number
  videoRef: RefObject<HTMLVideoElement | null>
  /** Voice tab: what to draw over the video. */
  overlay?: StageOverlay | null
  /** Voice tab: the music bed that plays along (none = silence). */
  music?: MusicBed | null
  /** The media has its own sound (a voiced video in the Edit tab). */
  hasSound?: boolean
  picking?: boolean
  point?: StagePoint | null
  onPoint?: (p: StagePoint) => void
  /** The computed preview, for the controls (does the text fit, where is the end card). */
  onPreview?: (p: CaptionPreview | null) => void
}) {
  const [w, h] = RATIO[format]
  // The <video> as state, so every listener below re-binds when the element changes.
  const [el, setEl] = useState<HTMLVideoElement | null>(null)
  const bind = useCallback((node: HTMLVideoElement | null) => { videoRef.current = node; setEl(node) }, [videoRef])
  const [duration, setDuration] = useState(clipSeconds)
  const [size, setSize] = useState<{ w: number; h: number }>({ w: w * 120, h: h * 120 })

  const preview = useMemo(() => (overlay
    ? captionPreview({ ...overlay, clipSeconds: duration, width: size.w, height: size.h })
    : null), [overlay, duration, size])
  useEffect(() => { onPreview?.(preview) }, [preview, onPreview])

  useMusic(el, kind === 'video' ? music ?? null : null)

  const pickAt = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onPoint?.({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) })
  }

  return (
    <div className="qy-stage">
      <div className="qy-frame" style={{ ['--r' as string]: w / h } as CSSProperties}>
        {kind === 'video' ? (
          <video
            ref={bind}
            key={src}
            src={src}
            muted={!hasSound}
            playsInline
            loop
            preload="auto"
            onLoadedMetadata={e => {
              const v = e.currentTarget
              if (Number.isFinite(v.duration) && v.duration > 0) setDuration(Math.round(v.duration * 100) / 100)
              if (v.videoWidth && v.videoHeight) setSize({ w: v.videoWidth, h: v.videoHeight })
            }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" onLoad={e => { const i = e.currentTarget; if (i.naturalWidth) setSize({ w: i.naturalWidth, h: i.naturalHeight }) }} />
        )}
        {preview && el && <CaptionOverlay preview={preview} video={el} />}
        {picking && <div className="qy-pick" onClick={pickAt} role="button" aria-label="Tap the spot to change"><span>Tap the spot</span></div>}
        {point && <span className="qy-dot" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} aria-hidden="true" />}
        {el && !picking && <BigPlay key={`play:${src}`} video={el} />}
      </div>
      {el && <Transport video={el} duration={duration} preview={preview} hasSound={hasSound} />}
    </div>
  )
}

/** A big play button until the video first plays or is scrolled (then it would cover the captions or
 *  the end card the user jumped to); clicking the video always toggles. */
function BigPlay({ video }: { video: HTMLVideoElement }) {
  const paused = usePaused(video)
  const [fresh, setFresh] = useState(true)
  useEffect(() => {
    const done = () => setFresh(false)
    video.addEventListener('play', done)
    video.addEventListener('seeked', done)
    return () => { video.removeEventListener('play', done); video.removeEventListener('seeked', done) }
  }, [video])
  const toggle = () => { if (video.paused) void video.play().catch(() => {}); else video.pause() }
  return (
    <button type="button" className={'qy-big' + (paused && fresh ? '' : ' playing')} onClick={toggle} aria-label={paused ? 'Play' : 'Pause'} tabIndex={-1}>
      <span><Play aria-hidden="true" /></span>
    </button>
  )
}

function usePaused(v: HTMLVideoElement) {
  const [paused, setPaused] = useState(true)
  useEffect(() => {
    const on = () => setPaused(v.paused)
    on()
    v.addEventListener('play', on)
    v.addEventListener('pause', on)
    return () => { v.removeEventListener('play', on); v.removeEventListener('pause', on) }
  }, [v])
  return paused
}

// ─── Live captions + end card ───────────────────────────────────────────

function CaptionOverlay({ preview, video: v }: { preview: CaptionPreview; video: HTMLVideoElement }) {
  const [at, setAt] = useState({ chunk: -1, word: -1, card: false })
  const cardRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let raf = 0
    const update = () => {
      const t = v.currentTime
      const c = captionAt(preview.chunks, t)
      const card = !!preview.card && t >= preview.card.start && t < preview.card.end + 0.05
      setAt(s => (s.chunk === c.chunk && s.word === c.word && s.card === card ? s : { ...c, card }))
      const el = cardRef.current
      if (el && preview.card) {
        const f = endCardFrame(t - preview.card.start)
        el.style.setProperty('--dim', String(f.dim))
        el.style.setProperty('--pill', String(f.pill))
        el.style.setProperty('--scale', String(f.scale))
        el.style.setProperty('--title', String(f.title))
        el.style.setProperty('--lift', String(f.lift))
      }
    }
    const loop = () => { update(); raf = requestAnimationFrame(loop) }
    const onPlay = () => { cancelAnimationFrame(raf); loop() }
    const onStop = () => { cancelAnimationFrame(raf); update() }
    v.addEventListener('play', onPlay)
    v.addEventListener('pause', onStop)
    v.addEventListener('seeked', onStop)
    v.addEventListener('loadeddata', onStop)
    if (v.paused) update(); else loop()
    return () => {
      cancelAnimationFrame(raf)
      v.removeEventListener('play', onPlay)
      v.removeEventListener('pause', onStop)
      v.removeEventListener('seeked', onStop)
      v.removeEventListener('loadeddata', onStop)
    }
  }, [preview, v])

  const c = preview.cap
  const k = preview.card
  const chunk = at.chunk >= 0 ? preview.chunks[at.chunk] : null
  return (
    <div className="qy-over" style={LOOK} aria-hidden="true">
      {k && (
        // Always mounted (hidden outside its window) so the frame loop can set its variables.
        <div ref={cardRef} className="qy-card" data-on={at.card ? 'true' : 'false'}>
          <div className="qy-dim" />
          {k.title && (
            <p className="qy-title" style={{
              fontSize: `${k.titleFont * 100}cqw`, lineHeight: k.line, bottom: `${k.titleBottom * 100}%`,
              ['--rise' as string]: `${k.rise * 100}cqw`, ['--tsh' as string]: `${k.titleShadow * 100}cqw`,
            } as CSSProperties}>{k.title}</p>
          )}
          <div className="qy-pill" style={{
            width: `${k.pillW * 100}cqw`, height: `${k.pillH * 100}cqw`, top: `${k.cy * 100}%`,
            ['--shade' as string]: `${k.shade * 100}cqw`,
          } as CSSProperties}>
            <span style={{ fontSize: `${k.ctaFont * 100}cqw`, lineHeight: k.line }}>{k.cta}</span>
          </div>
        </div>
      )}
      {chunk && (
        <p key={at.chunk} className="qy-cap" style={{
          fontSize: `${c.font * 100}cqw`, lineHeight: c.line, bottom: `${c.bottom * 100}%`,
          left: `${c.side * 100}cqw`, right: `${c.side * 100}cqw`,
          ['--o' as string]: `${c.outline * 100}cqw`, ['--s' as string]: `${c.shadow * 100}cqw`,
        } as CSSProperties}>
          {chunk.words.map((wd, i) => <span key={i} className={i === at.word ? 'on' : undefined}>{wd.text}{i < chunk.words.length - 1 ? ' ' : ''}</span>)}
        </p>
      )}
    </div>
  )
}

// ─── Transport: play, time, the timeline with the voice and the end card ─

// The <video> is a DOM element we drive, not React state: these write to it from event handlers.
function setVideoTime(v: HTMLVideoElement, t: number) { v.currentTime = t }
function flipMuted(v: HTMLVideoElement): boolean { v.muted = !v.muted; return v.muted }

function Transport({ video: v, duration, preview, hasSound }: {
  video: HTMLVideoElement
  duration: number
  preview: CaptionPreview | null
  hasSound: boolean
}) {
  const paused = usePaused(v)
  const [muted, setMuted] = useState(v.muted)
  const headRef = useRef<HTMLSpanElement | null>(null)
  const timeRef = useRef<HTMLSpanElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const d = duration > 0 ? duration : 1

  useEffect(() => {
    let raf = 0
    const paint = () => {
      const t = v.currentTime
      if (headRef.current) headRef.current.style.left = `${Math.min(100, (t / d) * 100)}%`
      if (timeRef.current) timeRef.current.textContent = `${fmt(t)} / ${fmt(d)}`
      trackRef.current?.setAttribute('aria-valuenow', String(Math.round(t)))
    }
    const loop = () => { paint(); raf = requestAnimationFrame(loop) }
    const onPlay = () => { cancelAnimationFrame(raf); loop() }
    const onStop = () => { cancelAnimationFrame(raf); paint() }
    v.addEventListener('play', onPlay)
    v.addEventListener('pause', onStop)
    v.addEventListener('seeked', onStop)
    v.addEventListener('timeupdate', onStop)
    paint()
    return () => {
      cancelAnimationFrame(raf)
      v.removeEventListener('play', onPlay)
      v.removeEventListener('pause', onStop)
      v.removeEventListener('seeked', onStop)
      v.removeEventListener('timeupdate', onStop)
    }
  }, [v, d])

  const toggle = () => { if (v.paused) void v.play().catch(() => {}); else v.pause() }
  const seekTo = (t: number, play: boolean) => {
    setVideoTime(v, Math.min(Math.max(0, t), Math.max(0, d - 0.05)))
    if (play) void v.play().catch(() => {})
    else v.pause()
  }
  const seekFrom = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect()
    if (!r) return
    seekTo(((clientX - r.left) / r.width) * d, false)
  }
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / d) * 100))}%`
  const speech = preview?.speech ?? null
  const card = preview?.card ?? null

  return (
    <div className="qy-trans">
      <button type="button" className="qy-pp" onClick={toggle} aria-label={paused ? 'Play' : 'Pause'}>
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>
      <div className="qy-tl">
        <div
          ref={trackRef}
          className="qy-track"
          role="slider"
          tabIndex={0}
          aria-label="Position in the video"
          aria-valuemin={0}
          aria-valuemax={Math.round(d)}
          aria-valuenow={0}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); seekFrom(e.clientX) }}
          onPointerMove={e => { if (e.buttons & 1) seekFrom(e.clientX) }}
          onKeyDown={e => {
            if (e.key === 'ArrowRight') { e.preventDefault(); seekTo(v.currentTime + 0.5, false) }
            if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo(v.currentTime - 0.5, false) }
          }}
        >
          {speech && <span className="qy-span voice" style={{ left: pct(speech.start), width: `calc(${pct(speech.end)} - ${pct(speech.start)})` }} />}
          {preview?.chunks.map((c, i) => <span key={i} className="qy-tick" style={{ left: pct(c.start) }} />)}
          {card && <span className="qy-span card" style={{ left: pct(card.start), width: `calc(${pct(card.end)} - ${pct(card.start)})` }} />}
          <span ref={headRef} className="qy-ph" />
        </div>
        <div className="qy-tl-row">
          <span ref={timeRef} className="qy-time">0:00 / {fmt(d)}</span>
          {speech && <button type="button" className="qy-jump voice" onClick={() => seekTo(Math.max(0, speech.start - 0.15), true)}>Captions</button>}
          {card && <button type="button" className="qy-jump qy-jump-end" onClick={() => seekTo(card.start + 0.7, false)}>End card</button>}
        </div>
      </div>
      {hasSound && (
        <button type="button" className="qy-pp ghost" onClick={() => setMuted(flipMuted(v))} aria-label={muted ? 'Sound on' : 'Sound off'}>
          {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
      )}
    </div>
  )
}

// ─── The music bed plays along with the preview ────────────────────────

function useMusic(v: HTMLVideoElement | null, bed: MusicBed | null) {
  useEffect(() => {
    if (!v || !bed || bed === 'none') return
    const a = new Audio(`/qads/music/${bed}.m4a`)
    a.volume = 0.55
    a.preload = 'auto'
    const sync = () => {
      if (!Number.isFinite(a.duration) || a.duration <= 0) { a.currentTime = v.currentTime; return }
      a.currentTime = v.currentTime % a.duration
    }
    const onPlay = () => { sync(); void a.play().catch(() => {}) }
    const onPause = () => a.pause()
    const onSeek = () => sync()
    // A looped video jumps back to 0: follow it.
    const onTime = () => { if (!v.paused && Math.abs(a.currentTime - v.currentTime) > 0.35) sync() }
    v.addEventListener('play', onPlay)
    v.addEventListener('pause', onPause)
    v.addEventListener('seeked', onSeek)
    v.addEventListener('timeupdate', onTime)
    if (!v.paused) onPlay()
    return () => {
      a.pause()
      a.src = ''
      v.removeEventListener('play', onPlay)
      v.removeEventListener('pause', onPause)
      v.removeEventListener('seeked', onSeek)
      v.removeEventListener('timeupdate', onTime)
    }
  }, [v, bed])
}
