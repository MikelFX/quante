// POST /api/qgent/speed — the free phone-speed check of /qgent (mode „Phone speed“, CLAUDE.md §13zp).
// Body { url }. Signed-in users only, free: one Lighthouse mobile run through Google's PageSpeed
// Insights (lib/qgent/swarm/pagespeed.ts) — the same measurement as the sample stores' scores on the
// Quante overview, whose „Měřit můj obchod zdarma“ form links here. Google fetches the page, not us;
// nothing is stored, no model is called, no credits are charged.

import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizeScanUrl } from '@/lib/qscan/net'
import { mobileReport } from '@/lib/qgent/swarm/pagespeed'

export const maxDuration = 90

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in to measure the store.' }, { status: 401 })

  let body: { url?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
  const url = typeof body?.url === 'string' ? normalizeScanUrl(body.url) : null
  if (!url) return NextResponse.json({ error: 'Enter the address of a public website, e.g. mystore.com.' }, { status: 400 })

  if (!rateLimit(`qgent-speed:${userId}`, 3, 60_000).allowed || !rateLimit(`qgent-speed-h:${userId}`, 12, 3_600_000).allowed) {
    return NextResponse.json({ error: 'Too many measurements — try again in a while.' }, { status: 429 })
  }

  const r = await mobileReport(url.toString(), request.signal)
  return NextResponse.json(r.ok ? { report: r.report } : { report: null, reason: r.reason }, { headers: { 'Cache-Control': 'no-store' } })
}
