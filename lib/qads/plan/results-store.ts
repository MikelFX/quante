// Plan results — the database side (server only, 2026-12-21). Pure rules live in ./results.ts.
// Every read is filtered by the owner: generations by user_id, orders and visits only from the
// owner's own stores, imported stats by user_id. Without supabase/migration-qads-plan-results.sql
// every function says "not ready" instead of failing, and nothing else in Qads changes.
import 'server-only'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { loadAdOrders, userProjectIds } from '@/lib/qads/ad-sales'
import { adRef } from '@/lib/qads/ad-link'
import type { AdStat, ConceptLink, ResultOrderRow, StatSource, VersionRow } from './results'
import type { PlanConcept } from './model'

interface PgError { code?: string; message?: string }

const MISSING = /qads_plan_ads|qads_ad_clicks|qads_ad_stats|qads_ad_click_add/
export function missingResultsTable(e: PgError | null | undefined): boolean {
  return !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST202' || MISSING.test(e.message ?? ''))
}

let warned = false
function warnOnce(where: string, e: PgError) {
  if (warned) return
  warned = true
  console.warn(`[qads/plan-results] ${where} (run supabase/migration-qads-plan-results.sql?):`, e.message)
}

/**
 * A generation was made from a plan concept: remember it. Best effort — the ad is made either
 * way. The plan must be the user's own and the concept must exist in it.
 */
export async function linkGenerationToConcept(userId: string, generationId: string, concept: PlanConcept | null | undefined): Promise<void> {
  if (!concept) return
  try {
    const { data: plan } = await supabaseAdmin
      .from('qads_plans').select('id, plan').eq('id', concept.planId).eq('user_id', userId).eq('status', 'done').maybeSingle()
    const ads = (plan as { plan?: { ads?: unknown[] } } | null)?.plan?.ads
    if (!Array.isArray(ads) || concept.index < 0 || concept.index >= ads.length) return
    const { error } = await supabaseAdmin
      .from('qads_plan_ads')
      .upsert({ generation_id: generationId, plan_id: concept.planId, ad_index: concept.index, user_id: userId }, { onConflict: 'generation_id' })
    if (error) warnOnce('link failed', error)
  } catch (err) {
    console.warn('[qads/plan-results] link failed:', err instanceof Error ? err.message : err)
  }
}

/** A store counted one visit through an ad link (the store was identified by its API key). */
export async function recordAdVisit(projectId: string, ref: string): Promise<boolean> {
  const { error } = await supabaseAdmin.rpc('qads_ad_click_add', { p_project: projectId, p_ref: ref })
  if (error) {
    warnOnce('visit not counted', error)
    return false
  }
  return true
}

export interface PlanResultRows {
  ready: boolean
  /** Orders can be read (the attribution migration has run). */
  ordersReady: boolean
  links: ConceptLink[]
  versions: VersionRow[]
  orders: ResultOrderRow[]
  clicks: Record<string, number>
  stats: AdStat[]
}

const EMPTY: PlanResultRows = { ready: false, ordersReady: false, links: [], versions: [], orders: [], clicks: {}, stats: [] }

/** Everything measured about one plan of the user (already owner-checked by the caller). */
export async function loadPlanResultRows(userId: string, planId: string): Promise<PlanResultRows> {
  const linkRes = await supabaseAdmin.from('qads_plan_ads').select('generation_id, ad_index').eq('plan_id', planId).eq('user_id', userId).limit(500)
  if (linkRes.error) {
    if (missingResultsTable(linkRes.error)) return EMPTY
    throw new Error(linkRes.error.message)
  }
  const links: ConceptLink[] = ((linkRes.data ?? []) as Array<{ generation_id: string; ad_index: number }>).map((l) => ({ adIndex: l.ad_index, generationId: l.generation_id }))
  if (!links.length) return { ...EMPTY, ready: true, ordersReady: true }

  const gens = links.map((l) => l.generationId)
  const itemRes = await supabaseAdmin.from('qads_items').select('id, generation_id').in('generation_id', gens).eq('user_id', userId).limit(2000)
  if (itemRes.error) throw new Error(itemRes.error.message)
  const versions: VersionRow[] = ((itemRes.data ?? []) as Array<{ id: string; generation_id: string }>).map((v) => ({ id: v.id, generationId: v.generation_id }))
  const refs = [...new Set(versions.map((v) => adRef(v.generationId, v.id)).filter((r): r is string => !!r))]

  const projectIds = await userProjectIds(userId)
  const [orders, clickRes, statRes] = await Promise.all([
    loadAdOrders(projectIds),
    refs.length && projectIds.length
      ? supabaseAdmin.from('qads_ad_clicks').select('ref, clicks').in('project_id', projectIds).in('ref', refs).limit(10000)
      : Promise.resolve({ data: [], error: null }),
    refs.length
      ? supabaseAdmin.from('qads_ad_stats').select('ref, source, impressions, clicks, spend_cents, currency').eq('user_id', userId).in('ref', refs).limit(5000)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (clickRes.error && !missingResultsTable(clickRes.error)) throw new Error(clickRes.error.message)
  if (statRes.error && !missingResultsTable(statRes.error)) throw new Error(statRes.error.message)
  const clicks: Record<string, number> = {}
  for (const c of (clickRes.data ?? []) as Array<{ ref: string; clicks: number }>) clicks[c.ref] = (clicks[c.ref] ?? 0) + Number(c.clicks || 0)
  const stats: AdStat[] = ((statRes.data ?? []) as Array<{ ref: string; source: StatSource; impressions: number; clicks: number; spend_cents: number; currency: string }>).map((s) => ({
    ref: s.ref, source: s.source, impressions: Number(s.impressions), clicks: Number(s.clicks), spendCents: Number(s.spend_cents), currency: s.currency,
  }))
  return {
    ready: true,
    ordersReady: orders.ready,
    links,
    versions,
    orders: orders.rows.map((o) => ({ ...o, ref: o.ref })),
    clicks,
    stats,
  }
}

/**
 * Saves imported network numbers: the latest import of a network replaces that network's numbers
 * for the same ads. Only refs of the plan's own versions (`allowed`) are kept.
 */
export async function saveImportedStats(
  userId: string,
  source: StatSource,
  rows: Array<{ ref: string; impressions: number; clicks: number; spendCents: number; currency: string }>,
  allowed: Set<string>,
): Promise<{ ok: true; saved: number } | { ok: false; setup: boolean; error: string }> {
  const now = new Date().toISOString()
  const keep = rows.filter((r) => allowed.has(r.ref)).map((r) => ({
    user_id: userId,
    ref: r.ref,
    source,
    impressions: r.impressions,
    clicks: r.clicks,
    spend_cents: r.spendCents,
    currency: r.currency,
    imported_at: now,
  }))
  if (!keep.length) return { ok: true, saved: 0 }
  const { error } = await supabaseAdmin.from('qads_ad_stats').upsert(keep, { onConflict: 'user_id,ref,source' })
  if (error) return { ok: false, setup: missingResultsTable(error), error: error.message }
  return { ok: true, saved: keep.length }
}
