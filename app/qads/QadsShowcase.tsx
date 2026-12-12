'use client'

// The look of /qads (owner 2026-12-05: "like Higgsfield — nice look, nice animations"):
//   • QadsHeroFan — a fan of finished ads above the headline, dealt in on arrival, spreads on hover.
//   • QadsStyleGallery — "Explore styles": one card per style with a real result; videos play while
//     hovered (mouse) or while on screen (touch, at most 3); "Use this style" sets the composer.
// Media are our own seed ads (public/qads, public/catalog-demo) — never a customer's upload.
// With animations off (data-motion) or reduced motion nothing moves and videos rest on posters.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowUpRight, Image as ImageIcon, Play, Sparkles, UserRound, Video } from 'lucide-react'
import { QADS_STYLES, type QadsStyleId } from '@/lib/qads/styles'

type Media = { kind: 'video' | 'image'; src: string; poster?: string; ratio: string }

const C = '/qads/community/'
const D = '/qads/demo/'
const K = '/catalog-demo/'

const FAN: { media: Media; tag: string }[] = [
  { media: { kind: 'image', src: C + 'photo-lighter.webp', ratio: '1 / 1' }, tag: 'Lifestyle' },
  { media: { kind: 'video', src: D + 'branka-zamek.mp4', poster: D + 'branka-zamek.webp', ratio: '9 / 16' }, tag: 'Character' },
  { media: { kind: 'video', src: C + 'video-keyboard.mp4', poster: C + 'video-keyboard.webp', ratio: '9 / 16' }, tag: 'Cinematic' },
  { media: { kind: 'video', src: C + 'video-wheel.mp4', poster: C + 'video-wheel.webp', ratio: '9 / 16' }, tag: 'Studio' },
  { media: { kind: 'image', src: K + 'serum.jpg', ratio: '1 / 1' }, tag: 'Packshot' },
]

/** One sample per style. */
const STYLE_MEDIA: Record<QadsStyleId, Media> = {
  packshot: { kind: 'video', src: C + 'video-wheel.mp4', poster: C + 'video-wheel.webp', ratio: '4 / 5' },
  lifestyle: { kind: 'image', src: C + 'photo-lighter.webp', ratio: '4 / 5' },
  ugc: { kind: 'video', src: D + 'branka-aplikace.mp4', poster: D + 'branka-aplikace.webp', ratio: '4 / 5' },
  cinematic: { kind: 'video', src: C + 'video-keyboard.mp4', poster: C + 'video-keyboard.webp', ratio: '4 / 5' },
  minimal: { kind: 'image', src: K + 'vaza.jpg', ratio: '4 / 5' },
}
/** A still per style for the composer's style picker (the video's poster, or the photo). */
export const STYLE_THUMB = Object.fromEntries(
  Object.entries(STYLE_MEDIA).map(([id, m]) => [id, m.poster ?? m.src]),
) as Record<QadsStyleId, string>
const CHARACTER_MEDIA: Media = { kind: 'video', src: D + 'branka-zamek.mp4', poster: D + 'branka-zamek.webp', ratio: '4 / 5' }

type Filter = 'all' | 'video' | 'image' | 'character'

/** Czech words for the gallery (the style ids, labels and prompts stay in lib/qads/styles.ts). */
const STYLE_CS: Record<string, { label: string; text: string }> = {
  packshot: { label: 'Studiový packshot', text: 'Čistý studiový záběr na jednoduchém pozadí, nic neruší.' },
  lifestyle: { label: 'Lifestyle', text: 'Produkt ve skutečném prostředí, přirozené světlo, ruce v záběru.' },
  ugc: { label: 'UGC / autentické', text: 'Vypadá, jako by to natočil zákazník na mobil, trochu živelně.' },
  cinematic: { label: 'Filmové', text: 'Světlo jako ve filmu, hluboké stíny, prémiová nálada.' },
  minimal: { label: 'Minimal / editorial', text: 'Vzdušná kompozice, hodně prázdného místa, jeden barevný akcent.' },
  character: { label: 'Character', text: 'AI tvůrce drží váš produkt a mluví o něm, se synchronizovanými rty.' },
}

const REDUCE = '(prefers-reduced-motion: reduce)'
function subscribeMotion(cb: () => void) {
  const obs = new MutationObserver(cb)
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] })
  const mq = window.matchMedia(REDUCE)
  mq.addEventListener('change', cb)
  return () => { obs.disconnect(); mq.removeEventListener('change', cb) }
}
const noSubscribe = () => () => {}

/** True when the site setting or the OS asks for no motion. */
export function useStill(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => document.documentElement.dataset.motion === 'off' || window.matchMedia(REDUCE).matches,
    () => false,
  )
}

/** Plays a video only while `on`; otherwise rests on its poster (first frame). */
function Clip({ media, on, eager }: { media: Media; on: boolean; eager?: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (on) void v.play().catch(() => {})
    else v.pause()
  }, [on])
  if (media.kind === 'image') {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={media.src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" />
  }
  return <video ref={ref} src={media.src} poster={media.poster} muted loop playsInline preload={eager ? 'auto' : 'none'} aria-hidden="true" />
}

export function QadsHeroFan({ leaving = false }: { leaving?: boolean }) {
  const still = useStill()
  // its videos play only while the fan is on screen: scrolled away, three decoders would keep running
  const ref = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setShown(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={'qx-fan' + (still ? ' still' : '') + (leaving ? ' leaving' : '')} aria-hidden="true">
      {FAN.map((c, i) => (
        <figure key={c.tag} className={'qx-fan-c' + (i === 2 ? ' mid' : '')} style={{ ['--i' as string]: i - 2, ['--a' as string]: Math.abs(i - 2) }}>
          <Clip media={c.media} on={!still && !leaving && shown && c.media.kind === 'video'} eager={i === 2} />
          <figcaption>{c.media.kind === 'video' ? <Play /> : <ImageIcon />}{c.tag}</figcaption>
        </figure>
      ))}
    </div>
  )
}

export function QadsStyleGallery({ current, onUseStyle, onCharacter, locale = 'en' }: {
  current: QadsStyleId
  onUseStyle: (id: QadsStyleId) => void
  onCharacter: () => void
  locale?: 'cs' | 'en'
}) {
  const cs = locale === 'cs'
  const still = useStill()
  const [filter, setFilter] = useState<Filter>('all')
  const [hover, setHover] = useState<string | null>(null)
  const [inView, setInView] = useState<string[]>([])
  // Touch screens have no hover: there the cards on screen play instead. `armed` = hydrated, so
  // the fade-in never hides cards from a page without JavaScript.
  const touch = useSyncExternalStore(noSubscribe, () => window.matchMedia('(hover: none)').matches, () => false)
  const armed = useSyncExternalStore(noSubscribe, () => true, () => false)
  const gridRef = useRef<HTMLDivElement | null>(null)

  // Cards fade in as they arrive — from their first pixel on screen, so a card scrolled into view is
  // never a blank space (owner 2026-12-07: „vizuály nejsou načtené, když scrolluju“); on touch the
  // videos well in view (max 3) play.
  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    const seen = new Set<string>()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).dataset.id!
        if (e.isIntersecting) e.target.classList.add('in')
        if (e.intersectionRatio >= 0.35) seen.add(id)
        else seen.delete(id)
      }
      setInView([...seen].slice(0, 3))
    }, { threshold: [0, 0.35] })
    grid.querySelectorAll<HTMLElement>('.qx-card').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [filter])

  const cards = [
    ...QADS_STYLES.map(s => ({ id: s.id as string, label: cs ? STYLE_CS[s.id].label : s.label, text: cs ? STYLE_CS[s.id].text : s.description, media: STYLE_MEDIA[s.id], character: false })),
    { id: 'character', label: 'Character', text: cs ? STYLE_CS.character.text : 'An AI creator holds your product and talks about it, lip-synced.', media: CHARACTER_MEDIA, character: true },
  ].map((c, n) => ({ ...c, n })).filter(c => filter === 'all' || (filter === 'character' ? c.character : !c.character && c.media.kind === filter))

  const playing = (id: string) => !still && (touch ? inView.includes(id) : hover === id)

  return (
    <section className={'qx-gal' + (still ? ' still' : '') + (armed ? ' armed' : '')} aria-labelledby="qx-gal-h">
      <div className="qx-gal-head">
        <div className="qx-gal-title">
          <p className="lbl"><b>02</b>{cs ? 'Styly' : 'Styles'}</p>
          <h2 id="qx-gal-h" className="qx-gal-h">{cs ? 'Vyberte styl' : 'Explore styles'}</h2>
          <p className="qx-gal-sub">{cs
            ? 'Každý styl je hotové zadání pro světlo, kameru a prostředí. Klikněte a composer nahoře se nastaví.'
            : 'Each style is a ready brief for light, camera and setting. Click one and the composer above is set.'}</p>
        </div>
        <div className="qx-filters" role="group" aria-label={cs ? 'Zobrazit' : 'Show'}>
          {([['all', cs ? 'Vše' : 'All', Sparkles], ['video', 'Video', Video], ['image', cs ? 'Fotka' : 'Photo', ImageIcon], ['character', 'Character', UserRound]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}><Icon aria-hidden="true" />{label}</button>
          ))}
        </div>
      </div>
      <div ref={gridRef} className="qx-grid">
        {cards.map((c, i) => (
          <article
            key={c.id}
            data-id={c.id}
            className={'qx-card glass spot' + (!c.character && current === c.id ? ' qx-on' : '')}
            style={{ ['--qx-d' as string]: `${(i % 3) * 70}ms` }}
            onMouseEnter={() => setHover(c.id)}
            onMouseLeave={() => setHover(h => (h === c.id ? null : h))}
          >
            <div className="qx-media" style={{ aspectRatio: c.media.ratio }}>
              <Clip media={c.media} on={playing(c.id)} />
              <span className="qx-kind">{c.media.kind === 'video' ? <><Video aria-hidden="true" />Video</> : <><ImageIcon aria-hidden="true" />{cs ? 'Fotka' : 'Photo'}</>}</span>
              {!c.character && current === c.id && <span className="qx-cur">{cs ? 'Vybráno' : 'Selected'}</span>}
            </div>
            <div className="qx-body">
              <span className="qx-n" aria-hidden="true">{String(c.n + 1).padStart(2, '0')}</span>
              <h3>{c.label}</h3>
              <p>{c.text}</p>
              <button
                type="button"
                className="qx-use"
                onClick={() => (c.character ? onCharacter() : onUseStyle(c.id as QadsStyleId))}
              >
                {c.character ? (cs ? 'Vytvořit Character reklamu' : 'Make a Character ad') : (cs ? 'Použít tento styl' : 'Use this style')}<ArrowUpRight aria-hidden="true" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
