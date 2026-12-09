// The models Qads really renders with, as the /qads hero names them (subtitle + the strip under
// the composer). Every entry points at the slug the code sends, so a model that leaves pricing.ts
// leaves the page too (__tests__/qads-home.test.mjs). The voice provider is never named here
// (white-label, CLAUDE.md §13u).

import { HIGGSFIELD_MODELS, TIKTOKER_MODELS } from './pricing'

export interface QadsModel {
  /** The slug the code sends, or 'claude' for the writing model. */
  slug: string
  name: string
  /** What Qads uses it for, in a few words. */
  does: string
  kind: 'video' | 'image' | 'edit' | 'character' | 'text'
}

export const QADS_MODEL_LINE: QadsModel[] = [
  { slug: HIGGSFIELD_MODELS.video.slug, name: 'Seedance 2.5', does: '1080p ad videos up to 30 s', kind: 'video' },
  { slug: HIGGSFIELD_MODELS.videoPreview.slug, name: 'Wan 3.0', does: 'cheap 720p previews', kind: 'video' },
  { slug: HIGGSFIELD_MODELS.image.slug, name: 'Higgsfield Marketing Studio', does: 'ad photos', kind: 'image' },
  { slug: HIGGSFIELD_MODELS.videoEdit.slug, name: 'Seedance 2.5 Video Edit', does: 'AI changes inside a video', kind: 'edit' },
  { slug: HIGGSFIELD_MODELS.imageEdit.slug, name: 'Qwen Image 3 Edit', does: 'AI changes to a photo', kind: 'edit' },
  { slug: TIKTOKER_MODELS.character.slug, name: 'Higgsfield AI Influencer', does: 'your own characters', kind: 'character' },
  { slug: 'claude', name: 'Claude', does: 'scripts, prompts and ad copy', kind: 'text' },
]

/** The hero's subtitle names the first four. */
export const QADS_MODEL_HEADLINE = ['Seedance 2.5', 'Wan 3.0', 'Higgsfield', 'Qwen Image 3', 'Claude'] as const
