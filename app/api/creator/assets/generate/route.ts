// POST /api/creator/assets/generate { slots, idea, style, colors, like, confirm } — has graphics drawn
// by AI: one, several, or the whole look in one style. Without `confirm` it only answers the price.
// The failed share of an order is refunded.
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { MAX_ASSETS, countAssets } from '@/lib/creator/asset-store'
import { advanceBatch, orderGraphics } from '@/lib/creator/assets'
import { cleanIdea, graphicQuote } from '@/lib/creator/graphics'
import { isGraphicSlot } from '@/lib/creator/kit'

export const maxDuration = 300

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const slots = [...new Set((Array.isArray(b?.slots) ? b.slots : []).filter(isGraphicSlot))]
  if (!b || !slots.length) return NextResponse.json({ error: 'Choose what to draw.' }, { status: 400 })
  if (b.confirm !== true) return NextResponse.json({ credits: graphicQuote(slots.length) })
  if (!rateLimit(`creator-draw:${userId}`, 20, 3_600_000).allowed) return NextResponse.json({ error: 'Too many drawings. Try again later.', code: 'rate_limited' }, { status: 429 })
  const idea = cleanIdea(b.idea)
  if (idea.length < 3) return NextResponse.json({ error: 'Describe what to draw.', code: 'idea' }, { status: 400 })
  const have = await countAssets(userId)
  if (have === null) return NextResponse.json({ error: 'Designs with own graphics are not set up yet.', code: 'not_ready' }, { status: 503 })
  if (have + slots.length > MAX_ASSETS) return NextResponse.json({ error: `You can keep up to ${MAX_ASSETS} files. Delete some first.`, code: 'full' }, { status: 409 })
  const colors = (Array.isArray(b.colors) ? b.colors : []).filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5)
  const like = typeof b.like === 'string' && /^[0-9a-f-]{36}$/.test(b.like) ? b.like : null
  const res = await orderGraphics({ userId, slots, idea, style: cleanIdea(b.style), colors, like })
  if (!res.ok) return NextResponse.json({ error: res.code, code: res.code, balance: res.balance, needed: res.needed }, { status: res.status })
  after(() => advanceBatch(res.batchId))
  return NextResponse.json({ batch: res.batchId, credits: res.credits })
}
