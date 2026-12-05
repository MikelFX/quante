// Admin → Domains (2026-12-05, owner: "I want domains from Namecheap to really work").
//
// GET /api/admin/domains → namecheapHealth(): which env vars are missing, whether a
// static-IP proxy is set, and one real call (namecheap.users.getBalances) with the
// error number + what to do about it. Admin only; never returns a key, URL or IP.

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { namecheapHealth } from '@/lib/namecheap'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  return NextResponse.json(await namecheapHealth())
}
