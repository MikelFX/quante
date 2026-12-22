// PATCH /api/creator/jobs/[id]/texts { texts } — new words on a finished piece. The words are set by
// us on the clean render, so changing them needs no model and costs nothing; the piece stays as it was
// if anything fails. Only while the piece is still kept (24 h). A piece that runs as an ad takes the
// new words along.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { refreshAd } from '@/lib/creator/ads'
import { jobView, ownJob } from '@/lib/creator/api'
import { retext } from '@/lib/creator/deliver'
import type { JobRow } from '@/lib/creator/job'

export const maxDuration = 300

const ERRORS = {
  gone: [410, 'This piece has already been deleted.'],
  busy: [409, 'This piece is just being changed. Try again in a moment.'],
  failed: [500, 'The new words could not be put on. The piece stays as it was.'],
} as const

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-texts:${userId}`, 20, 3_600_000).allowed) return NextResponse.json({ error: 'Too many changes. Try again later.', code: 'rate_limited' }, { status: 429 })
  const job = await ownJob(userId, (await params).id)
  if (!job) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const body = (await request.json().catch(() => null)) as { texts?: unknown } | null
  if (!body || !Array.isArray(body.texts)) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const done = await retext(job, body.texts)
  if (done !== 'ok') return NextResponse.json({ error: ERRORS[done][1], code: done }, { status: ERRORS[done][0] })
  const now = (await ownJob(userId, job.id)) as JobRow
  await refreshAd(now)
  return NextResponse.json({ job: await jobView(now) })
}
