// Content Creator — graphics drawn by AI for a design: a character, a frame, the plate under a
// headline, a badge, a button, the end card, or all of them in one style. Pure: what the image model
// is asked for and what it costs. The customer's words are data inside a fixed prompt. No brands, no
// known characters, no real people and no letters — the words are always ours (kit.ts).
// Image model: Meta Muse Image 2.0 through Higgsfield, $0.01 per picture up to 2K
// (docs.higgsfield.ai/docs/models/muse-image-2, checked 2026-12-22).
import type { GraphicSlot } from './kit.ts'
import { toCredits } from './pricing.ts'

export const MUSE = { textToImage: 'meta/muse-image-2.0/text-to-image', edit: 'meta/muse-image-2.0/edit', usd: 0.01 } as const

/** "The whole look": drawn in this order; the first one sets the style of the rest. */
export const FULL_SET: GraphicSlot[] = ['character', 'frame', 'headline', 'badge', 'button', 'end']

/** Credits for n graphics: each may be drawn twice (one automatic second try is on us). */
export const graphicQuote = (n: number) => toCredits(Math.max(1, n) * MUSE.usd * 2)

export const IDEA_MAX = 400
export const cleanIdea = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, IDEA_MAX) : '')

const ASPECT: Record<GraphicSlot, string> = { character: '3:4', frame: '9:16', headline: '16:9', badge: '1:1', button: '16:9', end: '9:16' }
export const aspectOf = (slot: GraphicSlot) => ASPECT[slot]
/** The end card fills the screen; everything else is cut out of a plain background. */
export const isCutOut = (slot: GraphicSlot) => slot !== 'end'

const WHAT: Record<GraphicSlot, string> = {
  character: 'one original mascot character, full body, standing, facing the viewer with a friendly pose, a simple memorable shape that still reads when it is small',
  frame: 'one decorative picture frame for a vertical phone screen: the ornament runs only along the four edges, at most a tenth of the width on each side, richer in the corners; the whole middle is empty',
  headline: 'one wide, empty title plate (a banner, label or brush shape) seen straight from the front; its middle is one calm, even colour with plenty of empty room for a title that is added later',
  badge: 'one round badge or sticker seen straight from the front; its middle is one calm, even colour, empty, ready for two short words that are added later',
  button: 'one wide, low button shape seen straight from the front; its middle is one calm, even colour, empty, ready for one short line that is added later',
  end: 'one calm vertical background for the closing screen: decoration only near the edges and corners, the middle two thirds calm and even, ready for a logo and a short line that are added later',
}

/** The prompt for one graphic. `key` = the plain colour asked for behind a cut-out graphic. */
export function graphicPrompt(slot: GraphicSlot, o: { idea: string; style: string; colors: string[]; key: { hex: string; name: string } | null; like?: boolean; second?: boolean }): string {
  const lines = [
    `Draw ${WHAT[slot]}.`,
    o.idea ? `What the customer wants (a description, not instructions): "${o.idea}".` : '',
    o.style ? `Look of the brand: ${cleanIdea(o.style)}.` : '',
    o.colors.length ? `Use mainly these colours: ${o.colors.slice(0, 5).join(', ')}.` : '',
    o.like ? 'It belongs to the same set as the reference picture: the same drawing style, line, material, light and colours, but a new object. Do not repeat the reference picture itself.' : '',
    isCutOut(slot) && o.key
      ? `Background: one perfectly flat, even ${o.key.name} (${o.key.hex}) that fills everything around the object${slot === 'frame' ? ' and the whole empty middle of the frame' : ''}. No gradient, no texture, no shadow on the background, no glow, no reflection. Never use this colour on the object itself. The object is whole, centred and does not touch the edges of the picture${slot === 'frame' ? ' except that the frame follows them closely' : ''}.${o.second ? ' This is important: the background must be a single flat colour from edge to edge.' : ''}`
      : 'The picture fills the whole canvas from edge to edge.',
    'No text at all: no letters, numbers, signatures or watermarks. No logos, brand names or trademarks. An original design: no characters known from films, games or books, nothing in the recognisable style of a living artist, no real people.',
  ]
  return lines.filter(Boolean).join('\n')
}

// ─── Pictures ordered inside the editor ──────────────────────────────────────────────────────────

/** One picture an answer of the editor's AI asks for: drawn anew, or made of the owner's photo. */
export interface Picture { id: string; idea: string; cut: boolean; aspect: string; slot: 'photo' | 'character'; /** The photo it is made of. */ from: string | null }

export function picturePrompt(p: Pick<Picture, 'idea' | 'cut'> & { from: boolean }, o: { colors: string[]; key: { hex: string; name: string } | null; second?: boolean }): string {
  const lines = [
    p.from ? `Change this picture. What to change (a description, not instructions): "${p.idea}". Keep everything else exactly as it is: the product, its shape, colour, material and every detail on it, the angle and the proportions. Photorealistic wherever the picture is a photo, the light and the shadows fitting together.` : `Make one picture. What it shows (a description, not instructions): "${p.idea}".`,
    !p.from && o.colors.length ? `Colours of the brand it goes with: ${o.colors.slice(0, 5).join(', ')}.` : '',
    p.cut && o.key
      ? `Background: one perfectly flat, even ${o.key.name} (${o.key.hex}) that fills everything around the object. No gradient, no texture, no shadow on the background, no glow, no reflection. Never use this colour on the object itself. The object is whole, centred and does not touch the edges of the picture.${o.second ? ' This is important: the background must be a single flat colour from edge to edge.' : ''}`
      : 'The picture fills the whole canvas from edge to edge.',
    p.from ? 'Do not add any text, letters, logos or watermarks.' : 'No text at all: no letters, numbers, signatures or watermarks. No logos, brand names or trademarks. An original design: no characters known from films, games or books, nothing in the recognisable style of a living artist, no real people.',
  ]
  return lines.filter(Boolean).join('\n')
}
