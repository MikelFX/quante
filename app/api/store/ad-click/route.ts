// POST /api/store/ad-click — a store counts one visit through a Qads ad link (Plan results,
// lib/qads/plan/results.ts). Called server-side by a deployed store's locked app/api/ad-click
// (lib/store-template/attribution.ts, scaffold 12) with the store's API key: the key says which
// store it is, the body carries only the ad ref (utm_id). No address, cookie or identifier is
// received or stored — a count per store, ad and day. Without supabase/migration-qads-plan-results.sql
// nothing is counted.
import { NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { resolveStoreKeyProject } from '../_lib/store-auth'
import { recordAdVisit } from '@/lib/qads/plan/results-store'

const REF = /^[0-9a-f]{8}-[0-9a-f]{8}$/

export async function POST(request: Request) {
  const key = await resolveStoreKeyProject(request, getClientIp(request))
  if (key.status !== 'ok') return new NextResponse(null, { status: key.status === 'none' ? 401 : 403 })
  let ref = ''
  try {
    const body = (await request.json()) as { ref?: unknown }
    ref = typeof body.ref === 'string' ? body.ref.trim().toLowerCase() : ''
  } catch {
    ref = ''
  }
  if (!REF.test(ref)) return new NextResponse(null, { status: 400 })
  // A runaway guard per store (the database caps each ad at 5000 a day as well).
  if (!rateLimit(`ad-click:${key.projectId}`, 600, 60_000).allowed) return new NextResponse(null, { status: 429 })
  await recordAdVisit(key.projectId, ref)
  return new NextResponse(null, { status: 204 })
}
