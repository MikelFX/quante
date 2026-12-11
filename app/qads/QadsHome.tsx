'use client'

// The /qads homepage hero (owner 2026-12-09, after lucin.ai's layout: a big character photo behind
// the headline, the models named under it, the live composer on top and a strip of models below).
// The photo is ours: the presenter of our own Qads ad, a frame of a Character video made with Qads
// (public/qads/home/hero-character.webp). Only real Qads models are named
// (lib/qads/model-line.ts). Nothing here moves with animations off or reduced motion, and the strip
// stops off screen.

import { useEffect, useRef, useState } from 'react'
import { Clapperboard, Image as ImageIcon, PenLine, Sparkles, UserRound } from 'lucide-react'
import { QADS_MODEL_HEADLINE, QADS_MODEL_LINE, type QadsModel } from '@/lib/qads/model-line'

/** The character of our own Qads ad (a Character video Qads made): full bleed on phones, a tall
 *  panel beside the words on wider screens. */
export function QadsHeroPhoto() {
  return (
    <div className="qh-photo" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed, already-sized hero image */}
      <img src="/qads/home/hero-character.webp" alt="" width={1080} height={1920} fetchPriority="high" decoding="async" />
    </div>
  )
}

/** "Seedance 2.5, Wan 3.0, Higgsfield, Qwen Image 3 and Claude in one place." */
export function QadsHeroSub({ locale = 'en' }: { locale?: 'cs' | 'en' }) {
  const names = [...QADS_MODEL_HEADLINE]
  const last = names.pop()
  return (
    <p className="qh-sub">
      {locale === 'cs'
        ? `${names.join(', ')} a ${last} na jednom místě. Přidejte fotku produktu a za pár minut máte hotovou reklamu s hlasem a titulky.`
        : `${names.join(', ')} and ${last} in one place. Add a product photo and get a finished ad, with voice and captions, in minutes.`}
    </p>
  )
}

const ICON: Record<QadsModel['kind'], typeof Clapperboard> = {
  video: Clapperboard, image: ImageIcon, edit: Sparkles, character: UserRound, text: PenLine,
}

/** The models Qads renders with, gliding past under the composer. */
export function QadsModelStrip() {
  const ref = useRef<HTMLDivElement | null>(null)
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const row = (copy: number) => (
    <ul className="qh-models-row" aria-hidden={copy > 0 ? true : undefined}>
      {QADS_MODEL_LINE.map(m => {
        const Icon = ICON[m.kind]
        return (
          <li key={m.slug}>
            <span className="qh-models-ic"><Icon aria-hidden="true" /></span>
            <b>{m.name}</b>
            <small>{m.does}</small>
          </li>
        )
      })}
    </ul>
  )
  return (
    <div ref={ref} className="qh-models" data-still={onScreen ? undefined : ''} role="region" aria-label="Models Qads uses">
      <div className="qh-models-track">{row(0)}{row(1)}</div>
    </div>
  )
}
