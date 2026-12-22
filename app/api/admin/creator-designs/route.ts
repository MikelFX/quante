// Admin → Designs: what waits for the library, what was reported, and what is public.
//   GET   everything, waiting first;
//   PATCH { id, op: 'approve' | 'reject' | 'remove' | 'dismiss', note }
// Admin only (lib/admin.ts requireAdmin; fails closed). Removing a design stops the payments still on
// their way and returns one-time prices to the buyers (lib/creator/library.ts decide).
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { adminList, decide } from '@/lib/creator/library'

const OPS = ['approve', 'reject', 'remove', 'dismiss'] as const

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  return NextResponse.json(await adminList())
}

export async function PATCH(request: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  const b = (await request.json().catch(() => null)) as { id?: unknown; op?: unknown; note?: unknown } | null
  const op = OPS.find((o) => o === b?.op)
  if (!op || typeof b?.id !== 'string') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const res = await decide(b.id, op, typeof b.note === 'string' ? b.note.trim().slice(0, 300) : '')
  if (!res.ok) return NextResponse.json({ error: res.code === 'nothing_waiting' ? 'Nothing is waiting for approval any more.' : 'Could not save.' }, { status: res.status })
  return NextResponse.json(await adminList())
}
