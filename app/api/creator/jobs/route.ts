// GET  /api/creator/jobs — the caller's pieces that are being made or can still be downloaded
//      (newest version of each). Finished files are not stored, so older pieces are not listed.
// POST /api/creator/jobs — start a new piece: upload(s) + intent + format (+ design). The price is
// reserved now and returned in full if anything fails; Fable, the render and the check run after
// the response (advanceJob), and the browser polls GET /api/creator/jobs/[id].
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rate-limit'
import { CAPTION_LANGS, FINAL_DAYS, KEEP_HOURS, cleanIntent, keepUntil, normalizeSettings, type CaptionLang } from '@/lib/creator/model'
import { designForJob } from '@/lib/creator/designs'
import type { JobRow } from '@/lib/creator/job'
import { outputsKept, signOutputs } from '@/lib/creator/keep'
import { advanceJob, createJob } from '@/lib/creator/run'
import { OPEN_STATUSES, canFinal, overHourlyCap, ownUploads } from '@/lib/creator/api'

export const maxDuration = 300

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const { data, error } = await supabaseAdmin.from('creator_jobs').select('*').eq('user_id', userId).gte('created_at', new Date(Date.now() - (FINAL_DAYS + 1) * 86_400_000).toISOString()).order('created_at', { ascending: false }).limit(200)
  if (error) return NextResponse.json({ items: [], ready: false })
  const latest = new Map<string, JobRow>()
  const versions = new Map<string, number>()
  for (const r of (data ?? []) as JobRow[]) {
    const root = r.root_id ?? r.id
    versions.set(root, (versions.get(root) ?? 0) + 1)
    if (!latest.has(root)) latest.set(root, r)
  }
  const now = Date.now()
  const shown = [...latest.entries()].filter(([, r]) => OPEN_STATUSES.includes(r.status) || outputsKept(r)
    || (r.status === 'failed' && now - Date.parse(r.created_at) < KEEP_HOURS * 3_600_000) || (r.status === 'completed' && canFinal(r)))
  const items = await Promise.all(shown.slice(0, 40).map(async ([root, r]) => {
    const files = r.status === 'completed' ? await signOutputs(r) : null
    return {
      id: r.id, rootId: root, versions: versions.get(root) ?? 1, status: r.status, format: r.format, kind: r.kind,
      intent: r.intent.slice(0, 140), designName: r.design_snapshot?.name ?? null, thumb: files?.cover ?? (r.kind === 'image' ? files?.media[0] ?? null : null),
      keepUntil: files && r.completed_at ? new Date(keepUntil(r.completed_at)).toISOString() : null, createdAt: r.created_at,
    }
  }))
  return NextResponse.json({ items, ready: true })
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-job:${userId}`, 6, 60_000).allowed) return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!b) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  if (b.consent !== true) return NextResponse.json({ error: 'Confirm that you have the rights to the upload and the consent of anyone shown in it.', code: 'consent' }, { status: 400 })
  const inputs = await ownUploads(userId, b.inputs)
  if (!inputs) return NextResponse.json({ error: 'Upload a video, photo or file first.', code: 'inputs' }, { status: 400 })
  const settings = normalizeSettings(b)
  if (settings.kind === 'video' && !inputs.some((i) => i.kind !== 'file')) return NextResponse.json({ error: 'A video needs a video or photo to start from.', code: 'inputs' }, { status: 400 })
  if (settings.kind === 'image' && !inputs.some((i) => i.kind !== 'file')) return NextResponse.json({ error: 'A photo needs a video or photo to start from.', code: 'inputs' }, { status: 400 })
  let design = null
  if (b.designId || b.shareToken) {
    design = await designForJob(userId, { id: b.designId, shareToken: b.shareToken })
    if (!design) return NextResponse.json({ error: 'Design not found.', code: 'design' }, { status: 404 })
  }
  const language: CaptionLang = CAPTION_LANGS.includes(b.language as CaptionLang) ? (b.language as CaptionLang) : design?.snapshot.language ?? 'cs'
  if (await overHourlyCap(userId)) return NextResponse.json({ error: 'You have reached the hourly limit. Try again later.', code: 'rate_limited' }, { status: 429 })

  const res = await createJob({ userId, step: 'create', settings, intent: cleanIntent(b.intent), inputs, consent: true, design, language })
  if (!res.ok) return NextResponse.json({ error: res.error, code: res.code, balance: res.balance, needed: res.needed }, { status: res.status })
  after(() => advanceJob(res.jobId))
  return NextResponse.json({ jobId: res.jobId, credits: res.credits })
}
