// POST /api/creator/jobs/[id]/final — the 1080p final of a finished 480p video draft: the provider
// re-renders exactly that draft (same prompt and motion) in full quality. Within 6.5 days of the
// draft (the provider deletes drafts after 7), one final per draft.
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { advanceJob, createJob, settingsOf } from '@/lib/creator/run'
import { ownJob } from '@/lib/creator/api'

export const maxDuration = 300

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const draft = await ownJob(userId, (await params).id)
  if (!draft) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const out = draft.output as { quality?: string } | null
  if (draft.status !== 'completed' || draft.kind !== 'video' || out?.quality !== 'draft') return NextResponse.json({ error: 'Only a finished video draft can be finalised.' }, { status: 409 })
  if (Date.now() - Date.parse(draft.created_at) > 6.5 * 86_400_000) return NextResponse.json({ error: 'This draft is too old to finalise. Make a new version.', code: 'draft_expired' }, { status: 410 })
  const { data: existing } = await supabaseAdmin.from('creator_jobs').select('id, status').eq('parent_id', draft.id).eq('step', 'final').neq('status', 'failed').limit(1).maybeSingle()
  if (existing) return NextResponse.json({ jobId: existing.id, credits: 0, existing: true })
  const res = await createJob({
    userId, step: 'final', settings: settingsOf(draft), intent: draft.intent, inputs: draft.inputs, consent: draft.consent,
    design: draft.design_snapshot ? { id: draft.design_id, snapshot: draft.design_snapshot } : null, language: draft.language, parent: draft,
  })
  if (!res.ok) return NextResponse.json({ error: res.error, code: res.code, balance: res.balance, needed: res.needed }, { status: res.status })
  after(() => advanceJob(res.jobId))
  return NextResponse.json({ jobId: res.jobId, credits: res.credits })
}
