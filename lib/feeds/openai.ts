// ChatGPT Ads readiness (Qgent, 2026-12-11, CLAUDE.md §13zq): a store's catalog turned into OpenAI's
// product feed, the problems that would get rows rejected, and a short checklist of what ChatGPT
// Ads needs (market, feed, identifiers, pixel, conversion events, agent chats). Pure — the tests
// load this file directly; lib/qgent/chatgpt-ads.ts does the fetching. Client-safe (the /qgent
// panel builds the CSV / JSONL download from the rows with toCsv / toJsonl).
//
// Spec checked 2026-12-11:
//   product file schema  https://developers.openai.com/commerce/specs/feed
//   ads product feeds    https://developers.openai.com/ads/product-feeds  (UTF-8 CSV, one row per item)
//   Ads Manager feeds    https://help.openai.com/en/articles/20001268  (Tools → Feeds; CSV/TXT upload,
//                        hosted HTTPS URL or SFTP; items expire after 2 weeks)
//   Europe               https://openai.com/index/chatgpt-ads-expands-across-europe/ (31 markets)
// The schema's own country list (target_countries) currently names US, CA and MX for organic
// ChatGPT shopping; ads take the advertiser's market. Nothing here invents a field OpenAI doesn't list.
//
// Everything read from a store is third-party DATA: it only becomes values in the rows.

import { absUrl, cleanText, extractJsonLd, parsePrice } from '../qscan/extract.ts'
import { validGtin } from './gtin.ts'

export type OaiLang = 'cs' | 'en'
export type Availability = 'in_stock' | 'out_of_stock' | 'pre_order' | 'backorder' | 'unknown'

/** One product as read from the store, before the OpenAI rules. */
export interface OaiSource {
  id: string
  title: string
  description: string
  url: string | null
  images: string[]
  price: number | null
  /** The price before a discount (the row's price), when the store marks one. */
  compareAtPrice: number | null
  currency: string | null
  availability: Availability | null
  brand: string | null
  gtin: string | null
  mpn: string | null
  category: string | null
}

export interface OaiContext {
  sellerName: string
  sellerUrl: string
  /** ISO 3166-1 alpha-2, upper case. */
  storeCountry: string
  /** Currency when a product doesn't say its own. */
  currency: string | null
  privacyUrl: string | null
  termsUrl: string | null
  returnsUrl: string | null
}

/** The columns of the CSV, in OpenAI's order (base fields first). */
export const OAI_COLUMNS = [
  'item_id', 'title', 'description', 'url', 'brand', 'seller_name', 'seller_url', 'image_url',
  'additional_image_urls', 'availability', 'price', 'sale_price', 'gtin', 'mpn', 'condition',
  'product_category', 'target_countries', 'store_country', 'return_policy', 'seller_privacy_policy',
  'seller_tos', 'is_eligible_search', 'is_eligible_checkout', 'is_ads_eligible',
] as const
export type OaiColumn = typeof OAI_COLUMNS[number]
export type OaiRow = Partial<Record<OaiColumn, string | boolean | string[]>>

export const OAI_LIMITS = { title: 150, description: 5000, rows: 2000, images: 10 } as const

/** The 31 European markets ChatGPT Ads reached in August 2026 (EU 27 + IS, LI, NO, CH). */
export const ADS_EU_MARKETS = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT',
  'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'CH',
] as const
/** Markets outside Europe where ChatGPT Ads ran first. */
export const ADS_OTHER_MARKETS = ['US', 'GB', 'CA', 'MX'] as const

const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'CLP', 'ISK', 'VND', 'XOF', 'XAF'])

// ── problems ────────────────────────────────────────────────────────────────────────────────

export type IssueCode =
  | 'no_title' | 'no_description' | 'no_url' | 'no_image' | 'no_price' | 'no_currency' | 'not_https'
  | 'brand_from_store' | 'availability_unknown' | 'no_gtin' | 'bad_gtin' | 'title_cut' | 'description_cut'
  | 'image_format'

/** error = the row would be rejected, so it is left out of the export; warn = in, but weaker. */
export const ISSUE_LEVEL: Record<IssueCode, 'error' | 'warn'> = {
  no_title: 'error', no_description: 'error', no_url: 'error', no_image: 'error', no_price: 'error',
  no_currency: 'error', not_https: 'error',
  brand_from_store: 'warn', availability_unknown: 'warn', no_gtin: 'warn', bad_gtin: 'warn',
  title_cut: 'warn', description_cut: 'warn', image_format: 'warn',
}

export const ISSUE_TEXT: Record<IssueCode, Record<OaiLang, string>> = {
  no_title: { cs: 'Chybí název produktu.', en: 'The product has no title.' },
  no_description: { cs: 'Chybí popis, OpenAI ho chce u každého produktu.', en: 'No description. OpenAI wants one for every product.' },
  no_url: { cs: 'Chybí adresa stránky produktu.', en: 'No product page address.' },
  no_image: { cs: 'Chybí fotka produktu.', en: 'No product photo.' },
  no_price: { cs: 'Cena se nedá přečíst.', en: 'The price can’t be read.' },
  no_currency: { cs: 'Neznámá měna ceny.', en: 'The price has no currency.' },
  not_https: { cs: 'Stránka nebo fotka nemá zabezpečenou adresu (https).', en: 'The page or the photo is not on a secure address (https).' },
  brand_from_store: { cs: 'Produkt nemá značku, použili jsme jméno obchodu.', en: 'The product has no brand, so we used the name of the store.' },
  availability_unknown: { cs: 'Nedá se zjistit, jestli je skladem.', en: 'We can’t tell if it is in stock.' },
  no_gtin: { cs: 'Chybí EAN, ChatGPT pak produkt hůř pozná.', en: 'No barcode number (EAN), so ChatGPT recognizes the product less well.' },
  bad_gtin: { cs: 'EAN není správně, vynechali jsme ho.', en: 'The barcode number (EAN) is wrong, so we left it out.' },
  title_cut: { cs: 'Název je delší než 150 znaků, zkrátili jsme ho.', en: 'The name is over 150 characters, so we shortened it.' },
  description_cut: { cs: 'Popis je delší než 5 000 znaků, zkrátili jsme ho.', en: 'The description is over 5,000 characters, so we shortened it.' },
  image_format: { cs: 'Fotka není JPEG ani PNG, OpenAI jiné nebere.', en: 'The photo is not a JPEG or PNG, which is what OpenAI takes.' },
}

export interface OaiIssue { id: string; title: string; code: IssueCode }

// ── small helpers ───────────────────────────────────────────────────────────────────────────

type Json = Record<string, unknown>

function s(v: unknown): string {
  if (typeof v === 'string') return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  if (v && typeof v === 'object' && 'name' in (v as Json)) return s((v as Json).name)
  return ''
}

function types(o: Json): string[] {
  const t = o['@type']
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === 'string').map((x) => x.toLowerCase())
}

/** Cut at a word, never in the middle of one when a space is near. */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text
  const head = text.slice(0, max - 1)
  const sp = head.lastIndexOf(' ')
  return (sp > max * 0.6 ? head.slice(0, sp) : head).replace(/[\s,;:.–-]+$/, '') + '…'
}

/** "79.99 USD" — decimal point, no thousands separators, ISO code in capitals. */
export function oaiMoney(n: number, currency: string): string {
  const c = currency.toUpperCase()
  return `${ZERO_DECIMAL.has(c) ? Math.round(n).toString() : n.toFixed(2)} ${c}`
}

/** schema.org availability (URL or bare word) → OpenAI's value; null when not said. */
export function availabilityOf(v: unknown): Availability | null {
  const w = s(v).toLowerCase().replace(/^https?:\/\/schema\.org\//, '').replace(/[\s_-]/g, '')
  if (!w) return null
  if (['instock', 'instoreonly', 'onlineonly', 'limitedavailability', 'true', 'in', 'available'].includes(w)) return 'in_stock'
  if (['outofstock', 'soldout', 'discontinued', 'false', 'out'].includes(w)) return 'out_of_stock'
  if (w === 'preorder' || w === 'presale') return 'pre_order'
  if (w === 'backorder') return 'backorder'
  return null
}

function decode(x: string): string {
  return cleanText(x.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').replace(/<[^>]+>/g, ' '))
}

// ── sources ─────────────────────────────────────────────────────────────────────────────────

/** A Google Merchant RSS feed (every Quante store's /feeds/google.xml, many other stores too). */
export function fromGoogleRss(xml: string, origin: string): OaiSource[] {
  if (!/xmlns:g\s*=\s*["']http:\/\/base\.google\.com\/ns\/1\.0["']/.test(xml)) return []
  const out: OaiSource[] = []
  const items = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ?? []
  for (const item of items.slice(0, OAI_LIMITS.rows)) {
    const tag = (name: string): string => {
      const m = item.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i'))
      return m ? decode(m[1].trim()) : ''
    }
    const all = (name: string): string[] =>
      [...item.matchAll(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'gi'))].map((m) => decode(m[1].trim())).filter(Boolean)
    const priceText = tag('g:price')
    const saleText = tag('g:sale_price')
    const cur = (priceText.match(/\b([A-Z]{3})\b/) ?? saleText.match(/\b([A-Z]{3})\b/))?.[1] ?? null
    const price = parsePrice(priceText.replace(/[A-Z]{3}/, ''))
    const sale = parsePrice(saleText.replace(/[A-Z]{3}/, ''))
    const id = tag('g:id')
    const title = tag('g:title') || tag('title')
    if (!id && !title) continue
    out.push({
      id: id || title,
      title,
      description: tag('g:description') || tag('description'),
      url: absUrl(tag('g:link') || tag('link'), origin),
      images: [tag('g:image_link'), ...all('g:additional_image_link')].map((u) => absUrl(u, origin)).filter((u): u is string => !!u),
      price: sale !== null && price !== null && sale < price ? sale : price,
      compareAtPrice: sale !== null && price !== null && sale < price ? price : null,
      currency: cur,
      availability: availabilityOf(tag('g:availability')),
      brand: tag('g:brand') || null,
      gtin: tag('g:gtin') || null,
      mpn: tag('g:mpn') || null,
      category: tag('g:product_type') || tag('g:google_product_category') || null,
    })
  }
  return out
}

/** Shopify's public /products.json (vendor = brand, the variants carry barcode, SKU, stock). */
export function fromShopify(json: unknown, origin: string, currency: string | null): OaiSource[] {
  const list = (json as { products?: unknown[] } | null)?.products
  if (!Array.isArray(list)) return []
  const out: OaiSource[] = []
  for (const p of list.slice(0, OAI_LIMITS.rows) as Json[]) {
    const title = cleanText(s(p.title))
    if (!title) continue
    const variants = (Array.isArray(p.variants) ? p.variants : []) as Json[]
    const priced = variants.map((v) => ({ v, price: parsePrice(v.price) })).filter((x) => x.price !== null) as Array<{ v: Json; price: number }>
    priced.sort((a, b) => a.price - b.price)
    const first = priced[0]
    const compare = first ? parsePrice(first.v.compare_at_price) : null
    const anyKnown = variants.some((v) => typeof v.available === 'boolean')
    out.push({
      id: s(p.id) || s(p.handle) || title,
      title,
      description: cleanText(s(p.body_html)),
      url: absUrl(`/products/${s(p.handle)}`, origin),
      images: ((Array.isArray(p.images) ? p.images : []) as Json[]).map((i) => absUrl(s(i.src), origin)).filter((x): x is string => !!x),
      price: first ? first.price : null,
      compareAtPrice: first && compare !== null && compare > first.price ? compare : null,
      currency,
      availability: anyKnown ? (variants.some((v) => v.available === true) ? 'in_stock' : 'out_of_stock') : null,
      brand: cleanText(s(p.vendor)) || null,
      gtin: first ? s(first.v.barcode) || null : null,
      mpn: null,
      category: cleanText(s(p.product_type)) || null,
    })
  }
  return out
}

/** schema.org Product JSON-LD on a page (brand, gtin*, sku / mpn, offers with availability). */
export function fromJsonLd(html: string, pageUrl: string): OaiSource[] {
  const out: OaiSource[] = []
  for (const o of extractJsonLd(html)) {
    const t = types(o)
    if (!t.includes('product') && !t.includes('productgroup')) continue
    const title = cleanText(s(o.name))
    if (!title) continue
    const offersRaw = o.offers
    const offers = (Array.isArray(offersRaw) ? offersRaw : offersRaw ? [offersRaw] : []) as Json[]
    const flat: Json[] = []
    for (const of of offers) {
      if (Array.isArray(of.offers)) flat.push(...(of.offers as Json[]))
      else flat.push(of)
    }
    let price: number | null = null
    let currency: string | null = null
    let availability: Availability | null = null
    for (const of of flat) {
      const spec = of.priceSpecification as Json | undefined
      const p = parsePrice(of.price ?? of.lowPrice ?? spec?.price)
      if (p !== null && (price === null || p < price)) price = p
      const c = s(of.priceCurrency ?? spec?.priceCurrency).toUpperCase()
      if (/^[A-Z]{3}$/.test(c)) currency = c
      const a = availabilityOf(of.availability)
      if (a && (availability === null || a === 'in_stock')) availability = a
    }
    const images: string[] = []
    for (const x of Array.isArray(o.image) ? o.image : [o.image]) {
      const u = typeof x === 'string' ? x : x && typeof x === 'object' ? s((x as Json).url ?? (x as Json).contentUrl) : ''
      const abs = absUrl(u, pageUrl)
      if (abs) images.push(abs)
    }
    out.push({
      id: s(o.sku) || s(o.productID) || s(o['@id']) || title,
      title,
      description: cleanText(s(o.description)),
      url: absUrl(s(o.url), pageUrl) ?? pageUrl,
      images,
      price,
      compareAtPrice: null,
      currency,
      availability,
      brand: cleanText(s(o.brand)) || cleanText(s(o.manufacturer)) || null,
      gtin: s(o.gtin13) || s(o.gtin) || s(o.gtin14) || s(o.gtin12) || s(o.gtin8) || null,
      mpn: s(o.mpn) || null,
      category: cleanText(s(o.category)) || null,
    })
  }
  return out
}

/** The same product read twice (home + its page) counts once; the fuller record wins. */
export function mergeSources(lists: OaiSource[][]): OaiSource[] {
  const byKey = new Map<string, OaiSource>()
  const score = (p: OaiSource) => [p.description, p.brand, p.gtin, p.price, p.availability, p.images[0]].filter((x) => x !== null && x !== '' && x !== undefined).length
  for (const list of lists) {
    for (const p of list) {
      const key = (p.url ?? p.title).toLowerCase().replace(/[?#].*$/, '').replace(/\/$/, '')
      const prev = byKey.get(key)
      if (!prev || score(p) > score(prev)) byKey.set(key, p)
    }
  }
  return [...byKey.values()]
}

// ── the feed ────────────────────────────────────────────────────────────────────────────────

export interface OaiFeed {
  rows: OaiRow[]
  /** Every problem, per product; an `error` means the product is not in rows. */
  issues: OaiIssue[]
  stats: { products: number; rows: number; left: number; withGtin: number; withBrand: number }
}

function feedId(raw: string, used: Set<string>): string {
  let id = raw.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 100) || 'item'
  let n = 2
  const base = id
  while (used.has(id)) id = `${base.slice(0, 96)}-${n++}`
  used.add(id)
  return id
}

const isHttps = (u: string | null | undefined) => !!u && /^https:\/\//i.test(u)

export function buildOpenAiFeed(sources: OaiSource[], ctx: OaiContext): OaiFeed {
  const rows: OaiRow[] = []
  const issues: OaiIssue[] = []
  const used = new Set<string>()
  let withGtin = 0
  let withBrand = 0
  for (const p of sources.slice(0, OAI_LIMITS.rows)) {
    const id = feedId(p.id, used)
    const title = cleanText(p.title)
    const found: IssueCode[] = []
    const description = cleanText(p.description)
    const currency = (p.currency ?? ctx.currency ?? '').toUpperCase()
    if (!title) found.push('no_title')
    if (!description) found.push('no_description')
    if (!p.url) found.push('no_url')
    if (!p.images.length) found.push('no_image')
    if (p.price === null || !(p.price > 0)) found.push('no_price')
    else if (!/^[A-Z]{3}$/.test(currency)) found.push('no_currency')
    if ((p.url && !isHttps(p.url)) || (p.images[0] && !isHttps(p.images[0]))) found.push('not_https')
    if (!p.brand) found.push('brand_from_store')
    else withBrand++
    if (!p.availability) found.push('availability_unknown')
    const gtin = p.gtin ? validGtin(p.gtin) : null
    if (p.gtin && !gtin) found.push('bad_gtin')
    else if (!gtin) found.push('no_gtin')
    else withGtin++
    if (title.length > OAI_LIMITS.title) found.push('title_cut')
    if (description.length > OAI_LIMITS.description) found.push('description_cut')
    if (p.images[0] && /\.(webp|avif|gif|svg)(\?|#|$)/i.test(p.images[0])) found.push('image_format')
    for (const code of found) issues.push({ id, title: title || id, code })
    if (found.some((c) => ISSUE_LEVEL[c] === 'error')) continue

    const sale = p.compareAtPrice !== null && p.compareAtPrice > (p.price as number)
    const row: OaiRow = {
      item_id: id,
      title: cutText(title, OAI_LIMITS.title),
      description: cutText(description, OAI_LIMITS.description),
      url: p.url as string,
      brand: (p.brand ?? ctx.sellerName).slice(0, 70),
      seller_name: ctx.sellerName,
      seller_url: ctx.sellerUrl,
      image_url: p.images[0],
      additional_image_urls: p.images.slice(1, OAI_LIMITS.images).filter(isHttps),
      availability: p.availability ?? 'unknown',
      // the regular price is `price`, a lower current one is `sale_price` (same currency)
      price: oaiMoney(sale ? (p.compareAtPrice as number) : (p.price as number), currency),
      is_eligible_search: true,
      is_eligible_checkout: false,
      is_ads_eligible: true,
      target_countries: [ctx.storeCountry],
      store_country: ctx.storeCountry,
      condition: 'new',
    }
    if (sale) row.sale_price = oaiMoney(p.price as number, currency)
    if (gtin) row.gtin = gtin
    if (p.mpn && p.brand) row.mpn = p.mpn.slice(0, 70)
    if (p.category) row.product_category = p.category.slice(0, 750)
    if (ctx.returnsUrl) row.return_policy = ctx.returnsUrl
    if (ctx.privacyUrl) row.seller_privacy_policy = ctx.privacyUrl
    if (ctx.termsUrl) row.seller_tos = ctx.termsUrl
    rows.push(row)
  }
  return {
    rows,
    issues,
    stats: { products: Math.min(sources.length, OAI_LIMITS.rows), rows: rows.length, left: Math.min(sources.length, OAI_LIMITS.rows) - rows.length, withGtin, withBrand },
  }
}

function cell(v: OaiRow[OaiColumn]): string {
  if (v === undefined) return ''
  const text = Array.isArray(v) ? v.join(',') : String(v)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** UTF-8 CSV, one row per item, header first (what the ads feed upload takes). */
export function toCsv(rows: OaiRow[]): string {
  return [OAI_COLUMNS.join(','), ...rows.map((r) => OAI_COLUMNS.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n'
}

/** JSON Lines, the schema's own example format (lists stay arrays). */
export function toJsonl(rows: OaiRow[]): string {
  return rows.map((r) => JSON.stringify(Object.fromEntries(OAI_COLUMNS.filter((c) => r[c] !== undefined).map((c) => [c, r[c]])))).join('\n') + (rows.length ? '\n' : '')
}

// ── the store's own pages ───────────────────────────────────────────────────────────────────

/** The ChatGPT Ads (OpenAI) pixel in the page's code: its loader or an oaiq call. */
export function pixelInHtml(html: string): boolean {
  return /bzrcdn\.openai\.com\/sdk\/oaiq|\boaiq\s*\(\s*["']init["']/.test(html)
}

/** Links to the store's privacy, terms and returns pages (for the feed's policy fields). */
export function policyLinks(html: string, base: string): { privacy: string | null; terms: string | null; returns: string | null } {
  const links = [...html.matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => ({ href: absUrl(m[1], base), text: cleanText(m[2].replace(/<[^>]+>/g, ' ')).toLowerCase() }))
    .filter((l): l is { href: string; text: string } => !!l.href)
  const find = (re: RegExp) => links.find((l) => re.test(l.href.toLowerCase()) || re.test(l.text))?.href ?? null
  return {
    privacy: find(/privacy|ochrana[\s-]osobnich|ochrana osobních|osobn[ií]ch [úu]daj|gdpr|soukrom|datenschutz/),
    terms: find(/obchodni-podminky|obchodní podmínky|\bvop\b|terms|\bagb\b|podminky|podmínky/),
    returns: find(/reklamac|vraceni|vrácení|odstoupeni|odstoupení|returns?|refund|widerruf/),
  }
}

const TLD_COUNTRY: Record<string, string> = { cz: 'CZ', sk: 'SK', de: 'DE', at: 'AT', pl: 'PL', hu: 'HU', fr: 'FR', it: 'IT', es: 'ES', nl: 'NL', be: 'BE', ch: 'CH', uk: 'GB', ie: 'IE', se: 'SE', dk: 'DK', no: 'NO', fi: 'FI', pt: 'PT', si: 'SI', hr: 'HR', ro: 'RO', bg: 'BG', gr: 'GR', ee: 'EE', lv: 'LV', lt: 'LT', lu: 'LU', us: 'US', ca: 'CA', mx: 'MX' }
const CURRENCY_COUNTRY: Record<string, string> = { CZK: 'CZ', PLN: 'PL', HUF: 'HU', GBP: 'GB', USD: 'US', CAD: 'CA', MXN: 'MX', CHF: 'CH', SEK: 'SE', DKK: 'DK', NOK: 'NO', RON: 'RO', BGN: 'BG' }
const LANG_COUNTRY: Record<string, string> = { cs: 'CZ', sk: 'SK', de: 'DE', pl: 'PL', hu: 'HU', fr: 'FR', it: 'IT', es: 'ES', nl: 'NL' }

/** The store's country: the domain, then the currency, then the page language. */
export function storeCountry(url: string, currency: string | null, lang: string): string | null {
  let tld = ''
  try { tld = new URL(url).hostname.split('.').pop() ?? '' } catch {}
  return TLD_COUNTRY[tld] ?? (currency ? CURRENCY_COUNTRY[currency.toUpperCase()] : undefined) ?? LANG_COUNTRY[lang.slice(0, 2).toLowerCase()] ?? null
}

// ── the readiness checklist ─────────────────────────────────────────────────────────────────

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'todo' | 'info'
export type CheckId = 'business' | 'market' | 'https' | 'feed' | 'quality' | 'identifiers' | 'policies' | 'pixel' | 'conversions' | 'chat'

export interface ReadinessInput {
  https: boolean
  country: string | null
  feed: OaiFeed
  pixel: boolean
  /** The store is a Quante store (its /feeds/check.json answered). */
  quanteStore: boolean
  policies: { privacy: string | null; terms: string | null; returns: string | null }
}

export interface ReadinessItem { id: CheckId; status: CheckStatus; title: string; why: string; href?: string }

/** OpenAI's own guide to the business profile in ChatGPT (Business Hub) — checked 16 Dec 2026. */
export const BUSINESS_HUB_HELP = 'https://help.openai.com/en/articles/20001635-setting-up-your-business-on-chatgpt'
const HREF: Partial<Record<CheckId, string>> = { business: BUSINESS_HUB_HELP }

type Words = { title: string; why: string }
type Copy = Record<OaiLang, (x: ReadinessInput) => Words>

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

const NONE: Copy = { cs: () => ({ title: '', why: '' }), en: () => ({ title: '', why: '' }) }

/** „terms, privacy policy and returns“ */
function listOf(parts: Array<string | false>, and: string): string {
  const p = parts.filter((x): x is string => !!x)
  return p.length < 2 ? p.join('') : `${p.slice(0, -1).join(', ')} ${and} ${p[p.length - 1]}`
}

const COPY: Record<CheckId, Record<'ok' | 'bad', Copy>> = {
  // Can't be seen from outside, so always „check it yourself“ (owner 2026-12-16: OpenAI asks advertisers
  // to finish setting up their business). Checked against help.openai.com 16 Dec 2026.
  business: {
    ok: NONE,
    bad: {
      cs: () => ({ title: 'Profil firmy v ChatGPT', why: 'V ChatGPT otevřete Business Hub a přihlaste firmu: název, web, obor, popis, podmínky doručení a vrácení, telefon a e-mail. Že je web váš, potvrdíte záznamem DNS nebo značkou v kódu stránky. Název musí být stejný jako v registraci firmy.' }),
      en: () => ({ title: 'Business profile in ChatGPT', why: 'Open Business Hub in ChatGPT and claim your business: name, website, category, description, delivery and returns, phone and e-mail. You prove the website is yours with a DNS record or a tag in the page. The name has to match the registration of the business.' }),
    },
  },
  market: {
    ok: {
      cs: (x) => ({ title: `Reklamy v ChatGPT ve vaší zemi běží (${x.country})`, why: 'Od srpna 2026 jsou v 31 evropských zemích. Zadáte je sami na ads.openai.com.' }),
      en: (x) => ({ title: `Ads in ChatGPT run in your country (${x.country})`, why: 'Since August 2026 they run in 31 European countries. You set them up yourself at ads.openai.com.' }),
    },
    bad: {
      cs: (x) => ({ title: x.country ? `Reklamy v ChatGPT ve vaší zemi zatím nejsou (${x.country})` : 'Nepoznali jsme, v jaké zemi prodáváte', why: 'Seznam zemí je v nápovědě OpenAI pod názvem „Ads Manager availability“.' }),
      en: (x) => ({ title: x.country ? `No ads in ChatGPT in your country yet (${x.country})` : 'We could not tell where you sell', why: 'The list of countries is in OpenAI’s help under “Ads Manager availability”.' }),
    },
  },
  https: {
    ok: { cs: () => ({ title: 'Web má zabezpečenou adresu', why: 'Stránky produktů i fotky musí být na https.' }), en: () => ({ title: 'The site is on a secure address', why: 'Product pages and photos have to be on https.' }) },
    bad: { cs: () => ({ title: 'Web nemá zabezpečenou adresu', why: 'Produkty s adresou bez https OpenAI nepřijme. Zapněte na webu certifikát.' }), en: () => ({ title: 'The site is not on a secure address', why: 'OpenAI does not take products whose address is not https. Turn on a certificate.' }) },
  },
  feed: {
    ok: {
      cs: (x) => ({ title: `Seznam produktů je hotový, je jich v něm ${x.feed.stats.rows}`, why: 'Stáhněte ho a nahrajte v Ads Manageru v sekci Tools, Feeds. Po dvou týdnech vyprší, pak ho stáhněte znovu.' }),
      en: (x) => ({ title: x.feed.stats.rows === 1 ? 'The product list is ready, with one product' : `The product list is ready, with ${x.feed.stats.rows} products`, why: 'Download it and upload it in Ads Manager under Tools, Feeds. It expires after two weeks, then download it again.' }),
    },
    bad: {
      cs: (x) => ({ title: x.feed.stats.products ? 'Žádný produkt nemá všechno, co OpenAI chce' : 'Nenašli jsme žádné produkty', why: x.feed.stats.products ? 'Doplňte, co u produktů chybí. Seznam je vedle.' : 'Obchod o svých produktech neříká nic, co by šlo přečíst strojem: chybí strukturovaná data, feed pro Google i veřejný katalog.' }),
      en: (x) => ({ title: x.feed.stats.products ? 'No product has everything OpenAI wants' : 'We found no products', why: x.feed.stats.products ? 'Fill in what the products are missing. The list is next to this.' : 'The store tells machines nothing about its products: there is no structured data, no Google feed and no public catalog.' }),
    },
  },
  quality: {
    ok: { cs: () => ({ title: 'Projdou všechny produkty', why: 'Žádnému nechybí nic, kvůli čemu by ho OpenAI odmítlo.' }), en: () => ({ title: 'Every product passes', why: 'None of them lacks anything OpenAI would turn it down for.' }) },
    bad: {
      cs: (x) => ({ title: `Neprojde ${x.feed.stats.left} z ${x.feed.stats.products} produktů`, why: 'Chybí jim popis, fotka, cena nebo něco dalšího povinného. V seznamu nejsou, dokud to nedoplníte.' }),
      en: (x) => ({ title: `${x.feed.stats.left} of ${x.feed.stats.products} products do not pass`, why: 'They lack a description, a photo, a price or something else OpenAI requires. They are not in the list until you add it.' }),
    },
  },
  identifiers: {
    ok: { cs: (x) => ({ title: `Značku a EAN má ${pct(x.feed.stats.withGtin, x.feed.stats.products)} % produktů`, why: 'Podle nich ChatGPT spolehlivě pozná, o jaký produkt jde.' }), en: (x) => ({ title: `${pct(x.feed.stats.withGtin, x.feed.stats.products)} % of products have a brand and a barcode number`, why: 'They tell ChatGPT exactly which product it is.' }) },
    bad: {
      cs: (x) => ({ title: `EAN má jen ${pct(x.feed.stats.withGtin, x.feed.stats.products)} % produktů`, why: `Není povinný, ale pomáhá. Doplňte EAN a značku${x.feed.stats.withBrand < x.feed.stats.products ? ', kde chybí, posíláme jméno obchodu' : ''}. V obchodech od nás ve Studiu v sekci Produkty. EAN si nikdy nevymýšlejte.` }),
      en: (x) => ({ title: `Only ${pct(x.feed.stats.withGtin, x.feed.stats.products)} % of products have a barcode number (EAN)`, why: `It is not required, but it helps. Add the EAN and the brand${x.feed.stats.withBrand < x.feed.stats.products ? ', where it is missing we send the name of the store' : ''}. In stores made here you do it in the Studio under Products. Never make an EAN up.` }),
    },
  },
  policies: {
    ok: { cs: () => ({ title: 'Podmínky, soukromí a vracení jsme našli', why: 'Odkazy na ně dáváme do seznamu produktů.' }), en: () => ({ title: 'We found your terms, privacy and returns', why: 'The links go into the product list.' }) },
    bad: {
      cs: (x) => ({ title: 'Chybí odkaz na ' + listOf([!x.policies.terms && 'obchodní podmínky', !x.policies.privacy && 'ochranu údajů', !x.policies.returns && 'vrácení zboží'], 'a'), why: 'Na úvodní stránce jsme ho nenašli. Dejte ho do patičky, lidé i OpenAI ho tam hledají.' }),
      en: (x) => ({ title: 'No link to your ' + listOf([!x.policies.terms && 'terms', !x.policies.privacy && 'privacy policy', !x.policies.returns && 'returns'], 'and'), why: 'We did not find it on the home page. Put it in the footer, people and OpenAI look for it there.' }),
    },
  },
  pixel: {
    ok: { cs: () => ({ title: 'Měřicí kód ChatGPT Ads na webu je', why: 'Spouštějte ho až po souhlasu s marketingovými cookies.' }), en: () => ({ title: 'The ChatGPT Ads pixel is on the site', why: 'Let it start only after people agree to marketing cookies.' }) },
    bad: {
      cs: (x) => x.quanteStore
        ? { title: 'Měřicí kód ChatGPT Ads v našich obchodech zatím není', why: 'Studio zatím umí Meta, TikTok, Google a Sklik. Bez kódu Ads Manager neuvidí nákupy z reklam.' }
        : { title: 'Měřicí kód ChatGPT Ads jsme nenašli', why: 'V úvodní stránce není. Jestli se spouští až po souhlasu s cookies, nevidíme ho, ověřte ho v Ads Manageru v sekci Events.' },
      en: (x) => x.quanteStore
        ? { title: 'Our stores do not have the ChatGPT Ads pixel yet', why: 'The Studio knows Meta, TikTok, Google and Sklik so far. Without the pixel Ads Manager cannot see sales from ads.' }
        : { title: 'We did not find the ChatGPT Ads pixel', why: 'It is not on the home page. If it starts only after people accept cookies, we cannot see it, so look in Ads Manager under Events.' },
    },
  },
  conversions: {
    ok: NONE,
    bad: {
      cs: () => ({ title: 'Nákupy se počítají jako výsledek reklamy', why: 'Každý nákup má poslat částku, měnu a číslo objednávky jako event_id. Když ho posílá i server, stejné číslo zabrání, aby se počítal dvakrát.' }),
      en: () => ({ title: 'Purchases count as a result of the ad', why: 'Every purchase should send its value, its currency and the order number as event_id. If your server sends it too, the same number keeps it from being counted twice.' }),
    },
  },
  chat: {
    ok: NONE,
    bad: {
      cs: () => ({ title: 'Lidé si mohou s firmou psát přímo v reklamě', why: 'V Ads Manageru to zapnete u kampaně s cílem Konverze (agent chats). OpenAI to pouští postupně jen některým firmám a rozhovory ani osobní údaje vám nepředává.' }),
      en: () => ({ title: 'People can chat with your business inside the ad', why: 'You turn it on in Ads Manager in a campaign with the Conversion objective (agent chats). OpenAI opens it to businesses step by step and does not pass you the conversations or personal details.' }),
    },
  },
}

export function readiness(x: ReadinessInput, lang: OaiLang): ReadinessItem[] {
  const st = x.feed.stats
  const markets: readonly string[] = [...ADS_EU_MARKETS, ...ADS_OTHER_MARKETS]
  const decide: Array<[CheckId, CheckStatus]> = [
    ['business', 'todo'],
    ['market', x.country && markets.includes(x.country) ? 'ok' : 'warn'],
    ['https', x.https ? 'ok' : 'fail'],
    ['feed', st.rows > 0 ? 'ok' : 'fail'],
    ...(st.products ? [['quality', st.left === 0 ? 'ok' : st.rows === 0 ? 'fail' : 'warn'] as [CheckId, CheckStatus]] : []),
    ...(st.products ? [['identifiers', pct(st.withGtin, st.products) >= 80 && st.withBrand === st.products ? 'ok' : 'warn'] as [CheckId, CheckStatus]] : []),
    ['policies', x.policies.privacy && x.policies.terms && x.policies.returns ? 'ok' : 'warn'],
    ['pixel', x.pixel ? 'ok' : x.quanteStore ? 'todo' : 'warn'],
    ['conversions', 'todo'],
    ['chat', 'info'],
  ]
  return decide.map(([id, status]) => ({ id, status, ...COPY[id][status === 'ok' ? 'ok' : 'bad'][lang](x), ...(HREF[id] ? { href: HREF[id] } : {}) }))
}

/** "5 / 7" — how many of the checks that can be told from outside are done. */
export function readinessScore(items: ReadinessItem[]): { done: number; of: number } {
  const counted = items.filter((i) => i.status !== 'info' && i.status !== 'todo')
  return { done: counted.filter((i) => i.status === 'ok').length, of: counted.length }
}
