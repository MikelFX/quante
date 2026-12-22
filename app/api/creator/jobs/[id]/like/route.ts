// GET /api/creator/jobs/[id]/like — what „Another one like this“ starts from: the format, length and
// language of an earlier finished piece, its look (with what its author asks for each use), and its
// uploads while they are still kept. Owner only, free. The new piece is made by POST
// /api/creator/jobs with `like`.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { designLike, ownJob, ownUploads } from '@/lib/creator/api'
import { assetViews } from '@/lib/creator/asset-store'
import { CREATOR_INPUT_BUCKET } from '@/lib/creator/model'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const job = await ownJob(userId, (await params).id)
  if (!job?.prompt_parts) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const [design, uploads] = await Promise.all([designLike(job), ownUploads(userId, job.inputs.map((i) => i.path))])
  const { data: signed } = uploads ? await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).createSignedUrls(uploads.map((u) => u.path), 3600) : { data: null }
  return NextResponse.json({
    id: job.id, format: job.format, kind: job.kind, seconds: job.seconds, slides: job.slides, language: job.language, intent: job.intent,
    design: design && { name: design.snapshot.name, kit: design.snapshot.kit, assets: await assetViews(Object.values(design.snapshot.kitAssets ?? {})), fee: design.listing?.fee ?? 0 },
    files: (uploads ?? []).map((u, i) => ({ path: u.path, kind: u.kind, mime: u.mime, duration: u.duration, url: signed?.[i]?.signedUrl ?? null })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
