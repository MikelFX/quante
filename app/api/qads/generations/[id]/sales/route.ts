// GET /api/qads/generations/[id]/sales — the orders this generation's ad links brought, in total and
// per version (CLAUDE.md §13zd). Owner only; orders come only from the owner's own stores.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/auth/project'
import { adSalesOf, shortId, EMPTY_SALES } from '@/lib/qads/ad-link'
import { loadAdOrders, userProjectIds } from '@/lib/qads/ad-sales'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: gen } = await supabaseAdmin.from('qads_generations').select('id').eq('id', id).eq('user_id', userId).maybeSingle()
  if (!gen) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  try {
    const [{ data: items }, projectIds] = await Promise.all([
      supabaseAdmin.from('qads_items').select('id').eq('generation_id', id).eq('user_id', userId).limit(200),
      userProjectIds(userId),
    ])
    const orders = await loadAdOrders(projectIds, shortId(id) ?? undefined)
    const sales = orders.ready ? adSalesOf(id, ((items ?? []) as Array<{ id: string }>).map((i) => i.id), orders.rows) : EMPTY_SALES
    return NextResponse.json({ ready: orders.ready, capped: orders.capped, ...sales }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[qads/sales] failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Could not read the orders.' }, { status: 500 })
  }
}
