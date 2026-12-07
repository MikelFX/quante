// Qads ad sales and link destinations (server, 2026-12-07, CLAUDE.md §13zd).
//
// Orders are read only from the user's own stores: project ids come from the user's projects, then
// store_orders whose attribution carries a Qads utm_id (lib/qads/ad-link.ts). Without
// supabase/migration-order-attribution.sql there is no attribution column: ready = false, and the
// UI says order counting is not set up yet.

import { supabaseAdmin } from '@/lib/supabase/admin'
import { HOSTING_ROOT_DOMAIN } from '@/lib/hosting/vercel'
import type { AdOrderRow } from './ad-link.ts'

const PROJECT_CAP = 200
const ORDER_CAP = 3000

interface PgError { code?: string; message?: string }

function missingAttribution(e: PgError | null | undefined): boolean {
  return !!e && (e.code === '42703' || e.code === 'PGRST204' || /attribution/.test(e.message ?? ''))
}

export async function userProjectIds(userId: string): Promise<string[]> {
  const { data, error } = await supabaseAdmin
    .from('projects').select('id').eq('user_id', userId)
    .order('updated_at', { ascending: false }).limit(PROJECT_CAP)
  if (error) throw new Error(error.message)
  return ((data ?? []) as Array<{ id: string }>).map((p) => p.id)
}

export interface AdOrders { ready: boolean; rows: AdOrderRow[]; capped: boolean }

/**
 * The ad-link orders of the given (already owner-checked) stores, newest first. With `refPrefix`
 * (a generation's 8 hex) only that generation's links.
 */
export async function loadAdOrders(projectIds: string[], refPrefix?: string): Promise<AdOrders> {
  if (projectIds.length === 0) return { ready: true, rows: [], capped: false }
  if (refPrefix !== undefined && !/^[0-9a-f]{8}$/.test(refPrefix)) return { ready: true, rows: [], capped: false }
  const base = supabaseAdmin
    .from('store_orders')
    .select('project_id, status, payment_status, payment_method, total_cents, currency, ref:attribution->>utm_id')
    .in('project_id', projectIds)
  const filtered = refPrefix ? base.like('attribution->>utm_id', `${refPrefix}%`) : base.not('attribution->>utm_id', 'is', null)
  const { data, error } = await filtered.order('created_at', { ascending: false }).limit(ORDER_CAP)
  if (error) {
    if (missingAttribution(error)) return { ready: false, rows: [], capped: false }
    throw new Error(error.message)
  }
  const rows = (data ?? []) as AdOrderRow[]
  return { ready: true, rows, capped: rows.length >= ORDER_CAP }
}

export interface AdLinkStore {
  id: string
  name: string
  /** https://… of the live store. */
  origin: string
}

interface ProjectRow {
  id: string
  name: string | null
  store_slug?: string | null
  custom_domain?: string | null
  custom_domain_verified?: boolean | null
  hosting_trial_ends_at?: string | null
  hosting_suspended_at?: string | null
}

const hostOk = (h: string | null | undefined): h is string => typeof h === 'string' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(h.trim())

/**
 * The user's stores that went live and are not suspended, with their public address: a connected
 * domain, else a verified custom domain, else the store's own subdomain. Newest first.
 */
export async function liveStores(userId: string): Promise<AdLinkStore[]> {
  const [projects, domains] = await Promise.all([
    supabaseAdmin.from('projects')
      .select('id, name, store_slug, custom_domain, custom_domain_verified, hosting_trial_ends_at, hosting_suspended_at')
      .eq('user_id', userId).neq('status', 'archived').not('hosting_trial_ends_at', 'is', null)
      .order('updated_at', { ascending: false }).limit(50),
    supabaseAdmin.from('user_domains').select('project_id, domain').eq('user_id', userId).eq('status', 'active').limit(100),
  ])
  if (projects.error) {
    console.warn('[qads/ad-link] stores not read:', projects.error.message)
    return []
  }
  const domainBy = new Map<string, string>()
  for (const d of (domains.data ?? []) as Array<{ project_id: string | null; domain: string | null }>) {
    if (d.project_id && hostOk(d.domain) && !domainBy.has(d.project_id)) domainBy.set(d.project_id, d.domain.trim().toLowerCase())
  }
  const out: AdLinkStore[] = []
  for (const p of (projects.data ?? []) as ProjectRow[]) {
    if (p.hosting_suspended_at) continue
    const host = domainBy.get(p.id)
      ?? (p.custom_domain_verified && hostOk(p.custom_domain) ? p.custom_domain.trim().toLowerCase() : null)
      ?? (p.store_slug && /^[a-z0-9-]+$/.test(p.store_slug) ? `${p.store_slug}.${HOSTING_ROOT_DOMAIN}`.toLowerCase() : null)
    if (host) out.push({ id: p.id, name: (p.name || 'Store').slice(0, 80), origin: `https://${host}` })
  }
  return out
}
