// GET  /api/creator/shop -> the caller's shops from the Studio and the price of redoing one with AI.
// POST /api/creator/shop { shop, kind, place, kit, view, at, ids, name, style, lang } -> { url, said }
//   pick / all = the picked elements or the whole design as a picture in the shop (free),
//   look = the Brand kit's colours and fonts in the shop's theme (free), ai = the whole look by AI.
// Always a draft: shoppers see it after the owner publishes in the Studio.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getOwnedProject, isUuid } from '@/lib/auth/project'
import { rateLimit } from '@/lib/rate-limit'
import { KIT_BYTES, renderInput } from '@/lib/creator/render-input'
import { dressShop, myShops, putIntoShop, restylePrice } from '@/lib/creator/shop'
import { PLACES } from '@/lib/creator/shop-look'

export const maxDuration = 300

const KINDS = ['pick', 'all', 'look', 'ai'] as const
const refuse = (error: string, code: string, status: number) => NextResponse.json({ error, code }, { status })
const words = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')

export async function GET() {
  const { userId } = await auth()
  if (!userId) return refuse('Sign in first.', 'sign_in', 401)
  const [shops, restyle] = await Promise.all([myShops(userId), restylePrice(userId)])
  return NextResponse.json({ shops, restyle })
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return refuse('Sign in first.', 'sign_in', 401)
  const body = await request.text()
  if (body.length > KIT_BYTES) return refuse('This design is too big.', 'size', 413)
  let b: Record<string, unknown>
  try { b = JSON.parse(body) } catch { return refuse('Invalid request.', 'other', 400) }
  const kind = KINDS.find((k) => k === b?.kind)
  if (!kind || !isUuid(b.shop)) return refuse('Invalid request.', 'other', 400)
  const project = await getOwnedProject<{ id: string; name: string | null }>(b.shop as string, userId, 'id, name')
  if (!project) return refuse('Shop not found.', 'shop_gone', 404)
  if (!rateLimit(`creator-shop:${userId}`, 12, 60_000).allowed || (kind === 'ai' && (!rateLimit(`creator-shop-ai:${userId}`, 6, 3_600_000).allowed || !rateLimit(`creator-shop-ai-day:${userId}`, 20, 86_400_000).allowed))) return refuse('Too many at once. Try again in a moment.', 'rate_limited', 429)
  const picture = kind === 'pick' || kind === 'all'
  const input = await renderInput(userId, { ...b, kind: kind === 'pick' ? 'pick' : 'jpg' }, !picture)
  if (!input) return refuse('There is nothing to put there.', 'empty', 400)
  const name = words(b.name, 60) || 'Brand kit'
  const r = picture
    ? await putIntoShop({ project, input, name, place: PLACES.find((p) => p === b.place) ?? 'top' })
    : await dressShop({ project, input, name, withAi: kind === 'ai', style: words(b.style, 600), lang: b.lang === 'cs' ? 'cs' : 'en' })
  if (!r.ok) return NextResponse.json({ error: r.code, code: r.code, balance: r.balance, needed: r.needed }, { status: r.status })
  return NextResponse.json({ url: r.url, said: r.said ?? null })
}
