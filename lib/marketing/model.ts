// The ad networks' pixels of a store, platform side (CLAUDE.md §13zf, 2026-12-07). Pure: no imports.
//
// The merchant enters the public ids in Studio → Settings → Ads & tracking (MarketingPanel.tsx,
// PUT /api/projects/[id]/marketing → project_secrets.marketing_json). The store reads them at run
// time through its locked /api/marketing (GET /api/store/marketing here) and loads the networks'
// scripts only for visitors who allowed them in its cookie banner (lib/store-template/marketing.ts).
// The ids are public by nature (every page that loads a pixel shows its id); no access token is
// stored here. Server events (Conversions API, Events API) are a later step.

/** The first store scaffold with the consent banner and the pixels (SCAFFOLD_VERSION in build.ts). */
export const MARKETING_SCAFFOLD_VERSION = 10

export type MarketingKey = 'meta' | 'tiktok' | 'ga4' | 'googleAds' | 'googleAdsLabel' | 'sklik'
export const MARKETING_KEYS: MarketingKey[] = ['meta', 'tiktok', 'ga4', 'googleAds', 'googleAdsLabel', 'sklik']

export type MarketingSettings = Partial<Record<MarketingKey, string>>

/** What a valid id looks like — the same rules as the store's lib/marketing.ts (a test compares them). */
export const ID_PATTERNS: Record<MarketingKey, RegExp> = {
  meta: /^\d{8,20}$/,
  tiktok: /^[A-Z0-9]{10,32}$/,
  ga4: /^G-[A-Z0-9]{4,16}$/,
  googleAds: /^AW-\d{6,14}$/,
  googleAdsLabel: /^[A-Za-z0-9_-]{4,64}$/,
  // Sklik does not publish the format (an account's SEM ID, or a Zboží.cz outlet's combined one):
  // anything URL-safe-ish; the store puts it into the script address encoded.
  sklik: /^[A-Za-z0-9][A-Za-z0-9_.:|/+=-]{0,95}$/,
}

const UPPER_CASE: MarketingKey[] = ['tiktok', 'ga4', 'googleAds']

/** The ids found in pasted text: a bare id, or the network's whole base code / event snippet. */
export function extractIds(text: string): MarketingSettings {
  const s = String(text ?? '').slice(0, 20_000)
  const out: MarketingSettings = {}
  const meta = /fbq\(\s*['"]init['"]\s*,\s*['"](\d{8,20})['"]/.exec(s) ?? /facebook\.com\/tr\?id=(\d{8,20})/.exec(s)
  if (meta) out.meta = meta[1]
  const tiktok = /ttq\.load\(\s*['"]([A-Za-z0-9]{10,32})['"]/.exec(s) ?? /[?&]sdkid=([A-Za-z0-9]{10,32})/.exec(s)
  if (tiktok) out.tiktok = tiktok[1].toUpperCase()
  const ga4 = /\b(G-[A-Z0-9]{4,16})\b/i.exec(s)
  if (ga4) out.ga4 = ga4[1].toUpperCase()
  const ads = /\b(AW-\d{6,14})(?:\/([A-Za-z0-9_-]{4,64}))?/i.exec(s)
  if (ads) {
    out.googleAds = ads[1].toUpperCase()
    if (ads[2]) out.googleAdsLabel = ads[2]
  }
  const sklik = /sul\.js\?(?:[^"'\s<>]*&(?:amp;)?)?id=([^"'&\s<>]{1,200})/.exec(s)
  if (sklik) {
    let id = sklik[1]
    try {
      id = decodeURIComponent(id)
    } catch {
      // keep it as written
    }
    if (ID_PATTERNS.sklik.test(id)) out.sklik = id
  }
  return out
}

/** One field as typed or pasted: the id it holds, '' when empty, or null when it is not one. */
export function normalizeId(key: MarketingKey, raw: unknown): string | null {
  if (raw === null || raw === undefined) return ''
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text) return ''
  let value = UPPER_CASE.includes(key) ? text.toUpperCase() : text
  if (!ID_PATTERNS[key].test(value)) {
    // Pasted code: take this network's id out of it.
    const found = extractIds(text)[key]
    if (!found) return null
    value = found
  }
  return ID_PATTERNS[key].test(value) ? value : null
}

export const ID_ERRORS: Record<MarketingKey, string> = {
  meta: 'A Meta pixel (dataset) ID is 15–16 digits.',
  tiktok: 'A TikTok pixel ID is about 20 letters and digits, e.g. C4ABCDEF1234567890AB.',
  ga4: 'A Google Analytics measurement ID starts with G-, e.g. G-AB12CD34EF.',
  googleAds: 'A Google Ads ID starts with AW-, e.g. AW-123456789.',
  googleAdsLabel: 'The conversion label is the part after the slash in send_to, e.g. AbC-D_efG12.',
  sklik: 'Paste the SEM ID — or the whole SEM code — from Sklik → Account settings.',
}

/** A save from the panel, cleaned: every field checked, pasted code reduced to its id. */
export function cleanSettings(raw: unknown): { settings: MarketingSettings; errors: Partial<Record<MarketingKey, string>> } {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const settings: MarketingSettings = {}
  const errors: Partial<Record<MarketingKey, string>> = {}
  for (const key of MARKETING_KEYS) {
    const v = normalizeId(key, r[key])
    if (v === null) errors[key] = ID_ERRORS[key]
    else if (v) settings[key] = v
  }
  // "AW-123/label" pasted into the Ads field brings its label along.
  if (settings.googleAds && !settings.googleAdsLabel && typeof r.googleAds === 'string') {
    const label = extractIds(r.googleAds).googleAdsLabel
    if (label) settings.googleAdsLabel = label
  }
  if (settings.googleAdsLabel && !settings.googleAds) {
    errors.googleAds = 'Add the Google Ads ID (AW-…) that the conversion label belongs to.'
  }
  return { settings, errors }
}

/** Settings as stored, read again strictly (the row is data). */
export function readSettings(raw: unknown): MarketingSettings {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const out: MarketingSettings = {}
  for (const key of MARKETING_KEYS) {
    const v = typeof r[key] === 'string' ? (r[key] as string).trim() : ''
    if (v && ID_PATTERNS[key].test(v)) out[key] = v
  }
  if (!out.googleAds) delete out.googleAdsLabel
  return out
}

export function anyNetwork(s: MarketingSettings): boolean {
  return !!(s.meta || s.tiktok || s.ga4 || s.googleAds || s.sklik)
}

/** What the store's /api/marketing gets: the ids and the VAT in its prices (Sklik is told values
 *  without VAT; the CZ standard rate for a VAT payer — reduced rates are not modelled). */
export function storeConfig(s: MarketingSettings, business: { vatRegistered?: unknown } | null): MarketingSettings & { vatRate: number } {
  return { ...readSettings(s), vatRate: business?.vatRegistered === true ? 21 : 0 }
}

/** True when the live build predates the pixels (the free store update brings them). */
export function needsUpdate(liveVersion: number | null): boolean {
  return liveVersion !== null && liveVersion < MARKETING_SCAFFOLD_VERSION
}

// ─── What the merchant reads in the panel (checked against each network's help, 2026-12-07) ────

export interface NetworkGuide {
  key: 'meta' | 'tiktok' | 'ga4' | 'googleAds' | 'sklik'
  name: string
  field: string
  example: string
  /** Which cookie-banner answer it needs. */
  consent: 'analytics' | 'marketing'
  gets: string
  steps: string[]
  link: { label: string; href: string }
}

export const NETWORK_GUIDE: NetworkGuide[] = [
  {
    key: 'meta',
    name: 'Meta (Facebook & Instagram)',
    field: 'Pixel / dataset ID',
    example: '123456789012345',
    consent: 'marketing',
    gets: 'Page views, product views, add to cart, checkout and purchases — for Meta ads reporting, optimisation and audiences.',
    steps: ['Open Events Manager.', 'Data sources → your dataset (pixel).', 'Copy the 15–16 digit ID shown under its name (also in Settings).'],
    link: { label: 'Events Manager', href: 'https://business.facebook.com/events_manager2' },
  },
  {
    key: 'tiktok',
    name: 'TikTok',
    field: 'Pixel ID',
    example: 'C4ABCDEF1234567890AB',
    consent: 'marketing',
    gets: 'Page views, product views, add to cart, checkout and purchases — for TikTok ads reporting and optimisation.',
    steps: ['TikTok Ads Manager → Tools → Events.', 'Data sources → your web pixel.', 'Copy the pixel ID shown with its name.'],
    link: { label: 'TikTok Events Manager', href: 'https://ads.tiktok.com/i18n/events_manager' },
  },
  {
    key: 'ga4',
    name: 'Google Analytics 4',
    field: 'Measurement ID',
    example: 'G-AB12CD34EF',
    consent: 'analytics',
    gets: 'Page views and the shop events view_item, add_to_cart, begin_checkout and purchase with revenue.',
    steps: ['Admin → Data collection and modification → Data streams.', 'Open your web stream.', 'Copy the Measurement ID (G-…) in the first row.'],
    link: { label: 'Google Analytics', href: 'https://analytics.google.com/' },
  },
  {
    key: 'googleAds',
    name: 'Google Ads',
    field: 'Google Ads ID + purchase conversion label',
    example: 'AW-123456789/AbC-D_efG12',
    consent: 'marketing',
    gets: 'Purchases as a conversion with value, and product views for remarketing.',
    steps: ['Goals → Conversions → Summary → your purchase conversion.', 'Tag setup → Install the tag yourself.', "In the event snippet, copy send_to ('AW-…/…') and paste it here — the label comes along."],
    link: { label: 'Google Ads conversions', href: 'https://ads.google.com/aw/conversions' },
  },
  {
    key: 'sklik',
    name: 'Sklik (Seznam)',
    field: 'SEM ID',
    example: '',
    consent: 'marketing',
    gets: 'Page views, product views, add to cart, checkout and purchases (Seznam event measurement, also for Zboží.cz). Values in CZK without VAT.',
    steps: [
      'Sklik → Account settings.',
      'Next to the SEM ID click “Show SEM code”, and paste the ID or the whole code here.',
      'Selling on Zboží.cz? Use the combined SEM ID of your store outlet listed there, not the account’s own — Zboží.cz then also asks your customers for reviews.',
    ],
    link: { label: 'Sklik settings', href: 'https://www.sklik.cz/settings' },
  },
]

/** What the store sends, by network (the panel's table; names as each network reads them). */
export const EVENT_TABLE: Array<{ when: string; meta: string; tiktok: string; google: string; sklik: string }> = [
  { when: 'Any page', meta: 'PageView', tiktok: 'page', google: 'page_view', sklik: 'PageView' },
  { when: 'Product page', meta: 'ViewContent', tiktok: 'ViewContent', google: 'view_item', sklik: 'ViewContent' },
  { when: 'Add to cart', meta: 'AddToCart', tiktok: 'AddToCart', google: 'add_to_cart', sklik: 'AddToCart' },
  { when: 'Cart & checkout page', meta: 'InitiateCheckout', tiktok: 'InitiateCheckout', google: 'begin_checkout', sklik: 'InitiateCheckout' },
  { when: 'Thank-you page', meta: 'Purchase', tiktok: 'Purchase', google: 'purchase + Ads conversion', sklik: 'Purchase' },
]

// ─── The cookie policy and privacy policy name what is switched on ────────────────────────────

export interface MarketingTool {
  /** Which network (the legal pages word it in every language: lib/store-legal/shared.ts). */
  id: 'ga4' | 'meta' | 'tiktok' | 'googleAds' | 'sklik'
  name: string
  provider: string
  category: 'analytics' | 'marketing'
  cookies: string
  purpose: string
}

export function toolsInUse(s: MarketingSettings): MarketingTool[] {
  const r = readSettings(s)
  const out: MarketingTool[] = []
  if (r.ga4) out.push({ id: 'ga4', name: 'Google Analytics', provider: 'Google Ireland Limited', category: 'analytics', cookies: '_ga, _ga_* (up to 2 years)', purpose: 'counts visits, pages and purchases in aggregate' })
  if (r.meta) out.push({ id: 'meta', name: 'Meta Pixel', provider: 'Meta Platforms Ireland Limited', category: 'marketing', cookies: '_fbp, _fbc (up to 90 days)', purpose: 'measures our Facebook and Instagram ads and shows you relevant ones' })
  if (r.tiktok) out.push({ id: 'tiktok', name: 'TikTok Pixel', provider: 'TikTok Technology Limited', category: 'marketing', cookies: '_ttp, ttcsid (up to 13 months)', purpose: 'measures our TikTok ads and shows you relevant ones' })
  if (r.googleAds) out.push({ id: 'googleAds', name: 'Google Ads', provider: 'Google Ireland Limited', category: 'marketing', cookies: '_gcl_au, _gcl_aw (up to 90 days)', purpose: 'measures purchases from our Google ads and shows you relevant ones' })
  if (r.sklik) out.push({ id: 'sklik', name: 'Sklik (Seznam event measurement)', provider: 'Seznam.cz, a.s.', category: 'marketing', cookies: 'sid, udid (Seznam)', purpose: 'measures our Sklik and Zboží.cz ads and shows you relevant ones' })
  return out
}
