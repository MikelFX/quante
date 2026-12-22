// A finished piece as an ad (CLAUDE.md §13zzd). Owner only, free, nothing is sent outside.
// GET    — the ad made from it, its versions for the ad link, and what the links brought so far
// POST   { projectId?, productName, productDescription?, concept? } — puts it into Ads: the files are
//          copied there and stay until the ad is removed; sending again only changes shop and product
// DELETE — removes the ad and its files
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getOwnedProject } from '@/lib/auth/project'
import { rateLimit } from '@/lib/rate-limit'
import { PlanConceptSchema } from '@/lib/qads/plan/model'
import { ownJob } from '@/lib/creator/api'
import { pieceAd, removeFromAds, sendToAds } from '@/lib/creator/ads'

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '')
type Ctx = { params: Promise<{ id: string }> }

async function mine(ctx: Ctx) {
  const { userId } = await auth()
  if (!userId) return { res: NextResponse.json({ error: 'Sign in first.' }, { status: 401 }) }
  const job = await ownJob(userId, (await ctx.params).id)
  return job ? { userId, job } : { res: NextResponse.json({ error: 'Not found.' }, { status: 404 }) }
}

async function answer(userId: string, id: string) {
  try {
    return NextResponse.json(await pieceAd(userId, { id }), { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[creator/ad] not read:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Could not read the results.' }, { status: 500 })
  }
}

export async function GET(_req: Request, ctx: Ctx) {
  const m = await mine(ctx)
  return m.res ?? answer(m.userId, m.job.id)
}

export async function POST(request: Request, ctx: Ctx) {
  const m = await mine(ctx)
  if (m.res) return m.res
  if (!rateLimit(`creator-ad:${m.userId}`, 10, 60_000).allowed) return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  const b = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const productName = text(b.productName, 120)
  if (!productName) return NextResponse.json({ error: 'Say what the ad sells.', code: 'product' }, { status: 400 })
  let projectId: string | null = null
  if (b.projectId) {
    const project = await getOwnedProject<{ id: string }>(b.projectId, m.userId, 'id')
    if (!project) return NextResponse.json({ error: 'Shop not found.', code: 'shop' }, { status: 404 })
    projectId = project.id
  }
  const concept = PlanConceptSchema.safeParse(b.concept)
  const done = await sendToAds(m.job, { projectId, productName, productDescription: text(b.productDescription, 2000), concept: concept.success ? concept.data : null })
  if (done === 'gone') return NextResponse.json({ error: 'The files of this piece have been deleted.', code: 'gone' }, { status: 410 })
  if (done === 'failed') return NextResponse.json({ error: 'The piece could not be moved to Ads. Please try again.' }, { status: 500 })
  return answer(m.userId, m.job.id)
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const m = await mine(ctx)
  if (m.res) return m.res
  if (!(await removeFromAds(m.userId, m.job.id))) return NextResponse.json({ error: 'The ad could not be removed. Please try again.' }, { status: 500 })
  return answer(m.userId, m.job.id)
}
