// Content Creator — finished videos and photos are not kept (server-only; the owner's rule,
// 2026-12-22). A piece can be downloaded for KEEP_HOURS after it is finished; then its files, the raw
// renders behind them and the uploads they were made from are deleted. What stays is the words: the
// prompt, the caption and the design. A 1080p final can still be made from a draft while the provider
// has it, because it renders from its own copy.
import 'server-only'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { OUTPUT_BUCKET, itemsOf, type JobOutput, type JobRow } from './job'
import { CREATOR_INPUT_BUCKET, KEEP_HOURS, keepUntil } from './model'

const DAY = 86_400_000

export const outputsKept = (j: Pick<JobRow, 'completed_at' | 'output'> & { files_deleted_at?: string | null }): boolean =>
  !!j.output?.slides?.length && !j.files_deleted_at && !!j.completed_at && Date.now() < keepUntil(j.completed_at)

/** Signed URLs (1 h) for a piece's files while they are kept. */
export async function signOutputs(job: Pick<JobRow, 'output' | 'completed_at'> & { files_deleted_at?: string | null }): Promise<{ media: string[]; cover: string | null } | null> {
  if (!outputsKept(job)) return null
  const o = job.output as JobOutput
  const paths = [...o.slides, ...(o.cover_path ? [o.cover_path] : [])]
  const { data } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).createSignedUrls(paths, 3600)
  const url = (p: string) => data?.find((d) => d.path === p)?.signedUrl ?? null
  return { media: o.slides.map(url).filter((u): u is string => !!u), cover: o.cover_path ? url(o.cover_path) : null }
}

/** Deletes the files of pieces finished more than KEEP_HOURS ago, and what is left of failed ones. */
export async function sweepOutputs(limit = 100): Promise<number> {
  const cutoff = new Date(Date.now() - KEEP_HOURS * 3_600_000).toISOString()
  const { data, error } = await supabaseAdmin.from('creator_jobs').select('id, output, generation_id').in('status', ['completed', 'failed']).is('files_deleted_at', null).lt('completed_at', cutoff).order('completed_at', { ascending: true }).limit(limit)
  if (error || !data) return 0
  let n = 0
  for (const j of data) {
    const o = j.output as JobOutput | null
    const items = (await itemsOf(j.generation_id as string | null)).filter((i) => i.storage_path)
    const byBucket = new Map<string, string[]>([[OUTPUT_BUCKET, [...(o?.slides ?? []), ...(o?.cover_path ? [o.cover_path] : [])]]])
    for (const i of items) byBucket.set(i.storage_bucket ?? OUTPUT_BUCKET, [...(byBucket.get(i.storage_bucket ?? OUTPUT_BUCKET) ?? []), i.storage_path as string])
    let ok = true
    for (const [bucket, paths] of byBucket) if (paths.length) ok = !(await supabaseAdmin.storage.from(bucket).remove(paths)).error && ok
    if (!ok) continue
    if (items.length) await supabaseAdmin.from('qads_items').update({ storage_path: null }).in('id', items.map((i) => i.id))
    await supabaseAdmin.from('creator_jobs').update({ files_deleted_at: new Date().toISOString(), output: o ? { ...o, slides: [], cover_path: null } : null }).eq('id', j.id)
    n++
  }
  return n
}

/** Uploads go as soon as nothing needs them: no design uses them as a reference and no piece of the
 *  last day was made from them (a new version of that piece reads them again). */
export async function sweepUploads(limit = 200): Promise<number> {
  const cutoff = new Date(Date.now() - KEEP_HOURS * 3_600_000).toISOString()
  const { data, error } = await supabaseAdmin.from('creator_uploads').select('path').lt('created_at', cutoff).order('created_at', { ascending: true }).limit(limit)
  if (error || !data?.length) return 0
  const paths = data.map((r) => r.path as string)
  const { data: designs, error: e1 } = await supabaseAdmin.from('creator_designs').select('refs').is('deleted_at', null).overlaps('refs', paths)
  const { data: jobs, error: e2 } = await supabaseAdmin.from('creator_jobs').select('inputs').gte('created_at', new Date(Date.now() - KEEP_HOURS * 3_600_000 - DAY / 24).toISOString()).limit(2000)
  // Not knowing what is in use, delete nothing.
  if (e1 || e2) return 0
  const used = new Set([...(designs ?? []).flatMap((d) => (d.refs as string[]) ?? []), ...(jobs ?? []).flatMap((j) => ((j.inputs as { path: string }[]) ?? []).map((i) => i.path))])
  const gone = paths.filter((p) => !used.has(p))
  if (!gone.length) return 0
  const { error: rm } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).remove(gone)
  if (rm) return 0
  await supabaseAdmin.from('creator_uploads').delete().in('path', gone)
  return gone.length
}
