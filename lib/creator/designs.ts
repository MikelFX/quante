// Content Creator — saved designs in the database (server-only). Owners read and change their own;
// anyone with a share link may use a shared one; presets come from code. A private design is never
// readable by another account (tested through canUseDesign).
import 'server-only'
import { randomBytes } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { PRESET_DESIGNS, canUseDesign, isPresetId, type Design, type PresetDesign } from './model'

export interface DesignRow {
  id: string; user_id: string; name: string; description: string; style: string; colors: string[]; fonts: string[]
  tone: string; formats: string[]; bans: string; refs: string[]; caption_style: string; language: string
  category: string; visibility: string; share_token: string | null; uses: number; version: number
  copied_from: string | null; created_at: string; updated_at: string
}

export interface DesignView extends Design { id: string; preset: boolean; own: boolean; shareToken: string | null; uses: number; version: number; updatedAt: string | null }

export const rowToDesign = (r: DesignRow): Design => ({
  name: r.name, description: r.description, style: r.style, colors: r.colors ?? [], fonts: r.fonts ?? [],
  tone: r.tone as Design['tone'], formats: (r.formats ?? []) as Design['formats'], bans: r.bans, references: r.refs ?? [],
  captionStyle: r.caption_style, language: r.language as Design['language'], category: r.category as Design['category'],
  visibility: r.visibility as Design['visibility'],
})

export const designToRow = (d: Design) => ({
  name: d.name, description: d.description, style: d.style, colors: d.colors, fonts: d.fonts, tone: d.tone, formats: d.formats,
  bans: d.bans, refs: d.references, caption_style: d.captionStyle, language: d.language, category: d.category,
  visibility: d.visibility,
})

const presetView = (p: PresetDesign): DesignView => ({ ...p, preset: true, own: false, shareToken: null, uses: 0, version: 1, updatedAt: null })
const rowView = (r: DesignRow, userId: string): DesignView => ({
  ...rowToDesign(r), id: r.id, preset: false, own: r.user_id === userId,
  shareToken: r.user_id === userId ? r.share_token : null, uses: r.uses, version: r.version, updatedAt: r.updated_at,
})

const COLS = 'id, user_id, name, description, style, colors, fonts, tone, formats, bans, refs, caption_style, language, category, visibility, share_token, uses, version, copied_from, created_at, updated_at'

export async function listDesigns(userId: string): Promise<{ own: DesignView[]; presets: DesignView[]; ready: boolean }> {
  const { data, error } = await supabaseAdmin.from('creator_designs').select(COLS).eq('user_id', userId).is('deleted_at', null).order('updated_at', { ascending: false }).limit(200)
  return { own: ((data ?? []) as DesignRow[]).map((r) => rowView(r, userId)), presets: PRESET_DESIGNS.map(presetView), ready: !error }
}

export async function loadOwnRow(id: string, userId: string): Promise<DesignRow | null> {
  const { data } = await supabaseAdmin.from('creator_designs').select(COLS).eq('id', id).eq('user_id', userId).is('deleted_at', null).maybeSingle()
  return (data as DesignRow | null) ?? null
}

export async function loadByShareToken(token: string): Promise<DesignRow | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const { data } = await supabaseAdmin.from('creator_designs').select(COLS).eq('share_token', token).in('visibility', ['link', 'public']).is('deleted_at', null).maybeSingle()
  return (data as DesignRow | null) ?? null
}

/**
 * The design a job may use, as a frozen snapshot: a preset, the caller's own design, or a design
 * shared by link (the token must match). Anything else → null (the route answers 404).
 */
export async function designForJob(userId: string, ref: { id?: unknown; shareToken?: unknown }): Promise<{ id: string | null; snapshot: Design } | null> {
  if (isPresetId(ref.id)) {
    const p = PRESET_DESIGNS.find((x) => x.id === ref.id) as PresetDesign
    const { id: _id, ...snapshot } = p
    return { id: null, snapshot: { ...snapshot, references: [] } }
  }
  if (typeof ref.shareToken === 'string' && ref.shareToken) {
    const row = await loadByShareToken(ref.shareToken)
    if (!row || !canUseDesign({ user_id: row.user_id, visibility: row.visibility, preset: false }, userId, true)) return null
    // Somebody else's references are their files: the shared style travels, the files do not.
    return { id: row.id, snapshot: { ...rowToDesign(row), references: row.user_id === userId ? row.refs : [] } }
  }
  if (typeof ref.id === 'string' && /^[0-9a-f-]{36}$/.test(ref.id)) {
    const row = await loadOwnRow(ref.id, userId)
    if (!row || !canUseDesign({ user_id: row.user_id, visibility: row.visibility, preset: false }, userId)) return null
    return { id: row.id, snapshot: rowToDesign(row) }
  }
  return null
}

export const newShareToken = () => randomBytes(18).toString('base64url')

export function viewOf(r: DesignRow, userId: string): DesignView {
  return rowView(r, userId)
}
