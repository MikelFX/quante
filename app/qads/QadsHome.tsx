'use client'

// The /qads homepage hero (owner 2026-12-09, after lucin.ai's layout: a big character photo behind
// the headline, the models named under it, the live composer on top and a strip of models below).
// The photo is ours: the presenter of our own Qads ad, a frame of a Character video made with Qads
// (public/qads/home/hero-character.webp). Only real Qads models are named
// (lib/qads/model-line.ts). Nothing here moves with animations off or reduced motion, and the strip
// stops off screen.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AudioLines, Captions, Check, Clapperboard, Image as ImageIcon, ImagePlus, Music2, PenLine, Sparkles, UserRound } from 'lucide-react'
import { QADS_MODEL_HEADLINE, QADS_MODEL_LINE, type QadsModel } from '@/lib/qads/model-line'

/** The character of our own Qads ad (a Character video Qads made): full bleed on phones, a tall
 *  panel beside the words on wider screens. */
export function QadsHeroPhoto({ locale = 'en' }: { locale?: 'cs' | 'en' }) {
  return (
    <div className="qh-photo">
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed, already-sized hero image */}
      <img src="/qads/home/hero-character.webp" alt="" width={1080} height={1920} fetchPriority="high" decoding="async" />
      {/* what she is: a frame of a Character ad made with Qads — said plainly, never a stock photo */}
      <p className="qh-cap">
        <span className="qh-cap-px" aria-hidden="true" />
        <b>Character</b>
        <span>{locale === 'cs' ? 'Záběr z reklamy vytvořené v Qads' : 'A frame of an ad made with Qads'}</span>
        <small>9:16</small>
      </p>
    </div>
  )
}

/** What one Generate gives, as the Quante hero's ticks — only what the code does (§13u, §13v, §13x, §13zc). */
export function QadsHeroChecks({ locale = 'en' }: { locale?: 'cs' | 'en' }) {
  const items = locale === 'cs'
    ? ['9:16, 4:5, 1:1 i 16:9', 'Hlas, hudba a titulky', 'Levný náhled 720p, finál 1080p', 'Soubory označené jako AI']
    : ['9:16, 4:5, 1:1 and 16:9', 'Voice, music and captions', 'Cheap 720p preview, 1080p final', 'Files marked as AI-made']
  return (
    <ul className="qh-checks">
      {items.map(t => <li key={t}><i aria-hidden="true"><Check /></i>{t}</li>)}
    </ul>
  )
}

/** Four steps from a photo to a finished ad, each with a small picture of that step. Only what the
 *  code does: Claude sees the photos and writes the scene, the copy and the narrator's line sized to
 *  the clip (§13u); a cheap preview, then the 1080p final (§13v); voice, music, captions and the
 *  call to action (§13u, §13x). No price is typed here. */
export function QadsHowItWorks({ locale = 'en' }: { locale?: 'cs' | 'en' }) {
  const cs = locale === 'cs'
  const steps = cs
    ? [
        { t: 'Fotka produktu', p: 'Nahrajte 1 až 4 fotky. Žádné nové focení, stačí fotka, kterou už máte.' },
        { t: 'Scéna, text a hlas', p: 'Claude se na fotky podívá a napíše scénu, text reklamy a větu pro hlas přesně na délku klipu.' },
        { t: 'Video', p: 'Nejdřív levný náhled v 720p. Když se vám líbí, jedním klikem necháte stejné zadání vyrobit ve finálním 1080p.' },
        { t: 'Hotová reklama', p: 'Na přání přidáme hlas, hudbu, titulky a výzvu k akci. Stáhnete MP4 ve formátech, které si vyberete.' },
      ]
    : [
        { t: 'A product photo', p: 'Add 1 to 4 photos. No new shoot, the one you already have will do.' },
        { t: 'Scene, copy and voice', p: 'Claude looks at the photos and writes the scene, the ad copy and a narrator line sized to the clip.' },
        { t: 'Video', p: 'A cheap 720p preview first. When you like it, one click renders the same brief as the 1080p final.' },
        { t: 'A finished ad', p: 'Voice, music, captions and a call to action on request. Download the MP4 in the formats you picked.' },
      ]
  return (
    <section className="qh-how" aria-labelledby="qh-how-h">
      <div className="qh-sec-head">
        <p className="lbl"><b>01</b>{cs ? 'Jak to funguje' : 'How it works'}</p>
        <h2 id="qh-how-h" className="qh-sec-h">{cs ? <>Od fotky k reklamě <em>ve čtyřech krocích.</em></> : <>From a photo to an ad <em>in four steps.</em></>}</h2>
      </div>
      <ol className="qh-steps">
        {steps.map((s, i) => (
          <li key={s.t} className="qh-step glass">
            <div className="qh-step-pic" aria-hidden="true">{STEP_PIC[i](cs)}</div>
            <span className="qh-step-n">{String(i + 1).padStart(2, '0')}</span>
            <h3>{s.t}</h3>
            <p>{s.p}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The small picture of each step: drawn, except the frame of a real Qads ad in step 3. */
const STEP_PIC: ((cs: boolean) => ReactNode)[] = [
  (cs) => (
    <div className="qp-drop">
      <span className="qp-drop-ic"><ImagePlus /></span>
      <span className="qp-drop-t">{cs ? 'Přetáhněte fotku' : 'Drop a photo'}</span>
      <span className="qp-slots"><i className="on" /><i /><i /><i /></span>
    </div>
  ),
  (cs) => (
    <div className="qp-script">
      <span className="qp-row"><b>{cs ? 'Scéna' : 'Scene'}</b><i style={{ width: '82%' }} /><i style={{ width: '64%' }} /></span>
      <span className="qp-row"><b>{cs ? 'Text' : 'Copy'}</b><i style={{ width: '74%' }} /></span>
      <span className="qp-row go"><b>{cs ? 'Hlas' : 'Voice'}</b><i style={{ width: '88%' }} /><i style={{ width: '40%' }} /></span>
    </div>
  ),
  (cs) => (
    <div className="qp-video">
      {/* eslint-disable-next-line @next/next/no-img-element -- a 432 px poster of our own Qads ad */}
      <img src="/qads/demo/branka-zamek.webp" alt="" loading="lazy" decoding="async" />
      <span className="qp-q"><b>720p</b>{cs ? 'náhled' : 'preview'}</span>
      <span className="qp-q fin"><b>1080p</b>{cs ? 'finál' : 'final'}</span>
    </div>
  ),
  (cs) => (
    <div className="qp-done">
      <span className="qp-wave">{WAVE.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</span>
      <span className="qp-chips">
        <span><AudioLines />{cs ? 'Hlas' : 'Voice'}</span>
        <span><Music2 />{cs ? 'Hudba' : 'Music'}</span>
        <span><Captions />{cs ? 'Titulky' : 'Captions'}</span>
      </span>
      <span className="qp-mp4">MP4 · 9:16 · 4:5 · 1:1 · 16:9</span>
    </div>
  ),
]
const WAVE = [22, 48, 30, 66, 40, 82, 56, 34, 70, 44, 92, 60, 38, 74, 50, 28, 62, 36, 54, 26]

/** "Seedance 2.5, Wan 3.0, Higgsfield, Qwen Image 3 and Claude in one place." */
export function QadsHeroSub({ locale = 'en' }: { locale?: 'cs' | 'en' }) {
  const names = [...QADS_MODEL_HEADLINE]
  const last = names.pop()
  // the claim first, then the models as a line of spec chips (they used to open one long generic sentence)
  return (
    <>
      <p className="qh-sub">
        {locale === 'cs'
          ? 'Přidejte fotku produktu. Za pár minut máte hotovou reklamu s hlasem, hudbou a titulky, bez natáčení a bez agentury.'
          : 'Add a product photo. In minutes you have a finished ad with voice, music and captions, with no shoot and no agency.'}
      </p>
      <p className="qh-stack" aria-label={locale === 'cs' ? `Modely: ${names.join(', ')} a ${last}` : `Models: ${names.join(', ')} and ${last}`}>
        <span aria-hidden="true">{locale === 'cs' ? 'Na jednom místě' : 'In one place'}</span>
        {[...names, last].map(n => <b key={n} aria-hidden="true">{n}</b>)}
      </p>
    </>
  )
}

const ICON: Record<QadsModel['kind'], typeof Clapperboard> = {
  video: Clapperboard, image: ImageIcon, edit: Sparkles, character: UserRound, text: PenLine,
}

/** The models Qads renders with, gliding past under the composer. */
export function QadsModelStrip({ locale = 'en' }: { locale?: 'cs' | 'en' }) {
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
    <div className="qh-models-wrap">
      <p className="qh-models-h"><span>{locale === 'cs' ? 'Modely v Qads' : 'Models in Qads'}</span></p>
      <div ref={ref} className="qh-models" data-still={onScreen ? undefined : ''} role="region" aria-label={locale === 'cs' ? 'Modely, se kterými Qads pracuje' : 'Models Qads uses'}>
        <div className="qh-models-track">{row(0)}{row(1)}</div>
      </div>
    </div>
  )
}
