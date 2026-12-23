// Content Creator — the job row and what every step of the pipeline does with it (server-only):
// loading, claiming, failing with a refund, its renders and its design kit.
import 'server-only'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { refundGeneratorCredits, sumGenerationRefunds } from '@/lib/qads/credits'
import type { QadsItemRef } from '@/lib/qads/items'
import { DEFAULT_KIT, kitEnd, kitRoles, type DesignKit } from './kit'
import type { TextPlan } from './kit-text'
import { CREATOR_FORMATS, type CreatorFormat, type DesignSnapshot, type JobSettings, type SavedAssets } from './model'
import type { PromptParts } from './prompt'

export const OUTPUT_BUCKET = 'qads-outputs'
// A claimed step older than this died with its function (job routes run ≤ 300 s).
export const STALE_MS = 290_000

export interface InputFile { path: string; kind: 'video' | 'image' | 'file'; mime: string; bytes: number; duration: number; width: number; height: number }

/** A delivered piece: storage paths in OUTPUT_BUCKET. */
export interface JobOutput { slides: string[]; cover_path: string | null; mime: string; quality: 'draft' | 'final' }

export interface JobRow {
  id: string; user_id: string; root_id: string | null; parent_id: string | null; version_no: number
  step: 'create' | 'iterate' | 'rerender' | 'final'
  design_id: string | null; design_snapshot: DesignSnapshot | null
  format: JobSettings['format']; kind: JobSettings['kind']; seconds: number; slides: number
  intent: string; instruction: string; language: string; inputs: InputFile[]; consent: boolean
  analysis: unknown; prompt_parts: PromptParts | null; prompt: string | null; caption: string | null; hashtags: string[]
  cover_time: number | null; status: string; claimed_at: string | null; attempt: number; retries: number; error: string | null
  generation_id: string | null; output: JobOutput | null; check: Record<string, unknown> | null
  credits: number; cost: Record<string, number>; created_at: string; completed_at: string | null
  /** Missing until supabase/migration-creator-designs.sql has been run. */
  listing_id?: string | null; design_fee?: number; files_deleted_at?: string | null
}

export const settingsOf = (j: Pick<JobRow, 'format' | 'kind' | 'seconds' | 'slides'>): JobSettings => ({ format: j.format, kind: j.kind, seconds: j.seconds, slides: j.slides })
export const formatOf = (j: Pick<JobRow, 'format'>): CreatorFormat => CREATOR_FORMATS[j.format]
export const hasVideo = (j: Pick<JobRow, 'inputs'>) => j.inputs.some((i) => i.kind === 'video')
/** The font, logo and graphics of the job's design, as they were when it started. */
export const kitOf = (j: Pick<JobRow, 'design_snapshot'>): { kit: DesignKit; assets: SavedAssets } => ({ kit: j.design_snapshot?.kit ?? DEFAULT_KIT, assets: j.design_snapshot?.kitAssets ?? {} })
/** What a piece has room for: its length and slides, its design's closing card and places for words. */
export const planOf = (j: JobRow): TextPlan => {
  const { kit } = kitOf(j)
  return { seconds: j.kind === 'video' ? j.seconds : 0, slides: j.slides, end: kitEnd(kit), roles: kitRoles(kit) }
}

/** The design of a piece, for its next version. The author was paid for the piece already. */
export const designOf = (j: Pick<JobRow, 'design_id' | 'design_snapshot' | 'listing_id'>) =>
  j.design_snapshot ? { id: j.design_id, snapshot: j.design_snapshot, ...(j.listing_id ? { listing: { id: j.listing_id, fee: 0 } } : {}) } : null

export async function loadJob(id: string): Promise<JobRow | null> {
  const { data } = await supabaseAdmin.from('creator_jobs').select('*').eq('id', id).maybeSingle()
  return (data as JobRow | null) ?? null
}

export async function claim(id: string, from: string[], to: string): Promise<JobRow | null> {
  const cutoff = new Date(Date.now() - STALE_MS).toISOString()
  const { data } = await supabaseAdmin
    .from('creator_jobs')
    .update({ status: to, claimed_at: new Date().toISOString() })
    .eq('id', id)
    .in('status', from)
    .or(`claimed_at.is.null,claimed_at.lt.${cutoff}`)
    .select('*')
    .maybeSingle()
  return (data as JobRow | null) ?? null
}

export async function patch(id: string, values: Record<string, unknown>): Promise<void> {
  await supabaseAdmin.from('creator_jobs').update(values).eq('id', id)
}

/** Fails the job (once) and refunds whatever of its reservation is left. */
export async function failJob(job: Pick<JobRow, 'id' | 'user_id' | 'generation_id'>, message: string, reason = 'creator_failed'): Promise<void> {
  const { data: won } = await supabaseAdmin
    .from('creator_jobs')
    .update({ status: 'failed', error: message.slice(0, 500), claimed_at: null, completed_at: new Date().toISOString() })
    .eq('id', job.id)
    .not('status', 'in', '(completed,failed)')
    .select('id')
    .maybeSingle()
  if (!won || !job.generation_id) return
  // The ledger never returns more than was charged, so asking again after a failed write is safe.
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 500 * i))
    if (await refundGeneratorCredits({ userId: job.user_id, generationId: job.generation_id, reason })) break
  }
  await supabaseAdmin.from('qads_generations').update({ status: 'failed', completed_at: new Date().toISOString() }).eq('id', job.generation_id)
}

/** The credits a failed piece got back, read from the ledger. What could not be written when it failed
 *  is written now, so the page never says „returned“ without it being so. */
export async function refundedOf(job: Pick<JobRow, 'user_id' | 'generation_id' | 'status' | 'credits'>): Promise<number> {
  if (job.status !== 'failed' || !job.generation_id) return 0
  const back = await sumGenerationRefunds(job.user_id, job.generation_id)
  return back >= job.credits ? back : back + (await refundGeneratorCredits({ userId: job.user_id, generationId: job.generation_id, reason: 'creator_failed' }))
}

export interface ItemRow extends QadsItemRef { status: string; variant_idx: number; kind: string; created_at: string; higgsfield_status_url: string | null; storage_bucket: string | null; storage_path: string | null; error_message: string | null }

export async function itemsOf(generationId: string | null): Promise<ItemRow[]> {
  if (!generationId) return []
  const { data } = await supabaseAdmin
    .from('qads_items')
    .select('id, generation_id, user_id, credits_charged, status, variant_idx, kind, created_at, higgsfield_status_url, storage_bucket, storage_path, error_message')
    .eq('generation_id', generationId)
    .order('created_at', { ascending: true })
  return (data ?? []) as ItemRow[]
}

/** The renders that count: the latest round (an earlier one may have failed the text check), in order. */
export function lastRound(items: ItemRow[], s: JobSettings): ItemRow[] {
  return items.slice(-Math.max(1, s.kind === 'video' ? 1 : s.slides)).sort((a, b) => a.variant_idx - b.variant_idx)
}
