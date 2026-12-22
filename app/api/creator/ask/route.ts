// GET  /api/creator/ask — what one wish costs, and one with a picture drawn.
// POST /api/creator/ask { text, what, kit, ids, view, photo, lang } — Claude makes a new element, changes
//      the picked ones or the whole design; the answer is a patch of ordinary layers.
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { ASK_TEXT_MAX, ASK_WHAT, askQuote } from '@/lib/creator/ask'
import { ask } from '@/lib/creator/ask-run'
import { assetsById } from '@/lib/creator/asset-store'
import { advanceBatch } from '@/lib/creator/assets'
import { graphicQuote } from '@/lib/creator/graphics'
import { LAYER_MAX } from '@/lib/creator/kit'
import { KIT_BYTES, renderInput } from '@/lib/creator/render-input'

export const maxDuration = 300

const refuse = (error: string, code: string, status: number) => NextResponse.json({ error, code }, { status })

export async function GET() {
  const { userId } = await auth()
  if (!userId) return refuse('Sign in first.', 'sign_in', 401)
  return NextResponse.json({ ask: askQuote(), picture: askQuote() + graphicQuote(1) })
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return refuse('Sign in first.', 'sign_in', 401)
  const body = await request.text()
  if (body.length > KIT_BYTES) return refuse('This design is too big.', 'size', 413)
  let b: Record<string, unknown>
  try { b = JSON.parse(body) } catch { return refuse('Invalid request.', 'other', 400) }
  const text = typeof b?.text === 'string' ? b.text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, ASK_TEXT_MAX) : ''
  const what = ASK_WHAT.find((w) => w === b?.what)
  if (text.length < 3 || !what) return refuse('Write what you want.', 'idea', 400)
  const input = await renderInput(userId, { ...b, kind: 'jpg' }, true)
  if (!input) return refuse('Invalid design.', 'other', 400)
  const ids = input.ids.filter((x) => input.kit.layers.some((l) => l.id === x && !l.lock))
  if (what === 'change' && !ids.length) return refuse('Pick an element first.', 'pick', 400)
  if (what === 'new' && input.kit.layers.length >= LAYER_MAX) return refuse('The design is full.', 'crowded', 409)
  if (!rateLimit(`creator-ask:${userId}`, 8, 60_000).allowed || !rateLimit(`creator-ask-hour:${userId}`, 80, 3_600_000).allowed) return refuse('Too many wishes at once. Try again in a moment.', 'rate_limited', 429)
  let photo: string | null = null
  if (typeof b.photo === 'string') {
    const own = await assetsById(userId, [b.photo])
    if (!own[b.photo]) return refuse('The photo is no longer here.', 'missing', 400)
    input.assets = { ...input.assets, ...own }
    photo = b.photo
  }
  const r = await ask(input, { text, what, kit: input.kit, ids, photo, assets: input.assets, lang: b.lang === 'cs' ? 'cs' : 'en', seconds: input.seconds, view: input.view })
  if (!r.ok) return NextResponse.json({ error: r.code, code: r.code, balance: r.balance, needed: r.needed }, { status: r.status })
  if (r.batch) { const batch = r.batch; after(() => advanceBatch(batch)) }
  return NextResponse.json({ answer: r.answer, batch: r.batch })
}
