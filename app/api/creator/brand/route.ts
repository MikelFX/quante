// POST /api/creator/brand { url, rights: true } — the colours, fonts and logo of the caller's own shop
// for their Brand kit. Free: one public page is read, no AI.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizeScanUrl } from '@/lib/qscan/net'
import { brandFromShop } from '@/lib/creator/brand'

export const maxDuration = 90

const refuse = (error: string, code: string, status: number) => NextResponse.json({ error, code }, { status })

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return refuse('Sign in first.', 'sign_in', 401)
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const url = typeof b?.url === 'string' ? normalizeScanUrl(b.url) : null
  if (!url) return refuse('Enter the address of a shop anybody can open.', 'shop_missing', 400)
  if (b?.rights !== true) return refuse('Confirm that the shop is yours.', 'rights', 400)
  if (!rateLimit(`creator-brand:${userId}`, 3, 60_000).allowed || !rateLimit(`creator-brand-day:${userId}`, 20, 86_400_000).allowed) return refuse('Too many shops at once. Try again in a minute.', 'rate_limited', 429)
  const r = await brandFromShop(userId, url)
  return r.ok ? NextResponse.json(r.brand) : refuse(r.code === 'shop_closed' ? 'The shop does not let us read its page.' : 'We could not find the shop at this address.', r.code, 422)
}
