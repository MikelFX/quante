// GET /api/cron/creator — every 15 minutes (vercel.json): Content Creator's upkeep. Moves on pieces and
// drawings nobody is watching (or fails + refunds them), deletes finished files after KEEP_HOURS and
// uploads nothing needs any more, and credits the authors of paid designs whose wait is over.
import { NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { sweepDeletedAssets, sweepGraphics } from '@/lib/creator/assets'
import { sweepOutputs, sweepUploads } from '@/lib/creator/keep'
import { payAuthors } from '@/lib/creator/library'
import { advanceStaleJobs } from '@/lib/creator/run'

export const maxDuration = 300

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const done: Record<string, number | null> = {}
  // Deleting first: it is short and must not wait behind a slow render.
  for (const [name, step] of Object.entries({ outputs: sweepOutputs, uploads: sweepUploads, assets: sweepDeletedAssets, authors: payAuthors, graphics: sweepGraphics, jobs: advanceStaleJobs })) {
    done[name] = await step().catch((err) => { console.error(`[creator] ${name} sweep failed:`, err instanceof Error ? err.message : err); return null })
  }
  return NextResponse.json({ ok: true, ...done })
}
