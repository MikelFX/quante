// Content Creator — what the previews show a design on: our own pictures (a frame of our own Ads
// video, our own product renders). Nothing here is a customer's or a result.
import { colorOf, lum, type DesignKit } from '@/lib/creator/kit'
import { CREATOR_FORMATS, type FormatId } from '@/lib/creator/model'
import { groundOf, type Backdrop, type PreviewAssets } from './KitPreview'

export const BACKDROPS: { src: string }[] = [{ src: '/samples/hlina-mlha.webp' }, { src: '/qads/home/hero-character.webp' }, { src: '/creator/shot-0.webp' }]
const DARK = ['/samples/hlina-mlha.webp']
const LIGHT = [0, 1, 2].map((n) => `/creator/shot-${n}.webp`)
/** What a design's card shows under it: its own backdrop, or always the same one of our shots, on which
 *  words set straight on the picture can be read. */
export function backdropFor(id: string, kit: DesignKit, assets: PreviewAssets = {}): Backdrop {
  const own = kit.back.kind === 'sample' ? null : groundOf(kit, assets)
  if (own) return own
  const title = kit.layers.find((l) => l.kind === 'text' && l.role === 'headline')
  const list = title?.kind !== 'text' || title.plate.kind !== 'none' ? [...DARK, ...LIGHT] : lum(colorOf(kit, title.fill.a)) < 0.35 ? LIGHT : DARK
  return { src: list[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length] }
}

export const canvasOf = (f: FormatId) => CREATOR_FORMATS[f]
