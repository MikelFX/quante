// Admin → Pro interest test: views (Pro came out cheapest in the calculator) and clicks on
// „I'm interested“, all time and the last 14 days. Admin only.
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { interestSummary } from '@/lib/pro-interest'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  const { data, error } = await supabaseAdmin
    .from('pricing_interest')
    .select('created_at, event, locale, credits_bucket, hosted')
    .eq('plan', 'pro')
    .order('created_at', { ascending: false })
    .limit(5000)
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return NextResponse.json({ setUp: false })
  if (error) return NextResponse.json({ error: 'Could not load.' }, { status: 500 })
  const rows = data ?? []
  const since = Date.now() - 14 * 86_400_000
  return NextResponse.json({
    setUp: true,
    all: interestSummary(rows),
    last14: interestSummary(rows.filter((r) => Date.parse(r.created_at) >= since)),
    firstAt: rows.length ? rows[rows.length - 1].created_at : null,
  })
}
