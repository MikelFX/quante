// One design of the library:
//   GET    its detail;
//   POST   { op: 'get' }                     adds it to the caller's own (free, or for its price);
//          { op: 'rate', stars }             only somebody who finished a piece with it;
//          { op: 'report', reason, note }    a rights violation or anything else that is wrong.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { detail, getDesign, rate, report, type LibraryResult } from '@/lib/creator/library'

type Ctx = { params: Promise<{ id: string }> }
const WHY: Record<string, string> = {
  not_found: 'Design not found.', own: 'This design is yours.', not_used: 'Make something with this design first.', not_ready: 'The library is not set up yet.',
  purchase_needed: 'Paid designs can be bought once you have bought credits.', insufficient_credits: 'insufficient_credits', billing_hold: 'Your account is on hold.',
}

export async function GET(_req: Request, { params }: Ctx) {
  const { userId } = await auth()
  const item = await detail(userId, (await params).id)
  return item ? NextResponse.json({ item }) : NextResponse.json({ error: WHY.not_found }, { status: 404 })
}

export async function POST(request: Request, { params }: Ctx) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.', code: 'sign_in' }, { status: 401 })
  if (!rateLimit(`creator-library-op:${userId}`, 20, 60_000).allowed) return NextResponse.json({ error: 'Too many requests. Try again in a minute.', code: 'rate_limited' }, { status: 429 })
  const id = (await params).id
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  let res: LibraryResult
  if (b?.op === 'get') res = await getDesign(userId, id)
  else if (b?.op === 'rate') res = await rate(userId, id, Number(b.stars))
  else if (b?.op === 'report') res = await report(userId, id, String(b.reason ?? ''), typeof b.note === 'string' ? b.note.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, 500) : '')
  else return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  if (!res.ok) return NextResponse.json({ error: WHY[res.code] ?? 'Something went wrong. Try again.', code: res.code, balance: res.balance, needed: res.needed }, { status: res.status })
  return NextResponse.json({ item: await detail(userId, id) })
}
