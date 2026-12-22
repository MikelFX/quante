'use client'

// Qads ad links and the orders they bring (2026-12-07, CLAUDE.md §13zd). Every finished version gets
// a row on its card — the orders its link brought, or the offer to make one — and a sheet that builds
// the link live (lib/qads/ad-link.ts): pick the network and the page, copy, paste it into the ad. The
// store remembers the click (only after the shopper accepts cookies) and the order says which ad
// brought it (store_orders.attribution).

import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Link2, ShoppingBag } from 'lucide-react'
import { AD_NETWORKS, AD_NETWORK_IDS, buildAdLink, cleanDestination, explainAdLink, type AdNetwork, type AdVersion } from '@/lib/qads/ad-link'
import type { MoneySum, OrderTally } from '@/lib/attribution/model'
import { Field, Seg } from './QadsKit'

export interface SalesView {
  /** false: the orders table can't record ads yet (migration not run). */
  ready: boolean
  total: OrderTally
  items: Record<string, OrderTally>
}

/** The orders a generation's links brought; null while loading or when it can't be read. */
export function useAdSales(generationId: string | null, enabled: boolean): SalesView | null {
  const [sales, setSales] = useState<{ id: string; view: SalesView } | null>(null)
  useEffect(() => {
    if (!generationId || !enabled) return
    let live = true
    fetch(`/api/qads/generations/${generationId}/sales`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((d: SalesView | null) => { if (live && d && d.total) setSales({ id: generationId, view: d }) })
      .catch(() => {})
    return () => { live = false }
  }, [generationId, enabled])
  return sales && sales.id === generationId ? sales.view : null
}

export function money(m: MoneySum): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: m.currency, maximumFractionDigits: m.cents % 100 ? 2 : 0 }).format(m.cents / 100)
  } catch {
    return `${(m.cents / 100).toFixed(2)} ${m.currency}`
  }
}

const orderWord = (n: number) => `${n} order${n === 1 ? '' : 's'}`

/** "5 orders · 2 450 Kč" — for the results header. */
export function salesLine(t: OrderTally): string {
  return [orderWord(t.orders), t.revenue.map(money).join(' + ')].filter(Boolean).join(' · ')
}

/** The row on a finished card: what the ad's link brought, or the offer to make the link. */
export function AdLinkRow({ tally, onOpen }: { tally: OrderTally | null; onOpen: () => void }) {
  if (tally && tally.orders > 0) {
    return (
      <div className="qa-row on">
        <ShoppingBag aria-hidden="true" />
        <span className="qa-row-t">
          <b>{salesLine(tally)}</b>
          <small>from this ad’s link{tally.paid < tally.orders ? ` · ${tally.paid} paid` : ''}</small>
        </span>
        <button type="button" onClick={onOpen}>Link</button>
      </div>
    )
  }
  return (
    <div className="qa-row">
      <Link2 aria-hidden="true" />
      <span className="qa-row-t">
        <b>Ad link</b>
        <small>See the orders this ad brings</small>
      </span>
      <button type="button" onClick={onOpen}>Get link</button>
    </div>
  )
}

interface TargetView {
  productName: string
  stores: Array<{ id: string; name: string; origin: string }>
  store: string | null
  productPath: string | null
}

type Page = 'product' | 'home' | 'own'
const NETWORK_KEY = 'qads:adlink:network:v1'

function rememberedNetwork(): AdNetwork {
  try {
    const v = localStorage.getItem(NETWORK_KEY)
    return v && (AD_NETWORK_IDS as string[]).includes(v) ? (v as AdNetwork) : 'meta'
  } catch {
    return 'meta'
  }
}

/** The sheet: a mock of the ad as people will see it on the left, the link and its parts on the right. */
export function AdLinkStudio({ generationId, productName, version, mediaUrl, sales }: {
  generationId: string
  productName: string
  version: AdVersion
  mediaUrl: string | null
  sales: SalesView | null
}) {
  // The sheet opens on a click, never on the server: the remembered network can be read at once.
  const [network, setNetworkState] = useState<AdNetwork>(rememberedNetwork)
  const setNetwork = (n: AdNetwork) => {
    setNetworkState(n)
    try { localStorage.setItem(NETWORK_KEY, n) } catch { /* private mode */ }
  }
  const [storeId, setStoreId] = useState<string | null>(null)
  const [target, setTarget] = useState<TargetView | null>(null)
  const [failedFor, setFailedFor] = useState<string | null>(null)
  const [page, setPage] = useState<Page>('product')
  const [own, setOwn] = useState('')
  const [copied, setCopied] = useState(false)

  const query = storeId ? `?store=${encodeURIComponent(storeId)}` : ''
  useEffect(() => {
    let live = true
    fetch(`/api/qads/generations/${generationId}/ad-link${query}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: TargetView) => { if (live) { setTarget(d); setFailedFor(null) } })
      .catch(() => { if (live) setFailedFor(query) })
    return () => { live = false }
  }, [generationId, query])
  const loadError = failedFor === query

  const stores = target?.stores ?? []
  const store = stores.find(s => s.id === target?.store) ?? null
  // No live store, or "another address": the merchant types where the ad leads.
  const effectivePage: Page = !store ? 'own' : page === 'product' && !target?.productPath ? 'home' : page
  const destination = effectivePage === 'own' || !store
    ? own
    : store.origin + (effectivePage === 'product' && target?.productPath ? target.productPath : '/')
  const link = useMemo(
    () => (destination ? buildAdLink({ destination, network, generationId, version, productName }) : null),
    [destination, network, generationId, version, productName],
  )
  const parts = link ? explainAdLink(link) : []
  const shown = link ? new URL(link) : destination ? cleanDestination(destination) : null
  const ownBad = effectivePage === 'own' && own.trim().length > 0 && !link
  const tally = sales?.items[version.id] ?? null

  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // No clipboard access: the link is selectable in the box.
    }
  }

  const net = AD_NETWORKS[network]
  const storeName = store?.name ?? (shown ? shown.hostname.replace(/^www\./, '') : 'Your store')
  const ratio = version.format.replace(':', ' / ')

  return (
    <div className="qy-grid">
      <div className="qy-left">
        {/* What the ad will look like where it runs: who posts it, the picture, where the tap leads. */}
        <figure className="qa-mock" style={{ ['--r' as string]: ratio }} data-net={network}>
          <figcaption className="qa-mock-h">
            <span className="qa-av" aria-hidden="true">{storeName.slice(0, 1).toUpperCase()}</span>
            <span className="qa-mock-who"><b>{storeName}</b><small>Sponsored · {net.label}</small></span>
          </figcaption>
          <div className="qa-mock-m">
            {mediaUrl && (version.kind === 'video'
              ? <video src={mediaUrl} muted loop playsInline autoPlay preload="metadata" />
              /* eslint-disable-next-line @next/next/no-img-element */
              : <img src={mediaUrl} alt="" />)}
          </div>
          <div className="qa-mock-f">
            <span className="qa-mock-url">{shown ? `${shown.hostname.replace(/^www\./, '')}${shown.pathname === '/' ? '' : shown.pathname}` : 'your page'}</span>
            <span className="qa-mock-cta">Shop now</span>
          </div>
        </figure>
      </div>
      <div className="qy-side">
        <header className="qy-head">
          <h2 className="qy-h">Ad link</h2>
          <p className="qy-sub">{version.kind === 'video' ? 'Video' : 'Photo'} · {version.format} · version {version.variantIdx + 1}</p>
        </header>
        <div className="qy-body">
          <section className={'qa-stats' + (tally && tally.orders > 0 ? ' on' : '')} aria-live="polite">
            {sales && !sales.ready ? (
              <p className="qa-stats-n">Order counting isn’t switched on yet. The link already works; its orders show here once it is.</p>
            ) : tally && tally.orders > 0 ? (
              <>
                <p className="qa-stats-big"><ShoppingBag aria-hidden="true" />{orderWord(tally.orders)}</p>
                <p className="qa-stats-money">{tally.revenue.map(money).join(' + ')}</p>
                <p className="qa-stats-n">{tally.paid === tally.orders ? 'All paid.' : `${tally.paid} paid, the rest cash on delivery or bank transfer on its way.`}</p>
              </>
            ) : (
              <p className="qa-stats-n"><b>No orders from this link yet.</b> When someone taps the ad and buys, the order shows up here and on your Dashboard.</p>
            )}
          </section>

          <Field label="Where will the ad run?" hint="sets utm_source and utm_medium">
            <Seg
              label="Ad network"
              value={network}
              onChange={setNetwork}
              size="sm"
              options={AD_NETWORK_IDS.map(id => ({ id, label: AD_NETWORKS[id].short, title: AD_NETWORKS[id].label }))}
            />
          </Field>

          <Field label="Where does it lead?" hint={store ? store.origin.replace(/^https:\/\//, '') : undefined}>
            {loadError && <p className="qa-note">Your stores could not be read. Type the address instead.</p>}
            {stores.length > 1 && (
              <Seg label="Store" value={store?.id ?? ''} onChange={id => { setStoreId(id); setPage('product') }} size="sm" options={stores.map(s => ({ id: s.id, label: s.name }))} />
            )}
            {store && (
              <Seg
                label="Page"
                value={effectivePage}
                onChange={setPage}
                size="sm"
                wide
                options={[
                  ...(target?.productPath ? [{ id: 'product' as const, label: 'Product page' }] : []),
                  { id: 'home' as const, label: 'Home page' },
                  { id: 'own' as const, label: 'Another address' },
                ]}
              />
            )}
            {store && !target?.productPath && target && (
              <p className="qa-note">No product called “{productName}” in {store.name}, so the ad opens the home page.</p>
            )}
            {(effectivePage === 'own' || !store) && (
              <>
                <input
                  className="qk-input"
                  type="url"
                  inputMode="url"
                  placeholder="https://your-shop.com/product"
                  value={own}
                  onChange={e => setOwn(e.target.value)}
                  aria-invalid={ownBad || undefined}
                  aria-label="Address the ad opens"
                />
                <p className={'qa-note' + (ownBad ? ' bad' : '')}>
                  {ownBad
                    ? 'That isn’t a web address. Start with https://'
                    : target && stores.length === 0
                      ? 'Orders are counted in your stores made here. Publish a store to link it here, or use your own site’s address for your analytics.'
                      : 'Orders are counted when the address is one of your stores made here.'}
                </p>
              </>
            )}
          </Field>

          <Field label="Your link" hint={link ? 'paste it into the ad' : undefined}>
            <div className={'qa-link' + (link ? '' : ' empty')}>
              <code>{link ?? (target || loadError ? 'Pick where the ad leads.' : 'Loading your stores…')}</code>
            </div>
            {parts.length > 0 && (
              <ul className="qa-parts">
                {parts.map(p => (
                  <li key={p.key}><code>{p.key}={p.value}</code><span>{p.means}</span></li>
                ))}
              </ul>
            )}
          </Field>
        </div>
        <footer className="qy-foot">
          <button type="button" className="qz-b primary qy-go" onClick={() => void copy()} disabled={!link}>
            <span>{copied ? 'Copied' : 'Copy the link'}</span>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </button>
          <p className="qy-foot-n">Paste it in {net.where}. An order counts when the shopper accepted cookies in your store.</p>
        </footer>
      </div>
    </div>
  )
}
