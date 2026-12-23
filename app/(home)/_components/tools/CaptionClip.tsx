'use client'
import { useHomeT } from '@/content/home-i18n/client'
import { useEffect, useRef, useState } from 'react'
import { CAPTION_LOOK } from '@/lib/qads/captions/model'
import { captionAt, captionPreview, endCardFrame } from '@/lib/qads/captions/preview'

// Captions over our own clip, drawn by the very rules that burn them into a finished ad
// (lib/qads/captions): line breaks, sizes, the highlighted word and the end card. The narrator's line
// next to it lights up word by word with the same clock, the clip's own time.
const SECONDS = 5
const TEXT = 'This is Mist. Thrown by hand, for slow mornings.'
const P = captionPreview({ text: TEXT, language: 'en', clipSeconds: SECONDS, width: 432, height: 768, captions: true, cta: 'See the mugs', title: 'Mist mug' })
const WORDS = P.chunks.flatMap((c) => c.words)
const STILL = 1.4

export function CaptionClip() {
  const { t: tr } = useHomeT()
  const ref = useRef<HTMLVideoElement>(null)
  const [t, setT] = useState(STILL)
  useEffect(() => {
    const v = ref.current
    if (!v || document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let id: ReturnType<typeof setInterval> | undefined
    const io = new IntersectionObserver(([e]) => {
      clearInterval(id)
      if (!e.isIntersecting) return v.pause()
      v.play().catch(() => {})
      id = setInterval(() => { if (!v.paused) setT(v.currentTime % SECONDS) }, 60)
    }, { threshold: 0.3 })
    io.observe(v)
    return () => { clearInterval(id); io.disconnect() }
  }, [])
  const { chunk, word } = captionAt(P.chunks, t)
  const { cap, card } = P
  const q = (x: number) => `${(x * 100).toFixed(3)}cqw`
  const end = card && t >= card.start ? endCardFrame((t - card.start) / Math.max(0.01, card.end - card.start)) : null
  const spoken = WORDS.filter((w) => w.start <= t).length
  return (
    <div className="cm-cap">
      <figure>
        <video ref={ref} src="/samples/hlina-mlha.mp4" poster="/samples/hlina-mlha.webp" width={432} height={768} muted loop playsInline preload="none" aria-label={tr('A stoneware mug on a wooden table, with captions')} />
        <div className="over" aria-hidden="true">
          {chunk >= 0 && !end && (
            <p style={{ bottom: `${cap.bottom * 100}%`, insetInline: q(cap.side), fontSize: q(cap.font), lineHeight: cap.line, color: CAPTION_LOOK.text, WebkitTextStroke: `${q(cap.outline * 2)} ${CAPTION_LOOK.outline}` }}>
              {P.chunks[chunk].words.map((w, i) => <span key={i} style={i === word ? { color: CAPTION_LOOK.highlight } : undefined}>{w.text} </span>)}
            </p>
          )}
          {end && card && (
            <>
              <i style={{ background: '#000', opacity: end.dim * CAPTION_LOOK.dim }} />
              <b style={{ bottom: `${card.titleBottom * 100}%`, fontSize: q(card.titleFont), lineHeight: card.line, opacity: end.title }}>{card.title}</b>
              <u style={{ top: `${card.cy * 100}%`, width: q(card.pillW), height: q(card.pillH), fontSize: q(card.ctaFont), opacity: end.pill, transform: `translate(-50%, -50%) scale(${end.scale})`, background: CAPTION_LOOK.pill, color: CAPTION_LOOK.pillText }}>{card.cta}</u>
            </>
          )}
        </div>
      </figure>
      <blockquote>
        <p>{WORDS.map((w, i) => <span key={i} className={i < spoken ? 'on' : undefined}>{w.text} </span>)}</p>
        <div className="time" aria-hidden="true">{WORDS.map((w, i) => <i key={i} className={i < spoken ? 'on' : undefined} style={{ left: `${(w.start / SECONDS) * 100}%`, width: `${((w.end - w.start) / SECONDS) * 100}%` }} />)}<u style={{ left: `${(t / SECONDS) * 100}%` }} /></div>
      </blockquote>
    </div>
  )
}
