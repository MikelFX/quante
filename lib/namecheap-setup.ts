// Pure rules for reaching the Namecheap API (no imports, no I/O — tested in
// __tests__/namecheap-setup.test.mjs).
//
// Namecheap only answers API calls from IPv4 addresses whitelisted on the account
// (Profile → Tools → Business & Dev Tools → Namecheap API Access). Vercel functions
// leave from rotating addresses, so in production every Namecheap call goes through
// an HTTP proxy with a fixed outbound IP (Fixie, QuotaGuard Static, or our own),
// and that proxy's IP is what gets whitelisted and sent as ClientIp.

export type Env = Record<string, string | undefined>

export interface ProxyConfig {
  /** Proxy origin without credentials, e.g. http://criterium.usefixie.com:80 */
  uri: string
  /** "Basic …" header value when the URL carried user:password, else null. */
  auth: string | null
  /** Which env var it came from (shown in Admin, never the URL itself). */
  source: string
}

// NAMECHEAP_PROXY_URL wins; FIXIE_URL / QUOTAGUARDSTATIC_URL are what those
// services' Vercel integrations set by themselves.
const PROXY_VARS = ['NAMECHEAP_PROXY_URL', 'FIXIE_URL', 'QUOTAGUARDSTATIC_URL'] as const

function base64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

/** The proxy to send Namecheap calls through, or null (direct). Throws on a malformed URL. */
export function namecheapProxy(env: Env): ProxyConfig | null {
  for (const name of PROXY_VARS) {
    const raw = env[name]?.trim()
    if (!raw) continue
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      throw new Error(`${name} is not a valid URL`)
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`${name} must be an http(s):// proxy URL`)
    }
    const user = decodeURIComponent(url.username)
    const pass = decodeURIComponent(url.password)
    const auth = user || pass ? `Basic ${base64(`${user}:${pass}`)}` : null
    return { uri: `${url.protocol}//${url.host}`, auth, source: name }
  }
  return null
}

const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

export interface SetupStatus {
  ready: boolean
  sandbox: boolean
  /** Env vars that are missing or wrong, by name. */
  missing: string[]
  /** Proxy env var in use, or null. */
  proxy: string | null
  problems: string[]
}

/** What the environment says about the Namecheap setup — no network. */
export function namecheapSetup(env: Env): SetupStatus {
  const missing: string[] = []
  const problems: string[] = []
  if (!env.NAMECHEAP_API_USER?.trim()) missing.push('NAMECHEAP_API_USER')
  if (!env.NAMECHEAP_API_KEY?.trim()) missing.push('NAMECHEAP_API_KEY')
  const ip = env.NAMECHEAP_CLIENT_IP?.trim() ?? ''
  if (!ip) missing.push('NAMECHEAP_CLIENT_IP')
  else if (!IPV4_RE.test(ip)) problems.push('NAMECHEAP_CLIENT_IP must be one IPv4 address (the proxy’s fixed IP)')

  let proxy: string | null = null
  try {
    proxy = namecheapProxy(env)?.source ?? null
  } catch (err) {
    problems.push((err as Error).message)
  }
  // On Vercel there is no fixed outbound IP without a proxy (or the paid Static IPs add-on).
  if (!proxy && env.VERCEL && env.NAMECHEAP_DIRECT !== 'true') {
    problems.push('No static-IP proxy set (NAMECHEAP_PROXY_URL or FIXIE_URL): Vercel calls Namecheap from changing IPs, so the whitelist rejects them')
  }
  return {
    ready: missing.length === 0 && problems.length === 0,
    sandbox: env.NAMECHEAP_SANDBOX === 'true',
    missing,
    proxy,
    problems,
  }
}

/** <ApiResponse Status="ERROR"> → first error number + text, or null when OK. */
export function namecheapError(xml: string): { number: string; message: string } | null {
  if (!/Status=["']ERROR["']/.test(xml)) return null
  const m = xml.match(/<Error\b[^>]*Number="(\d+)"[^>]*>([\s\S]*?)<\/Error>/)
  return { number: m?.[1] ?? 'unknown', message: (m?.[2] ?? 'Namecheap API error').trim() }
}

/** What the operator should do about a Namecheap error. */
export function namecheapErrorHint(number: string, message = ''): string {
  const text = message.toLowerCase()
  if (number === '1011150' || /\bip\b|whitelist|requestip|clientip/.test(text)) {
    return 'The calling IP is not whitelisted. Add the proxy’s fixed IP in Namecheap → Profile → Tools → Namecheap API Access → Whitelisted IPs, and set NAMECHEAP_CLIENT_IP to the same address.'
  }
  if (number === '1011102' || /api key|apikey|api access/.test(text)) {
    return 'API key is wrong or API access is off. Namecheap enables API access only for accounts with $50+ balance, $50 spent in 2 years or 20+ domains.'
  }
  if (number === '1010101' || number === '1010102' || /username|apiuser/.test(text)) {
    return 'NAMECHEAP_API_USER must be the Namecheap account’s user name.'
  }
  if (/fund|balance/.test(text)) {
    return 'The Namecheap account balance is too low. Top it up in Namecheap → Profile → Billing → Add funds.'
  }
  return 'See the Namecheap API docs for this error number.'
}

export interface Balance {
  available: number
  currency: string
}

/** namecheap.users.getBalances → available balance. Throws on an unreadable answer. */
export function parseBalance(xml: string): Balance {
  const tag = xml.match(/<UserGetBalancesResult\b[^>]*>/i)?.[0]
  if (!tag) throw new Error('No balance in Namecheap answer')
  const attr = (name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1]
  const available = Number(attr('AvailableBalance'))
  if (!Number.isFinite(available)) throw new Error('Unreadable Namecheap balance')
  return { available, currency: (attr('Currency') ?? 'USD').toUpperCase() }
}

/**
 * True when the account can pay for a registration that costs `rawCostUsd`
 * (with a small cushion for price moves between the check and the webhook).
 */
export function balanceCovers(balance: Balance, rawCostUsd: number): boolean {
  if (balance.currency !== 'USD') return false
  return balance.available >= rawCostUsd * 1.1 + 0.5
}
