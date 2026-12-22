// /api/qads/plan/[id]/results — what the ads made from one plan did (lib/qads/plan/results.ts).
//   GET   the measured rows: which generations were made from which concept, their versions,
//         visits through their ad links, orders + revenue in the owner's stores, imported network
//         numbers. The browser compares them (evaluate) so the threshold slider needs no request.
//   POST  saves numbers from an ad network's CSV export, already parsed and matched in the browser
//         ({ source, rows: [{ ref, impressions, clicks, spendCents, currency }] }). Every ref is
//         checked again: only versions of this plan's own ads are kept.
// Owner only, free. Without supabase/migration-qads-plan-results.sql: ready = false.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/auth/project'
import { rateLimit } from '@/lib/rate-limit'
import { adRef } from '@/lib/qads/ad-link'
import { loadPlanResultRows, saveImportedStats } from '@/lib/qads/plan/results-store'
import { MAX_CSV_ROWS } from '@/lib/qads/plan/results-csv'

async function ownedPlan(id: string, userId: string) {
  const { data } = await supabaseAdmin.from('qads_plans').select('id, project_id').eq('id', id).eq('user_id', userId).eq('status', 'done').maybeSingle()
  return data as { id: string; project_id: string } | null
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id) || !(await ownedPlan(id, userId))) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  try {
    const rows = await loadPlanResultRows(userId, id)
    return NextResponse.json(rows, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[qads/plan-results] load failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Could not read the results.' }, { status: 500 })
  }
}

const IMPORT = z.object({
  source: z.enum(['meta', 'tiktok', 'sklik', 'google', 'other']),
  rows: z.array(z.object({
    ref: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{8}$/),
    impressions: z.number().int().min(0).max(1e12),
    clicks: z.number().int().min(0).max(1e12),
    spendCents: z.number().int().min(0).max(1e13),
    currency: z.string().regex(/^[A-Z]{3}$/),
  })).max(MAX_CSV_ROWS),
})

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id) || !(await ownedPlan(id, userId))) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!rateLimit(`qads-plan-import:${userId}`, 20, 60 * 60_000).allowed) {
    return NextResponse.json({ error: 'Too many imports. Try again in an hour.' }, { status: 429 })
  }
  let body: z.infer<typeof IMPORT>
  try {
    body = IMPORT.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'The report could not be read.' }, { status: 400 })
  }
  try {
    const rows = await loadPlanResultRows(userId, id)
    if (!rows.ready) return NextResponse.json({ error: 'Plan results are not set up yet. The database migration is missing.', setup: true }, { status: 503 })
    const allowed = new Set(rows.versions.map((v) => adRef(v.generationId, v.id)).filter((r): r is string => !!r))
    // Rows of one ref (several days or placements) are summed per currency before saving.
    const sum = new Map<string, { ref: string; impressions: number; clicks: number; spendCents: number; currency: string }>()
    for (const r of body.rows) {
      const hit = sum.get(r.ref) ?? { ref: r.ref, impressions: 0, clicks: 0, spendCents: 0, currency: r.currency }
      if (hit.currency !== r.currency) continue
      hit.impressions += r.impressions
      hit.clicks += r.clicks
      hit.spendCents += r.spendCents
      sum.set(r.ref, hit)
    }
    const saved = await saveImportedStats(userId, body.source, [...sum.values()], allowed)
    if (!saved.ok) {
      if (saved.setup) return NextResponse.json({ error: 'Plan results are not set up yet. The database migration is missing.', setup: true }, { status: 503 })
      throw new Error(saved.error)
    }
    return NextResponse.json({ saved: saved.saved, ignored: sum.size - saved.saved })
  } catch (err) {
    console.error('[qads/plan-results] import failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Could not save the report.' }, { status: 500 })
  }
}
