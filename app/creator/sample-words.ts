// Content Creator — the sample words the previews, the editor and a downloaded design are set with.
import type { DesignCopy } from './copy-design'
import type { SampleText } from './KitPreview'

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
