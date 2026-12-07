// Cookie consent + the ad networks' pixels in generated stores (scaffold 10, 2026-12-07).
//
//   lib/consent.ts              what the visitor allowed. The banner (components/layout/CookieConsent.tsx,
//                               editable) saves the answer through saveConsent(); the ad link
//                               (instrumentation-client.ts) and the pixels read it here.
//   lib/marketing.ts            the pure core: which network is told what for which store event
//   lib/marketing-client.ts     in the browser, fetched only after the visitor allowed analytics or
//                               marketing: loads the networks' own scripts and sends page views,
//                               product views, add to cart, checkout (the cart page) and purchases
//                               (the thank-you page, from the verified order)
//   app/api/marketing/route.ts  the store's pixel ids: from the platform (Studio → Settings → Ads &
//                               tracking), or from env when the store runs on its own
//   components/legal/ConsentSettingsButton.tsx   "Cookie settings" on the cookie policy
//
// All LOCKED (PLATFORM_LOCKED_FILES). Google Analytics needs "analytics"; Meta, TikTok, Google Ads and
// Sklik need "marketing". Nothing loads, sets a cookie or sends a request before the answer. A
// category taken back deletes its cookies, and a page that already runs a network's script starts
// again without it. White-label: nothing here names the platform. The pure files have no imports,
// so __tests__/store-marketing.test.mjs loads them straight from these strings.
//
// The sources are String.raw literals: they must not contain a backtick or a dollar-brace.

const CONSENT = String.raw`// Cookie consent (locked, platform-managed): the one place that knows what the visitor allowed.
// The cookie banner asks and saves through saveConsent(); the ad link (instrumentation-client.ts)
// and the ad networks' pixels (lib/marketing-client.ts) read the answer. No imports.

export const CONSENT_STORAGE_KEY = 'cookie-consent'
/** Fired on window after the visitor saved an answer (detail: { before, after }). */
export const CONSENT_EVENT = 'store:consent'
/** Fired on window to open the banner's settings again; a banner that handles it calls preventDefault(). */
export const CONSENT_OPEN_EVENT = 'store:consent-open'

export type ConsentCategory = 'analytics' | 'marketing'
export interface ConsentChoice { analytics: boolean; marketing: boolean }
export interface ConsentState extends ConsentChoice {
  /** The visitor answered this banner. Until then nothing optional runs and the banner shows. */
  decided: boolean
  /** A yes from the earlier banner, which had one button: it still covers the ad link (a cookie of
   *  this store only), never an ad network; the banner asks again. */
  legacyYes: boolean
}

const NONE: ConsentState = { decided: false, analytics: false, marketing: false, legacyYes: false }
const OLD_YES = ['accepted', 'all', 'granted']
const OLD_NO = ['declined', 'rejected', 'necessary', 'denied']

/** The stored answer, read strictly: anything unknown counts as not answered. */
export function parseConsent(stored: string | null | undefined): ConsentState {
  if (typeof stored !== 'string' || !stored) return NONE
  if (OLD_YES.indexOf(stored) >= 0) return { decided: false, analytics: false, marketing: false, legacyYes: true }
  if (OLD_NO.indexOf(stored) >= 0) return { decided: true, analytics: false, marketing: false, legacyYes: false }
  if (stored.length > 300 || stored.charAt(0) !== '{') return NONE
  try {
    const v = JSON.parse(stored) as { v?: unknown; a?: unknown; m?: unknown } | null
    if (!v || v.v !== 2) return NONE
    return { decided: true, analytics: v.a === 1, marketing: v.m === 1, legacyYes: false }
  } catch {
    return NONE
  }
}

/** What saveConsent() stores. */
export function encodeConsent(choice: ConsentChoice, nowSeconds: number): string {
  return JSON.stringify({ v: 2, a: choice.analytics ? 1 : 0, m: choice.marketing ? 1 : 0, at: Math.floor(nowSeconds) })
}

/** The ad link may be remembered: marketing allowed, or a yes from the earlier banner. */
export function adLinkAllowed(c: ConsentState): boolean {
  return c.marketing || c.legacyYes
}

/** Cookies the tools of each category set in this store's domain: deleted when it is not allowed. */
export const CATEGORY_COOKIES: Record<ConsentCategory, RegExp[]> = {
  analytics: [/^_ga$/, /^_ga_/, /^_gid$/, /^_gat/],
  marketing: [
    /^store_attribution$/, /^_fbp$/, /^_fbc$/, /^_ttp$/, /^ttcsid/, /^_tt_enable_cookie$/,
    /^_gcl_/, /^_gac_/, /^sid$/, /^udid$/,
  ],
}

/** The names in a document.cookie string that the tools of a category set. */
export function cookiesOf(category: ConsentCategory, cookieString: string): string[] {
  const out: string[] = []
  for (const part of String(cookieString || '').split(';')) {
    const eq = part.indexOf('=')
    const name = (eq < 0 ? part : part.slice(0, eq)).trim()
    if (name && CATEGORY_COOKIES[category].some((re) => re.test(name)) && out.indexOf(name) < 0) out.push(name)
  }
  return out
}

/** Where such a cookie may live: without a domain, on this host, and on each parent domain. */
export function cookieDomains(hostname: string): string[] {
  const host = String(hostname || '').toLowerCase()
  if (!host || host === 'localhost' || /^[0-9.]+$/.test(host) || host.indexOf(':') >= 0) return ['']
  const labels = host.split('.')
  const out = ['']
  for (let i = 0; i < labels.length - 1; i++) out.push(labels.slice(i).join('.'))
  return out
}

// ─── In the browser ───────────────────────────────────────────────────────────────────

// The answer when the browser blocks storage: it lasts for this page only.
let memory: string | null = null

export function readConsent(): ConsentState {
  try {
    const stored = window.localStorage.getItem(CONSENT_STORAGE_KEY)
    return parseConsent(stored !== null ? stored : memory)
  } catch {
    return parseConsent(memory)
  }
}

export function expireCookie(name: string): void {
  for (const domain of cookieDomains(window.location.hostname)) {
    document.cookie = name + '=; Path=/; Max-Age=0' + (domain ? '; Domain=' + domain : '')
  }
}

/** Saves the visitor's answer, deletes the cookies of what it does not allow and tells the page. */
export function saveConsent(choice: ConsentChoice): void {
  const before = readConsent()
  const after: ConsentChoice = { analytics: !!choice.analytics, marketing: !!choice.marketing }
  memory = encodeConsent(after, Date.now() / 1000)
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, memory)
  } catch {
    // Storage blocked: the answer lasts for this page only (memory).
  }
  try {
    const categories: ConsentCategory[] = ['analytics', 'marketing']
    for (const category of categories) {
      if (after[category]) continue
      for (const name of cookiesOf(category, document.cookie)) expireCookie(name)
    }
  } catch {
    // Cookies blocked: nothing to delete.
  }
  try {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, {
      detail: { before: { analytics: before.analytics, marketing: before.marketing }, after },
    }))
  } catch {
    // Old browser without CustomEvent: the next page reads the answer.
  }
}

/** Opens the banner's settings again. A banner that does not listen shows again once the answer is forgotten. */
export function openConsentSettings(): void {
  let handled = false
  try {
    handled = !window.dispatchEvent(new CustomEvent(CONSENT_OPEN_EVENT, { cancelable: true }))
  } catch {
    handled = false
  }
  if (handled) return
  try {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY)
  } catch {
    // Storage blocked: there is nothing stored to forget.
  }
  window.location.reload()
}
`

const CORE = String.raw`// The ad networks' pixels: what each network is told, as pure data (no imports).
// Locked file — generated by the platform, rewritten on every build.
// lib/marketing-client.ts makes these calls in the browser, only for visitors who allowed them in
// the cookie banner: Google Analytics with "analytics", Meta, TikTok, Google Ads and Sklik with
// "marketing".

export type Network = 'meta' | 'tiktok' | 'ga4' | 'googleAds' | 'sklik'
export const NETWORKS: Network[] = ['meta', 'tiktok', 'ga4', 'googleAds', 'sklik']

export interface MarketingConfig {
  /** Meta pixel (dataset) id. */
  meta?: string
  /** TikTok pixel id. */
  tiktok?: string
  /** Google Analytics 4 measurement id, G-… */
  ga4?: string
  /** Google Ads id, AW-… */
  googleAds?: string
  /** The label of the Google Ads purchase conversion (send_to = googleAds/label). */
  googleAdsLabel?: string
  /** Sklik SEM id. */
  sklik?: string
  /** The store's currency, ISO 4217 ('' = unknown: no values are sent). */
  currency: string
  /** VAT included in the prices, in per cent (Sklik is told values without it); 0 = none. */
  vatRate: number
}

type IdKey = 'meta' | 'tiktok' | 'ga4' | 'googleAds' | 'googleAdsLabel' | 'sklik'

/** What a valid id of each network looks like. */
export const ID_PATTERNS: Record<IdKey, RegExp> = {
  meta: /^\d{8,20}$/,
  tiktok: /^[A-Z0-9]{10,32}$/,
  ga4: /^G-[A-Z0-9]{4,16}$/,
  googleAds: /^AW-\d{6,14}$/,
  googleAdsLabel: /^[A-Za-z0-9_-]{4,64}$/,
  sklik: /^[A-Za-z0-9][A-Za-z0-9_.:|/+=-]{0,95}$/,
}

const UPPER_CASE: IdKey[] = ['tiktok', 'ga4', 'googleAds']

function idOf(key: IdKey, value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const s = UPPER_CASE.indexOf(key) >= 0 ? value.trim().toUpperCase() : value.trim()
  return ID_PATTERNS[key].test(s) ? s : undefined
}

/** The ids as served by /api/marketing, checked again; null when no network is set up. */
export function cleanMarketingConfig(raw: unknown): MarketingConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const currency = typeof r.currency === 'string' ? r.currency.trim().toUpperCase() : ''
  const vat = Number(r.vatRate)
  const cfg: MarketingConfig = {
    currency: /^[A-Z]{3}$/.test(currency) ? currency : '',
    vatRate: Number.isFinite(vat) && vat > 0 && vat < 100 ? vat : 0,
  }
  const meta = idOf('meta', r.meta)
  if (meta) cfg.meta = meta
  const tiktok = idOf('tiktok', r.tiktok)
  if (tiktok) cfg.tiktok = tiktok
  const ga4 = idOf('ga4', r.ga4)
  if (ga4) cfg.ga4 = ga4
  const ads = idOf('googleAds', r.googleAds)
  if (ads) {
    cfg.googleAds = ads
    const label = idOf('googleAdsLabel', r.googleAdsLabel)
    if (label) cfg.googleAdsLabel = label
  }
  const sklik = idOf('sklik', r.sklik)
  if (sklik) cfg.sklik = sklik
  return NETWORKS.some((n) => !!cfg[n]) ? cfg : null
}

export interface ConsentLike { analytics: boolean; marketing: boolean }

/** Does the visitor's answer allow this network? Google Analytics: analytics; the rest: marketing. */
export function networkAllowed(n: Network, c: ConsentLike): boolean {
  return n === 'ga4' ? !!c.analytics : !!c.marketing
}

/** The networks the store has set up that the visitor's answer allows. */
export function allowedNetworks(cfg: MarketingConfig, c: ConsentLike): Network[] {
  return NETWORKS.filter((n) => !!cfg[n] && networkAllowed(n, c))
}

/** Google's consent mode for what the visitor allowed (gtag and Sklik read the same keys). */
export function consentMode(c: ConsentLike): Record<string, 'granted' | 'denied'> {
  const ads = c.marketing ? 'granted' : 'denied'
  return { ad_storage: ads, ad_user_data: ads, ad_personalization: ads, analytics_storage: c.analytics ? 'granted' : 'denied' }
}

export interface Item { id: string; name: string; price: number; quantity: number; brand?: string }

export type StoreEvent =
  | { kind: 'page' }
  | { kind: 'product'; item: Item }
  | { kind: 'add'; item: Item }
  | { kind: 'checkout'; items: Item[] }
  | { kind: 'purchase'; orderId: string; orderNumber: string; items: Item[]; value: number; shipping: number }

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** One product line as sent: id and name capped, price ≥ 0, quantity 1–999; null when unusable. */
export function cleanItem(raw: unknown): Item | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' ? r.id.trim().slice(0, 200) : typeof r.id === 'number' && Number.isFinite(r.id) ? String(r.id) : ''
  const name = typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').trim().slice(0, 150) : ''
  const price = Number(r.price)
  const quantity = Math.floor(Number(r.quantity === undefined ? 1 : r.quantity))
  if (!id || !Number.isFinite(price) || price < 0) return null
  const item: Item = { id, name: name || id, price: round2(price), quantity: quantity >= 1 && quantity <= 999 ? quantity : 1 }
  const brand = typeof r.brand === 'string' ? r.brand.replace(/\s+/g, ' ').trim().slice(0, 70) : ''
  if (brand) item.brand = brand
  return item
}

/** The products' value: price × quantity, summed. */
export function itemsValue(items: Item[]): number {
  return round2(items.reduce((sum, i) => sum + i.price * i.quantity, 0))
}

/** A price without the VAT it includes. */
export function netOfVat(amount: number, vatRate: number): number {
  return vatRate > 0 ? round2(amount / (1 + vatRate / 100)) : round2(amount)
}

// Product ids exactly as in the store's product feeds (lib/product-feeds.ts), so the networks'
// dynamic ads find the products: Google ≤ 50 characters, Meta ≤ 100, Zboží.cz (Sklik) ≤ 36 of
// A–Z, 0–9, _ and -; anything else is shortened and gets a short hash.
function hash8(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

export function feedId(id: string, max: number, strict: boolean): string {
  const allowed = strict ? id.replace(/[^A-Za-z0-9_-]/g, '-') : id
  if (allowed === id && id.length > 0 && id.length <= max) return id
  return allowed.slice(0, max - 9).replace(/-+$/, '') + '-' + hash8(id)
}

/** A product's id as the network knows it from the feed. */
export function idFor(n: Network, id: string): string {
  if (n === 'sklik') return feedId(id, 36, true)
  if (n === 'ga4' || n === 'googleAds') return feedId(id, 50, false)
  return feedId(id, 100, false)
}

/** One purchase is one event at every network: the order's id is the deduplication key. */
export function purchaseEventId(e: { orderId: string; orderNumber: string }): string {
  return 'order-' + (e.orderId || e.orderNumber)
}

function count(items: Item[]): number {
  return items.reduce((sum, i) => sum + i.quantity, 0)
}

function money(o: Record<string, unknown>, value: number, currency: string): Record<string, unknown> {
  if (currency) {
    o.value = round2(value)
    o.currency = currency
  }
  return o
}

/** Meta: the argument lists for fbq(). */
export function metaCalls(e: StoreEvent, cfg: MarketingConfig): unknown[][] {
  const id = (i: Item) => idFor('meta', i.id)
  const contents = (items: Item[]) => items.map((i) => ({ id: id(i), quantity: i.quantity, item_price: i.price }))
  switch (e.kind) {
    case 'page':
      return [['track', 'PageView']]
    case 'product':
      return [['track', 'ViewContent', money({ content_type: 'product', content_ids: [id(e.item)], content_name: e.item.name, contents: contents([e.item]) }, e.item.price, cfg.currency)]]
    case 'add':
      return [['track', 'AddToCart', money({ content_type: 'product', content_ids: [id(e.item)], content_name: e.item.name, contents: contents([e.item]) }, e.item.price * e.item.quantity, cfg.currency)]]
    case 'checkout':
      return [['track', 'InitiateCheckout', money({ content_type: 'product', content_ids: e.items.map(id), contents: contents(e.items), num_items: count(e.items) }, itemsValue(e.items), cfg.currency)]]
    case 'purchase':
      // Meta takes a purchase only with its value and currency.
      if (!cfg.currency) return []
      return [['track', 'Purchase', { content_type: 'product', content_ids: e.items.map(id), contents: contents(e.items), num_items: count(e.items), value: round2(e.value), currency: cfg.currency }, { eventID: purchaseEventId(e) }]]
  }
  return []
}

/** TikTok: [method, ...arguments] for ttq. */
export function tiktokCalls(e: StoreEvent, cfg: MarketingConfig): unknown[][] {
  const contents = (items: Item[]) => items.map((i) => ({ content_id: idFor('tiktok', i.id), content_type: 'product', content_name: i.name, quantity: i.quantity, price: i.price }))
  switch (e.kind) {
    case 'page':
      return [['page']]
    case 'product':
      return [['track', 'ViewContent', money({ contents: contents([e.item]), content_type: 'product' }, e.item.price, cfg.currency)]]
    case 'add':
      return [['track', 'AddToCart', money({ contents: contents([e.item]), content_type: 'product' }, e.item.price * e.item.quantity, cfg.currency)]]
    case 'checkout':
      return [['track', 'InitiateCheckout', money({ contents: contents(e.items), content_type: 'product' }, itemsValue(e.items), cfg.currency)]]
    case 'purchase':
      if (!cfg.currency) return []
      return [['track', 'Purchase', { contents: contents(e.items), content_type: 'product', value: round2(e.value), currency: cfg.currency }, { event_id: purchaseEventId(e) }]]
  }
  return []
}

/** Google (Analytics 4 and/or Ads, one gtag): the argument lists for gtag(). */
export function gtagCalls(e: StoreEvent, cfg: MarketingConfig, on: { ga4: boolean; ads: boolean }): unknown[][] {
  if (!on.ga4 && !on.ads) return []
  const items = (list: Item[]) => list.map((i) => {
    const o: Record<string, unknown> = { item_id: idFor('ga4', i.id), item_name: i.name, price: i.price, quantity: i.quantity }
    if (i.brand) o.item_brand = i.brand
    // Dynamic remarketing in Google Ads reads id + business vertical.
    if (on.ads) {
      o.id = o.item_id
      o.google_business_vertical = 'retail'
    }
    return o
  })
  switch (e.kind) {
    case 'page':
      // The config call counts the page, and Analytics follows the store's own page changes.
      return []
    case 'product':
      return [['event', 'view_item', money({ items: items([e.item]) }, e.item.price, cfg.currency)]]
    case 'add':
      return [['event', 'add_to_cart', money({ items: items([e.item]) }, e.item.price * e.item.quantity, cfg.currency)]]
    case 'checkout':
      return [['event', 'begin_checkout', money({ items: items(e.items) }, itemsValue(e.items), cfg.currency)]]
    case 'purchase': {
      if (!cfg.currency) return []
      const tx = e.orderNumber || e.orderId
      const out: unknown[][] = [['event', 'purchase', { transaction_id: tx, value: round2(e.value), currency: cfg.currency, shipping: round2(e.shipping), items: items(e.items) }]]
      if (on.ads && cfg.googleAds && cfg.googleAdsLabel) {
        out.push(['event', 'conversion', { send_to: cfg.googleAds + '/' + cfg.googleAdsLabel, value: round2(e.value), currency: cfg.currency, transaction_id: tx }])
      }
      return out
    }
  }
  return []
}

/** Sklik (Seznam event measurement): the argument lists for SEM(). Values in CZK without VAT. */
export function semCalls(e: StoreEvent, cfg: MarketingConfig): unknown[][] {
  const czk = cfg.currency === 'CZK'
  const contents = (items: Item[]) => items.map((i) => ({ id: idFor('sklik', i.id), content_name: i.name, quantity: i.quantity, unit_price: i.price }))
  const valued = (o: Record<string, unknown>, gross: number) => {
    if (czk) {
      o.currency = 'CZK'
      o.value = netOfVat(gross, cfg.vatRate)
    }
    return o
  }
  switch (e.kind) {
    case 'page':
      return [['track', 'PageView']]
    case 'product':
      return [['track', 'ViewContent', valued({ content_type: 'product', contents: contents([e.item]) }, e.item.price)]]
    case 'add':
      return [['track', 'AddToCart', valued({ content_type: 'product', contents: contents([e.item]) }, e.item.price * e.item.quantity)]]
    case 'checkout':
      return [['track', 'InitiateCheckout', valued({ content_type: 'product', contents: contents(e.items) }, itemsValue(e.items))]]
    case 'purchase': {
      // Sklik takes purchases in CZK only.
      if (!czk) return []
      const value = netOfVat(e.value, cfg.vatRate)
      return [['track', 'Purchase', { order_id: e.orderNumber || e.orderId, currency: 'CZK', value, value_tax: round2(e.value - value), content_type: 'product', contents: contents(e.items), delivery_price: round2(e.shipping) }]]
    }
  }
  return []
}

/** The product slug of a product page's path (/products/<slug>), else null. */
export function productSlugOf(pathname: string): string | null {
  const m = /^\/products\/([^/?#]+)\/?$/.exec(pathname)
  if (!m) return null
  try {
    return decodeURIComponent(m[1])
  } catch {
    return m[1]
  }
}

/** What the thank-you page's verified order (/api/order-status) means for a purchase event:
 *  the event, 'wait' while an online payment is still on its way, or null (never send). */
export function purchaseFromStatus(raw: unknown): StoreEvent | 'wait' | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (r.state === 'pending') return 'wait'
  if (r.state !== 'paid' && r.state !== 'placed') return null
  const items: Item[] = []
  if (Array.isArray(r.items)) {
    for (const x of r.items.slice(0, 100)) {
      const item = cleanItem(x)
      if (item) items.push(item)
    }
  }
  const subtotal = Number(r.subtotal)
  const value = Number.isFinite(subtotal) && subtotal > 0 ? round2(subtotal) : itemsValue(items)
  const shipping = Number(r.shipping)
  const orderId = typeof r.orderId === 'string' && /^[0-9a-fA-F-]{36}$/.test(r.orderId) ? r.orderId.toLowerCase() : ''
  const orderNumber = typeof r.orderNumber === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(r.orderNumber) ? r.orderNumber : ''
  if (!(value > 0) || (!orderId && !orderNumber)) return null
  return { kind: 'purchase', orderId, orderNumber, items, value, shipping: Number.isFinite(shipping) && shipping > 0 ? round2(shipping) : 0 }
}
`

const CLIENT = String.raw`// The ad networks' pixels in the browser (locked, platform-managed). instrumentation-client.ts
// fetches this file only after the visitor allowed analytics or marketing in the cookie banner;
// until then no network script, cookie or request exists. What each network is told comes from
// lib/marketing.ts; product ids match the store's product feeds.
import { readConsent } from '@/lib/consent'
import {
  allowedNetworks,
  cleanItem,
  cleanMarketingConfig,
  consentMode,
  gtagCalls,
  metaCalls,
  networkAllowed,
  productSlugOf,
  purchaseFromStatus,
  semCalls,
  tiktokCalls,
  type Item,
  type MarketingConfig,
  type Network,
  type StoreEvent,
} from '@/lib/marketing'

type Call = (...args: unknown[]) => void
type Queue = unknown[] & Record<string, unknown>
interface PixelWindow {
  fbq?: Call & Record<string, unknown>
  _fbq?: unknown
  ttq?: Queue
  TiktokAnalyticsObject?: string
  dataLayer?: unknown[]
  gtag?: Call
  SEM?: Call
}

const SENT_KEY = 'store-marketing-sent'
const CART_KEY = 'store-cart'

let configPromise: Promise<MarketingConfig | null> | null = null
const live = new Set<Network>()
let semReady = false
const semQueue: unknown[][] = []

function win(): Window & PixelWindow {
  return window as unknown as Window & PixelWindow
}

function loadConfig(): Promise<MarketingConfig | null> {
  if (!configPromise) {
    configPromise = fetch('/api/marketing', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: unknown) => cleanMarketingConfig(d))
      .catch(() => null)
  }
  return configPromise
}

function addScript(src: string, onload?: () => void): void {
  const s = document.createElement('script')
  s.async = true
  s.src = src
  if (onload) s.addEventListener('load', onload)
  document.head.appendChild(s)
}

// ─── The networks' own loaders (their documented base code, written out) ─────────────────────

function installMeta(id: string): void {
  const w = win()
  if (!w.fbq) {
    const n = function () {
      // eslint-disable-next-line prefer-rest-params
      const args = arguments
      const self = n as unknown as { callMethod?: { apply: (t: unknown, a: unknown) => void }; queue: unknown[] }
      if (self.callMethod) self.callMethod.apply(self, args)
      else self.queue.push(args)
    } as unknown as Call & Record<string, unknown>
    w.fbq = n
    if (!w._fbq) w._fbq = n
    n.push = n
    n.loaded = true
    n.version = '2.0'
    n.queue = []
    addScript('https://connect.facebook.net/en_US/fbevents.js')
  }
  w.fbq('init', id)
}

const TIKTOK_METHODS = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent']

function installTikTok(id: string): void {
  const w = win()
  w.TiktokAnalyticsObject = 'ttq'
  const ttq: Queue = w.ttq || ([] as unknown as Queue)
  w.ttq = ttq
  const defer = (target: Queue, method: string) => {
    target[method] = function () {
      // eslint-disable-next-line prefer-rest-params
      target.push([method].concat(Array.prototype.slice.call(arguments, 0)))
    }
  }
  for (const m of TIKTOK_METHODS) defer(ttq, m)
  ttq.instance = function (key: string) {
    const all = (ttq._i || {}) as Record<string, Queue>
    const inst = all[key] || ([] as unknown as Queue)
    for (const m of TIKTOK_METHODS) defer(inst, m)
    return inst
  }
  ttq.load = function (pixel: string, options?: Record<string, unknown>) {
    const src = 'https://analytics.tiktok.com/i18n/pixel/events.js'
    const instances = (ttq._i = ttq._i || {}) as Record<string, Queue>
    const one = [] as unknown as Queue
    one._u = src
    instances[pixel] = one
    const times = (ttq._t = ttq._t || {}) as Record<string, number>
    times[pixel] = Date.now()
    const opts = (ttq._o = ttq._o || {}) as Record<string, unknown>
    opts[pixel] = options || {}
    addScript(src + '?sdkid=' + encodeURIComponent(pixel) + '&lib=ttq')
  }
  ;(ttq.load as (pixel: string) => void)(id)
}

function ensureGtag(firstId: string): Call {
  const w = win()
  if (!w.gtag) {
    w.dataLayer = w.dataLayer || []
    const layer = w.dataLayer
    w.gtag = function () {
      // gtag needs the arguments object itself, not an array.
      // eslint-disable-next-line prefer-rest-params
      layer.push(arguments)
    }
    addScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(firstId))
    w.gtag('consent', 'default', consentMode({ analytics: false, marketing: false }))
    w.gtag('js', new Date())
  }
  return w.gtag
}

// The page's address without what only the shopper's own link carries (the thank-you page's order
// id and token, a card payment's session id), for the networks that take the address from us.
function pageLocation(): string {
  try {
    const u = new URL(window.location.href)
    for (const k of ['t', 'orderId', 'session_id']) u.searchParams.delete(k)
    return u.toString()
  } catch {
    return window.location.origin + window.location.pathname
  }
}

function semCall(args: unknown[]): void {
  const w = win()
  if (semReady && typeof w.SEM === 'function') w.SEM(...args)
  else semQueue.push(args)
}

function installSklik(id: string): void {
  addScript('https://l.seznam.cz/sul.js?id=' + encodeURIComponent(id), () => {
    semReady = true
    const w = win()
    if (typeof w.SEM !== 'function') return
    const queued = semQueue.splice(0, semQueue.length)
    for (const args of queued) w.SEM(...args)
  })
}

// ─── Sending ─────────────────────────────────────────────────────────────────────────────────

function send(e: StoreEvent, cfg: MarketingConfig, only: Set<Network>): void {
  const w = win()
  try {
    if (only.has('meta') && w.fbq) for (const args of metaCalls(e, cfg)) w.fbq(...args)
  } catch {
    // A network's error never breaks the store.
  }
  try {
    const ttq = w.ttq
    if (only.has('tiktok') && ttq) {
      for (const [method, ...rest] of tiktokCalls(e, cfg)) {
        const fn = ttq[String(method)]
        if (typeof fn === 'function') (fn as Call)(...rest)
      }
    }
  } catch {
    // ignore
  }
  try {
    const on = { ga4: only.has('ga4'), ads: only.has('googleAds') }
    if ((on.ga4 || on.ads) && w.gtag) for (const args of gtagCalls(e, cfg, on)) w.gtag(...args)
  } catch {
    // ignore
  }
  try {
    if (only.has('sklik')) for (const args of semCalls(e, cfg)) semCall(args)
  } catch {
    // ignore
  }
}

// ─── What the visitor did ────────────────────────────────────────────────────────────────────

async function productItem(slug: string): Promise<Item | null> {
  try {
    const mod = await import('@/data/products')
    const list = (mod as unknown as { products?: unknown }).products
    if (!Array.isArray(list)) return null
    const p = list.find((x) => !!x && typeof x === 'object' && (x as { slug?: unknown }).slug === slug)
    return p ? cleanItem({ ...(p as Record<string, unknown>), quantity: 1 }) : null
  } catch {
    return null
  }
}

function cartItems(): Item[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(CART_KEY) || '[]') as unknown
    if (!Array.isArray(raw)) return []
    const out: Item[] = []
    for (const line of raw.slice(0, 100)) {
      if (!line || typeof line !== 'object') continue
      const l = line as { product?: Record<string, unknown>; quantity?: unknown }
      const item = l.product ? cleanItem({ ...l.product, quantity: l.quantity }) : null
      if (item) out.push(item)
    }
    return out
  } catch {
    return []
  }
}

function sentList(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(SENT_KEY) || '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function markSent(keys: string[]): void {
  try {
    window.localStorage.setItem(SENT_KEY, JSON.stringify(sentList().concat(keys).slice(-60)))
  } catch {
    // Storage blocked: a reload may send it again; the networks de-duplicate by the order id.
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// The thank-you page: the purchase comes from the verified order, never from the address. A card
// payment may land a moment after the shopper does, so a pending order is asked again a few times.
async function purchase(search: string, cfg: MarketingConfig, only: Set<Network>): Promise<void> {
  const p = new URLSearchParams(search)
  const order = p.get('order') || ''
  const orderId = p.get('orderId') || ''
  const token = p.get('t') || ''
  if (!/^[A-Za-z0-9-]{1,40}$/.test(order) || !/^[A-Za-z0-9_-]{16,200}$/.test(token)) return
  const key = (orderId || order).toLowerCase()
  const done = sentList()
  const targets = new Set([...only].filter((n) => done.indexOf(key + ':' + n) < 0))
  if (targets.size === 0) return
  const q = new URLSearchParams({ order, t: token })
  if (/^[0-9a-fA-F-]{36}$/.test(orderId)) q.set('orderId', orderId)
  for (const delay of [0, 1500, 3000, 6000, 10000]) {
    if (delay) await wait(delay)
    let status: unknown = null
    try {
      const res = await fetch('/api/order-status?' + q.toString(), { cache: 'no-store' })
      status = res.ok ? await res.json() : null
    } catch {
      status = null
    }
    const ev = purchaseFromStatus(status)
    if (ev === 'wait') continue
    if (!ev) return
    markSent([...targets].map((n) => key + ':' + n))
    send(ev, cfg, targets)
    return
  }
}

async function pageEvents(cfg: MarketingConfig, only: Set<Network>): Promise<void> {
  const { pathname, search } = window.location
  const slug = productSlugOf(pathname)
  if (slug) {
    const item = await productItem(slug)
    if (item) send({ kind: 'product', item }, cfg, only)
    return
  }
  if (pathname === '/cart' || pathname === '/cart/') {
    const items = cartItems()
    if (items.length) send({ kind: 'checkout', items }, cfg, only)
    return
  }
  if (pathname === '/success' || pathname === '/success/') await purchase(search, cfg, only)
}

// ─── Starting, consent changes, navigation ──────────────────────────────────────────────────

let running: Promise<void> | null = null

/** Loads what the visitor's answer now allows (once each). A network that is running but no longer
 *  allowed cannot be unloaded: the page starts again without it. */
export function startMarketing(): Promise<void> {
  const next = (running || Promise.resolve()).then(async () => {
    const cfg = await loadConfig()
    if (!cfg) return
    const consent = readConsent()
    for (const n of live) {
      if (!networkAllowed(n, consent)) {
        window.location.reload()
        return
      }
    }
    const added = new Set(allowedNetworks(cfg, consent).filter((n) => !live.has(n)))
    if (added.size === 0) return
    const mode = consentMode(consent)
    for (const n of added) {
      try {
        if (n === 'meta' && cfg.meta) installMeta(cfg.meta)
        else if (n === 'tiktok' && cfg.tiktok) installTikTok(cfg.tiktok)
        else if (n === 'ga4' && cfg.ga4) {
          const gtag = ensureGtag(cfg.ga4)
          gtag('consent', 'update', mode)
          gtag('config', cfg.ga4, { page_location: pageLocation() })
        } else if (n === 'googleAds' && cfg.googleAds) {
          const gtag = ensureGtag(cfg.googleAds)
          gtag('consent', 'update', mode)
          gtag('config', cfg.googleAds, { page_location: pageLocation() })
        } else if (n === 'sklik' && cfg.sklik) {
          semCall(['updateConsent', { consent_mode: { ...mode, functionality_storage: 'denied' } }])
          installSklik(cfg.sklik)
        }
        live.add(n)
      } catch {
        // A network that fails to start stays off.
      }
    }
    const started = new Set([...added].filter((n) => live.has(n)))
    send({ kind: 'page' }, cfg, started)
    await pageEvents(cfg, started)
  })
  running = next.catch(() => undefined)
  return running
}

function sameAddress(url: string): boolean {
  try {
    const target = new URL(url, window.location.href)
    return target.pathname === window.location.pathname && target.search === window.location.search
  } catch {
    return true
  }
}

/** A page change inside the store (instrumentation-client's onRouterTransitionStart). Meta, TikTok and
 *  Analytics follow page changes themselves; Sklik is told, and the new page's own event is sent. */
export function onNavigate(url: string): void {
  const started = Date.now()
  const check = () => {
    if (!sameAddress(url)) {
      // The new page is not there yet (a slow network can take a while); a navigation that never
      // arrives — or that another one overtook — sends nothing.
      const waited = Date.now() - started
      if (waited < 20000) setTimeout(check, waited < 2000 ? 50 : 250)
      return
    }
    void (running || Promise.resolve()).then(async () => {
      const cfg = await loadConfig()
      if (!cfg || live.size === 0) return
      if (live.has('sklik')) send({ kind: 'page' }, cfg, new Set<Network>(['sklik']))
      await pageEvents(cfg, new Set(live))
    })
  }
  check()
}

// Add to cart: the cart provider announces every addition.
if (typeof window !== 'undefined') {
  window.addEventListener('store:add-to-cart', (ev: Event) => {
    const item = cleanItem((ev as CustomEvent).detail)
    if (!item) return
    void (running || Promise.resolve()).then(async () => {
      const cfg = await loadConfig()
      if (cfg && live.size) send({ kind: 'add', item }, cfg, new Set(live))
    })
  })
}
`

const ROUTE = String.raw`// GET /api/marketing — the ad networks this store measures with: their public pixel ids, the
// store's currency and the VAT in its prices. Locked file. Hosted stores read them from the
// platform (changes show within minutes, no rebuild); a store running on its own reads env:
// META_PIXEL_ID, TIKTOK_PIXEL_ID, GA_MEASUREMENT_ID, GOOGLE_ADS_ID, GOOGLE_ADS_PURCHASE_LABEL,
// SKLIK_SEM_ID, VAT_RATE. The browser asks only after the visitor allowed it in the cookie banner.
import { NextResponse } from 'next/server'
import { config } from '@/data/config'
import { cleanMarketingConfig } from '@/lib/marketing'
import { platformUrl } from '@/lib/platform'

export const dynamic = 'force-dynamic'

const HEADERS = { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400' }

function fromEnv(): Record<string, unknown> {
  return {
    meta: process.env.META_PIXEL_ID,
    tiktok: process.env.TIKTOK_PIXEL_ID,
    ga4: process.env.GA_MEASUREMENT_ID,
    googleAds: process.env.GOOGLE_ADS_ID,
    googleAdsLabel: process.env.GOOGLE_ADS_PURCHASE_LABEL,
    sklik: process.env.SKLIK_SEM_ID,
    vatRate: Number(process.env.VAT_RATE || 0),
  }
}

async function fromPlatform(base: string, projectId: string): Promise<Record<string, unknown>> {
  const res = await fetch(base + '/api/store/marketing?projectId=' + encodeURIComponent(projectId), { cache: 'no-store' })
  if (!res.ok) return {}
  const d = await res.json() as unknown
  return d && typeof d === 'object' ? d as Record<string, unknown> : {}
}

export async function GET() {
  const projectId = process.env.QUANTE_PROJECT_ID
  const base = platformUrl()
  let raw: Record<string, unknown> = {}
  try {
    raw = projectId && base ? await fromPlatform(base, projectId) : fromEnv()
  } catch {
    raw = {}
  }
  const cfg = cleanMarketingConfig({ ...raw, currency: config.brand.currency })
  return NextResponse.json(cfg ?? {}, { headers: HEADERS })
}
`

const BUTTON = String.raw`'use client'
// "Cookie settings" on the cookie policy (locked): opens the banner's settings again.
import { openConsentSettings } from '@/lib/consent'
import { t } from '@/lib/i18n'

export default function ConsentSettingsButton() {
  return (
    <button
      type="button"
      onClick={() => openConsentSettings()}
      style={{ marginTop: 4, padding: '0.6rem 1.1rem', borderRadius: 'var(--radius)', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
    >
      {t('cookieSettings')}
    </button>
  )
}
`

/** The consent + pixel files of every code-gen store, by path (all locked). */
export const MARKETING_FILES: Readonly<Record<string, string>> = {
  'lib/consent.ts': CONSENT,
  'lib/marketing.ts': CORE,
  'lib/marketing-client.ts': CLIENT,
  'app/api/marketing/route.ts': ROUTE,
  'components/legal/ConsentSettingsButton.tsx': BUTTON,
}

// The default cookie banner (components/layout/CookieConsent.tsx, EDITABLE): three answers that are
// equally easy — accept all, only necessary, settings — saved through lib/consent.ts. An AI copy must
// keep importing '@/lib/consent' (EDITABLE_FILE_REQUIREMENTS in build.ts), or the default comes back.
export const COOKIE_BANNER = String.raw`'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { t } from '@/lib/i18n'
import { CONSENT_OPEN_EVENT, readConsent, saveConsent } from '@/lib/consent'

// The cookie banner. The store may restyle it, but it keeps the three answers, equally easy to
// give, and saves them with saveConsent() from '@/lib/consent': the ad link and the ad networks'
// pixels read the answer there, and nothing optional runs before it.
export function CookieConsent() {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState(false)
  const [analytics, setAnalytics] = useState(false)
  const [marketing, setMarketing] = useState(false)

  useEffect(() => {
    const c = readConsent()
    setAnalytics(c.analytics)
    setMarketing(c.marketing)
    if (!c.decided) setOpen(true)
    function reopen(e: Event) {
      e.preventDefault()
      const now = readConsent()
      setAnalytics(now.analytics)
      setMarketing(now.marketing)
      setSettings(true)
      setOpen(true)
    }
    window.addEventListener(CONSENT_OPEN_EVENT, reopen)
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen)
  }, [])

  function answer(a: boolean, m: boolean) {
    saveConsent({ analytics: a, marketing: m })
    setOpen(false)
    setSettings(false)
  }

  if (!open) return null

  const button = { borderRadius: 'var(--radius)', padding: '0.6rem 1.1rem', fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' as const, minHeight: 44 }
  const primary = { ...button, background: 'var(--color-accent)', color: 'var(--color-accent-text)', border: '1px solid var(--color-accent)' }
  const secondary = { ...button, background: 'var(--color-text)', color: 'var(--color-bg)', border: '1px solid var(--color-text)' }
  const quiet = { ...button, background: 'transparent', color: 'var(--color-text)', border: '1px solid var(--color-border)' }
  // "Only necessary" and "Accept all" always sit side by side at the same size; on a phone they take
  // the first row and the quiet button goes under them (wrap-reverse).
  const actions = { display: 'flex', flexWrap: 'wrap-reverse' as const, gap: 8, justifyContent: 'flex-end' }
  const pair = { display: 'flex', gap: 8, flex: '100 1 260px' }

  const rows: Array<{ key: 'necessary' | 'analytics' | 'marketing'; title: string; note: string; on: boolean; set?: (v: boolean) => void }> = [
    { key: 'necessary', title: t('cookieNecessary'), note: t('cookieNecessaryNote'), on: true },
    { key: 'analytics', title: t('cookieAnalytics'), note: t('cookieAnalyticsNote'), on: analytics, set: setAnalytics },
    { key: 'marketing', title: t('cookieMarketing'), note: t('cookieMarketingNote'), on: marketing, set: setMarketing },
  ]

  return (
    <div
      role="dialog"
      aria-label={t('cookieSettings')}
      style={{
        position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 60, maxWidth: 760, margin: '0 auto',
        background: 'var(--color-surface)', color: 'var(--color-text)', border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius)', boxShadow: '0 12px 40px rgba(0,0,0,0.18)', padding: '1rem 1.1rem',
        maxHeight: 'calc(100vh - 24px)', overflowY: 'auto',
      }}
    >
      {settings ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: 15 }}>{t('cookieSettings')}</p>
          {rows.map((r) => (
            <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0.6rem 0', borderTop: '1px solid var(--color-border)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{r.title}</p>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--color-muted)', lineHeight: 1.45 }}>{r.note}</p>
              </div>
              {r.set ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={r.on}
                  aria-label={r.title}
                  onClick={() => r.set && r.set(!r.on)}
                  style={{ position: 'relative', width: 46, height: 26, flexShrink: 0, borderRadius: 999, border: '1px solid var(--color-border)', background: r.on ? 'var(--color-accent)' : 'var(--color-bg)', cursor: 'pointer', padding: 0 }}
                >
                  <span style={{ position: 'absolute', top: 2, left: r.on ? 22 : 2, width: 20, height: 20, borderRadius: 999, background: r.on ? 'var(--color-accent-text)' : 'var(--color-muted)', transition: 'left 0.15s' }} />
                </button>
              ) : (
                <span style={{ fontSize: 12, color: 'var(--color-muted)', whiteSpace: 'nowrap' }}>{t('alwaysOn')}</span>
              )}
            </div>
          ))}
          <div style={actions}>
            <button type="button" onClick={() => answer(analytics, marketing)} style={{ ...quiet, flex: '1 0 auto' }}>{t('saveChoices')}</button>
            <div style={pair}>
              <button type="button" onClick={() => answer(false, false)} style={{ ...secondary, flex: '1 1 0' }}>{t('onlyNecessary')}</button>
              <button type="button" onClick={() => answer(true, true)} style={{ ...primary, flex: '1 1 0' }}>{t('acceptAll')}</button>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <p style={{ fontSize: 14, margin: 0, flex: '999 1 320px', lineHeight: 1.5 }}>
            {t('cookieMessage')}{' '}
            <Link href="/cookies" style={{ color: 'var(--color-accent)', textDecoration: 'underline' }}>{t('learnMore')}</Link>
          </p>
          <div style={{ ...actions, flex: '1 1 auto' }}>
            <button type="button" onClick={() => setSettings(true)} style={{ ...quiet, flex: '1 0 auto' }}>{t('customize')}</button>
            <div style={pair}>
              <button type="button" onClick={() => answer(false, false)} style={{ ...secondary, flex: '1 1 0' }}>{t('onlyNecessary')}</button>
              <button type="button" onClick={() => answer(true, true)} style={{ ...primary, flex: '1 1 0' }}>{t('acceptAll')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
`
