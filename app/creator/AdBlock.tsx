'use client'

// Content Creator → Ads. A finished piece becomes an ad: pick what it sells, and it stands in Ads like
// any other ad, with its own link. Here the author gets that link (built in the browser, the same as in
// Ads: lib/qads/ad-link.ts) and the visits, orders and revenue it brought. Nothing is posted anywhere:
// the owner uploads the ad to the network. Under MIN_VISITS the numbers are only shown, not judged.
import { useEffect, useMemo, useState } from 'react'
import { MIN_VISITS, type PieceAd, type PieceAdView } from '@/lib/creator/ad'
import { appHref } from '@/lib/domains'
import { AD_NETWORK_IDS, buildAdLink, type AdNetwork } from '@/lib/qads/ad-link'
import { adsCopy, moneyOf, type AdsCopy } from './copy-ads'
import { fill } from './copy-design'
import { api } from './designs/useAssets'

type Lang = 'cs' | 'en'
interface Shop { projectId: string; projectName: string; products: { id: string; name: string; description: string }[] }
interface PlanRow { id: string; status: string; plan: { ads?: { hook: string }[] } | null }
interface Target { stores: { id: string; name: string; origin: string }[]; store: string | null; productPath: string | null }

/** What the ad sells: one of the user's stores and its product, or words of their own. */
function AdForm({ jobId, t, ad, draft, onDone, onCancel }: { jobId: string; t: AdsCopy; ad: PieceAd | null; draft: boolean; onDone: (v: PieceAdView) => void; onCancel: () => void }) {
  const [shops, setShops] = useState<Shop[] | null>(null)
  const [shop, setShop] = useState(ad?.projectId ?? '')
  const [product, setProduct] = useState('')
  const [name, setName] = useState(ad?.productName ?? '')
  const [plans, setPlans] = useState<{ shop: string; rows: PlanRow[] }>({ shop: '', rows: [] })
  const [concept, setConcept] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<{ projects: Shop[] }>('/api/qads/products').then((r) => {
      const list = r.ok ? r.data.projects : []
      setShops(list)
      const at = ad ? list.find((s) => s.projectId === ad.projectId) : list[0]
      setShop(at?.projectId ?? '')
      setProduct((ad ? at?.products.find((p) => p.name === ad.productName) : at?.products[0])?.id ?? '')
    })
  }, [ad])

  useEffect(() => {
    if (!shop) return
    let stop = false
    api<{ plans: PlanRow[] }>(`/api/qads/plan?projectId=${shop}`).then((r) => { if (!stop) setPlans({ shop, rows: r.ok ? r.data.plans.filter((p) => p.status === 'done' && p.plan?.ads?.length) : [] }) })
    return () => { stop = true }
  }, [shop])

  const at = shops?.find((s) => s.projectId === shop)
  const picked = at?.products.find((p) => p.id === product)
  const rows = plans.shop === shop ? plans.rows : []
  const sells = picked?.name ?? name.trim()

  function pickShop(id: string) {
    setShop(id); setConcept('')
    setProduct(shops?.find((s) => s.projectId === id)?.products[0]?.id ?? '')
  }
  async function send() {
    if (!sells) { setError(t.noProduct); return }
    setBusy(true); setError(null)
    const [planId, index] = concept.split(':')
    const r = await api<PieceAdView>(`/api/creator/jobs/${jobId}/ad`, 'POST', {
      projectId: shop || null, productName: sells, productDescription: picked?.description ?? '', concept: planId ? { planId, index: Number(index) } : null,
    })
    setBusy(false)
    if (!r.ok) { setError(r.code === 'gone' ? t.gone : r.code === 'shop' ? t.noShop : r.code === 'product' ? t.noProduct : t.error); return }
    onDone(r.data)
  }
  if (!shops) return <p className="cr-muted" aria-busy="true">…</p>
  return (
    <form className="cr-adform" onSubmit={(e) => { e.preventDefault(); send() }}>
      {draft && <p className="cr-keep">{t.draftNote}</p>}
      <div className="cr-row">
        {shops.length > 0 && (
          <label className="cr-set"><span className="cr-label">{t.shop}</span>
            <select className="cr-field" value={shop} onChange={(e) => pickShop(e.target.value)}>
              {shops.map((s) => <option key={s.projectId} value={s.projectId}>{s.projectName}</option>)}
              <option value="">{t.otherShop}</option>
            </select>
          </label>
        )}
        {at && at.products.length > 0 && (
          <label className="cr-set"><span className="cr-label">{t.product}</span>
            <select className="cr-field" value={product} onChange={(e) => setProduct(e.target.value)}>
              {at.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="">{t.otherProduct}</option>
            </select>
          </label>
        )}
      </div>
      {!picked && (
        <label className="cr-set"><span className="cr-label">{t.productPh}</span>
          <input className="cr-field" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </label>
      )}
      {rows.length > 0 && (
        <label className="cr-set"><span className="cr-label">{t.concept}</span>
          <select className="cr-field" value={concept} onChange={(e) => setConcept(e.target.value)}>
            <option value="">{t.noConcept}</option>
            {rows.flatMap((p) => (p.plan?.ads ?? []).map((a, i) => <option key={`${p.id}:${i}`} value={`${p.id}:${i}`}>{a.hook.slice(0, 90)}</option>))}
          </select>
        </label>
      )}
      {!ad && <p className="cr-hint">{t.keep}</p>}
      <div className="cr-actions">
        <button type="submit" className="cm-pill sm" disabled={busy || !sells}>{ad ? (busy ? t.saving : t.save) : busy ? t.sending : t.send}</button>
        <button type="button" className="cr-link" onClick={onCancel}>{t.cancel}</button>
      </div>
      {error && <p className="cr-error" role="alert">{error}</p>}
    </form>
  )
}

/** The link to paste into the network's ad manager. */
function AdLink({ ad, t }: { ad: PieceAd; t: AdsCopy }) {
  const [network, setNetwork] = useState<AdNetwork>('meta')
  const [store, setStore] = useState('')
  const [target, setTarget] = useState<Target | null>(null)
  const [page, setPage] = useState<'product' | 'home' | 'other'>('product')
  const [address, setAddress] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let stop = false
    api<Target>(`/api/qads/generations/${ad.generationId}/ad-link${store ? `?store=${store}` : ''}`).then((r) => { if (!stop) setTarget(r.ok ? r.data : { stores: [], store: null, productPath: null }) })
    return () => { stop = true }
  }, [ad.generationId, ad.projectId, ad.productName, store])

  const shop = target?.stores.find((s) => s.id === target.store) ?? null
  const to = !shop ? 'other' : page === 'product' && !target?.productPath ? 'home' : page
  const destination = to === 'other' || !shop ? address : `${shop.origin}${to === 'product' ? target?.productPath : '/'}`
  const link = useMemo(() => (destination && ad.versions[0] ? buildAdLink({ destination, network, generationId: ad.generationId, version: ad.versions[0], productName: ad.productName }) : null), [destination, network, ad])
  if (!target) return null
  return (
    <div className="cr-adlink">
      <h4>{t.link}</h4>
      <p className="cr-hint">{t.linkNote}</p>
      <fieldset className="cr-set">
        <legend className="cr-label">{t.network}</legend>
        <div className="cr-seg sm">{AD_NETWORK_IDS.map((n) => <button key={n} type="button" aria-pressed={network === n} onClick={() => setNetwork(n)}>{t.networks[n]}</button>)}</div>
      </fieldset>
      <fieldset className="cr-set">
        <legend className="cr-label">{t.leads}</legend>
        {target.stores.length > 1 && (
          <select className="cr-field" aria-label={t.shop} value={target.store ?? ''} onChange={(e) => setStore(e.target.value)}>
            {target.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        {shop && (
          <div className="cr-seg sm">
            {target.productPath && <button type="button" aria-pressed={to === 'product'} onClick={() => setPage('product')}>{t.toProduct}</button>}
            <button type="button" aria-pressed={to === 'home'} onClick={() => setPage('home')}>{t.toHome}</button>
            <button type="button" aria-pressed={to === 'other'} onClick={() => setPage('other')}>{t.toOther}</button>
          </div>
        )}
        {to === 'other' && (
          <>
            <input className="cr-field" inputMode="url" autoComplete="url" aria-label={t.toOther} value={address} maxLength={2000} onChange={(e) => setAddress(e.target.value)} placeholder={t.addressPh} />
            <p className="cr-hint">{address.trim().length > 3 && !link ? t.addressBad : t.ownShopOnly}</p>
          </>
        )}
      </fieldset>
      {link && (
        <>
          <p className="cr-url">{link}</p>
          <div className="cr-actions">
            <button type="button" className="cm-pill sm" onClick={() => { navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? t.copied : t.copy}</button>
            <span className="cr-hint">{t.where[network]}</span>
          </div>
        </>
      )}
    </div>
  )
}

/** `files` = the piece's own files are still here, so it can be sent. */
export function AdBlock({ jobId, lang, view, files, draft, onView }: { jobId: string; lang: Lang; view: PieceAdView | null; files: boolean; draft: boolean; onView: (v: PieceAdView) => void }) {
  const t = adsCopy(lang)
  const [form, setForm] = useState(false)
  const [sure, setSure] = useState(false)
  const [error, setError] = useState(false)
  const ad = view?.ad ?? null
  if (!view || (!ad && !files)) return null

  async function remove() {
    setError(false)
    const r = await api<PieceAdView>(`/api/creator/jobs/${jobId}/ad`, 'DELETE')
    if (!r.ok) { setError(true); return }
    setSure(false)
    onView(r.data)
  }
  const formNow = form && <AdForm jobId={jobId} t={t} ad={ad} draft={draft && !ad} onDone={(v) => { setForm(false); onView(v) }} onCancel={() => setForm(false)} />
  if (!ad) {
    return (
      <div className="cr-block cr-ad">
        <h3>{t.use}</h3>
        <p className="cr-hint">{t.useLead}</p>
        {formNow || <div className="cr-actions"><button type="button" className="cm-pill sm" onClick={() => setForm(true)}>{t.use}</button></div>}
      </div>
    )
  }
  const x = view.numbers
  return (
    <div className="cr-block cr-ad" data-on>
      <div className="cr-block-h"><h3>{t.inAds}</h3><a className="cr-link" href={appHref(`/qads?g=${ad.generationId}`)}>{t.openAds}</a></div>
      <p className="cr-hint">{fill(t.sells, { product: ad.productName })}</p>
      <dl className="cr-nums">
        <div><dt>{t.visits}</dt><dd>{x.visits.toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-GB')}</dd></div>
        <div><dt>{t.orders}</dt><dd>{x.orders.toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-GB')}</dd></div>
        <div><dt>{t.revenue}</dt><dd>{moneyOf(x, lang) || '0'}</dd></div>
      </dl>
      <p className="cr-hint">{!view.ready ? t.notReady : !x.visits && !x.orders ? t.none : x.visits < MIN_VISITS ? fill(t.few, { n: MIN_VISITS }) : t.enough}</p>
      <AdLink ad={ad} t={t} />
      {formNow}
      {!form && !sure && (
        <div className="cr-actions">
          <button type="button" className="cr-link" onClick={() => setForm(true)}>{t.change}</button>
          <button type="button" className="cr-link" onClick={() => setSure(true)}>{t.remove}</button>
        </div>
      )}
      {sure && (
        <div className="cr-keep" role="alert">
          <p>{t.removeSure}</p>
          <div className="cr-actions">
            <button type="button" className="cm-pill plain sm" onClick={remove}>{t.removeYes}</button>
            <button type="button" className="cr-link" onClick={() => setSure(false)}>{t.removeNo}</button>
          </div>
        </div>
      )}
      {error && <p className="cr-error" role="alert">{t.error}</p>}
    </div>
  )
}
