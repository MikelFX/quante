// Content Creator — reading a user's own logos, fonts and graphics (server-only, no ffmpeg). Kept
// apart from assets.ts, which makes them: a route that only reads must not carry ffmpeg and the files
// traced with it, or its function grows past Vercel's 250 MB (the admin route once did).
import 'server-only'
import { supabaseAdmin } from '@/lib/supabase/admin'
import type { AssetSlot } from './kit'
import type { Look } from './kit-edit'
import type { TypePlan } from './type-build'
import type { SavedAsset, SavedAssets } from './model'

export const KIT_BUCKET = 'creator-kits'
export const MAX_ASSETS = 200

export interface AssetRow {
  id: string; user_id: string; slot: AssetSlot; name: string; status: 'waiting' | 'generating' | 'processing' | 'ready' | 'failed'
  path: string | null; preview_path: string | null; mime: string | null; w: number; h: number; loop_s: number; ink: string | null
  font: SavedAsset['font'] | null; prompt: string | null; key_color: string | null; status_url: string | null
  batch_id: string | null; seq: number; attempt: number; batch_credits: number; settled: boolean; error: string | null; /** An own element's layers, or what an own typeface was drawn from. */ data: { look?: Look; typed?: TypePlan } | null; claimed_at: string | null; created_at: string
}

export const assetTable = () => supabaseAdmin.from('creator_assets')
export const assetFiles = () => supabaseAdmin.storage.from(KIT_BUCKET)

/** A name from the browser. */
export const assetName = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : '')

export const savedAsset = (r: AssetRow): SavedAsset => ({
  id: r.id, slot: r.slot, name: r.name, w: r.w, h: r.h, path: r.path ?? '', preview: r.preview_path,
  ...(r.loop_s > 0 ? { loop: Number(r.loop_s) } : {}), ...(r.ink ? { ink: r.ink } : {}), ...(r.font ? { font: r.font } : {}),
})

/** The caller's finished assets; `ready: false` = the second migration has not been run. */
export async function listAssets(userId: string): Promise<{ rows: AssetRow[]; ready: boolean }> {
  const { data, error } = await assetTable().select('*').eq('user_id', userId).is('deleted_at', null).order('created_at', { ascending: false }).limit(MAX_ASSETS)
  return { rows: (data ?? []) as AssetRow[], ready: !error }
}

/** How many files the caller keeps; null = the second migration has not been run. */
export async function countAssets(userId: string): Promise<number | null> {
  const { count, error } = await assetTable().select('id', { count: 'exact', head: true }).eq('user_id', userId).is('deleted_at', null).neq('status', 'failed')
  return error ? null : count ?? 0
}

/** An asset as the editor's shelves show it, also while it is being drawn. */
export interface AssetItem extends Omit<SavedAsset, 'path' | 'preview'> { status: AssetRow['status']; batch: string | null; error: string | null; url: string | null; look: Look | null; typed: TypePlan | null }
const itemOf = (r: AssetRow, views: Awaited<ReturnType<typeof assetViews>>): AssetItem => {
  const { path: _p, preview: _v, ...a } = savedAsset(r)
  return { ...a, status: r.status, batch: r.batch_id, error: r.error, url: views[r.id]?.url ?? null, look: r.data?.look ?? null, typed: r.data?.typed ?? null }
}
export const assetItem = async (r: AssetRow) => itemOf(r, await assetViews([savedAsset(r)]))
export async function assetList(userId: string): Promise<{ items: AssetItem[]; ready: boolean }> {
  const { rows, ready } = await listAssets(userId)
  // A failed drawing is worth showing while its order is fresh, not for ever.
  const shown = rows.filter((r) => r.status !== 'failed' || Date.now() - Date.parse(r.created_at) < 3_600_000)
  const views = await assetViews(shown.filter((r) => r.status === 'ready').map(savedAsset))
  return { items: shown.map((r) => itemOf(r, views)), ready }
}

/** Deleted for the owner at once; the files go a week later (sweepDeletedAssets). */
export async function deleteAsset(userId: string, id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return false
  const { data } = await assetTable().update({ deleted_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).is('deleted_at', null).in('status', ['ready', 'failed']).select('id').maybeSingle()
  return !!data
}

/** Keeps picked layers as an element of one's own. */
export async function saveModule(userId: string, name: string, look: Look): Promise<AssetRow | null> {
  const { data } = await assetTable().insert({ user_id: userId, slot: 'module', name: name.slice(0, 80), status: 'ready', data: { look } }).select('*').single()
  return (data as AssetRow) ?? null
}

/** The most files one design can name: every layer up to two, two fonts, a logo in both kinds, a photo. */
const NAMED = 70
/** Exactly the assets a kit names, only the caller's own and finished ones. */
export async function assetsById(userId: string, ids: string[]): Promise<SavedAssets> {
  const clean = [...new Set(ids)].filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, NAMED)
  if (!clean.length) return {}
  const { data } = await assetTable().select('*').eq('user_id', userId).eq('status', 'ready').is('deleted_at', null).in('id', clean)
  return Object.fromEntries(((data ?? []) as AssetRow[]).map((r) => [r.id, savedAsset(r)]))
}

/** Has AI drawn any of these files? What is made of them is then marked as made with AI. */
export async function drawnByAi(userId: string, ids: string[]): Promise<boolean> {
  if (!ids.length) return false
  const { count } = await assetTable().select('id', { count: 'exact', head: true }).eq('user_id', userId).in('id', ids).not('batch_id', 'is', null)
  return (count ?? 0) > 0
}

/** Ids a kit from the browser mentions, wherever they stand. */
export function mentionedAssets(kit: unknown): string[] {
  const out: string[] = []
  const walk = (v: unknown, depth: number) => {
    if (typeof v === 'string') { if (/^[0-9a-f-]{36}$/.test(v)) out.push(v) } else if (v && typeof v === 'object' && depth < 6) Object.values(v).forEach((x) => walk(x, depth + 1))
  }
  walk(kit, 0)
  return out
}

/** What the browser needs to draw them: signed links (1 h), light previews; fonts as the file itself. */
export async function assetViews(assets: SavedAsset[]): Promise<Record<string, Omit<SavedAsset, 'path' | 'preview'> & { url: string }>> {
  const path = (a: SavedAsset) => (a.slot === 'font' ? a.path : a.preview ?? a.path)
  const list = assets.filter((a) => path(a))
  if (!list.length) return {}
  const { data } = await assetFiles().createSignedUrls(list.map(path), 3600)
  const out: Record<string, Omit<SavedAsset, 'path' | 'preview'> & { url: string }> = {}
  list.forEach((a, i) => {
    const url = data?.[i]?.signedUrl
    if (!url) return
    const { path: _p, preview: _v, ...rest } = a
    out[a.id] = { ...rest, url }
  })
  return out
}
