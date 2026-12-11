// Qgent's mobile report: Google's PageSpeed Insights API runs Lighthouse in its mobile profile on
// the store's address (the same measurement as the overview's sample stores, lib/mobile-speed.ts)
// and adds real-visitor data from the Chrome UX Report when Google has it. Server-only. Google
// fetches the page, not us; we only call one fixed host. Free; PAGESPEED_API_KEY (Google Cloud →
// PageSpeed Insights API) is needed in practice — keyless calls share a quota that is usually spent.

import 'server-only'
import { reportFromPsi, type MobileReport } from '@/lib/mobile-speed'

const ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed'
/** PSI takes 10–40 s; the swarm route waits this long at most. */
export const PAGESPEED_TIMEOUT_MS = 75_000

export type MobileResult =
  | { ok: true; report: MobileReport }
  | { ok: false; reason: 'quota' | 'unreachable' | 'failed' }

export async function mobileReport(url: string, signal?: AbortSignal): Promise<MobileResult> {
  const q = new URLSearchParams({ url, strategy: 'mobile', category: 'performance' })
  const key = process.env.PAGESPEED_API_KEY?.trim()
  if (key) q.set('key', key)
  const timeout = AbortSignal.timeout(PAGESPEED_TIMEOUT_MS)
  try {
    const res = await fetch(`${ENDPOINT}?${q}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    if (res.status === 429 || res.status === 403) {
      console.warn('[qgent-swarm] PageSpeed quota', res.status, key ? '(key set)' : '(no PAGESPEED_API_KEY)')
      return { ok: false, reason: 'quota' }
    }
    const json = await res.json().catch(() => null)
    if (!res.ok) return { ok: false, reason: res.status === 400 || res.status === 500 ? 'unreachable' : 'failed' }
    const report = reportFromPsi(json, url, new Date().toISOString())
    return report ? { ok: true, report } : { ok: false, reason: 'unreachable' }
  } catch (err) {
    if (!signal?.aborted) console.warn('[qgent-swarm] PageSpeed failed:', err instanceof Error ? err.message : err)
    return { ok: false, reason: 'failed' }
  }
}
