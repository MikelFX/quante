// Content Creator — shared bits of the job routes (server-only): loading the caller's own uploads and
// jobs, the hourly cap, and the JSON a job is shown as.
import 'server-only'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { isOwnCreatorInput, INPUT_LIMITS } from './model'
import { loadJob, signOutputs, type InputFile, type JobRow } from './run'
import { CREATOR_JOBS_PER_HOUR } from './pricing'

export async function ownUploads(userId: string, paths: unknown): Promise<InputFile[] | null> {
  if (!Array.isArray(paths) || !paths.length || paths.length > INPUT_LIMITS.perJob) return null
  if (!paths.every((p) => isOwnCreatorInput(userId, p))) return null
  const { data, error } = await supabaseAdmin.from('creator_uploads').select('path, kind, mime, bytes, duration, width, height').eq('user_id', userId).in('path', paths as string[])
  if (error || !data || data.length !== new Set(paths).size) return null
  const byPath = new Map(data.map((r) => [r.path as string, r]))
  return (paths as string[]).map((p) => {
    const r = byPath.get(p)!
    return { path: p, kind: r.kind, mime: r.mime, bytes: Number(r.bytes), duration: Number(r.duration), width: Number(r.width), height: Number(r.height) } as InputFile
  })
}

export async function ownJob(userId: string, id: string): Promise<JobRow | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const job = await loadJob(id)
  return job && job.user_id === userId ? job : null
}

export async function overHourlyCap(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 3_600_000).toISOString()
  const { count } = await supabaseAdmin.from('creator_jobs').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since)
  return (count ?? 0) >= CREATOR_JOBS_PER_HOUR
}

export const OPEN_STATUSES = ['queued', 'analyzing', 'generating', 'checking']

/** What the browser sees of a job — no storage paths, no internal ids beyond the job's own. */
export async function jobView(job: JobRow) {
  const files = job.status === 'completed' ? await signOutputs(job) : null
  const out = job.output as { quality?: string; mime?: string } | null
  const createdMs = Date.parse(job.created_at)
  return {
    id: job.id,
    rootId: job.root_id ?? job.id,
    parentId: job.parent_id,
    version: job.version_no,
    step: job.step,
    status: job.status,
    format: job.format,
    kind: job.kind,
    seconds: job.seconds,
    slides: job.slides,
    intent: job.intent,
    instruction: job.instruction,
    designName: job.design_snapshot?.name ?? null,
    designId: job.design_id,
    analysis: job.analysis,
    prompt: job.prompt,
    caption: job.caption,
    hashtags: job.hashtags ?? [],
    credits: job.credits,
    error: job.status === 'failed' ? job.error : null,
    retried: job.retries > 0,
    media: files?.media ?? [],
    cover: files?.cover ?? null,
    quality: out?.quality ?? null,
    mime: out?.mime ?? null,
    hasVideoInput: job.inputs.some((i) => i.kind === 'video'),
    // A 1080p final is possible within 6.5 days of the draft (the provider keeps drafts 7).
    finalUntil: job.kind === 'video' && out?.quality === 'draft' && Date.now() < createdMs + 6.5 * 86_400_000 ? new Date(createdMs + 6.5 * 86_400_000).toISOString() : null,
    createdAt: job.created_at,
  }
}
