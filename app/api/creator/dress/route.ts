// POST /api/creator/dress { generationId, itemId, voiceoverId?, designId, words } — an ad made in Ads
// with the user's Brand kit over it (lib/creator/dress.ts): a new version next to the original. Owner
// only and free: no model runs. Answers once the new version is stored.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { rateLimit } from '@/lib/rate-limit'
import { dressAd } from '@/lib/creator/dress'

export const maxDuration = 300

const word = z.string().max(300).optional()
const BODY = z.object({
  generationId: z.string().uuid(), itemId: z.string().uuid(), voiceoverId: z.string().uuid().optional(), designId: z.string().min(1).max(80),
  words: z.object({ headline: word, sub: word, badge: word, cta: word }),
})
const ERRORS = {
  not_found: [404, 'Not found.'],
  not_ready: [409, 'This ad is not ready yet.'],
  format: [400, 'A Brand kit can go over 9:16 and 4:5 ads without words in the picture.'],
  design: [404, 'Brand kit not found.'],
  paid: [400, 'This library design is paid for each use. Use it for a post in Content Creator.'],
  failed: [500, 'The Brand kit could not be put on. The ad stays as it was.'],
} as const

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = BODY.safeParse(await request.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  if (!rateLimit(`creator-dress:${userId}`, 20, 3_600_000).allowed) return NextResponse.json({ error: 'Too many changes. Try again later.', code: 'rate_limited' }, { status: 429 })
  const done = await dressAd(userId, body.data).catch((err) => { console.error('[creator/dress] failed:', err instanceof Error ? err.message : err); return { ok: false, code: 'failed' } as const })
  if (!done.ok) return NextResponse.json({ error: ERRORS[done.code][1], code: done.code }, { status: ERRORS[done.code][0] })
  return NextResponse.json({ ok: true, itemId: done.itemId })
}
