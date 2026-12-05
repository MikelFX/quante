// Server-only. Never import this module in client code.

import { unstable_cache } from 'next/cache'
import { fetch as undiciFetch, ProxyAgent } from 'undici'
import {
  namecheapError,
  namecheapErrorHint,
  namecheapProxy,
  namecheapSetup,
  parseBalance,
  type Balance,
} from '@/lib/namecheap-setup'

const BASE =
  process.env.NAMECHEAP_SANDBOX === 'true'
    ? 'https://api.sandbox.namecheap.com/xml.response'
    : 'https://api.namecheap.com/xml.response'

// Namecheap answers slowly at times, but a hung call must never hold a request
// (or the Stripe webhook) for the whole function lifetime.
const CALL_TIMEOUT_MS = 20_000

function commonParams(): Record<string, string> {
  const apiUser = process.env.NAMECHEAP_API_USER?.trim() ?? ''
  const apiKey = process.env.NAMECHEAP_API_KEY?.trim() ?? ''
  const clientIp = process.env.NAMECHEAP_CLIENT_IP?.trim() ?? ''
  // Fail closed — never send a half-configured request to the registrar.
  if (!apiUser || !apiKey || !clientIp) {
    console.error('[namecheap] NAMECHEAP_API_USER / NAMECHEAP_API_KEY / NAMECHEAP_CLIENT_IP not configured')
    throw new Error('Namecheap is not configured')
  }
  return {
    ApiUser: apiUser,
    ApiKey: apiKey,
    UserName: apiUser,
    ClientIp: clientIp,
  }
}

// Namecheap only accepts calls from whitelisted IPv4 addresses and Vercel has no
// fixed outbound IP, so in production every call goes through a static-IP proxy
// (lib/namecheap-setup.ts). One agent per proxy URL, reused across calls.
let proxyAgent: { key: string; agent: ProxyAgent } | null = null

function dispatcherFor(): ProxyAgent | undefined {
  const proxy = namecheapProxy(process.env)
  if (!proxy) return undefined
  const key = `${proxy.uri}|${proxy.auth ?? ''}`
  if (proxyAgent?.key !== key) {
    proxyAgent = { key, agent: new ProxyAgent({ uri: proxy.uri, ...(proxy.auth ? { token: proxy.auth } : {}) }) }
  }
  return proxyAgent.agent
}

async function callApi(command: string, extra: Record<string, string>): Promise<string> {
  const params = new URLSearchParams({ ...commonParams(), Command: command, ...extra })
  const dispatcher = dispatcherFor()
  const url = `${BASE}?${params}`
  const signal = AbortSignal.timeout(CALL_TIMEOUT_MS)
  // undici's own fetch with its ProxyAgent (Node's built-in fetch bundles a
  // different undici, whose dispatcher interface may not match).
  const res = dispatcher
    ? await undiciFetch(url, { method: 'GET', dispatcher, signal })
    : await fetch(url, { method: 'GET', signal, cache: 'no-store' })
  if (!res.ok) throw new Error(`Namecheap HTTP ${res.status}`)
  return res.text()
}

/** Namecheap answered (HTTP 200) but the XML payload says Status="ERROR". */
export class NamecheapApiError extends Error {
  readonly errNumber: string
  constructor(message: string, errNumber: string) {
    super(message)
    this.name = 'NamecheapApiError'
    this.errNumber = errNumber
  }
}

// Parse <ApiResponse Status="ERROR"> and extract the first error.
function checkError(xml: string): void {
  const err = namecheapError(xml)
  if (!err) return
  // Logged deliberately (not swallowed): the HTTP call still returns 200, only the
  // XML says ERROR, so without this a whitelist / key / balance problem is invisible.
  console.error(`[namecheap] API error ${err.number}: ${err.message} — ${namecheapErrorHint(err.number, err.message)}`)
  throw new NamecheapApiError(err.message, err.number)
}

// ─── Account ──────────────────────────────────────────────────────────────

/** Available balance on Quante's Namecheap account (registrations are paid from it). */
export async function getAccountBalance(): Promise<Balance> {
  const xml = await callApi('namecheap.users.getBalances', {})
  checkError(xml)
  return parseBalance(xml)
}

export interface NamecheapHealth {
  ok: boolean | null
  sandbox: boolean
  proxy: string | null
  missing: string[]
  problems: string[]
  balance: Balance | null
  error: { number: string; message: string; hint: string } | null
}

/**
 * Admin diagnostic: env checks, and with `live` one real call (getBalances —
 * it counts against the proxy's monthly quota, so only on request). Never throws.
 * `ok` is null when nothing was called.
 */
export async function namecheapHealth(live: boolean): Promise<NamecheapHealth> {
  const setup = namecheapSetup(process.env)
  const base = { sandbox: setup.sandbox, proxy: setup.proxy, missing: setup.missing, problems: setup.problems }
  if (setup.missing.length > 0) {
    return { ok: false, ...base, balance: null, error: null }
  }
  if (!live) return { ok: null, ...base, balance: null, error: null }
  try {
    const balance = await getAccountBalance()
    return { ok: true, ...base, balance, error: null }
  } catch (err) {
    const number = err instanceof NamecheapApiError ? err.errNumber : 'network'
    const message = err instanceof Error ? err.message : String(err)
    const hint =
      number === 'network'
        ? setup.proxy
          ? 'Could not reach Namecheap through the proxy. Check the proxy URL / plan.'
          : 'Could not reach Namecheap.'
        : namecheapErrorHint(number, message)
    return { ok: false, ...base, balance: null, error: { number, message, hint } }
  }
}

// ─── Domain names ─────────────────────────────────────────────────────────
// The TLDs Quante actually sells (the ones the search UI suggests). Purchases
// are restricted to these: other TLDs have registry rules (nexus, local
// presence, ...) we don't collect data for, so they would fail AFTER payment.
// .ai is deliberately NOT here: it has a 2-year minimum term, while pricing and
// registerDomain() (called with Years=1 by the Stripe webhook) are 1-year only —
// a .ai sale would be charged and then fail at the registrar.
export const SUPPORTED_TLDS = ['com', 'cz', 'sk', 'eu', 'app', 'io', 'shop', 'store'] as const

const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const TLD_RE = /^[a-z]{2,63}$/

/**
 * Normalizes user input into a bare hostname (lowercase, no protocol / path /
 * port / trailing dot) and validates every label. Returns null when the input
 * is not a syntactically valid hostname with at least two labels.
 */
export function normalizeHostname(input: unknown): string | null {
  if (typeof input !== 'string') return null
  let host = input.trim().toLowerCase()
  if (host.length === 0 || host.length > 300) return null
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
  host = host.split(/[/?#]/)[0] ?? ''
  host = host.replace(/:\d+$/, '').replace(/\.$/, '')
  if (host.length === 0 || host.length > 253) return null
  const labels = host.split('.')
  if (labels.length < 2) return null
  if (!labels.every((l) => LABEL_RE.test(l))) return null
  if (!TLD_RE.test(labels[labels.length - 1]!)) return null
  return host
}

/**
 * A domain Quante can register: exactly `name.tld` with a supported TLD.
 * Returns the normalized domain or null.
 */
export function parseRegistrableDomain(input: unknown): string | null {
  const host = normalizeHostname(input)
  if (!host) return null
  const labels = host.split('.')
  if (labels.length !== 2) return null
  if (!(SUPPORTED_TLDS as readonly string[]).includes(labels[1]!)) return null
  return host
}

// ─── Availability + pricing ───────────────────────────────────────────────

export interface DomainCheckResult {
  domain: string
  available: boolean
  price: number // USD, already marked up
  currency: 'USD'
  /** Premium / early-access names are never sold at the standard price. */
  premium?: boolean
}

/** Server-only quote: includes what the registration costs Quante. */
export interface DomainQuote extends DomainCheckResult {
  rawCost: number // USD, Namecheap's price to us (incl. ICANN fee)
}

const DEFAULT_MARKUP = 1.35

// Validated once per call — a typo in the env var must never produce a NaN
// or below-cost price.
function getMarkup(): number {
  const raw = process.env.DOMAIN_MARKUP_MULTIPLIER
  if (raw === undefined || raw === '') return DEFAULT_MARKUP
  const m = Number(raw)
  if (!Number.isFinite(m) || m < 1 || m > 10) {
    console.error(`[namecheap] invalid DOMAIN_MARKUP_MULTIPLIER "${raw}" — using ${DEFAULT_MARKUP}`)
    return DEFAULT_MARKUP
  }
  return m
}

function parseAttrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of tag.matchAll(/([A-Za-z_][\w.-]*)="([^"]*)"/g)) out[m[1]!] = m[2]!
  return out
}

// Pricing changes rarely; cache per TLD so a search costs one domains.check
// call instead of 1 + N getPricing calls. Only successful lookups are cached.
// (Purchases always re-fetch with freshPricing, so the cache only affects display.)
// Prices change rarely and every Namecheap call counts against the static-IP
// proxy's monthly quota (Fixie's free plan: 500), so display prices are kept for a
// week — in memory and in Next's shared Data Cache (survives cold starts). A
// purchase always re-reads the price fresh before Stripe.
const PRICE_CACHE_TTL_MS = 7 * 24 * 3600 * 1000
const priceCache = new Map<string, { raw: number; at: number }>()

// Namecheap's 1-year registration cost for a TLD, in USD. THROWS when the
// price can't be determined — there is deliberately no fallback price, since
// a guessed price means selling domains below what Namecheap charges us.
async function getRawRegistrationPrice(tld: string, fresh = false): Promise<number> {
  const cached = priceCache.get(tld)
  if (!fresh && cached && Date.now() - cached.at < PRICE_CACHE_TTL_MS) return cached.raw
  if (fresh) return fetchRawRegistrationPrice(tld)
  let raw: number
  try {
    raw = await sharedPrice(tld)
  } catch (err) {
    // Outside a Next request (no incremental cache) — read it directly.
    if (err instanceof NamecheapApiError || !/incrementalCache|static generation store/i.test(String(err))) throw err
    raw = await fetchRawRegistrationPrice(tld)
  }
  priceCache.set(tld, { raw, at: Date.now() })
  return raw
}

// unstable_cache never stores a thrown error, so a Namecheap failure is retried next time.
const sharedPrice = unstable_cache((tld: string) => fetchRawRegistrationPrice(tld), ['namecheap-price-v1'], {
  revalidate: PRICE_CACHE_TTL_MS / 1000,
})

async function fetchRawRegistrationPrice(tld: string): Promise<number> {

  const xml = await callApi('namecheap.users.getPricing', {
    ProductType: 'DOMAIN',
    ProductCategory: 'REGISTER',
    ActionName: 'REGISTER',
    ProductName: tld,
  })
  checkError(xml)

  // Scope to <Product Name="tld"> ... </Product> when present.
  let scope = xml
  const tldPattern = tld.replace(/[^a-z0-9-]/gi, (c) => `\\${c}`)
  const productRe = new RegExp(`<Product\\b[^>]*\\bName="${tldPattern}"[^>]*>([\\s\\S]*?)</Product>`, 'i')
  const productMatch = xml.match(productRe)
  if (productMatch) scope = productMatch[1]!

  const oneYear = [...scope.matchAll(/<Price\b[^>]*>/gi)]
    .map((m) => parseAttrs(m[0]))
    .filter((a) => a.Duration === '1' && (!a.DurationType || a.DurationType.toUpperCase() === 'YEAR'))
  if (!productMatch && oneYear.length !== 1) {
    throw new Error(`Namecheap pricing for .${tld} is ambiguous`)
  }
  // If several 1-year rows exist, charge from the most expensive one.
  const attrs = oneYear.sort((a, b) => (Number(b.YourPrice) || 0) - (Number(a.YourPrice) || 0))[0]
  if (!attrs) throw new Error(`No 1-year Namecheap price for .${tld}`)
  if (attrs.Currency && attrs.Currency.toUpperCase() !== 'USD') {
    throw new Error(`Unexpected Namecheap pricing currency ${attrs.Currency} for .${tld}`)
  }

  const yourPrice = Number(attrs.YourPrice)
  // Namecheap spells it "YourAdditonalCost" (sic); accept both spellings.
  const additional = Number(attrs.YourAdditonalCost ?? attrs.YourAdditionalCost ?? attrs.AdditionalCost ?? '0')
  const raw = yourPrice + (Number.isFinite(additional) && additional > 0 ? additional : 0)
  if (!Number.isFinite(yourPrice) || yourPrice <= 0 || !Number.isFinite(raw) || raw <= 0) {
    throw new Error(`Unparseable Namecheap price for .${tld}`)
  }

  priceCache.set(tld, { raw, at: Date.now() })
  return raw
}

function toRetailPrice(rawCost: number): number {
  const markedUp = rawCost * getMarkup()
  // Round to .99, but never below cost.
  let price = Math.floor(markedUp) + 0.99
  if (price < rawCost) price = Math.ceil(rawCost) + 0.99
  return Math.round(price * 100) / 100
}

// One namecheap.domains.check call → <DomainCheckResult> attributes by domain.
async function domainsCheckCall(domains: string[]): Promise<Map<string, Record<string, string>>> {
  const xml = await callApi('namecheap.domains.check', { DomainList: domains.join(',') })
  checkError(xml)
  const byDomain = new Map<string, Record<string, string>>()
  for (const m of xml.matchAll(/<DomainCheckResult\b[^>]*>/gi)) {
    const attrs = parseAttrs(m[0])
    if (attrs.Domain) byDomain.set(attrs.Domain.toLowerCase(), attrs)
  }
  return byDomain
}

// Batched check that degrades gracefully: Namecheap fails the WHOLE request with
// Status="ERROR" when a single name is refused (a registry-specific label rule,
// say), so on an API-level error we re-check each name on its own and only the
// offending one becomes an Error. HTTP / configuration failures are rethrown —
// retrying them per name would just burn API quota.
async function checkDomainsRaw(domains: string[]): Promise<Map<string, Record<string, string> | Error>> {
  const out = new Map<string, Record<string, string> | Error>()
  try {
    const byDomain = await domainsCheckCall(domains)
    for (const d of domains) {
      const attrs = byDomain.get(d.toLowerCase())
      if (attrs) out.set(d.toLowerCase(), attrs)
    }
    return out
  } catch (err) {
    if (domains.length === 1 || !(err instanceof NamecheapApiError)) throw err
    console.warn(`[namecheap] batched domains.check failed (${err.errNumber}) — retrying per domain`)
  }
  const settled = await Promise.allSettled(domains.map((d) => domainsCheckCall([d])))
  domains.forEach((d, i) => {
    const r = settled[i]!
    const key = d.toLowerCase()
    if (r.status === 'rejected') {
      out.set(key, r.reason instanceof Error ? r.reason : new Error(String(r.reason)))
    } else {
      const attrs = r.value.get(key)
      if (attrs) out.set(key, attrs)
    }
  })
  return out
}

/**
 * Registry-level registration status only (no pricing). true = someone holds
 * the name; false = unregistered (including premium names that are still for
 * sale). Throws when Namecheap can't answer.
 */
export async function isDomainRegistered(domain: string): Promise<boolean> {
  const checks = await checkDomainsRaw([domain])
  const attrs = checks.get(domain.toLowerCase())
  if (!attrs) throw new Error(`No check result for ${domain}`)
  if (attrs instanceof Error) throw attrs
  if (attrs.ErrorNo && attrs.ErrorNo !== '0') throw new Error(`Namecheap check error ${attrs.ErrorNo} for ${domain}`)
  const flag = attrs.Available?.toLowerCase()
  if (flag !== 'true' && flag !== 'false') throw new Error(`Unparseable availability for ${domain}`)
  return flag === 'false'
}

/**
 * Checks up to 50 domains with ONE namecheap.domains.check call, then prices
 * each (per-TLD pricing is cached unless `freshPricing`). Premium and
 * early-access (EAP) names come back as unavailable — registerDomain() only
 * ever pays the standard price, so selling them would either lose money or
 * fail after the customer paid. A rejected entry means we couldn't check or
 * price that domain; callers must treat it as not purchasable.
 */
export async function checkDomainsAvailability(
  domains: string[],
  opts: { freshPricing?: boolean } = {},
): Promise<PromiseSettledResult<DomainQuote>[]> {
  if (domains.length === 0) return []
  if (domains.length > 50) throw new Error('Too many domains in one check')

  const checks = await checkDomainsRaw(domains)

  // Price only TLDs with at least one name that's actually for sale: a taken name
  // needs no price, and each pricing call spends proxy quota.
  const isForSale = (attrs: Record<string, string> | Error | undefined) =>
    !!attrs && !(attrs instanceof Error) && attrs.Available?.toLowerCase() === 'true'
  const tlds = [...new Set(
    domains.filter((d) => isForSale(checks.get(d.toLowerCase()))).map((d) => d.split('.').slice(1).join('.')),
  )]
  const priceResults = await Promise.allSettled(
    tlds.map((t) => getRawRegistrationPrice(t, opts.freshPricing)),
  )
  const priceByTld = new Map<string, PromiseSettledResult<number>>()
  tlds.forEach((t, i) => priceByTld.set(t, priceResults[i]!))

  return domains.map((domain): PromiseSettledResult<DomainQuote> => {
    const checked = checks.get(domain.toLowerCase())
    if (!checked) return { status: 'rejected', reason: new Error(`No check result for ${domain}`) }
    if (checked instanceof Error) return { status: 'rejected', reason: checked }
    const attrs = checked
    if (attrs.ErrorNo && attrs.ErrorNo !== '0') {
      return { status: 'rejected', reason: new Error(`Namecheap check error ${attrs.ErrorNo} for ${domain}`) }
    }
    const premium =
      attrs.IsPremiumName?.toLowerCase() === 'true' ||
      Number(attrs.PremiumRegistrationPrice ?? '0') > 0 ||
      Number(attrs.EapFee ?? '0') > 0
    const available = attrs.Available?.toLowerCase() === 'true' && !premium
    if (attrs.Available?.toLowerCase() !== 'true') {
      // Taken: no price needed (price 0 = not for sale).
      return { status: 'fulfilled', value: { domain, available: false, price: 0, currency: 'USD', rawCost: 0 } }
    }
    const tld = domain.split('.').slice(1).join('.')
    const priced = priceByTld.get(tld)
    if (!priced || priced.status === 'rejected') {
      return { status: 'rejected', reason: priced?.reason ?? new Error(`No price for ${domain}`) }
    }
    const rawCost = priced.value

    return {
      status: 'fulfilled',
      value: {
        domain,
        available,
        price: toRetailPrice(rawCost),
        currency: 'USD',
        ...(premium ? { premium: true } : {}),
        rawCost,
      },
    }
  })
}

/** Single-domain check. Throws when availability or pricing can't be determined. */
export async function checkDomainAvailability(
  domain: string,
  opts: { freshPricing?: boolean } = {},
): Promise<DomainQuote> {
  const [result] = await checkDomainsAvailability([domain], opts)
  if (!result) throw new Error(`No check result for ${domain}`)
  if (result.status === 'rejected') throw result.reason
  return result.value
}

// ─── Registrant contact ───────────────────────────────────────────────────
// The registrant is the actual customer buying the domain — WHOIS records are
// a legal record of ownership, and registrars (Namecheap included) reject
// registrations with incomplete or obviously fake contact data on most TLDs.
// This used to fall back to fixed company data read from env vars; that's
// gone now — every real registration requires the customer's own data,
// collected in the purchase form and validated before the Stripe charge.
//
// Types + validateRegistrant() live in lib/domain-registrant.ts (no
// Namecheap API calls or secrets there) so the same validation logic can run
// client-side, in the API route, and here — without ever importing this
// server-only module into client code.
import { type DomainRegistrant, validateRegistrant } from '@/lib/domain-registrant'
export type { DomainRegistrant }
export { validateRegistrant }

function toNamecheapContactFields(registrant: DomainRegistrant): Record<string, string> {
  return {
    FirstName: registrant.firstName.trim(),
    LastName: registrant.lastName.trim(),
    Address1: registrant.address1.trim(),
    City: registrant.city.trim(),
    StateProvince: registrant.stateProvince.trim() || registrant.city.trim(),
    PostalCode: registrant.postalCode.trim(),
    Country: registrant.country.trim().toUpperCase(),
    Phone: registrant.phone.trim(),
    EmailAddress: registrant.email.trim(),
  }
}

export async function registerDomain(
  domain: string,
  registrant: DomainRegistrant,
  years: number = 1,
): Promise<{ orderId: string }> {
  const validationError = validateRegistrant(registrant, domain)
  if (validationError) {
    // Defense in depth — the API route validates too, but registerDomain()
    // must never silently register a domain with bad/missing WHOIS data
    // even if some future caller forgets to validate first.
    throw new Error(`Invalid registrant data: ${validationError}`)
  }
  // Same defense in depth for the name itself: only plain `name.tld` on a TLD
  // we sell (the purchase route enforces this before charging).
  if (parseRegistrableDomain(domain) !== domain) {
    throw new Error(`Refusing to register unsupported domain "${domain}"`)
  }
  if (!Number.isInteger(years) || years < 1 || years > 10) {
    throw new Error(`Invalid registration period: ${years}`)
  }

  const parts = domain.split('.')
  const sld = parts[0] ?? ''
  const tld = parts.slice(1).join('.')

  const contact = toNamecheapContactFields(registrant)
  const contactParams: Record<string, string> = {}
  for (const role of ['Registrant', 'Tech', 'Admin', 'AuxBilling']) {
    for (const [field, value] of Object.entries(contact)) {
      contactParams[`${role}${field}`] = value
    }
  }

  const xml = await callApi('namecheap.domains.create', {
    DomainName: sld,
    TLD: tld,
    Years: String(years),
    ...contactParams,
    // Enable WhoisGuard privacy protection
    AddFreeWhoisguard: 'yes',
    WGEnabled: 'yes',
  })
  checkError(xml)

  const orderIdMatch = xml.match(/OrderID="(\d+)"/)
  const orderId = orderIdMatch?.[1] ?? crypto.randomUUID()
  return { orderId }
}

// Point a freshly registered domain at Vercel. Replaces ALL host records —
// only call this on domains Quante just registered, never on user-managed DNS.
export async function setDnsToVercel(domain: string): Promise<void> {
  if (parseRegistrableDomain(domain) !== domain) {
    throw new Error(`Refusing to set DNS for unsupported domain "${domain}"`)
  }
  const parts = domain.split('.')
  const sld = parts[0] ?? ''
  const tld = parts.slice(1).join('.')

  const xml = await callApi('namecheap.domains.dns.setHosts', {
    SLD: sld,
    TLD: tld,
    HostName1: '@',
    RecordType1: 'A',
    Address1: '76.76.21.21',
    TTL1: '1800',
    HostName2: 'www',
    RecordType2: 'CNAME',
    Address2: 'cname.vercel-dns.com',
    TTL2: '1800',
  })
  checkError(xml)
  if (!/IsSuccess="true"/i.test(xml)) {
    throw new Error('Namecheap setHosts did not report success')
  }
}

export async function getDomainInfo(
  domain: string,
): Promise<{ expiresAt: string; autoRenew: boolean }> {
  const xml = await callApi('namecheap.domains.getInfo', { DomainName: domain })
  checkError(xml)
  const expiresMatch = xml.match(/Expired="([^"]+)"/)
  const autoRenewMatch = xml.match(/AutoRenew="(true|false)"/)
  return {
    expiresAt:
      expiresMatch?.[1] ?? new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
    autoRenew: autoRenewMatch?.[1] === 'true',
  }
}
