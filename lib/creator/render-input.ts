// Content Creator — a design sent by the editor to be drawn (server-only): cleaned like a saved one, so
// it can only name the caller's own files.
import 'server-only'
import { EDIT_AT, SAMPLE_SECONDS, editorTexts } from '@/app/creator/sample-words'
import { designCopy } from '@/app/creator/copy-design'
import { assetsById, mentionedAssets } from './asset-store'
import { normalizeKit } from './kit'
import { FILE_KINDS, type FileKind, type RenderInput } from './render'

export const KIT_BYTES = 300_000

/** `bare` = a design with nothing in it yet is fine too. */
export async function renderInput(userId: string, b: Record<string, unknown>, bare = false): Promise<RenderInput | null> {
  const kind = FILE_KINDS.find((k) => k === b.kind) as FileKind | undefined
  const view = b.view === 'reel' || b.view === 'post' ? b.view : null
  if (!kind || !view || !b.kit || (kind === 'mp4' && view !== 'reel')) return null
  const assets = await assetsById(userId, mentionedAssets(b.kit))
  const kit = normalizeKit(b.kit, assets)
  const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x): x is string => typeof x === 'string').slice(0, 40)
  if ((!kit.layers.length && !bare) || (kind === 'pick' && !kit.layers.some((l) => ids.includes(l.id)))) return null
  return {
    userId, kit, assets, view, kind, ids, texts: editorTexts(designCopy(b.lang === 'cs' ? 'cs' : 'en')), seconds: SAMPLE_SECONDS,
    at: typeof b.at === 'number' && b.at >= 0 && b.at <= SAMPLE_SECONDS ? b.at : EDIT_AT,
  }
}
