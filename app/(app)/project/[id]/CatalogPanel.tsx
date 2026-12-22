'use client'

// Studio → Products → Catalog (CLAUDE.md §13r): find products from Quante's dropship suppliers and
// add them to the store. The supplier ships every paid order with these products straight to the
// customer; the merchant never holds the goods. Adding writes a new draft version (live after
// Publish). "In your store" lists the catalog products, price alerts and what went to suppliers.
//
// Layout: filter sidebar (categories, brands, suppliers, wholesale price, stock) + product grid +
// a detail drawer with photos, description and a live profit calculator. On narrow screens the
// sidebar becomes a row of category chips and a "Filters" toggle.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Package, Search, X } from 'lucide-react'
import type { StoreProduct } from '@/types/store-code'

interface Card {
  id: string; name: string; brand: string; category: string; image: string | null
  wholesale: number; suggested: number; margin: number; currency: string
  stock: number | null; available: boolean; dispatchDays: number | null
  supplier: { id: string; name: string; shipsTo: string[]; demo?: boolean }
}
interface Detail extends Card { description: string; images: string[] }
interface Facet { name: string; count: number }
interface Supplier { id: string; name: string; products: number; demo?: boolean }
interface Result { setUp: boolean; admin?: boolean; items: Card[]; total: number; suppliers: Supplier[]; facets?: { categories: Facet[]; brands: Facet[] } }
interface Link { productId: string; supplierProductId: string; supplier: string; wholesale: number; wholesaleNow: number; priceAlert: boolean; available: boolean; stock: number | null }
interface SupOrder { id: string; orderId: string; supplier: string; status: string; trackingCode: string | null; trackingUrl: string | null; error: string | null; createdAt: string }

const PAGE = 24
const STATUS: Record<string, string> = { creating: 'Sending', sent: 'With the supplier', failed: 'Not sent, we try again', shipped: 'Shipped', cannot: 'They cannot ship it' }
const SORTS: Array<[string, string]> = [['relevance', 'Most in stock'], ['price-asc', 'Cheapest first'], ['price-desc', 'Most expensive first'], ['name', 'Name']]

const money = (n: number, c: string) => `${n.toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} ${c === 'CZK' ? 'Kč' : c}`

const parts = (category: string) => category.split(/[|>]/).map((s) => s.trim()).filter(Boolean)

function FacetList({ title, items, value, onPick, all }: { title: string; items: Facet[]; value: string; onPick: (v: string) => void; all: string }) {
  return (
    <section className="ct-facet">
      <p>{title}</p>
      <button data-on={value === '' || undefined} onClick={() => onPick('')}>{all}</button>
      {items.map((f) => (
        <button key={f.name} data-on={value === f.name || undefined} onClick={() => onPick(value === f.name ? '' : f.name)}>
          <span>{f.name}</span><small>{f.count}</small>
        </button>
      ))}
    </section>
  )
}

export function CatalogPanel({ projectId, currency, onClose, onAdded }: {
  projectId: string
  currency: string
  onClose: () => void
  onAdded: (product: StoreProduct) => void
}) {
  const [tab, setTab] = useState<'find' | 'mine'>('find')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [brand, setBrand] = useState('')
  const [supplier, setSupplier] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [inStock, setInStock] = useState(true)
  const [sort, setSort] = useState('relevance')
  const [page, setPage] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [facets, setFacets] = useState<{ categories: Facet[]; brands: Facet[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [photo, setPhoto] = useState(0)
  const [price, setPrice] = useState('')
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState<Set<string>>(new Set())
  const [mine, setMine] = useState<{ setUp: boolean; links: Link[]; orders: SupOrder[] } | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [narrow, setNarrow] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)')
    const on = () => setNarrow(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const search = useCallback(async (nextPage: number, withFacets = false) => {
    setLoading(true); setError(null)
    const p = new URLSearchParams({ q, page: String(nextPage), currency, sort })
    if (category) p.set('category', category)
    if (brand) p.set('brand', brand)
    if (supplier) p.set('supplier', supplier)
    if (inStock) p.set('inStock', '1')
    if (minPrice.trim()) p.set('minPrice', minPrice.trim())
    if (maxPrice.trim()) p.set('maxPrice', maxPrice.trim())
    if (withFacets) p.set('facets', '1')
    try {
      const res = await fetch(`/api/catalog?${p}`)
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error ?? 'Search failed.')
      setResult(body); setPage(nextPage)
      if (body.facets) setFacets(body.facets)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed.')
    } finally {
      setLoading(false)
    }
  }, [q, category, brand, supplier, inStock, minPrice, maxPrice, sort, currency])

  // Filters and sort apply at once; the text search on Enter / the button. The first run (on open)
  // also loads the sidebar counts. Deferred: the search sets state as it starts.
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => { search(0, !opened); setOpened(true) }, 0)
    return () => clearTimeout(t)
  }, [category, brand, supplier, inStock, sort]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadMine = useCallback(() => {
    fetch(`/api/projects/${projectId}/catalog`).then((r) => r.json()).then(setMine).catch(() => setMine({ setUp: true, links: [], orders: [] }))
  }, [projectId])
  useEffect(() => {
    const t = setTimeout(loadMine, 0)
    return () => clearTimeout(t)
  }, [loadMine])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (detail) setDetail(null); else onClose() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detail, onClose])

  const inStore = useMemo(() => new Set([...(mine?.links ?? []).map((l) => l.supplierProductId), ...added]), [mine, added])

  async function open(c: Card) {
    setDetail({ ...c, description: '', images: c.image ? [c.image] : [] }); setPhoto(0); setPrice(String(c.suggested)); setError(null)
    try {
      const res = await fetch(`/api/catalog/${c.id}`)
      const body = await res.json()
      if (res.ok && body.product) setDetail((d) => (d && d.id === c.id ? { ...d, ...body.product } : d))
    } catch { /* the card's data is enough to add */ }
  }

  async function add() {
    if (!detail) return
    setAdding(true); setError(null)
    try {
      const res = await fetch(`/api/projects/${projectId}/catalog`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ supplierProductId: detail.id, price }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error ?? 'Could not add the product.')
      onAdded(body.product as StoreProduct)
      setAdded((s) => new Set(s).add(detail.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the product.')
    } finally {
      setAdding(false)
    }
  }

  async function ackPrice(productId: string) {
    await fetch(`/api/projects/${projectId}/catalog`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, action: 'ack-price' }) })
    setMine((m) => (m ? { ...m, links: m.links.map((l) => (l.productId === productId ? { ...l, priceAlert: false, wholesale: l.wholesaleNow } : l)) } : m))
  }

  const pickedPrice = Number(price.replace(',', '.'))
  const profit = detail && Number.isFinite(pickedPrice) && pickedPrice > 0 ? Math.round((pickedPrice - detail.wholesale) * 100) / 100 : null
  const demoShown = !!result?.suppliers.some((s) => s.demo)
  const activeFilters = [category, brand, supplier, minPrice, maxPrice].filter(Boolean).length
  const clearFilters = () => { setCategory(''); setBrand(''); setSupplier(''); setMinPrice(''); setMaxPrice('') }

  const unit = currency === 'CZK' ? 'Kč' : currency

  const sidebar = (
    <aside className="ct-side">
      {!narrow && <FacetList title="Category" items={facets?.categories ?? []} value={category} onPick={setCategory} all="All products" />}
      {(facets?.brands.length ?? 0) > 0 && <FacetList title="Brand" items={facets!.brands} value={brand} onPick={setBrand} all="All brands" />}
      {(result?.suppliers.length ?? 0) > 1 && (
        <FacetList
          title="Supplier"
          items={result!.suppliers.map((s) => ({ name: s.name, count: s.products }))}
          value={result!.suppliers.find((s) => s.id === supplier)?.name ?? ''}
          onPick={(name) => setSupplier(result!.suppliers.find((s) => s.name === name)?.id ?? '')}
          all="All suppliers"
        />
      )}
      <section className="ct-facet">
        <p>What you pay ({unit})</p>
        <form onSubmit={(e) => { e.preventDefault(); search(0) }} className="ct-range">
          <input className="q-in" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="from" inputMode="decimal" aria-label="Lowest price you pay" />
          <input className="q-in" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="to" inputMode="decimal" aria-label="Highest price you pay" />
          <button type="submit" className="q-btn q-btn-gl q-btn-s">Set</button>
        </form>
      </section>
      <label className="st-check"><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />Only what is in stock</label>
      {activeFilters > 0 && <button className="q-link" style={{ justifySelf: 'start' }} onClick={clearFilters}>Show everything</button>}
    </aside>
  )

  return (
    <div role="dialog" aria-modal="true" aria-label="Product catalog" className="ct-over" onClick={onClose}>
      <div className="ct-box" onClick={(e) => e.stopPropagation()}>
        <header className="ct-head">
          <div>
            <h2 className="q-h2">Sell without a warehouse</h2>
            <p>Our suppliers send every paid order straight to your customer. You keep the difference.</p>
          </div>
          <div className="q-seg" role="radiogroup" aria-label="Catalog">
            {(['find', 'mine'] as const).map((t) => (
              <button key={t} role="radio" aria-checked={tab === t} onClick={() => { setTab(t); if (t === 'mine') loadMine() }}>
                {t === 'find' ? 'Pick products' : `In your store${mine?.links.length ? ` (${mine.links.length})` : ''}`}
              </button>
            ))}
          </div>
          <button aria-label="Close" onClick={onClose} className="st-ic"><X /></button>
        </header>
        {demoShown && <p className="ct-demo">Products marked Demo are made up. Only admins see them, and their orders go to the admin&apos;s e-mail.</p>}

        {tab === 'find' ? (
          <div className="ct-find">
            {(!narrow || filtersOpen) && sidebar}
            <div className="ct-main">
              <form onSubmit={(e) => { e.preventDefault(); search(0) }} className="ct-search">
                <label><Search aria-hidden="true" /><input className="q-in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Product, brand or EAN" aria-label="Search the catalog" /></label>
                <button type="submit" className="q-btn q-btn-s" disabled={loading}>Search</button>
                <select className="q-in" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Order">
                  {SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
                {narrow && <button type="button" className="st-pick" data-on={filtersOpen || undefined} onClick={() => setFiltersOpen((o) => !o)}>Filters{activeFilters ? ` (${activeFilters})` : ''}</button>}
              </form>
              {narrow && (facets?.categories.length ?? 0) > 0 && (
                <div className="ct-cats">
                  {[{ name: '', count: 0 }, ...facets!.categories].map((c) => (
                    <button key={c.name || 'all'} onClick={() => setCategory(c.name)} className="st-pick" data-on={category === c.name || undefined}>{c.name || 'All'}</button>
                  ))}
                </div>
              )}

              <div className="ct-scroll">
                {error && !detail && <p className="q-note" data-c="err">{error}</p>}
                {result?.setUp && result.items.length > 0 && <p className="ct-count">{result.total.toLocaleString('en-US')} products{category ? ` in ${category}` : ''}{brand ? ` from ${brand}` : ''}. Orders paid on delivery you send yourself.</p>}
                {result && !result.setUp && <p className="q-note">The catalog is not open yet.</p>}
                {result?.setUp && result.items.length === 0 && !loading && (
                  <div className="q-empty">
                    <h3 className="q-h2">{result.suppliers.length === 0 ? 'The first suppliers are coming.' : 'Nothing like that here.'}</h3>
                    <p className="q-sub">{result.suppliers.length === 0 ? 'Their products show here as soon as they join.' : 'Try another word or fewer filters.'}</p>
                  </div>
                )}
                <div className="ct-grid" data-busy={loading || undefined}>
                  {result?.items.map((c) => (
                    <button key={c.id} onClick={() => open(c)} className="ct-card">
                      <span className="ct-pic">
                        {c.image ? (
                          // Supplier's photo, shown here only; the store gets our own copy when the product is added.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.image} alt="" referrerPolicy="no-referrer" loading="lazy" />
                        ) : <Package />}
                        {inStore.has(c.id) ? <span className="q-tag" data-c="green">In your store</span> : !c.available ? <span className="q-tag" data-c="peach">Sold out</span> : c.supplier.demo ? <span className="q-tag">Demo</span> : null}
                      </span>
                      <span className="ct-words">
                        <small>{c.brand || parts(c.category).pop()}</small>
                        <b>{c.name}</b>
                        <span><strong>{money(c.suggested, c.currency)}</strong><em>you earn {money(Math.round((c.suggested - c.wholesale) * 100) / 100, c.currency)}</em></span>
                      </span>
                    </button>
                  ))}
                </div>
                {result?.setUp && result.total > PAGE && (
                  <div className="ct-pages">
                    <button className="q-btn q-btn-gl q-btn-s" disabled={page === 0 || loading} onClick={() => search(page - 1)}>Back</button>
                    <span>{page + 1} of {Math.ceil(result.total / PAGE)}</span>
                    <button className="q-btn q-btn-gl q-btn-s" disabled={loading || (page + 1) * PAGE >= result.total} onClick={() => search(page + 1)}>Next</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="ct-mine">
            {!mine ? <div className="st-ghosts" aria-label="Loading"><i /><i /></div> : (
              <>
                <section className="st-card">
                  <h3 className="q-h3">Products from suppliers</h3>
                  {mine.links.length === 0 ? <p className="st-dim">None yet. Pick some first.</p> : (
                    <ul className="ct-rows">
                      {mine.links.map((l) => (
                        <li key={l.productId}>
                          <b>{l.productId}</b>
                          <p>{l.supplier}, you pay {money(l.wholesaleNow, currency)}{!l.available ? ', sold out there' : l.stock !== null ? `, ${l.stock} in stock` : ''}</p>
                          {l.priceAlert && (
                            <div className="q-note q-row" data-c="warn">
                              <span>You used to pay {money(l.wholesale, currency)}. Check your price.</span>
                              <button className="q-btn q-btn-gl q-btn-s" onClick={() => ackPrice(l.productId)}>I have seen it</button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section className="st-card">
                  <h3 className="q-h3">Orders they ship for you</h3>
                  {mine.orders.length === 0 ? <p className="st-dim">None yet. A paid order goes to them by itself.</p> : (
                    <ul className="ct-rows">
                      {mine.orders.map((o) => (
                        <li key={o.id}>
                          <b>{o.supplier}</b>
                          <span className="q-tag" data-c={o.status === 'shipped' ? 'green' : o.status === 'sent' ? 'blue' : 'yellow'}>{STATUS[o.status] ?? o.status}</span>
                          <p>{new Date(o.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}{o.trackingCode ? `, parcel ${o.trackingCode}` : ''}{o.error && o.status === 'cannot' ? `. ${o.error}` : ''}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  {mine.orders.some((o) => o.status === 'creating') && <p className="st-dim">Sending for more than a few minutes? We could not confirm the e-mail left. Ask the supplier before you send the order again.</p>}
                </section>
              </>
            )}
          </div>
        )}

        {detail && (
          <div className="ct-shade" onClick={() => setDetail(null)}>
            <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={detail.name} className="ct-detail">
              <button aria-label="Close product" onClick={() => setDetail(null)} className="st-ic ct-x"><X /></button>
              <div className="ct-body">
                <div className="ct-photo">
                  {detail.images[photo]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={detail.images[photo]} alt="" referrerPolicy="no-referrer" />
                    : <Package />}
                </div>
                {detail.images.length > 1 && (
                  <div className="ct-thumbs">
                    {detail.images.slice(0, 5).map((src, i) => (
                      <button key={src} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`} data-on={i === photo || undefined}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" referrerPolicy="no-referrer" />
                      </button>
                    ))}
                  </div>
                )}
                <div>
                  <p className="ct-count">{[detail.brand, ...parts(detail.category).slice(-1), detail.supplier.demo ? 'Demo' : ''].filter(Boolean).join(', ')}</p>
                  <h3 className="q-h2">{detail.name}</h3>
                </div>
                {detail.description && <p className="st-dim">{detail.description}</p>}
                <ul className="ct-facts">
                  <li><span>You pay</span><b>{money(detail.wholesale, detail.currency)}</b></li>
                  <li><span>We suggest</span><b>{money(detail.suggested, detail.currency)}</b></li>
                  <li><span>In stock</span><b>{!detail.available ? 'Sold out' : detail.stock !== null ? detail.stock : 'Yes'}</b></li>
                  {detail.dispatchDays !== null && <li><span>Leaves in</span><b>{detail.dispatchDays} {detail.dispatchDays === 1 ? 'day' : 'days'}</b></li>}
                </ul>
                <p className="st-dim">{detail.supplier.name} sends it to your customer in a plain box{detail.supplier.shipsTo.length ? ` (${detail.supplier.shipsTo.join(', ')})` : ''}.</p>
              </div>
              <footer className="ct-buy">
                {inStore.has(detail.id) ? <p><b>It is in your store.</b> Shoppers see it after your next Publish.</p> : (
                  <>
                    <div>
                      <label className="q-field">Your price ({unit})<input className="q-in" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" /></label>
                      <p data-bad={(profit !== null && profit <= 0) || undefined}>
                        {profit === null ? '' : profit > 0 ? <>You earn<b>{money(profit, detail.currency)}</b></> : <>You would<b>lose money</b></>}
                      </p>
                    </div>
                    {error && <p className="q-note" data-c="err">{error}</p>}
                    <button className="q-btn" disabled={adding || !detail.available} onClick={add}>{adding ? 'Adding it…' : 'Add to my store'}</button>
                  </>
                )}
              </footer>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
