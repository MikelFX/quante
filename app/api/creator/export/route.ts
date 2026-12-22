// POST /api/creator/export { kit, view, kind, ids, at, lang } — the design as a file: a picture, a
// see-through picture (everything or the picked elements), or a video. Free: no AI, nothing is stored.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { renderDesign } from '@/lib/creator/render'
import { KIT_BYTES, renderInput } from '@/lib/creator/render-input'

export const maxDuration = 300

const refuse = (error: string, code: string, status: number) => NextResponse.json({ error, code }, { status })

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return refuse('Sign in first.', 'sign_in', 401)
  const text = await request.text()
  if (text.length > KIT_BYTES) return refuse('This design is too big.', 'size', 413)
  let b: Record<string, unknown>
  try { b = JSON.parse(text) } catch { return refuse('Invalid request.', 'other', 400) }
  const video = b?.kind === 'mp4'
  // A video takes the server up to a minute; pictures a second or two.
  if (!rateLimit(`creator-export:${userId}`, 20, 60_000).allowed || (video && !rateLimit(`creator-export-video:${userId}`, 6, 600_000).allowed)) return refuse('Too many files at once. Try again in a moment.', 'rate_limited', 429)
  const input = b && (await renderInput(userId, b))
  if (!input) return refuse('There is nothing to draw.', 'empty', 400)
  const made = await renderDesign(input)
  if (!made.ok) return refuse(made.code === 'empty' ? 'There is nothing to draw.' : 'The file could not be put together. Try again.', made.code, made.code === 'empty' ? 400 : 500)
  // Sent in pieces: a plain answer may not be bigger than 4.5 MB on Vercel.
  const body = new Blob([new Uint8Array(made.data)]).stream()
  return new Response(body, { headers: { 'content-type': made.mime, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
}
