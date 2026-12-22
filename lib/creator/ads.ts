// Content Creator ↔ Ads (server-only). „Použít jako reklamu“ copies the finished files into an
// ordinary Ads generation (style CREATOR_AD_STYLE, already completed, 0 credits): it then has an ad
// link, orders and visits, and can stand for a concept of a Plan, exactly like an ad made in Ads.
// Finished pieces are deleted after KEEP_HOURS; the copies of a piece used as an ad stay until its
// owner removes the ad, because an ad has to run for longer than a day.
import 'server-only'
import { createHash, randomUUID } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase/admin'
import type { AdOrderRow } from '@/lib/qads/ad-link'
import { loadAdOrders, userProjectIds } from '@/lib/qads/ad-sales'
import type { PlanConcept } from '@/lib/qads/plan/model'
import { linkGenerationToConcept, missingResultsTable } from '@/lib/qads/plan/results-store'
import { CREATOR_AD_STYLE, QADS_CREATOR_MODEL } from '@/lib/qads/pricing'
import { NO_NUMBERS, addNumbers, adWords, jobOfMark, kitOfMark, kitResults, numbersByAd, numbersByVersion, pieceMark, type AdNumbers, type CreatorResults, type Measured, type PieceAd, type PieceAdView } from './ad'
import { OUTPUT_BUCKET, type JobRow } from './job'
import { outputsKept } from './keep'
import { CREATOR_FORMATS, PRESET_DESIGNS } from './model'

/** One ad per piece: its generation id follows from the job's, so sending twice changes nothing. */
export function adGenerationId(jobId: string): string {
  const h = createHash('sha256').update(`creator-ad:${jobId}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`
}

const coverPath = (userId: string, generationId: string) => `${userId}/${generationId}/cover.jpg`

/** Signed links (1 h) to files kept for Ads, in order; '' where there is none. */
async function sign(paths: string[]): Promise<string[]> {
  if (!paths.length) return []
  const { data } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).createSignedUrls(paths, 3600)
  return paths.map((p) => data?.find((d) => d.path === p)?.signedUrl ?? '')
}

interface AdRow { id: string; project_id: string | null; product_name: string; created_at: string }
interface AdItem { id: string; kind: 'image' | 'video'; format: string; variant_idx: number; storage_path: string | null; prompt_used: string | null }

async function rowsOf(userId: string, jobId: string): Promise<{ ad: AdRow; items: AdItem[] } | null> {
  const id = adGenerationId(jobId)
  const { data } = await supabaseAdmin.from('qads_generations').select('id, project_id, product_name, created_at').eq('id', id).eq('user_id', userId).eq('style', CREATOR_AD_STYLE).maybeSingle()
  if (!data) return null
  const { data: items } = await supabaseAdmin.from('qads_items').select('id, kind, format, variant_idx, storage_path, prompt_used').eq('generation_id', id).eq('user_id', userId).order('variant_idx', { ascending: true })
  return { ad: data as AdRow, items: ((items ?? []) as AdItem[]).filter((i) => jobOfMark(i.prompt_used) === jobId) }
}

async function viewOfAd(userId: string, rows: { ad: AdRow; items: AdItem[] }): Promise<PieceAd> {
  const paths = rows.items.map((i) => i.storage_path).filter((p): p is string => !!p)
  const [cover, ...media] = await sign([coverPath(userId, rows.ad.id), ...paths])
  return {
    generationId: rows.ad.id, projectId: rows.ad.project_id, productName: rows.ad.product_name, createdAt: rows.ad.created_at,
    versions: rows.items.map((i) => ({ id: i.id, kind: i.kind, format: i.format, variantIdx: i.variant_idx })),
    media: media.filter(Boolean),
    cover: cover || null,
  }
}

// ─── Numbers ─────────────────────────────────────────────────────────────────────────

/** Everything measured for the given ads of one user. Orders and visits come only from that user's own
 *  stores. A table that has not been created yet counts as nothing measured, never as a failure. */
async function measured(userId: string, generationIds: string[]): Promise<Measured & { ready: boolean }> {
  if (!generationIds.length) return { ready: true, orders: [], clicks: [], stats: [] }
  const projects = await userProjectIds(userId)
  const one = generationIds.length === 1 ? generationIds[0].slice(0, 8) : undefined
  const none = Promise.resolve({ data: [], error: null })
  const refs = supabaseAdmin.from('qads_ad_clicks').select('ref, clicks')
  const nets = supabaseAdmin.from('qads_ad_stats').select('ref, clicks').eq('user_id', userId)
  const [orders, clicks, stats] = await Promise.all([
    loadAdOrders(projects, one),
    projects.length ? (one ? refs.in('project_id', projects).like('ref', `${one}-%`) : refs.in('project_id', projects)).limit(10_000) : none,
    (one ? nets.like('ref', `${one}-%`) : nets).limit(5000),
  ])
  for (const r of [clicks, stats]) if (r.error && !missingResultsTable(r.error)) throw new Error(r.error.message)
  return { ready: orders.ready, orders: orders.rows as AdOrderRow[], clicks: (clicks.data ?? []) as Measured['clicks'], stats: (stats.data ?? []) as Measured['stats'] }
}

export async function pieceAd(userId: string, job: Pick<JobRow, 'id'>): Promise<PieceAdView> {
  const rows = await rowsOf(userId, job.id)
  if (!rows) return { ad: null, numbers: NO_NUMBERS, ready: true }
  const [ad, m] = await Promise.all([viewOfAd(userId, rows), measured(userId, [rows.ad.id])])
  return { ad, numbers: numbersByAd([rows.ad.id], m).get(rows.ad.id) ?? NO_NUMBERS, ready: m.ready }
}

type KitRow = Pick<JobRow, 'id' | 'root_id' | 'design_id' | 'listing_id'> & { look: string | null }
/** The key a Brand kit's results are kept under: a library design, one's own (or shared), one of ours
 *  (a job keeps only its name), else none. */
const kitKey = (j: KitRow) => (j.listing_id ? `lib:${j.listing_id}` : j.design_id ?? PRESET_DESIGNS.find((p) => p.name === j.look)?.id ?? '')

/** `picture` = the file of the ad that shows the piece in a list. */
export interface AdPiece { generationId: string; jobId: string; rootId: string; kit: string; picture: string }

/** Every piece of the user that runs as an ad, newest first. */
export async function adPieces(userId: string): Promise<AdPiece[]> {
  const { data } = await supabaseAdmin.from('qads_generations').select('id').eq('user_id', userId).eq('style', CREATOR_AD_STYLE).order('created_at', { ascending: false }).limit(300)
  const ids = ((data ?? []) as { id: string }[]).map((g) => g.id)
  if (!ids.length) return []
  const { data: items } = await supabaseAdmin.from('qads_items').select('generation_id, prompt_used, kind, storage_path').eq('user_id', userId).in('generation_id', ids).eq('higgsfield_model', QADS_CREATOR_MODEL).eq('variant_idx', 0).limit(1000)
  const jobOf = new Map<string, string>()
  const pictures = new Map<string, string>()
  for (const i of (items ?? []) as { generation_id: string; prompt_used: string | null; kind: string; storage_path: string | null }[]) {
    const job = jobOfMark(i.prompt_used)
    if (!job) continue
    jobOf.set(i.generation_id, job)
    pictures.set(i.generation_id, i.kind === 'image' && i.storage_path ? i.storage_path : coverPath(userId, i.generation_id))
  }
  const { data: jobs } = await supabaseAdmin.from('creator_jobs').select('id, root_id, design_id, listing_id, look:design_snapshot->>name').eq('user_id', userId).in('id', [...new Set(jobOf.values())])
  const row = new Map(((jobs ?? []) as KitRow[]).map((j) => [j.id, j]))
  return ids.flatMap((generationId) => {
    const j = row.get(jobOf.get(generationId) ?? '')
    return j ? [{ generationId, jobId: j.id, rootId: j.root_id ?? j.id, kit: kitKey(j), picture: pictures.get(generationId) ?? '' }] : []
  })
}

/** The picture of each piece that runs as an ad, by the root of its versions. */
export async function adPictures(pieces: AdPiece[]): Promise<Map<string, string>> {
  const urls = await sign(pieces.map((p) => p.picture))
  return new Map(pieces.map((p, i) => [p.rootId, urls[i]] as const).filter(([, u]) => u).reverse())
}

/** Versions of ordinary ads that were dressed in a Brand kit (lib/creator/dress.ts). */
async function dressedAds(userId: string): Promise<{ id: string; generationId: string; kit: string }[]> {
  const { data } = await supabaseAdmin.from('qads_items').select('id, generation_id, prompt_used').eq('user_id', userId).eq('higgsfield_model', QADS_CREATOR_MODEL).like('prompt_used', '{"kit"%').limit(500)
  return ((data ?? []) as { id: string; generation_id: string; prompt_used: string }[]).flatMap((i) => { const kit = kitOfMark(i.prompt_used); return kit ? [{ id: i.id, generationId: i.generation_id, kit }] : [] })
}

export async function creatorResults(userId: string): Promise<CreatorResults> {
  const [ads, dressed] = await Promise.all([adPieces(userId), dressedAds(userId)])
  const m = await measured(userId, [...new Set([...ads, ...dressed].map((a) => a.generationId))])
  const by = numbersByAd(ads.map((a) => a.generationId), m)
  const of = (id: string) => by.get(id) ?? NO_NUMBERS
  const roots = new Map<string, { rootId: string; jobId: string; numbers: AdNumbers }>()
  for (const a of ads) {
    const was = roots.get(a.rootId)
    roots.set(a.rootId, was ? { ...was, numbers: addNumbers([was.numbers, of(a.generationId)]) } : { rootId: a.rootId, jobId: a.jobId, numbers: of(a.generationId) })
  }
  const versions = numbersByVersion(dressed, m)
  return {
    ready: m.ready, pieces: [...roots.values()],
    kits: kitResults([...ads.filter((a) => a.kit).map((a) => ({ kit: a.kit, numbers: of(a.generationId) })), ...dressed.map((d) => ({ kit: d.kit, numbers: versions.get(d.id) ?? NO_NUMBERS }))]),
  }
}

// ─── Sending and removing ────────────────────────────────────────────────────────────

export interface AdChoice { projectId: string | null; productName: string; productDescription: string; concept: PlanConcept | null }

/** The piece as an ad. The caller has checked that the job and the store are the user's own. */
export async function sendToAds(job: JobRow, c: AdChoice): Promise<'ok' | 'gone' | 'failed'> {
  if (await rowsOf(job.user_id, job.id)) {
    await supabaseAdmin.from('qads_generations').update({ project_id: c.projectId, product_name: c.productName, product_description: c.productDescription }).eq('id', adGenerationId(job.id)).eq('user_id', job.user_id)
    await linkGenerationToConcept(job.user_id, adGenerationId(job.id), c.concept)
    return 'ok'
  }
  if (job.status !== 'completed' || !job.output || !outputsKept(job)) return 'gone'
  const id = adGenerationId(job.id)
  const now = new Date().toISOString()
  const format = CREATOR_FORMATS[job.format].itemFormat
  const made: { id: string; path: string }[] = []
  const drop = async () => { if (made.length) await supabaseAdmin.storage.from(OUTPUT_BUCKET).remove(made.map((m) => m.path)) }
  for (const from of job.output.slides) {
    const item = randomUUID()
    const path = `${job.user_id}/${id}/${item}.${from.split('.').pop()}`
    // The same bytes, so the mark of being made with AI stays inside.
    const { error } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).copy(from, path)
    if (error) { await drop(); return 'failed' }
    made.push({ id: item, path })
  }
  // Best effort: a video's cover is only the picture of its card.
  if (job.output.cover_path) await supabaseAdmin.storage.from(OUTPUT_BUCKET).copy(job.output.cover_path, coverPath(job.user_id, id))
  const { error: e1 } = await supabaseAdmin.from('qads_generations').insert({
    id, user_id: job.user_id, project_id: c.projectId, product_name: c.productName, product_description: c.productDescription,
    input_photo_urls: [], output_types: [job.kind], formats: [format], style: CREATOR_AD_STYLE,
    variants_per_format: Math.max(1, Math.min(4, made.length)), video_duration_s: job.kind === 'video' ? job.seconds : null,
    language: job.language, total_credits_reserved: 0, status: 'completed', completed_at: now,
  })
  // Sent twice at the same moment: the first one stands.
  if (e1) { await drop(); return e1.code === '23505' ? 'ok' : 'failed' }
  const { error: e2 } = await supabaseAdmin.from('qads_items').insert(made.map((m, i) => ({
    id: m.id, generation_id: id, user_id: job.user_id, kind: job.kind, format, variant_idx: i, prompt_used: pieceMark(job.id), higgsfield_model: QADS_CREATOR_MODEL,
    storage_bucket: OUTPUT_BUCKET, storage_path: m.path, mime_type: job.output?.mime, status: 'completed', credits_charged: 0, completed_at: now,
  })))
  if (e2) {
    await supabaseAdmin.from('qads_generations').delete().eq('id', id).eq('user_id', job.user_id)
    await drop()
    return 'failed'
  }
  // The ad copy is a convenience of Ads; without it the ad still works.
  const { error: e3 } = await supabaseAdmin.from('qads_ad_copy').insert(made.map((_, i) => ({
    generation_id: id, user_id: job.user_id, format, variant_idx: i, language: job.language,
    ...adWords({ texts: job.prompt_parts?.text ?? [], caption: job.caption ?? '', hashtags: job.hashtags ?? [], productName: c.productName, language: job.language, slide: made.length > 1 ? i + 1 : undefined }),
  })))
  if (e3) console.warn('[creator/ads] ad copy not saved:', e3.message)
  await linkGenerationToConcept(job.user_id, id, c.concept)
  return 'ok'
}

/** New words on a piece that already runs as an ad: the ad gets them too, its link stays the same.
 *  Best effort: whatever fails, the ad keeps the file it had. */
export async function refreshAd(job: JobRow): Promise<void> {
  const rows = await rowsOf(job.user_id, job.id)
  if (!rows || !job.output || !outputsKept(job)) return
  for (const [i, item] of rows.items.entries()) {
    const from = job.output.slides[item.variant_idx]
    if (!from) continue
    const path = `${job.user_id}/${rows.ad.id}/${randomUUID()}.${from.split('.').pop()}`
    const { error } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).copy(from, path)
    if (error) { console.warn('[creator/ads] the ad keeps its old words:', error.message); return }
    const { error: e2 } = await supabaseAdmin.from('qads_items').update({ storage_path: path }).eq('id', item.id).eq('user_id', job.user_id)
    const old = e2 ? path : item.storage_path
    if (old) await supabaseAdmin.storage.from(OUTPUT_BUCKET).remove([old])
    await supabaseAdmin.from('qads_ad_copy').update(adWords({
      texts: job.prompt_parts?.text ?? [], caption: job.caption ?? '', hashtags: job.hashtags ?? [], productName: rows.ad.product_name, language: job.language, slide: rows.items.length > 1 ? i + 1 : undefined,
    })).eq('generation_id', rows.ad.id).eq('user_id', job.user_id).eq('variant_idx', item.variant_idx)
  }
  if (!job.output.cover_path) return
  const cover = coverPath(job.user_id, rows.ad.id)
  await supabaseAdmin.storage.from(OUTPUT_BUCKET).remove([cover])
  await supabaseAdmin.storage.from(OUTPUT_BUCKET).copy(job.output.cover_path, cover)
}

/** Removes the ad with everything made from it in Ads. Orders of the store stay where they are. */
export async function removeFromAds(userId: string, jobId: string): Promise<boolean> {
  const id = adGenerationId(jobId)
  const { data: gen } = await supabaseAdmin.from('qads_generations').select('id').eq('id', id).eq('user_id', userId).eq('style', CREATOR_AD_STYLE).maybeSingle()
  if (!gen) return true
  const [{ data: items }, { data: voices }] = await Promise.all([
    supabaseAdmin.from('qads_items').select('storage_bucket, storage_path').eq('generation_id', id),
    supabaseAdmin.from('qads_voiceovers').select('storage_bucket, storage_path').eq('generation_id', id),
  ])
  const paths = [...(items ?? []), ...(voices ?? [])].filter((r) => r.storage_bucket === OUTPUT_BUCKET && r.storage_path).map((r) => r.storage_path as string)
  paths.push(coverPath(userId, id))
  if ((await supabaseAdmin.storage.from(OUTPUT_BUCKET).remove(paths)).error) return false
  await supabaseAdmin.from('qads_plan_ads').delete().eq('generation_id', id).eq('user_id', userId)
  const { error } = await supabaseAdmin.from('qads_generations').delete().eq('id', id).eq('user_id', userId)
  return !error
}
