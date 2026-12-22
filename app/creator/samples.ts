// Content Creator — what the previews show a design on: our own pictures (a frame of our own Ads
// video, our own product renders) and sample words. Nothing here is a customer's or a result.
import { inkOn, type DesignKit } from '@/lib/creator/kit'
import { CREATOR_FORMATS, type FormatId } from '@/lib/creator/model'
import type { Backdrop, SampleText } from './KitPreview'
import type { DesignCopy } from './copy-design'

export const BACKDROPS: { src: string }[] = [{ src: '/quante/hlina-mlha.webp' }, { src: '/qads/home/hero-character.webp' }, { src: '/creator/shot-0.webp' }]
const DARK = ['/quante/hlina-mlha.webp']
const LIGHT = [0, 1, 2].map((n) => `/creator/shot-${n}.webp`)
/** The shot a design's card shows: always the same one, and words set straight on the picture get one
 *  they can be read on. */
export function backdropFor(id: string, kit: DesignKit): Backdrop {
  const bare = ['plain', 'shadow', 'outline'].includes(kit.text.look)
  const list = !bare ? [...DARK, ...LIGHT] : inkOn(kit.text.color) === inkOn('#000000') ? LIGHT : DARK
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
