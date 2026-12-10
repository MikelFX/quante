'use client'
import { useEffect, useState } from 'react'
import { quanteApp, type Locale } from '@/content/assetra/modules'

// The overview: "stores built in Quante". Owner 2026-12-10: the three sample stores (HLÍNA, ZRNO,
// LIST) looked like one template, which says the opposite of what Quante is — show the stores
// Quante really generated (Axiom, Mamut) so the range is visible. Their pictures are screenshots of
// the running stores (public/quante/stores/, taken 2026-12-10), they are our own test stores and
// the fine print says so. Real customers' stores come only from the public registry their owners
// listed them in (GET /api/agent/v1/shops) and are added after ours.
interface Shop { name: string; description: string; url: string; products: number; currency: string | null }

interface Showcase {
  id: 'axiom' | 'mamut'
  name: string
  url: string
  text: string
  traits: readonly string[]
  brief: string
}

const SHOWCASE_URL = { axiom: 'https://axiom.stores.quantecode.com', mamut: 'https://mamut.stores.quantecode.com' } as const

const COPY = {
  cs: {
    made: 'Vygenerováno v Quante',
    live: 'Živý obchod',
    products: (n: number) => (n === 1 ? '1 produkt' : n >= 2 && n <= 4 ? `${n} produkty` : `${n} produktů`),
    open: 'Otevřít obchod',
    build: 'Postavit podobný',
    shot: (name: string) => `Snímek obchodu ${name} na počítači`,
    phone: (name: string) => `Obchod ${name} na telefonu`,
    scroll: 'Najeďte myší na snímek a projedete celou stránku.',
    fine: 'Axiom a Mamut jsou naše testovací obchody: celé je vygenerovalo Quante ze zadání na pár vět, včetně textů, recenzí a produktů. Nejsou to obchody zákazníků. Obchody zákazníků sem přibývají z veřejného registru, do kterého je zapsali jejich majitelé.',
    yours: { title: 'Váš bude jiný', text: 'Vzhled, písmo, barvy i rozvržení vybírá Quante podle zadání, žádná šablona.', cta: 'Popsat svůj obchod' },
    showcase: [
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Herní klávesnice a myši. Tmavý technický obchod se specifikacemi u každého produktu.', traits: ['Tmavý', 'Strojové písmo', 'USD'], brief: 'Herní klávesnice a myši pro hráče, kteří řeší každou milisekundu. Technický, tmavý obchod se specifikacemi.' },
      { id: 'mamut', name: 'Mamut', url: SHOWCASE_URL.mamut, text: 'Dřevěné hračky z Brna. Hravý, teplý obchod s patkovým písmem a barevnými dlaždicemi.', traits: ['Světlý', 'Patkové písmo', 'EUR'], brief: 'Dřevěné hračky z naší dílny v Brně. Pro rodiče, kteří chtějí hračky, co vydrží. Hravý a teplý obchod.' },
    ] as readonly Showcase[],
  },
  en: {
    made: 'Generated in Quante',
    live: 'Live store',
    products: (n: number) => (n === 1 ? '1 product' : `${n} products`),
    open: 'Open the store',
    build: 'Build one like it',
    shot: (name: string) => `The ${name} store on a computer`,
    phone: (name: string) => `The ${name} store on a phone`,
    scroll: 'Hover a picture to scroll through the whole page.',
    fine: 'Axiom and Mamut are our own test stores: Quante generated all of each from a brief of a few sentences, texts, reviews and products included. They are not customers’ stores. Customers’ stores arrive here from the public registry their owners listed them in.',
    yours: { title: 'Yours will look different', text: 'Look, type, colours and layout are chosen by Quante from the brief. No template.', cta: 'Describe your store' },
    showcase: [
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Gaming keyboards and mice. A dark, technical store with specs on every product.', traits: ['Dark', 'Monospace', 'USD'], brief: 'Gaming keyboards and mice for players who count every millisecond. A dark, technical store with specs.' },
      { id: 'mamut', name: 'Mamut', url: SHOWCASE_URL.mamut, text: 'Wooden toys from Brno. A playful, warm store with a serif face and colourful tiles.', traits: ['Light', 'Serif', 'EUR'], brief: 'Wooden toys from our workshop in Brno. For parents who want toys that last. A playful, warm store.' },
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
          <article key={s.id} className={`q-ls-card q-ls-show glass spot`} data-store={s.id}>
            <a className="q-ls-shot" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${c.open}: ${s.name}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, sized here */}
              <img className="q-ls-page" src={`/quante/stores/${s.id}-page.webp`} width={720} height={1700} alt={c.shot(s.name)} loading="lazy" decoding="async" />
              {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, sized here */}
              <img className="q-ls-phone" src={`/quante/stores/${s.id}-phone.webp`} width={260} height={562} alt={c.phone(s.name)} loading="lazy" decoding="async" />
              <span className="q-ls-tag">{c.made}</span>
            </a>
            <div className="q-ls-body">
              <div className="q-ls-head">
                <h3>{s.name}</h3>
                <span className="q-ls-url">{s.url.replace(/^https:\/\//, '')}</span>
              </div>
              <p>{s.text}</p>
              <ul className="q-ls-traits">{s.traits.map((t) => <li key={t}>{t}</li>)}</ul>
              <div className="q-ls-acts">
                <a className="q-ls-go" href={s.url} target="_blank" rel="noopener noreferrer">{c.open}<span aria-hidden="true">↗</span></a>
                <a className="q-ls-go sec" href={startWith(s.brief)}>{c.build}<span aria-hidden="true">→</span></a>
              </div>
            </div>
          </article>
        ))}
        <article className="q-ls-card q-ls-yours glass spot">
          <div className="q-ls-body">
            <span className="q-ls-swatch" aria-hidden="true"><i /><i /><i /></span>
            <h3>{c.yours.title}</h3>
            <p>{c.yours.text}</p>
            <a className="q-ls-go" href={`${quanteApp.start}?goal=new`}>{c.yours.cta}<span aria-hidden="true">→</span></a>
          </div>
        </article>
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
      <p className="fine">{c.fine}</p>
    </>
  )
}
