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
  no_description: { cs: 'Chybí popis — OpenAI ho vyžaduje u každé položky.', en: 'No description — OpenAI requires one for every item.' },
  no_url: { cs: 'Chybí adresa stránky produktu.', en: 'No product page address.' },
  no_image: { cs: 'Chybí fotka produktu.', en: 'No product photo.' },
  no_price: { cs: 'Cena se nedá přečíst.', en: 'The price can’t be read.' },
  no_currency: { cs: 'Neznámá měna ceny.', en: 'The price has no currency.' },
  not_https: { cs: 'Stránka nebo fotka není na HTTPS — reklamy berou jen HTTPS.', en: 'Page or photo is not on HTTPS — ads take HTTPS only.' },
  brand_from_store: { cs: 'Produkt nemá značku, použili jsme název obchodu.', en: 'No brand on the product; the store’s name is used.' },
  availability_unknown: { cs: 'Dostupnost se nedá zjistit, posíláme „unknown“.', en: 'Availability unknown, sent as “unknown”.' },
  no_gtin: { cs: 'Chybí EAN/GTIN — bez něj ChatGPT produkt hůř páruje.', en: 'No EAN/GTIN — ChatGPT matches the product less well.' },
  bad_gtin: { cs: 'EAN/GTIN nemá platnou kontrolní číslici, vynechali jsme ho.', en: 'The EAN/GTIN fails its check digit and was left out.' },
  title_cut: { cs: 'Název je delší než 150 znaků, zkrátili jsme ho.', en: 'Title over 150 characters, shortened.' },
  description_cut: { cs: 'Popis je delší než 5 000 znaků, zkrátili jsme ho.', en: 'Description over 5,000 characters, shortened.' },
  image_format: { cs: 'Fotka není JPEG ani PNG (OpenAI chce JPEG/PNG).', en: 'The photo is not JPEG or PNG (OpenAI asks for JPEG/PNG).' },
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

const COPY: Record<CheckId, Record<'ok' | 'bad', Copy>> = {
  // Can't be seen from outside, so always „check yourself“ (owner 2026-12-16: OpenAI asks advertisers
  // to finish setting up their business). Checked against help.openai.com 16 Dec 2026.
  business: {
    ok: { cs: () => ({ title: '', why: '' }), en: () => ({ title: '', why: '' }) },
    bad: {
      cs: () => ({ title: 'Firemní profil v ChatGPT (ověřte sami)', why: 'V ChatGPT → Business Hub si firmu přihlaste: název, web, kategorie, popis, podmínky doručení a vrácení, telefon a e-mail firmy. Web ověříte záznamem DNS TXT nebo meta značkou. Do profilu pak můžete připojit tento feed (CSV nebo jeho HTTPS adresu). Právní název musí odpovídat registraci firmy.' }),
      en: () => ({ title: 'Business profile in ChatGPT (check yourself)', why: 'Claim the business in ChatGPT → Business Hub: name, website, category, description, delivery and return policy, business phone and e-mail. Verify the website with a DNS TXT record or a meta tag. You can then connect this feed to the profile (CSV or its HTTPS address). The legal name must match the business’s registration.' }),
    },
  },
  market: {
    ok: {
      cs: (x) => ({ title: `Trh ${x.country}: ChatGPT Ads tu běží`, why: 'Reklamy v ChatGPT jsou od srpna 2026 v 31 evropských zemích, samoobslužně přes ads.openai.com.' }),
      en: (x) => ({ title: `Market ${x.country}: ChatGPT Ads run here`, why: 'Ads in ChatGPT reached 31 European markets in August 2026, self-serve at ads.openai.com.' }),
    },
    bad: {
      cs: (x) => ({ title: x.country ? `Trh ${x.country}: ChatGPT Ads tu zatím nejsou` : 'Trh obchodu se nedá poznat', why: 'Zkontrolujte dostupnost v nápovědě OpenAI („Ads Manager availability“).' }),
      en: (x) => ({ title: x.country ? `Market ${x.country}: no ChatGPT Ads yet` : 'The store’s market can’t be told', why: 'Check OpenAI’s “Ads Manager availability” help page.' }),
    },
  },
  https: {
    ok: { cs: () => ({ title: 'Web běží na HTTPS', why: 'Stránky produktů a fotky musí být veřejně dostupné na HTTPS.' }), en: () => ({ title: 'The site is on HTTPS', why: 'Product pages and photos must be public HTTPS addresses.' }) },
    bad: { cs: () => ({ title: 'Web neběží na HTTPS', why: 'Feed s adresami bez HTTPS OpenAI nepřijme. Zapněte certifikát.' }), en: () => ({ title: 'The site is not on HTTPS', why: 'OpenAI rejects feed items whose addresses are not HTTPS. Turn on a certificate.' }) },
  },
  feed: {
    ok: {
      cs: (x) => ({ title: `Feed pro OpenAI: ${x.feed.stats.rows} produktů připraveno`, why: 'Stáhněte CSV níže a nahrajte ho v Ads Manageru → Tools → Feeds. Položky vyprší po 2 týdnech, proto ho obnovujte.' }),
      en: (x) => ({ title: `OpenAI feed: ${x.feed.stats.rows} products ready`, why: 'Download the CSV below and upload it in Ads Manager → Tools → Feeds. Items expire after 2 weeks, so keep it fresh.' }),
    },
    bad: {
      cs: (x) => ({ title: x.feed.stats.products ? 'Žádný produkt nesplní povinná pole' : 'Nenašli jsme žádné produkty', why: x.feed.stats.products ? 'Doplňte to, co je u produktů níže označené jako chyba.' : 'Obchod nemá strukturovaná data produktů (schema.org), feed Google ani veřejný katalog. Bez nich se feed nedá sestavit.' }),
      en: (x) => ({ title: x.feed.stats.products ? 'No product meets the required fields' : 'We found no products', why: x.feed.stats.products ? 'Fix what the products below mark as errors.' : 'The store has no product structured data (schema.org), Google feed or public catalog, so no feed can be built.' }),
    },
  },
  quality: {
    ok: { cs: () => ({ title: 'Všechny produkty projdou', why: 'Žádný produkt nemá chybu, kvůli které by ho OpenAI odmítlo.' }), en: () => ({ title: 'Every product passes', why: 'No product has an error OpenAI would reject it for.' }) },
    bad: {
      cs: (x) => ({ title: `${x.feed.stats.left} z ${x.feed.stats.products} produktů vypadne`, why: 'Chybí jim povinné pole (popis, fotka, cena…). V exportu nejsou; po opravě se objeví.' }),
      en: (x) => ({ title: `${x.feed.stats.left} of ${x.feed.stats.products} products drop out`, why: 'They miss a required field (description, photo, price…). They are not in the export until fixed.' }),
    },
  },
  identifiers: {
    ok: { cs: (x) => ({ title: `Značka a EAN u ${pct(x.feed.stats.withGtin, x.feed.stats.products)} % produktů`, why: 'S EAN/GTIN a značkou ChatGPT produkt spolehlivě spáruje s dotazem.' }), en: (x) => ({ title: `Brand and EAN on ${pct(x.feed.stats.withGtin, x.feed.stats.products)} % of products`, why: 'With an EAN/GTIN and a brand ChatGPT matches the product to a question reliably.' }) },
    bad: {
      cs: (x) => ({ title: `EAN má jen ${pct(x.feed.stats.withGtin, x.feed.stats.products)} % produktů`, why: `Doporučené pole. Doplňte EAN (u Quante obchodu ve Studiu → Produkty → Upravit) a značku${x.feed.stats.withBrand < x.feed.stats.products ? ' — kde chybí, posíláme název obchodu' : ''}. EAN si nevymýšlejte.` }),
      en: (x) => ({ title: `Only ${pct(x.feed.stats.withGtin, x.feed.stats.products)} % of products have an EAN`, why: `A recommended field. Add the EAN (Quante stores: Studio → Products → Edit) and the brand${x.feed.stats.withBrand < x.feed.stats.products ? ' — where missing, the store’s name is sent' : ''}. Never make an EAN up.` }),
    },
  },
  policies: {
    ok: { cs: () => ({ title: 'Podmínky, ochrana údajů a vrácení: nalezeno', why: 'Odkazy jdou do feedu (return_policy, seller_tos, seller_privacy_policy).' }), en: () => ({ title: 'Terms, privacy and returns: found', why: 'The links go into the feed (return_policy, seller_tos, seller_privacy_policy).' }) },
    bad: {
      cs: (x) => ({ title: 'Chybí odkaz na ' + [!x.policies.terms && 'obchodní podmínky', !x.policies.privacy && 'ochranu údajů', !x.policies.returns && 'vrácení zboží'].filter(Boolean).join(', '), why: 'Na úvodní stránce jsme ho nenašli. Dejte odkaz do patičky — OpenAI ho chce u nákupu přímo v ChatGPT a zákazníci mu věří víc.' }),
      en: (x) => ({ title: 'No link to ' + [!x.policies.terms && 'terms', !x.policies.privacy && 'privacy', !x.policies.returns && 'returns'].filter(Boolean).join(', '), why: 'Not found on the home page. Put it in the footer — OpenAI needs it for checkout in ChatGPT, and shoppers trust it.' }),
    },
  },
  pixel: {
    ok: { cs: () => ({ title: 'Pixel ChatGPT Ads je v kódu stránky', why: 'Načítejte ho až po souhlasu s marketingovými cookies; v EHP je personalizace bez souhlasu vypnutá.' }), en: () => ({ title: 'The ChatGPT Ads pixel is in the page code', why: 'Load it only after marketing cookie consent; in the EEA personalisation is off without it.' }) },
    bad: {
      cs: (x) => x.quanteStore
        ? { title: 'Pixel ChatGPT Ads: v Quante obchodech zatím není', why: 'Studio → Nastavení → Reklamy a měření zatím nabízí Meta, TikTok, Google a Sklik. Bez pixelu Ads Manager neuvidí nákupy z reklam.' }
        : { title: 'Pixel ChatGPT Ads jsme nenašli', why: 'V kódu úvodní stránky není. Pokud ho načítáte až po souhlasu s cookies, ověřte ho v Ads Manageru → Events. Kód pixelu je v Ads Manageru.' },
      en: (x) => x.quanteStore
        ? { title: 'ChatGPT Ads pixel: not in Quante stores yet', why: 'Studio → Settings → Ads & tracking offers Meta, TikTok, Google and Sklik so far. Without the pixel Ads Manager can’t see sales from ads.' }
        : { title: 'We didn’t find the ChatGPT Ads pixel', why: 'It isn’t in the home page’s code. If you load it only after cookie consent, check Ads Manager → Events. The pixel code is in Ads Manager.' },
    },
  },
  conversions: {
    ok: { cs: () => ({ title: '', why: '' }), en: () => ({ title: '', why: '' }) },
    bad: {
      cs: () => ({ title: 'Nákupy jako konverze (ověřte sami)', why: 'Zvenku to nejde poznat. Posílejte událost nákupu s hodnotou a měnou a s event_id = číslo objednávky; když ji posíláte i serverem (Conversions API), stejné id zabrání dvojímu započtení.' }),
      en: () => ({ title: 'Purchases as conversions (check yourself)', why: 'Can’t be seen from outside. Send a purchase event with value and currency and event_id = the order number; if the server sends it too (Conversions API), the same id prevents double counting.' }),
    },
  },
  chat: {
    ok: { cs: () => ({ title: '', why: '' }), en: () => ({ title: '', why: '' }) },
    bad: {
      cs: () => ({ title: 'Chat s firmou přímo v reklamě', why: 'V Ads Manageru jde u kampaně s cílem Konverze zapnout „agent chats“ (tlačítko „Chat with us“). OpenAI je zapíná postupně vybraným inzerentům; firma rozhovory ani osobní údaje nedostává.' }),
      en: () => ({ title: 'Chat with the business inside the ad', why: 'In Ads Manager a campaign with the Conversion objective can turn on “agent chats” (a “Chat with us” button). OpenAI is rolling it out to select advertisers; the business gets neither the conversations nor personal details.' }),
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
