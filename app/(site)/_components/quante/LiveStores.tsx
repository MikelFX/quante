'use client'
import { useEffect, useState } from 'react'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import { StorePreview, type SampleStoreId } from '../ModuleVisual'

// The overview: "stores built in Quante" (owner 2026-12-09, in place of the agents strip). Real
// stores come only from the public registry their owners listed them in (GET /api/agent/v1/shops,
// lib/agent-shops — name, address and product count the store itself publishes). Nothing is typed
// here as a customer's store: the cards drawn from our own briefs carry the „Ukázka“ label and
// lead to the wizard with that brief filled, never to a made-up address.
interface Shop { name: string; description: string; url: string; products: number; currency: string | null }

const COPY = {
  cs: {
    live: 'Živý obchod',
    sample: 'Ukázka',
    products: (n: number) => (n === 1 ? '1 produkt' : n >= 2 && n <= 4 ? `${n} produkty` : `${n} produktů`),
    open: 'Otevřít obchod',
    build: 'Postavit podobný',
    fine: 'Živé obchody sem přibývají z veřejného registru, do kterého je zapsali jejich majitelé. Karty se štítkem Ukázka jsou naše ukázková zadání, ne obchody zákazníků.',
    samples: [
      { id: 'hlina', name: 'HLÍNA', text: 'Ručně točená keramika. Obchod, na kterém ukazujeme všechny moduly výše.', brief: 'Ručně točenou keramiku z naší dílny na Vysočině. Pro lidi, kteří mají rádi klidný domov a věci na roky.' },
      { id: 'zrno', name: 'ZRNO', text: 'Pražírna výběrové kávy s předplatným.', brief: 'Čerstvě praženou výběrovou kávu, i jako předplatné. Pro domácí baristy a malé kanceláře.' },
      { id: 'list', name: 'LIST', text: 'Sypané čaje z malých zahrad.', brief: 'Sypané čaje z malých zahrad a čajové nádobí. Pro lidi, kteří si čaj rádi připraví v klidu.' },
    ],
  },
  en: {
    live: 'Live store',
    sample: 'Sample',
    products: (n: number) => (n === 1 ? '1 product' : `${n} products`),
    open: 'Open the store',
    build: 'Build one like it',
    fine: 'Live stores arrive here from the public registry their owners listed them in. Cards labelled Sample are our own example briefs, not customers’ stores.',
    samples: [
      { id: 'hlina', name: 'HLÍNA', text: 'Hand-thrown ceramics. The store every module above is shown on.', brief: 'Hand-thrown ceramics from our own workshop. For people who like a calm home and things that last.' },
      { id: 'zrno', name: 'ZRNO', text: 'A specialty coffee roastery with subscriptions.', brief: 'Freshly roasted specialty coffee, also as a subscription. For home baristas and small offices.' },
      { id: 'list', name: 'LIST', text: 'Loose-leaf tea from small gardens.', brief: 'Loose-leaf tea from small gardens, and teaware. For people who like to make tea slowly.' },
    ],
  },
} as const

/** How many cards the section shows; real stores first, samples fill the rest. */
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

export function LiveStores({ locale = 'cs' }: { locale?: Locale }) {
  const c = COPY[locale]
  const [shops, setShops] = useState<Shop[]>([])
  useEffect(() => {
    const ctl = new AbortController()
    // Same path on both hosts: /api/* answers on the website and on the app host.
    fetch(`/api/agent/v1/shops?limit=${SLOTS}`, { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list = Array.isArray(j?.shops) ? (j.shops as unknown[]).map(cleanShop).filter((s): s is Shop => !!s) : []
        if (list.length) setShops(list.slice(0, SLOTS))
      })
      .catch(() => {})
    return () => ctl.abort()
  }, [])
  const samples = c.samples.slice(0, Math.max(0, SLOTS - shops.length))
  return (
    <>
      <div className="q-ls">
        {shops.map((s) => (
          <article key={s.url} className="q-ls-card q-ls-real glass spot">
            <div className="q-ls-top">
              <span className="q-ls-tag live">{c.live}</span>
              <b className="q-ls-mark" aria-hidden="true">{s.name.slice(0, 1).toUpperCase()}</b>
              <span className="q-ls-url">{s.url.replace(/^https:\/\//, '')}</span>
            </div>
            <div className="q-ls-body">
              <h3>{s.name}</h3>
              <p>{s.description || (s.products ? c.products(s.products) : '')}</p>
              <a className="q-ls-go" href={s.url} target="_blank" rel="noopener noreferrer">{c.open}<span aria-hidden="true">↗</span></a>
            </div>
          </article>
        ))}
        {samples.map((s) => (
          <article key={s.id} className="q-ls-card glass spot">
            <div className="q-ls-pv">
              <StorePreview id={s.id as SampleStoreId} locale={locale} />
              <span className="q-ls-tag">{c.sample}</span>
            </div>
            <div className="q-ls-body">
              <h3>{s.name}</h3>
              <p>{s.text}</p>
              <a className="q-ls-go" href={startWith(s.brief)}>{c.build}<span aria-hidden="true">→</span></a>
            </div>
          </article>
        ))}
      </div>
      <p className="fine">{c.fine}</p>
    </>
  )
}
