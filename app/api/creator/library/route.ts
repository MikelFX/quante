// GET /api/creator/library?q=&category=&sort=&free=1&page= — the approved designs. Public: anyone can
// look around, an account is needed to get one. ?mine=1 = the designs the caller has.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { acquired, browse } from '@/lib/creator/library'
import { SORTS, type SortBy } from '@/lib/creator/market'
import { DESIGN_CATEGORIES, type DesignCategory } from '@/lib/creator/model'

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!rateLimit(`creator-library:${userId ?? getClientIp(request)}`, 60, 60_000).allowed) return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  const q = new URL(request.url).searchParams
  if (q.get('mine')) return NextResponse.json({ items: userId ? await acquired(userId) : [], more: false, ready: true })
  const category = q.get('category')
  const sort = q.get('sort')
  return NextResponse.json(await browse(userId, {
    search: q.get('q') ?? '', category: DESIGN_CATEGORIES.includes(category as DesignCategory) ? category : null, sort: SORTS.includes(sort as SortBy) ? (sort as SortBy) : 'uses',
    free: q.get('free') === '1', page: Math.min(200, Math.max(0, Math.floor(Number(q.get('page')) || 0))),
  }))
}
