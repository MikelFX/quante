// Qads ad links (2026-12-07, CLAUDE.md §13zd): the address a merchant pastes into an ad, tagged so
// the store can tell which Qads ad brought an order. Pure — the link builder runs it in the browser,
// the sales count on the server.
//
// One link per version of an ad (a photo or video of a generation):
//   utm_source / utm_medium   the network, by GA4's default channel rules (Paid Social / Paid Search)
//   utm_campaign              qads-<product> — readable in the merchant's own analytics
//   utm_content               video-9x16-v1 — which version
//   utm_id                    <generation 8 hex>-<version 8 hex> — what Qads counts by. Sklik's
//                             auto-tagging rewrites source/medium/campaign (and content when on),
//                             never utm_id; Meta, TikTok and Google keep the link as it is.
// The store keeps these (only after cookie consent) and sends them with the order
// (store_orders.attribution, lib/attribution/model.ts).

import { EMPTY_TALLY, tallyOrders, type AttributedOrderRow, type OrderTally } from '../attribution/model.ts'

export type AdNetwork = 'meta' | 'tiktok' | 'google' | 'sklik' | 'other'

export interface AdNetworkInfo {
  label: string
  /** For the network picker. */
  short: string
  source: string
  medium: string
  /** Where the link goes in that network's ad manager. */
  where: string
}

export const AD_NETWORKS: Readonly<Record<AdNetwork, AdNetworkInfo>> = {
  meta: { label: 'Facebook & Instagram', short: 'Facebook & IG', source: 'facebook', medium: 'paid_social', where: 'Meta Ads Manager → your ad → Website URL' },
  tiktok: { label: 'TikTok', short: 'TikTok', source: 'tiktok', medium: 'paid_social', where: 'TikTok Ads Manager → your ad → Destination URL' },
  google: { label: 'Google Ads', short: 'Google', source: 'google', medium: 'cpc', where: 'Google Ads → your ad → Final URL' },
  sklik: { label: 'Sklik', short: 'Sklik', source: 'seznam', medium: 'cpc', where: 'Sklik → your ad → Final URL' },
  other: { label: 'Other', short: 'Other', source: 'other', medium: 'paid', where: 'wherever the ad sends people' },
}

export const AD_NETWORK_IDS = Object.keys(AD_NETWORKS) as AdNetwork[]

/** Click ids an address copied from a browser may still carry; never part of a new link. */
const CLICK_IDS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'msclkid']

/** The first group of a UUID (8 hex characters), or null. */
export function shortId(id: string | null | undefined): string | null {
  const m = /^([0-9a-f]{8})(?:-|$)/i.exec((id ?? '').trim())
  return m ? m[1].toLowerCase() : null
}

/** The utm_id of one version of an ad. */
export function adRef(generationId: string, itemId: string): string | null {
  const gen = shortId(generationId)
  const item = shortId(itemId)
  return gen && item ? `${gen}-${item}` : null
}

export function parseAdRef(value: unknown): { gen: string; item: string | null } | null {
  if (typeof value !== 'string') return null
  const m = /^([0-9a-f]{8})(?:-([0-9a-f]{8}))?$/.exec(value.trim().toLowerCase())
  return m ? { gen: m[1], item: m[2] ?? null } : null
}

/** A readable campaign name: "qads-" + the product as a plain slug (no accents, at most 40). */
export function adCampaign(productName: string): string {
  const slug = (productName || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '')
    .slice(0, 40).replace(/-+$/, '')
  return slug ? `qads-${slug}` : 'qads'
}

export interface AdVersion { id: string; kind: 'image' | 'video'; format: string; variantIdx: number }

/** Which version, readable: "video-9x16-v1". */
export function adContent(v: Pick<AdVersion, 'kind' | 'format' | 'variantIdx'>): string {
  const format = /^\d{1,2}:\d{1,2}$/.test(v.format) ? v.format.replace(':', 'x') : 'ad'
  return `${v.kind === 'video' ? 'video' : 'photo'}-${format}-v${Math.max(0, Math.floor(v.variantIdx)) + 1}`
}

/** The page the ad opens, as typed or picked: a web address without credentials. */
export function cleanDestination(raw: string): URL | null {
  const s = (raw || '').trim()
  if (!s || s.length > 2000 || /\s/.test(s)) return null
  let u: URL
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  if (u.username || u.password) return null
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) && u.hostname !== 'localhost') return null
  return u
}

export interface AdLinkInput {
  destination: string
  network: AdNetwork
  generationId: string
  version: AdVersion
  productName: string
}

/** The tagged address, or null when the destination isn't a web address. Old ad tags in it are replaced. */
export function buildAdLink(input: AdLinkInput): string | null {
  const u = cleanDestination(input.destination)
  const ref = adRef(input.generationId, input.version.id)
  if (!u || !ref) return null
  for (const key of Array.from(u.searchParams.keys())) {
    if (key.toLowerCase().startsWith('utm_') || CLICK_IDS.includes(key.toLowerCase())) u.searchParams.delete(key)
  }
  const net = AD_NETWORKS[input.network] ?? AD_NETWORKS.other
  u.searchParams.set('utm_source', net.source)
  u.searchParams.set('utm_medium', net.medium)
  u.searchParams.set('utm_campaign', adCampaign(input.productName))
  u.searchParams.set('utm_content', adContent(input.version))
  u.searchParams.set('utm_id', ref)
  return u.toString()
}

/** The parts of a link in plain words, for the link builder (every setting shows what it does). */
export function explainAdLink(link: string): Array<{ key: string; value: string; means: string }> {
  let u: URL
  try {
    u = new URL(link)
  } catch {
    return []
  }
  const MEANS: Record<string, string> = {
    utm_source: 'the network the visitor came from',
    utm_medium: 'paid traffic, so analytics files it under paid ads',
    utm_campaign: 'this ad, by product, in your analytics',
    utm_content: 'which version of the ad',
    utm_id: 'how Qads counts the orders this version brings',
  }
  return Array.from(u.searchParams.entries())
    .filter(([k]) => k in MEANS)
    .map(([key, value]) => ({ key, value, means: MEANS[key] }))
}

// ─── Counting ────────────────────────────────────────────────────────────────────────────────

/** An order of one of the user's stores that came through an ad link; ref = its utm_id. */
export interface AdOrderRow extends AttributedOrderRow {
  project_id?: string
  ref: string | null
}

export interface AdSales {
  /** Every order of this generation's links. */
  total: OrderTally
  /** Per version (full item id). */
  items: Record<string, OrderTally>
}

export const EMPTY_SALES: AdSales = { total: EMPTY_TALLY, items: {} }

/** The orders one generation's links brought, in total and per version. */
export function adSalesOf(generationId: string, itemIds: string[], rows: AdOrderRow[]): AdSales {
  const gen = shortId(generationId)
  if (!gen) return EMPTY_SALES
  const byShort = new Map<string, string>()
  for (const id of itemIds) {
    const s = shortId(id)
    if (s && !byShort.has(s)) byShort.set(s, id)
  }
  const mine: AdOrderRow[] = []
  const perItem = new Map<string, AdOrderRow[]>()
  for (const row of rows) {
    const ref = parseAdRef(row.ref)
    if (!ref || ref.gen !== gen) continue
    mine.push(row)
    const id = ref.item ? byShort.get(ref.item) : undefined
    if (id) perItem.set(id, [...(perItem.get(id) ?? []), row])
  }
  return {
    total: tallyOrders(mine),
    items: Object.fromEntries([...perItem].map(([id, list]) => [id, tallyOrders(list)])),
  }
}

/**
 * Orders per Qads version across many generations (the Dashboard): only refs whose generation is
 * one of `generationIds` (the user's own), matched to their versions.
 */
export function adSalesByItem(items: Array<{ id: string; generationId: string }>, rows: AdOrderRow[]): Map<string, OrderTally> {
  const key = new Map<string, string>()
  for (const it of items) {
    const ref = adRef(it.generationId, it.id)
    if (ref && !key.has(ref)) key.set(ref, it.id)
  }
  const per = new Map<string, AdOrderRow[]>()
  for (const row of rows) {
    const ref = parseAdRef(row.ref)
    if (!ref?.item) continue
    const id = key.get(`${ref.gen}-${ref.item}`)
    if (id) per.set(id, [...(per.get(id) ?? []), row])
  }
  return new Map([...per].map(([id, list]) => [id, tallyOrders(list)]))
}

/** The best page for an ad in a store: the product's page when the name matches one, else the home page. */
export function adDestinationPath(productName: string, products: Array<{ name: string; slug?: string | null }>): string | null {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  const want = fold(productName || '')
  if (!want) return null
  const hit = products.find((p) => p.slug && fold(p.name) === want)
    ?? products.find((p) => p.slug && (fold(p.name).includes(want) || want.includes(fold(p.name))) && fold(p.name).length >= 3)
  if (!hit?.slug || !/^[a-z0-9][a-z0-9-]{0,99}$/i.test(hit.slug)) return null
  return `/products/${hit.slug}`
}
