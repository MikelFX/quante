// Admin → Domains (2026-12-05, owner: "I want domains from Namecheap to really work").
//
// GET /api/admin/domains → namecheapHealth(): which env vars are missing and whether a
// static-IP proxy is set. ?live=1 adds one real call (namecheap.users.getBalances) with
// the error number + what to do — only on the admin's click, it uses proxy quota. Admin only; never returns a key, URL or IP.

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { namecheapHealth } from '@/lib/namecheap'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  const live = new URL(request.url).searchParams.get('live') === '1'
  return NextResponse.json(await namecheapHealth(live))
}
