// Content Creator — saved designs in the database (server-only). Owners read and change their own;
// anyone with a share link may use a shared one; presets come from code. A private design is never
// readable by another account (tested through canUseDesign).
import 'server-only'
import { randomBytes } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { assetViews, assetsById, mentionedAssets } from './asset-store'
import { kitAssetIds, kitForOthers, normalizeKit } from './kit'
import { listingForUse } from './library'
import { PRESET_DESIGNS, canUseDesign, isPresetId, kitFontNames, type Design, type DesignSnapshot, type PresetDesign, type SavedAsset, type SavedAssets } from './model'

export interface DesignRow {
  id: string; user_id: string; name: string; description: string; style: string; colors: string[]; fonts: string[]
  tone: string; formats: string[]; bans: string; refs: string[]; caption_style: string; language: string
  category: string; visibility: string; share_token: string | null; uses: number; version: number
  copied_from: string | null; created_at: string; updated_at: string
  /** Missing until supabase/migration-creator-designs.sql has been run. */
  kit?: unknown
}

export type AssetView = Omit<SavedAsset, 'path' | 'preview'> & { url: string }

export interface DesignView extends Design { id: string; preset: boolean; own: boolean; shareToken: string | null; uses: number; version: number; updatedAt: string | null; assets: Record<string, AssetView> }

export const rowToDesign = (r: DesignRow, assets: SavedAssets = {}): Design => ({
  name: r.name, description: r.description, style: r.style, colors: r.colors ?? [], fonts: r.fonts ?? [],
  tone: r.tone as Design['tone'], formats: (r.formats ?? []) as Design['formats'], bans: r.bans, references: r.refs ?? [],
  captionStyle: r.caption_style, language: r.language as Design['language'], category: r.category as Design['category'],
  visibility: r.visibility as Design['visibility'], kit: normalizeKit(r.kit, assets, r.colors ?? []),
})

export const designToRow = (d: Design) => ({
  name: d.name, description: d.description, style: d.style, colors: d.colors, fonts: d.fonts, tone: d.tone, formats: d.formats,
  bans: d.bans, refs: d.references, caption_style: d.captionStyle, language: d.language, category: d.category,
  visibility: d.visibility, kit: d.kit,
})

const presetView = (p: PresetDesign): DesignView => ({ ...p, preset: true, own: false, shareToken: null, uses: 0, version: 1, updatedAt: null, assets: {} })

/** The owner's design with links to the files its kit uses. */
export async function viewOf(r: DesignRow, userId: string, known?: SavedAssets): Promise<DesignView> {
  const assets = known ?? (await assetsById(r.user_id, mentionedAssets(r.kit)))
  const d = rowToDesign(r, assets)
  return {
    ...d, id: r.id, preset: false, own: r.user_id === userId, shareToken: r.user_id === userId ? r.share_token : null,
    uses: r.uses, version: r.version, updatedAt: r.updated_at, assets: await assetViews(kitAssetIds(d.kit).map((id) => assets[id]).filter(Boolean)),
  }
}

export async function listDesigns(userId: string): Promise<{ own: DesignView[]; presets: DesignView[]; ready: boolean }> {
  // '*' on purpose: the kit column comes with the second migration.
  const { data, error } = await supabaseAdmin.from('creator_designs').select('*').eq('user_id', userId).is('deleted_at', null).order('updated_at', { ascending: false }).limit(200)
  const rows = (data ?? []) as DesignRow[]
  const known: SavedAssets = {}
  const ids = [...new Set(rows.flatMap((r) => mentionedAssets(r.kit)))]
  for (let i = 0; i < ids.length; i += 60) Object.assign(known, await assetsById(userId, ids.slice(i, i + 60)))
  return { own: await Promise.all(rows.map((r) => viewOf(r, userId, known))), presets: PRESET_DESIGNS.map(presetView), ready: !error }
}

export async function loadOwnRow(id: string, userId: string): Promise<DesignRow | null> {
  const { data } = await supabaseAdmin.from('creator_designs').select('*').eq('id', id).eq('user_id', userId).is('deleted_at', null).maybeSingle()
  return (data as DesignRow | null) ?? null
}

export async function loadByShareToken(token: string): Promise<DesignRow | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const { data } = await supabaseAdmin.from('creator_designs').select('*').eq('share_token', token).in('visibility', ['link', 'public']).is('deleted_at', null).maybeSingle()
  return (data as DesignRow | null) ?? null
}

/** Freezes a design with the files its kit uses. For somebody else: without the author's logo, own
 *  font and reference files — the look travels, their things do not. */
export function freeze(d: Design, assets: SavedAssets, forOthers: boolean): DesignSnapshot {
  const kit = forOthers ? kitForOthers(d.kit, assets) : d.kit
  const kitAssets = Object.fromEntries(kitAssetIds(kit).filter((id) => assets[id]).map((id) => [id, assets[id]]))
  return { ...d, references: forOthers ? [] : d.references, fonts: kitFontNames(kit, kitAssets), kit, kitAssets }
}

export async function freezeRow(row: DesignRow, forOthers: boolean): Promise<DesignSnapshot> {
  const assets = await assetsById(row.user_id, mentionedAssets(row.kit))
  return freeze(rowToDesign(row, assets), assets, forOthers)
}

export interface JobDesign { id: string | null; snapshot: DesignSnapshot; listing?: { id: string; fee: number } }

/**
 * The design a job may use, as a frozen snapshot: a preset, the caller's own design, a design shared
 * by link (the token must match), or one from the library the caller has (`lib:<listing>`). Anything
 * else → null (the route answers 404).
 */
export async function designForJob(userId: string, ref: { id?: unknown; shareToken?: unknown }): Promise<JobDesign | null> {
  if (isPresetId(ref.id)) {
    const p = PRESET_DESIGNS.find((x) => x.id === ref.id) as PresetDesign
    const { id: _id, ...snapshot } = p
    return { id: null, snapshot: { ...snapshot, references: [] } }
  }
  if (typeof ref.shareToken === 'string' && ref.shareToken) {
    const row = await loadByShareToken(ref.shareToken)
    if (!row || !canUseDesign({ user_id: row.user_id, visibility: row.visibility, preset: false }, userId, true)) return null
    return { id: row.id, snapshot: await freezeRow(row, row.user_id !== userId) }
  }
  if (typeof ref.id === 'string' && /^lib:[0-9a-f-]{36}$/.test(ref.id)) return listingForUse(userId, ref.id.slice(4))
  if (typeof ref.id === 'string' && /^[0-9a-f-]{36}$/.test(ref.id)) {
    const row = await loadOwnRow(ref.id, userId)
    if (!row || !canUseDesign({ user_id: row.user_id, visibility: row.visibility, preset: false }, userId)) return null
    return { id: row.id, snapshot: await freezeRow(row, false) }
  }
  return null
}

export const newShareToken = () => randomBytes(18).toString('base64url')

