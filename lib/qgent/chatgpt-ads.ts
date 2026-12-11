// Qgent → ChatGPT Ads readiness (CLAUDE.md §13zq): reads a store's catalog the way OpenAI's feed
// needs it and checks what ChatGPT Ads asks for. Server-only. Network only through the Qscan
// fetcher (public hosts, no rebinding, size + time caps, no cookies). Free: no model call.
//
// Where the products come from, best first:
//   1. /feeds/google.xml (every Quante store since scaffold 9, and many other stores)
//   2. Shopify's public /products.json
//   3. schema.org Product JSON-LD on the home page and up to 16 product pages linked from it

import 'server-only'
import { scanFetch } from '@/lib/qscan/fetch'
import { PRODUCT_PATH, absUrl, brandName, currencyFromText, detectPlatform, extractPage, rankLinks } from '@/lib/qscan/extract'
import {
  OAI_LIMITS, buildOpenAiFeed, fromGoogleRss, fromJsonLd, fromShopify, mergeSources, pixelInHtml, policyLinks,
  readiness, readinessScore, storeCountry, type OaiFeed, type OaiLang, type OaiSource, type ReadinessItem,
} from '@/lib/feeds/openai'

export type FeedSource = 'google_feed' | 'shopify' | 'pages' | 'none'

export interface ChatGptAdsReport {
  url: string
  sellerName: string
  country: string | null
  currency: string | null
  source: FeedSource
  quanteStore: boolean
  /** Product pages read when the catalog came from the pages. */
  pagesRead: number
  feed: OaiFeed
  checklist: Record<OaiLang, ReadinessItem[]>
  score: { done: number; of: number }
}

export class ChatGptAdsError extends Error {}

const PAGE_LIMIT = 16
const CONCURRENCY = 4

async function text(url: string, accept: string, maxBytes = 3 * 1024 * 1024, timeoutMs = 10_000): Promise<{ url: string; body: string; type: string } | null> {
  try {
    const r = await scanFetch(url, { accept, maxBytes, timeoutMs })
    if (r.status !== 200) return null
    return { url: r.url, body: r.body.toString('utf8'), type: r.contentType }
  } catch {
    return null
  }
}

export async function chatGptAdsReport(url: string, budgetMs = 40_000): Promise<ChatGptAdsReport> {
  const stopAt = Date.now() + budgetMs
  const home = await text(url, 'text/html,application/xhtml+xml', 3 * 1024 * 1024, 15_000)
  if (!home) throw new ChatGptAdsError('We couldn’t read the store’s home page.')
  if (!/html/.test(home.type)) throw new ChatGptAdsError('That address is not a web page.')
  const origin = new URL(home.url).origin
  const page = extractPage(home.body, home.url)
  const platform = detectPlatform(home.body)
  const sellerName = brandName(page)

  const [google, check] = await Promise.all([
    text(origin + '/feeds/google.xml', 'application/xml,text/xml', 8 * 1024 * 1024),
    text(origin + '/feeds/check.json', 'application/json', 256 * 1024),
  ])
  let quanteStore = false
  try { const ch = check ? (JSON.parse(check.body) as { channels?: Record<string, unknown> }).channels : null
    quanteStore = !!ch && typeof ch === 'object' && 'google' in ch } catch {}

  let source: FeedSource = 'none'
  let products: OaiSource[] = []
  let pagesRead = 0
  let currency: string | null = page.currencyHint ?? currencyFromText(home.body.slice(0, 200_000))

  if (google) {
    products = fromGoogleRss(google.body, origin)
    if (products.length) source = 'google_feed'
  }
  if (!products.length && platform === 'shopify') {
    const shopCur = home.body.match(/Shopify\.currency\s*=\s*\{\s*"active"\s*:\s*"([A-Z]{3})"/)?.[1] ?? null
    if (shopCur) currency = shopCur
    const json = await text(origin + '/products.json?limit=250', 'application/json', 6 * 1024 * 1024)
    if (json) {
      try { products = fromShopify(JSON.parse(json.body), origin, currency) } catch {}
      if (products.length) source = 'shopify'
    }
  }
  if (!products.length) {
    const lists: OaiSource[][] = [fromJsonLd(home.body, home.url)]
    const links = [...home.body.matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"']+)["']/gi)]
      .map((m) => absUrl(m[1], home.url))
      .filter((u): u is string => !!u && u.startsWith(origin))
    const queue = rankLinks(links, origin).filter((u) => PRODUCT_PATH.test(new URL(u).pathname)).slice(0, PAGE_LIMIT)
    let next = 0
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
      while (next < queue.length && Date.now() < stopAt - 3_000) {
        const u = queue[next++]
        const r = await text(u, 'text/html,application/xhtml+xml', 3 * 1024 * 1024, 8_000)
        if (!r || !/html/.test(r.type)) continue
        pagesRead++
        lists.push(fromJsonLd(r.body, r.url))
      }
    }))
    products = mergeSources(lists)
    if (products.length) source = 'pages'
  }

  const firstCurrency = products.find((p) => p.currency)?.currency ?? currency
  const country = storeCountry(home.url, firstCurrency, page.lang)
  const policies = policyLinks(home.body, home.url)
  const feed = buildOpenAiFeed(products.slice(0, OAI_LIMITS.rows), {
    sellerName,
    sellerUrl: origin,
    storeCountry: country ?? 'US',
    currency: firstCurrency,
    privacyUrl: policies.privacy,
    termsUrl: policies.terms,
    returnsUrl: policies.returns,
  })
  const input = { https: home.url.startsWith('https://'), country, feed, pixel: pixelInHtml(home.body), quanteStore, policies }
  const checklist = { cs: readiness(input, 'cs'), en: readiness(input, 'en') }
  return { url: home.url, sellerName, country, currency: firstCurrency, source, quanteStore, pagesRead, feed, checklist, score: readinessScore(checklist.en) }
}
