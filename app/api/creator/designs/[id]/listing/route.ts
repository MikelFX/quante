// The caller's design in the library:
//   GET    where it stands (waiting, public, turned down), its numbers and what it earned;
//   PUT    { author, type, credits, terms } offers it, or its current version, for approval;
//   DELETE takes it out of the library.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { freezeRow, loadOwnRow } from '@/lib/creator/designs'
import { offer, ownListing, withdraw } from '@/lib/creator/library'
import { cleanAuthor, normalizePrice } from '@/lib/creator/market'

type Ctx = { params: Promise<{ id: string }> }
const WHY: Record<string, string> = {
  copy: 'A copy of somebody else’s design cannot be offered.',
  author: 'Write the name people will see as the author.',
  removed: 'This design was removed from the library and cannot come back.',
  not_ready: 'The library is not set up yet.',
}

export async function GET(_req: Request, { params }: Ctx) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  return NextResponse.json({ listing: await ownListing(userId, (await params).id) })
}

export async function PUT(request: Request, { params }: Ctx) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-offer:${userId}`, 10, 3_600_000).allowed) return NextResponse.json({ error: 'Too many changes. Try again later.', code: 'rate_limited' }, { status: 429 })
  const row = await loadOwnRow((await params).id, userId)
  if (!row) return NextResponse.json({ error: 'Design not found.' }, { status: 404 })
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!b || b.terms !== true) return NextResponse.json({ error: 'Confirm that the design is yours and agree with the library’s rules.', code: 'terms' }, { status: 400 })
  const price = normalizePrice({ type: b.type, credits: b.credits })
  const res = await offer({ userId, design: row, snapshot: await freezeRow(row, true), author: cleanAuthor(b.author), type: price.type, credits: price.credits })
  if (!res.ok) return NextResponse.json({ error: WHY[res.code] ?? 'Could not save.', code: res.code }, { status: res.status })
  return NextResponse.json({ listing: await ownListing(userId, row.id) })
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const id = (await params).id
  const res = await withdraw(userId, id)
  if (!res.ok) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  return NextResponse.json({ listing: await ownListing(userId, id) })
}
