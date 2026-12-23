// GET /api/creator/jobs/[id] — one version of a piece (owner only) with its sibling versions; signed
// links (1 h) to the result. An open job is nudged forward after the response, so the page's polling
// also drives a job whose webhook never came.
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { advanceJob } from '@/lib/creator/run'
import { jobView, ownJob, OPEN_STATUSES } from '@/lib/creator/api'
import { refundedOf } from '@/lib/creator/job'

export const maxDuration = 300

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const job = await ownJob(userId, (await params).id)
  if (!job) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const { data: vs } = await supabaseAdmin
    .from('creator_jobs')
    .select('id, version_no, step, status, instruction, created_at')
    .eq('user_id', userId)
    .eq('root_id', job.root_id ?? job.id)
    .order('version_no', { ascending: true })
  if (OPEN_STATUSES.includes(job.status)) after(() => advanceJob(job.id))
  return NextResponse.json({
    job: { ...(await jobView(job)), refunded: await refundedOf(job) },
    versions: (vs ?? []).map((v) => ({ id: v.id, version: v.version_no, step: v.step, status: v.status, instruction: v.instruction, createdAt: v.created_at })),
  })
}
