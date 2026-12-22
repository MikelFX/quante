// POST /api/web-audit — the free website check on assetradigital.agency (WebAudit.tsx, CLAUDE.md
// §13zzb). Body { url, part: 'page' | 'speed' }; the browser asks for both at once, so the page facts
// show in a second or two and the phone score when Google has measured it (10–40 s).
//
// Public, no account: Vercel BotID, per-IP limits, an hourly cap per instance for the Google calls
// and a 30-minute cache per address (a link sent to a business is opened more than once). Reads one
// public page through the Qscan fetcher (SSRF rules, size + time caps, no cookies) and asks Google's
// PageSpeed Insights for the rest. Nothing is stored, no model is called, nothing is charged.

import { NextResponse } from 'next/server'
import { isBot } from '@/lib/assetra/bot'
import { pageChecks, type AuditCheck } from '@/lib/assetra/web-audit'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { normalizeScanUrl } from '@/lib/qscan/net'
import { scanFetch } from '@/lib/qscan/fetch'
import { mobileReport } from '@/lib/qgent/swarm/pagespeed'
import type { MobileReport } from '@/lib/mobile-speed'

export const maxDuration = 90

type PageResult = { url: string; checks: AuditCheck[] } | { error: 'unreachable' }
type SpeedResult = { report: MobileReport } | { report: null; reason: string }

const CACHE_MS = 30 * 60_000
const cache = new Map<string, { at: number; value: PageResult | SpeedResult }>()

function cached<T extends PageResult | SpeedResult>(key: string): T | null {
  const hit = cache.get(key)
  if (!hit) return null
  if (Date.now() - hit.at > CACHE_MS) {
    cache.delete(key)
    return null
  }
  return hit.value as T
}
function remember(key: string, value: PageResult | SpeedResult) {
  if (cache.size > 500) cache.delete(cache.keys().next().value!)
  cache.set(key, { at: Date.now(), value })
}

async function readPage(url: URL): Promise<PageResult> {
  // Old sites often answer on http only: try what was typed (https by default), then http.
  const tries = [url]
  if (url.protocol === 'https:') {
    const http = new URL(url)
    http.protocol = 'http:'
    tries.push(http)
  }
  for (const u of tries) {
    try {
      const res = await scanFetch(u, { maxBytes: 1_500_000, timeoutMs: 10_000, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' })
      if (res.status >= 400 || !/html/.test(res.contentType)) continue
      return { url: res.url, checks: pageChecks(res.body.toString('utf8'), res.url, new Date().getFullYear()) }
    } catch {
      /* next try */
    }
  }
  return { error: 'unreachable' }
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  if (await isBot('web-audit')) return json({ error: 'blocked' }, 403)

  const body = (await request.json().catch(() => null)) as { url?: unknown; part?: unknown } | null
  const url = typeof body?.url === 'string' ? normalizeScanUrl(body.url) : null
  if (!url) return json({ error: 'address' }, 400)
  const part = body?.part === 'speed' ? 'speed' : 'page'
  const key = `${part}:${url.hostname.replace(/^www\./, '')}${url.pathname}`

  const hit = cached<PageResult | SpeedResult>(key)
  if (hit) return json(hit)

  const ip = getClientIp(request)
  const allowed = part === 'page'
    ? rateLimit(`web-audit-page:${ip}`, 12, 10 * 60_000).allowed
    : rateLimit(`web-audit-speed:${ip}`, 4, 10 * 60_000).allowed &&
      rateLimit(`web-audit-speed-d:${ip}`, 20, 24 * 3_600_000).allowed &&
      rateLimit('web-audit-speed-all', 120, 3_600_000).allowed
  if (!allowed) return json({ error: 'busy' }, 429)

  if (part === 'page') {
    const r = await readPage(url)
    if (!('error' in r)) remember(key, r)
    return json(r)
  }
  const r = await mobileReport(url.toString(), request.signal)
  const out: SpeedResult = r.ok ? { report: r.report } : { report: null, reason: r.reason }
  if (r.ok) remember(key, out)
  return json(out)
}
