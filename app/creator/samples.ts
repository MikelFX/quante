// Content Creator — what the previews show a design on: our own pictures (a frame of our own Ads
// video, our own product renders) and sample words. Nothing here is a customer's or a result.
import { colorOf, lum, type DesignKit } from '@/lib/creator/kit'
import { CREATOR_FORMATS, type FormatId } from '@/lib/creator/model'
import { groundOf, type Backdrop, type PreviewAssets, type SampleText } from './KitPreview'
import type { DesignCopy } from './copy-design'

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
export const SAMPLE_SECONDS = 9

/** The same words for every design, so designs can be compared. */
export const sampleTexts = (d: DesignCopy, headline?: string): SampleText[] => [
  { role: 'headline', text: headline || d.sample.headline, start: 0.3, end: 3.6 },
  { role: 'sub', text: d.sample.sub, start: 0.8, end: 3.6 },
  { role: 'headline', text: d.sample.second, start: 3.7, end: 6.6 },
  { role: 'badge', text: d.sample.badge, start: 1.2, end: 6.4 },
  { role: 'cta', text: d.sample.cta, start: 4, end: SAMPLE_SECONDS },
]

/** In the editor every kind of words is there at once, so nothing is missing while the time stands. */
export const EDIT_AT = 3
export const editorTexts = (d: DesignCopy): SampleText[] => [
  { role: 'headline', text: d.sample.headline, start: 0.3, end: 6.6 },
  { role: 'sub', text: d.sample.sub, start: 0.7, end: 6.6 },
  { role: 'badge', text: d.sample.badge, start: 1.1, end: 6.6 },
  { role: 'cta', text: d.sample.cta, start: 1.6, end: SAMPLE_SECONDS },
]
