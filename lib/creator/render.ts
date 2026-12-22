// Content Creator — a design as a file of its own (server-only): what one downloads from the editor or
// puts into one's shop. No AI and no credits. The same layers as on the canvas, over the design's own
// background, or see-through. A file with a picture AI has drawn in it is marked like every other one.
import 'server-only'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { markAiOutput } from '@/lib/qads/provenance/mark'
import { KIT_BUCKET, drawnByAi } from './asset-store'
import { composite } from './composite'
import { bounds, crop } from './key'
import { colorOf, kitAssetIds, kitEnd, kitRoles, type DesignKit } from './kit'
import { planTexts, type OverlayText } from './kit-text'
import { download, pixels, run, withTemp, writePng } from './media'
import { CREATOR_FORMATS, type SavedAssets } from './model'
import { STOCK } from './stock'

/** `png` = the elements without the background, `pick` = only the picked ones, cut to their size. */
export const FILE_KINDS = ['jpg', 'png', 'pick', 'mp4'] as const
export type FileKind = (typeof FILE_KINDS)[number]
const MIME: Record<FileKind, string> = { jpg: 'image/jpeg', png: 'image/png', pick: 'image/png', mp4: 'video/mp4' }

export interface RenderInput {
  userId: string; kit: DesignKit; assets: SavedAssets; view: 'reel' | 'post'; kind: FileKind; ids: string[]
  /** The words of the preview, how long it is and the second it stands at (vertical designs). */
  texts: Omit<OverlayText, 'slide'>[]; seconds: number; at: number
}

/** The background of a design as a picture of exactly the format's size. */
async function ground(bin: string, dir: string, kit: DesignKit, assets: SavedAssets, w: number, h: number): Promise<string | null> {
  const b = kit.back
  const out = join(dir, 'ground.png')
  const flat = b.kind === 'color' ? colorOf(kit, b.color) : '#ffffff'
  const plate = ['-f', 'lavfi', '-i', `color=c=${flat.replace('#', '0x')}:s=${w}x${h}:d=1:r=1,format=rgb24`]
  let file: string | null = null
  if (b.kind === 'sample') file = join(process.cwd(), 'public', 'samples', 'hlina-mlha.webp')
  else if (b.kind === 'photo' && b.asset) {
    file = STOCK[b.asset] ? join(process.cwd(), 'public', 'creator', 'stock', `${b.asset}.webp`) : assets[b.asset]?.path ? await download(KIT_BUCKET, assets[b.asset].path, dir, 'ground-in.png') : null
    if (!file) return null
  }
  const over = file ? ['-i', file, '-filter_complex', `[1:v]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},format=rgba[a];[0:v][a]overlay=format=rgb[v]`, '-map', '[v]'] : []
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...plate, ...over, '-frames:v', '1', out], 40_000)
  return r.failed ? null : out
}

export type Rendered = { ok: true; data: Buffer; mime: string } | { ok: false; code: 'empty' | 'other' }

export async function renderDesign(p: RenderInput): Promise<Rendered> {
  const { kit, assets, kind } = p
  const fmt = CREATOR_FORMATS[p.view]
  const video = kind === 'mp4'
  const bare = kind === 'png' || kind === 'pick'
  const seconds = p.view === 'reel' ? p.seconds : 0
  const made = await withTemp(async (dir, bin): Promise<Buffer | 'empty' | null> => {
    const file = bare ? '' : await ground(bin, dir, kit, assets, fmt.width, fmt.height)
    if (file === null) return null
    const done = await composite({
      bin, dir, file, video, kit, assets, fmt, name: 'file', width: fmt.width, seconds, hold: video, bare,
      texts: planTexts(p.texts, { seconds, slides: 1, end: kitEnd(kit), roles: kitRoles(kit) }),
      ...(kind === 'pick' ? { only: p.ids } : {}), ...(!video && seconds ? { at: p.at } : {}),
    })
    if (!done) return null
    if (bare && !done.layers.length) return 'empty'
    if (kind !== 'pick') return readFile(done.file)
    const px = await pixels(bin, dir, done.file, Math.max(fmt.width, fmt.height))
    const b = px && bounds(px, 0.02)
    return px && b ? writePng(bin, dir, crop(px, b), 'pick') : 'empty'
  })
  if (made === 'empty') return { ok: false, code: 'empty' }
  if (!made) return { ok: false, code: 'other' }
  const data = (await drawnByAi(p.userId, kitAssetIds(kit))) ? await markAiOutput(made, MIME[kind], 'composite') : made
  return { ok: true, data, mime: MIME[kind] }
}
