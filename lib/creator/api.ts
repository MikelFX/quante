// Content Creator — shared bits of the job routes (server-only): loading the caller's own uploads and
// jobs, the hourly cap, and the JSON a job is shown as.
import 'server-only'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { designForJob, type JobDesign } from './designs'
import { designOf, hasVideo, loadJob, type InputFile, type JobRow } from './job'
import { outputsKept, signOutputs } from './keep'
import { FINAL_DAYS, INPUT_LIMITS, isOwnCreatorInput, keepUntil } from './model'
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

const finalEnds = (job: Pick<JobRow, 'created_at'>) => Date.parse(job.created_at) + FINAL_DAYS * 86_400_000
/** A finished 480p draft whose 1080p final can still be made. */
export const canFinal = (job: Pick<JobRow, 'kind' | 'output' | 'created_at'>) => job.kind === 'video' && job.output?.quality === 'draft' && Date.now() < finalEnds(job)

/** Are the uploads of a piece still there? A new version reads them again. */
export async function inputsKept(job: Pick<JobRow, 'inputs' | 'user_id'>): Promise<boolean> {
  return !!(await ownUploads(job.user_id, job.inputs.map((i) => i.path)))
}

/** The look of a finished piece for another one like it. A new piece is a new use: a design from the
 *  library is taken as it is there now, with what its author asks for each use. */
export const designLike = async (job: JobRow): Promise<JobDesign | null> => (job.listing_id ? designForJob(job.user_id, { id: `lib:${job.listing_id}` }) : designOf(job))

/** What the browser sees of a job — no storage paths, no internal ids beyond the job's own. */
export async function jobView(job: JobRow) {
  const files = job.status === 'completed' ? await signOutputs(job) : null
  const out = job.output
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
    designId: job.listing_id ? `lib:${job.listing_id}` : job.design_id,
    analysis: job.analysis,
    prompt: job.prompt,
    texts: job.prompt_parts?.text ?? [],
    caption: job.caption,
    hashtags: job.hashtags ?? [],
    credits: job.credits,
    error: job.status === 'failed' ? job.error : null,
    retried: job.retries > 0,
    media: files?.media ?? [],
    cover: files?.cover ?? null,
    quality: out?.quality ?? null,
    mime: out?.mime ?? null,
    hasVideoInput: hasVideo(job),
    // Finished files are not stored: until when they can be downloaded, and whether they are gone.
    keepUntil: job.status === 'completed' && job.completed_at ? new Date(keepUntil(job.completed_at)).toISOString() : null,
    gone: job.status === 'completed' && !outputsKept(job),
    finalUntil: canFinal(job) ? new Date(finalEnds(job)).toISOString() : null,
    createdAt: job.created_at,
  }
}
