// Content Creator — a design ("Brand kit") as the browser holds it while it is edited and once saved.
import { DEFAULT_KIT } from '@/lib/creator/kit'
import { FORMAT_IDS, type Design } from '@/lib/creator/model'
import type { PreviewAssets } from './KitPreview'
import { designCopy } from './copy-design'

export type Draft = Omit<Design, 'fonts' | 'visibility'> & { id?: string; visibility: string }
export interface SavedDesign extends Design { id: string; preset: boolean; own: boolean; shareToken: string | null; uses: number; version: number; assets: PreviewAssets }

export const emptyDraft = (lang: 'cs' | 'en'): Draft => ({
  name: '', description: '', style: designCopy(lang).defaultStyle, colors: DEFAULT_KIT.colors, tone: 'calm', formats: [...FORMAT_IDS], bans: '', references: [],
  captionStyle: '', language: lang, category: 'other', visibility: 'private', kit: DEFAULT_KIT,
})
export const draftOf = (x: SavedDesign): Draft => ({
  id: x.own && !x.preset ? x.id : undefined, name: x.name, description: x.description, style: x.style, colors: x.colors, tone: x.tone, formats: x.formats, bans: x.bans, references: x.references, captionStyle: x.captionStyle,
  language: x.language, category: x.category, visibility: x.visibility, kit: x.kit,
})
