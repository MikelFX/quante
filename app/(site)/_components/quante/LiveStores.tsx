'use client'
import { useEffect, useState } from 'react'
import { quanteApp, type Locale } from '@/content/assetra/modules'

import { StorePreview } from '../ModuleVisual'
import { STORE_SPEED } from '@/content/assetra/store-speed'
import { clsText, seconds } from '@/lib/mobile-speed'

// The overview: "stores built in Quante". Owner 2026-12-10: three sample stores in one layout
// said the opposite of what Quante is; 2026-12-11: „jedna tmavá technická a jedna luxusní ukázka
// vedle HLÍNY, třeba AXIOM a Maison Sève“ — and the hero's example chips match these three. HLÍNA
// is the sample store the walk above uses (drawn, labelled „Ukázka“, no address); Axiom and Maison
// Sève are stores Quante really generated and that run (our own test stores, screenshots in
// public/quante/stores/, taken 2026-12-10 / 2026-12-11; the fine print says so). Real customers'
// stores come only from the public registry their owners listed them in (GET /api/agent/v1/shops)
// and are added after ours.
interface Shop { name: string; description: string; url: string; products: number; currency: string | null }

interface Showcase {
  id: 'hlina' | 'axiom' | 'seve'
  name: string
  /** null = a drawn sample, not a running store */
  url: string | null
  text: string
  traits: readonly string[]
  brief: string
}

const SHOWCASE_URL = { axiom: 'https://axiom.stores.quantecode.com', seve: 'https://maison-s-ve.stores.quantecode.com' } as const

const COPY = {
  cs: {
    made: 'Vygenerováno v Quante',
    sample: 'Ukázka',
    live: 'Živý obchod',
    products: (n: number) => (n === 1 ? '1 produkt' : n >= 2 && n <= 4 ? `${n} produkty` : `${n} produktů`),
    open: 'Otevřít obchod',
    build: 'Postavit podobný',
    shot: (name: string) => `Snímek obchodu ${name} na počítači`,
    phone: (name: string) => `Obchod ${name} na telefonu`,
    scroll: 'Najeďte myší na snímek a projedete celou stránku.',
    speed: 'Rychlost na mobilu',
    speedHow: (date: string, v: string, runs: number) => `Rychlost na mobilu jsme změřili ${date} nástrojem Google Lighthouse ${v} v mobilním profilu (simulovaný běžný telefon na pomalém 4G), medián z ${runs} měření úvodní stránky. Skóre je ze 100; LCP je čas, kdy se ukáže hlavní obsah (dobré do 2,5 s), CLS jak moc stránka při načítání poskočí (dobré do 0,1). HLÍNA nemá vlastní adresu, proto ji neměříme. Stejné měření pro váš obchod udělá Qgent.`,
    fine: 'Axiom a Maison Sève jsou naše testovací obchody: celé je vygenerovalo Quante ze zadání na pár vět, včetně textů a produktů. HLÍNA je ukázka, na které výše procházíme moduly. Nejsou to obchody zákazníků; ty sem přibývají z veřejného registru, do kterého je zapsali jejich majitelé.',
    showcase: [
      { id: 'hlina', name: 'HLÍNA', url: null, text: 'Ručně točená keramika z Vysočiny. Světlý, klidný obchod s velkými fotkami a cenami v korunách.', traits: ['Světlý', 'Klidný', 'CZK'], brief: 'Ručně točenou keramiku z naší dílny na Vysočině. Pro lidi, kteří mají rádi klidný domov a věci na roky.' },
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Herní klávesnice a myši. Tmavý technický obchod se specifikacemi u každého produktu.', traits: ['Tmavý', 'Strojové písmo', 'USD'], brief: 'Herní klávesnice a myši pro hráče, kteří řeší každou milisekundu. Technický, tmavý obchod se specifikacemi.' },
      { id: 'seve', name: 'Maison Sève', url: SHOWCASE_URL.seve, text: 'Parfémy z dílny v Grasse. Luxusní obchod se vzdušnou typografií, patkovým písmem a dárkovou sadou.', traits: ['Luxusní', 'Patkové písmo', 'EUR'], brief: 'Ručně míchané parfémy z malé dílny v Provence, šest vůní a dárková sada. Pro lidi, kteří chtějí vůni, ne značku.' },
    ] as readonly Showcase[],
  },
  en: {
    made: 'Generated in Quante',
    sample: 'Sample',
    live: 'Live store',
    products: (n: number) => (n === 1 ? '1 product' : `${n} products`),
    open: 'Open the store',
    build: 'Build one like it',
    shot: (name: string) => `The ${name} store on a computer`,
    phone: (name: string) => `The ${name} store on a phone`,
    scroll: 'Hover a picture to scroll through the whole page.',
    speed: 'Speed on a phone',
    speedHow: (date: string, v: string, runs: number) => `We measured speed on a phone on ${date} with Google Lighthouse ${v} in its mobile profile (a simulated mid-range phone on slow 4G), the median of ${runs} runs of the home page. The score is out of 100; LCP is when the main content appears (good under 2.5 s), CLS how much the page jumps while loading (good under 0.1). HLÍNA has no address of its own, so it is not measured. Qgent runs the same check on your store.`,
    fine: 'Axiom and Maison Sève are our own test stores: Quante generated all of each from a brief of a few sentences, texts and products included. HLÍNA is the sample we walk through the modules above. They are not customers’ stores; those arrive here from the public registry their owners listed them in.',
    showcase: [
      { id: 'hlina', name: 'HLÍNA', url: null, text: 'Hand-thrown ceramics from the Czech highlands. A light, calm store with big photos and prices in crowns.', traits: ['Light', 'Calm', 'CZK'], brief: 'Hand-thrown ceramics from our own workshop. For people who like a calm home and things that last.' },
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Gaming keyboards and mice. A dark, technical store with specs on every product.', traits: ['Dark', 'Monospace', 'USD'], brief: 'Gaming keyboards and mice for players who count every millisecond. A dark, technical store with specs.' },
      { id: 'seve', name: 'Maison Sève', url: SHOWCASE_URL.seve, text: 'Perfumes from an atelier in Grasse. A luxury store with airy serif type and a discovery set.', traits: ['Luxury', 'Serif', 'EUR'], brief: 'Hand-blended perfumes from a small atelier in Provence, six scents and a discovery set. For people who want a scent, not a brand.' },
    ] as readonly Showcase[],
  },
} as const

/** How many registry stores the section adds after ours. */
const SLOTS = 3

/** A store from the registry, cleaned: an https address and a name, or nothing. */
export function cleanShop(raw: unknown): Shop | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (typeof o.name !== 'string' || typeof o.url !== 'string') return null
  let url: URL
  try { url = new URL(o.url) } catch { return null }
  const name = o.name.trim().slice(0, 60)
  if (url.protocol !== 'https:' || !name) return null
  return {
    name,
    description: typeof o.description === 'string' ? o.description.trim().slice(0, 140) : '',
    url: url.origin,
    products: typeof o.products === 'number' && o.products > 0 ? Math.floor(o.products) : 0,
    currency: typeof o.currency === 'string' ? o.currency.slice(0, 3) : null,
  }
}

const DATE = (iso: string, locale: Locale) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale === 'cs' ? 'cs-CZ' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Measured, never typed: content/assetra/store-speed.ts comes from scripts/store-speed.mjs. */
function Speed({ id, locale, label }: { id: 'axiom' | 'seve'; locale: Locale; label: string }) {
  const m = STORE_SPEED.stores[id]
  return (
    <dl className="q-ls-speed" aria-label={label}>
      <div><dt>{label}</dt><dd><b>{m.score}</b>/100</dd></div>
      <div><dt>LCP</dt><dd>{seconds(m.lcp, locale)}</dd></div>
      <div><dt>CLS</dt><dd>{clsText(m.cls, locale)}</dd></div>
    </dl>
  )
}

const startWith = (brief: string) => `${quanteApp.start}?goal=new&brief=${encodeURIComponent(brief)}`
const ours = new Set<string>(Object.values(SHOWCASE_URL))

export function LiveStores({ locale = 'cs' }: { locale?: Locale }) {
  const c = COPY[locale]
  const [shops, setShops] = useState<Shop[]>([])
  useEffect(() => {
    const ctl = new AbortController()
    // Same path on both hosts: /api/* answers on the website and on the app host.
    fetch(`/api/agent/v1/shops?limit=${SLOTS + 2}`, { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list = Array.isArray(j?.shops) ? (j.shops as unknown[]).map(cleanShop).filter((s): s is Shop => !!s && !ours.has(s.url)) : []
        if (list.length) setShops(list.slice(0, SLOTS))
      })
      .catch(() => {})
    return () => ctl.abort()
  }, [])
  return (
    <>
      <div className="q-ls">
        {c.showcase.map((s) => (
          <article key={s.id} className="q-ls-card q-ls-show glass" data-store={s.id}>
            {s.url ? (
              <a className="q-ls-shot" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${c.open}: ${s.name}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, sized here */}
                <img className="q-ls-page" src={`/quante/stores/${s.id}-page.webp`} width={720} height={1700} alt={c.shot(s.name)} loading="lazy" decoding="async" />
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, sized here */}
                <img className="q-ls-phone" src={`/quante/stores/${s.id}-phone.webp`} width={260} height={562} alt={c.phone(s.name)} loading="lazy" decoding="async" />
                <span className="q-ls-tag">{c.made}</span>
              </a>
            ) : (
              <div className="q-ls-shot q-ls-sample">
                <StorePreview id="hlina" locale={locale} />
                <span className="q-ls-tag">{c.sample}</span>
              </div>
            )}
            <div className="q-ls-body">
              <div className="q-ls-head">
                <h3>{s.name}</h3>
                {s.url && <span className="q-ls-url">{s.url.replace(/^https:\/\//, '')}</span>}
              </div>
              <p>{s.text}</p>
              <ul className="q-ls-traits">{s.traits.map((t) => <li key={t}>{t}</li>)}</ul>
              {s.id !== 'hlina' && <Speed id={s.id} locale={locale} label={c.speed} />}
              <div className="q-ls-acts">
                {s.url && <a className="q-ls-go" href={s.url} target="_blank" rel="noopener noreferrer">{c.open}<span aria-hidden="true">↗</span></a>}
                <a className={s.url ? 'q-ls-go alt' : 'q-ls-go'} href={startWith(s.brief)}>{c.build}<span aria-hidden="true">→</span></a>
              </div>
            </div>
          </article>
        ))}
        {shops.map((s) => (
          <article key={s.url} className="q-ls-card q-ls-real glass spot">
            <div className="q-ls-body">
              <span className="q-ls-tag live">{c.live}</span>
              <div className="q-ls-head">
                <h3>{s.name}</h3>
                <span className="q-ls-url">{s.url.replace(/^https:\/\//, '')}</span>
              </div>
              <p>{s.description || (s.products ? c.products(s.products) : '')}</p>
              <a className="q-ls-go" href={s.url} target="_blank" rel="noopener noreferrer">{c.open}<span aria-hidden="true">↗</span></a>
            </div>
          </article>
        ))}
      </div>
      <p className="fine q-ls-hint">{c.scroll}</p>
      <p className="fine">{c.fine} {c.speedHow(DATE(STORE_SPEED.measured, locale), STORE_SPEED.lighthouse, STORE_SPEED.stores.axiom.runs)}</p>
    </>
  )
}
