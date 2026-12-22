'use client'
import { useEffect, useRef, useState } from 'react'
import type { Locale } from '@/content/assetra/modules'

// The 20-second loop at the top of the hero's brief panel (owner 2026-12-21: „krátké demo video přímo
// do hero sekce… prompt → hotový obchod by ukázal výsledek dřív, než člověk něco napíše“). Made by us,
// for free: a scene page stepped frame by frame (Playwright → ffmpeg; source in project files
// quante-uvod-5-napadu/zdroj/video/hero.html) around real screenshots of Maison Sève, one of our own
// test stores that Quante generated (§13zv). The brief is the one in the store card's „Postavit
// podobný“ and the hero chip „Parfémy“; the build is sped up and the video says so.
// Light: a poster first and nothing else; the video file is chosen and loaded only after mount, only
// while on screen, never with reduced motion, animations off or Save-Data (the poster stays). A
// button pauses it (moving content over 5 s needs one).
// `tag` sits on the video (the loop's own bar says „sped up“); `cap` is what a screen reader hears.
const COPY = {
  cs: { tag: 'Ukázka · Maison Sève', cap: 'Ukázka: z jedné věty obchod Maison Sève, zrychleno.', pause: 'Zastavit ukázku', play: 'Přehrát ukázku' },
  en: { tag: 'Sample · Maison Sève', cap: 'A sample: one sentence becomes the Maison Sève store, sped up.', pause: 'Pause the sample', play: 'Play the sample' },
  de: { tag: 'Beispiel · Maison Sève', cap: 'Ein Beispiel: Aus einem Satz wird der Shop Maison Sève, beschleunigt.', pause: 'Beispiel anhalten', play: 'Beispiel abspielen' },
  ru: { tag: 'Пример · Maison Sève', cap: 'Пример: из одного предложения получается магазин Maison Sève, ускорено.', pause: 'Остановить пример', play: 'Воспроизвести пример' },
} as const

export const heroLoopSrc = (locale: Locale, small: boolean) => `/quante/hero/loop-${locale}${small ? '-m' : ''}.mp4`
export const heroLoopPoster = (locale: Locale) => `/quante/hero/loop-${locale}.webp`

export function HeroLoop({ locale = 'cs' }: { locale?: Locale }) {
  const c = COPY[locale]
  const box = useRef<HTMLElement | null>(null)
  const video = useRef<HTMLVideoElement | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
    if (calm || saveData || typeof IntersectionObserver === 'undefined') return
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting)
      if (e.isIntersecting) setSrc((s) => s ?? heroLoopSrc(locale, window.matchMedia('(max-width: 760px)').matches))
    }, { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [locale])

  useEffect(() => {
    const v = video.current
    if (!v || !src) return
    if (visible && !paused) v.play().catch(() => {})
    else v.pause()
  }, [src, visible, paused])

  return (
    <figure className="q-hl" ref={box}>
      <div className="q-hl-f">
        <video ref={video} className="q-hl-v" src={src ?? undefined} poster={heroLoopPoster(locale)} muted loop playsInline
          preload="none" width={960} height={480} aria-hidden="true" tabIndex={-1} />
        {src && (
          <button type="button" className="q-hl-pp" onClick={() => setPaused((p) => !p)} aria-label={paused ? c.play : c.pause} aria-pressed={paused}>
            <span aria-hidden="true">{paused ? '▶' : '❚❚'}</span>
          </button>
        )}
      </div>
      <figcaption><span aria-hidden="true">{c.tag}</span><span className="vh">{c.cap}</span></figcaption>
    </figure>
  )
}
