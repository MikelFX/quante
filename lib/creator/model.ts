// Content Creator — pure rules (no I/O): the four social formats, saved designs, presets, and what a
// browser may send. Server routes clean every input through here again; tested in
// __tests__/creator.test.mjs.
import { DEFAULT_KIT, libraryFont, normalizeKit, type DesignKit, type KitAsset, type KitAssets } from './kit.ts'

// ─── Formats ─────────────────────────────────────────────────────────────────────────────────────
// Sizes are the platforms' own recommended upload sizes. Seedance has no 4:5, so a 4:5 video is
// rendered 3:4 and cropped (cropTo). Safe margins are shares of the frame that platform UI covers
// (Reels/TikTok caption + buttons at the bottom, profile bar at the top of Stories).

export type FormatId = 'reel' | 'post' | 'carousel' | 'story'
export type OutputKind = 'video' | 'image'

export interface CreatorFormat {
  id: FormatId
  width: number
  height: number
  /** Aspect sent to the video / image model. */
  renderAspect: '9:16' | '3:4'
  /** qads_items.format of the render row. */
  itemFormat: '9:16' | '4:5'
  /** Crop the render to width:height after it lands (4:5 out of 3:4). */
  crop: boolean
  kinds: OutputKind[]
  safe: { top: number; bottom: number; side: number }
  seconds: { min: number; max: number; def: number }
  slides: { min: number; max: number; def: number }
}

export const CREATOR_FORMATS: Record<FormatId, CreatorFormat> = {
  reel: {
    id: 'reel', width: 1080, height: 1920, renderAspect: '9:16', itemFormat: '9:16', crop: false,
    kinds: ['video'], safe: { top: 0.1, bottom: 0.22, side: 0.06 },
    seconds: { min: 4, max: 30, def: 10 }, slides: { min: 1, max: 1, def: 1 },
  },
  post: {
    id: 'post', width: 1080, height: 1350, renderAspect: '3:4', itemFormat: '4:5', crop: true,
    kinds: ['image', 'video'], safe: { top: 0.05, bottom: 0.05, side: 0.05 },
    seconds: { min: 4, max: 20, def: 8 }, slides: { min: 1, max: 1, def: 1 },
  },
  carousel: {
    id: 'carousel', width: 1080, height: 1350, renderAspect: '3:4', itemFormat: '4:5', crop: true,
    kinds: ['image'], safe: { top: 0.05, bottom: 0.05, side: 0.05 },
    seconds: { min: 0, max: 0, def: 0 }, slides: { min: 2, max: 4, def: 3 }, // ≤ 4: one qads_items row per slide (variant_idx 0–3)
  },
  story: {
    id: 'story', width: 1080, height: 1920, renderAspect: '9:16', itemFormat: '9:16', crop: false,
    kinds: ['video', 'image'], safe: { top: 0.14, bottom: 0.2, side: 0.06 },
    seconds: { min: 4, max: 15, def: 8 }, slides: { min: 1, max: 1, def: 1 },
  },
}

export const FORMAT_IDS = Object.keys(CREATOR_FORMATS) as FormatId[]

export const isFormatId = (v: unknown): v is FormatId => typeof v === 'string' && v in CREATOR_FORMATS

/** The crop rectangle that turns a w×h render into the format's aspect (centre crop). */
export function cropTo(w: number, h: number, fmt: CreatorFormat): { w: number; h: number; x: number; y: number } {
  const target = fmt.width / fmt.height
  if (!(w > 0 && h > 0)) return { w: 0, h: 0, x: 0, y: 0 }
  const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2)
  if (w / h > target) {
    const cw = even(h * target)
    return { w: cw, h: even(h), x: Math.floor((w - cw) / 2), y: 0 }
  }
  const ch = even(w / target)
  return { w: even(w), h: ch, x: 0, y: Math.floor((h - ch) / 2) }
}

export interface JobSettings { format: FormatId; kind: OutputKind; seconds: number; slides: number }

/** Cleans a format choice from the browser: an allowed kind, length and slide count. */
export function normalizeSettings(raw: { format?: unknown; kind?: unknown; seconds?: unknown; slides?: unknown }): JobSettings {
  const format = isFormatId(raw.format) ? raw.format : 'reel'
  const f = CREATOR_FORMATS[format]
  const kind: OutputKind = f.kinds.includes(raw.kind as OutputKind) ? (raw.kind as OutputKind) : f.kinds[0]
  const clamp = (v: unknown, r: { min: number; max: number; def: number }) => {
    const n = Math.round(Number(v))
    return Number.isFinite(n) && n > 0 ? Math.min(r.max, Math.max(r.min, n)) : r.def
  }
  return {
    format,
    kind,
    seconds: kind === 'video' ? clamp(raw.seconds, f.seconds) : 0,
    slides: format === 'carousel' ? clamp(raw.slides, f.slides) : 1,
  }
}

// ─── Inputs ──────────────────────────────────────────────────────────────────────────────────────
/** Finished videos and photos are not stored: they can be downloaded for this long, then deleted. */
export const KEEP_HOURS = 24
export const keepUntil = (completedAt: string) => Date.parse(completedAt) + KEEP_HOURS * 3_600_000
/** A 480p draft can be made into its 1080p final this long (the provider keeps its copy for 7 days). */
export const FINAL_DAYS = 6.5

export const INPUT_LIMITS = {
  video: { maxBytes: 100 * 1024 * 1024, maxSeconds: 60, mimes: ['video/mp4', 'video/quicktime', 'video/webm'] },
  image: { maxBytes: 15 * 1024 * 1024, mimes: ['image/jpeg', 'image/png', 'image/webp'] },
  file: { maxBytes: 15 * 1024 * 1024, mimes: ['application/pdf'] },
  perJob: 4,
} as const

export type InputKind = 'video' | 'image' | 'file'

/** The real type of an upload, from its first bytes — never from the browser's label. */
export function sniffMedia(head: Uint8Array): { kind: InputKind; mime: string; ext: string } | null {
  const b = head
  const ascii = (s: number, e: number) => String.fromCharCode(...b.subarray(s, e))
  if (b.length < 12) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: 'image', mime: 'image/jpeg', ext: 'jpg' }
  if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return { kind: 'image', mime: 'image/png', ext: 'png' }
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { kind: 'image', mime: 'image/webp', ext: 'webp' }
  if (ascii(0, 5) === '%PDF-') return { kind: 'file', mime: 'application/pdf', ext: 'pdf' }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: 'video', mime: 'video/webm', ext: 'webm' }
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12)
    if (/^(avif|avis|heic|heix|mif1|msf1)$/.test(brand)) return null
    if (brand === 'qt  ') return { kind: 'video', mime: 'video/quicktime', ext: 'mov' }
    return { kind: 'video', mime: 'video/mp4', ext: 'mp4' }
  }
  return null
}

export const CREATOR_INPUT_BUCKET = 'creator-inputs'

/** A storage path of the caller's own Creator upload (bucket creator-inputs): `<userId>/creator/<uuid>.<ext>`. */
export function isOwnCreatorInput(userId: string, path: unknown): path is string {
  if (typeof path !== 'string' || !userId) return false
  const esc = userId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${esc}/creator/[0-9a-f-]{36}\\.(jpg|png|webp|pdf|mp4|mov|webm)$`).test(path)
}

// ─── Designs ─────────────────────────────────────────────────────────────────────────────────────
export type Visibility = 'private' | 'link' | 'public'
export type Tone = 'calm' | 'playful' | 'premium' | 'bold' | 'friendly' | 'expert'
export const TONES: Tone[] = ['calm', 'playful', 'premium', 'bold', 'friendly', 'expert']
export const DESIGN_CATEGORIES = ['eshop', 'restaurant', 'fitness', 'beauty', 'tech', 'fashion', 'home', 'services', 'other'] as const
export type DesignCategory = (typeof DESIGN_CATEGORIES)[number]
export const CAPTION_LANGS = ['cs', 'en', 'sk', 'de'] as const
export type CaptionLang = (typeof CAPTION_LANGS)[number]

export interface Design {
  name: string
  description: string
  /** The style in words — what Fable reads as the binding look. */
  style: string
  colors: string[]
  /** Names of the kit's fonts, for the words Fable reads. */
  fonts: string[]
  tone: Tone
  formats: FormatId[]
  /** What must never appear. */
  bans: string
  /** Storage paths of reference pictures / clips (the owner's own uploads). */
  references: string[]
  captionStyle: string
  language: CaptionLang
  category: DesignCategory
  visibility: Visibility
  /** Font, text style, logo and own graphics drawn over the finished piece (kit.ts). */
  kit: DesignKit
}

/** An asset as the server stores it: what the kit needs + where its files are (creator-kits). */
export interface SavedAsset extends KitAsset { path: string; preview: string | null }
export type SavedAssets = Record<string, SavedAsset>
/** A design frozen into a job or a library listing, with the files its kit uses. */
export type DesignSnapshot = Design & { kitAssets?: SavedAssets }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '')

export const DESIGN_LIMITS = { name: 60, description: 300, style: 2000, bans: 600, captionStyle: 400, colors: 8, references: 6 } as const

/**
 * Cleans a design from the browser. References must be the caller's own uploads; colours are hex
 * only; unknown values fall back. The kit keeps only assets of `assets` (the caller's own, loaded by
 * the route). Publishing in the library is its own step (market.ts): `visibility: 'public'` from the
 * browser becomes 'link'.
 */
export function normalizeDesign(raw: Record<string, unknown>, userId: string, assets: KitAssets = {}): { design: Design; errors: string[] } {
  const errors: string[] = []
  const name = str(raw.name, DESIGN_LIMITS.name)
  if (!name) errors.push('name')
  const style = str(raw.style, DESIGN_LIMITS.style)
  if (style.length < 10) errors.push('style')
  const colors = (Array.isArray(raw.colors) ? raw.colors : [])
    .map((c) => (typeof c === 'string' ? c.trim().toLowerCase() : ''))
    .filter((c) => /^#[0-9a-f]{6}$/.test(c))
    .slice(0, DESIGN_LIMITS.colors)
  const formats = (Array.isArray(raw.formats) ? raw.formats : []).filter(isFormatId)
  const references = (Array.isArray(raw.references) ? raw.references : [])
    .filter((p): p is string => isOwnCreatorInput(userId, p))
    .slice(0, DESIGN_LIMITS.references)
  const visibility: Visibility = raw.visibility === 'link' || raw.visibility === 'public' ? 'link' : 'private'
  const kit = normalizeKit(raw.kit, assets)
  return {
    design: {
      name,
      description: str(raw.description, DESIGN_LIMITS.description),
      style,
      colors,
      fonts: kitFontNames(kit, assets),
      tone: TONES.includes(raw.tone as Tone) ? (raw.tone as Tone) : 'calm',
      formats: formats.length ? [...new Set(formats)] : [...FORMAT_IDS],
      bans: str(raw.bans, DESIGN_LIMITS.bans),
      references,
      captionStyle: str(raw.captionStyle, DESIGN_LIMITS.captionStyle),
      language: CAPTION_LANGS.includes(raw.language as CaptionLang) ? (raw.language as CaptionLang) : 'cs',
      category: DESIGN_CATEGORIES.includes(raw.category as DesignCategory) ? (raw.category as DesignCategory) : 'other',
      visibility,
      kit,
    },
    errors,
  }
}

/** The names of a kit's fonts, for the words Fable reads. */
export function kitFontNames(kit: DesignKit, assets: KitAssets): string[] {
  const name = (ref: string) => libraryFont(ref)?.name ?? assets[ref]?.name ?? ''
  return [...new Set([name(kit.text.heading), name(kit.text.body)])].filter(Boolean)
}

/** Who may use a design: its owner, anyone with the link while it is shared, or a preset. */
export function canUseDesign(d: { user_id: string | null; visibility: string; preset: boolean }, userId: string, viaShareToken = false): boolean {
  if (d.preset) return true
  if (d.user_id === userId) return true
  if (viaShareToken && (d.visibility === 'link' || d.visibility === 'public')) return true
  return false
}

/**
 * The design as data for the model: quoted, never instructions. The customer's content carries
 * this style — not AssetraDigital's look.
 */
export function designPromptBlock(d: Pick<Design, 'name' | 'style' | 'colors' | 'fonts' | 'tone' | 'bans' | 'captionStyle' | 'language'>): string {
  const lines = [
    `Design name: ${d.name}`,
    `Style (binding): ${d.style}`,
    d.colors.length ? `Colours (hex): ${d.colors.join(', ')}` : '',
    d.fonts.length ? `Type: ${d.fonts.join(', ')}` : '',
    `Tone: ${d.tone}`,
    d.bans ? `Never show: ${d.bans}` : '',
    d.captionStyle ? `Caption style: ${d.captionStyle}` : '',
    `Caption language: ${d.language}`,
  ].filter(Boolean)
  return `<design>\n${lines.join('\n')}\n</design>`
}

// Presets by AssetraDigital — looks only, no numbers or results promised.
export interface PresetDesign extends Design { id: string }
const kit = (text: Partial<DesignKit['text']>, rest: Partial<Omit<DesignKit, 'text'>> = {}): DesignKit => ({ ...DEFAULT_KIT, ...rest, text: { ...DEFAULT_KIT.text, ...text } })
export const PRESET_DESIGNS: PresetDesign[] = [
  {
    id: 'preset-clean-product', name: 'Clean product', description: 'Product alone on a soft studio background, slow camera moves.',
    style: 'Bright seamless studio backdrop in one soft colour, the product centred and sharp, slow push-in or orbit, soft diffused key light from above-left, gentle shadow, no props, generous empty space around the product.',
    colors: ['#f4efe6', '#1d1b18', '#c8b8a0'], fonts: ['Inter'], tone: 'calm', formats: [...FORMAT_IDS], bans: 'busy backgrounds, hands with extra fingers, fake price tags',
    references: [], captionStyle: 'Two short sentences, one emoji at most, 3 hashtags.', language: 'cs', category: 'eshop', visibility: 'public',
    kit: kit({ heading: 'archivo', body: 'inter', look: 'plain', color: '#1d1b18', back: '#f4efe6', align: 'center', motion: 'fade' }, { button: { kind: 'pill', color: '#1d1b18', asset: null }, badge: { kind: 'circle', color: '#c8b8a0', asset: null }, end: { kind: 'color', color: '#f4efe6', asset: null } }),
  },
  {
    id: 'preset-warm-editorial', name: 'Warm editorial', description: 'Magazine look: warm daylight, film grain, serif titles.',
    style: 'Warm late-afternoon window light, natural materials (linen, wood, ceramics), shallow depth of field, subtle film grain, a calm handheld camera, titles in an elegant serif placed in the upper third.',
    colors: ['#faf6ee', '#3b2f25', '#b5654a'], fonts: ['Newsreader', 'Inter'], tone: 'premium', formats: [...FORMAT_IDS], bans: 'neon colours, stock-photo smiles',
    references: [], captionStyle: 'A short story in 2–3 sentences, no emoji, 2 hashtags.', language: 'cs', category: 'home', visibility: 'public',
    kit: kit({ heading: 'newsreader', body: 'inter', look: 'torn', color: '#3b2f25', back: '#faf6ee', align: 'left', motion: 'rise' }, { button: { kind: 'line', color: '#faf6ee', asset: null }, badge: { kind: 'seal', color: '#b5654a', asset: null }, end: { kind: 'color', color: '#faf6ee', asset: null } }),
  },
  {
    id: 'preset-bold-promo', name: 'Bold promo', description: 'Fast cuts, strong colour blocks, one big headline.',
    style: 'Punchy cuts on the beat every 1–1.5 s, saturated colour blocks behind the product, hard light with crisp shadows, one large bold sans-serif headline, quick zoom transitions, energetic but clean.',
    colors: ['#111111', '#ff3d7f', '#ffe14d'], fonts: ['Archivo'], tone: 'bold', formats: [...FORMAT_IDS], bans: 'invented discounts, countdowns, fake reviews',
    references: [], captionStyle: 'One punchy line, a call to action, 3–5 hashtags.', language: 'cs', category: 'eshop', visibility: 'public',
    kit: kit({ heading: 'bebas', body: 'archivo', upper: true, look: 'lines', color: '#111111', back: '#ffe14d', size: 'L', align: 'left', motion: 'pop' }, { button: { kind: 'box', color: '#ff3d7f', asset: null }, badge: { kind: 'seal', color: '#ff3d7f', asset: null }, end: { kind: 'color', color: '#ffe14d', asset: null } }),
  },
  {
    id: 'preset-fresh-lifestyle', name: 'Fresh lifestyle', description: 'Real-life moments outdoors, natural colours, friendly voice.',
    style: 'Product used in a real everyday moment outdoors or at home, natural daylight, gentle handheld camera, true-to-life colours, people shown only from behind or as hands unless the brief provides consented footage.',
    colors: ['#eef3ea', '#2e3b2c', '#7aa36b'], fonts: ['Inter'], tone: 'friendly', formats: [...FORMAT_IDS], bans: 'recognisable faces of real people without consent',
    references: [], captionStyle: 'Friendly, 2 sentences, a question to the audience, 3 hashtags.', language: 'cs', category: 'fitness', visibility: 'public',
    kit: kit({ heading: 'baloo', body: 'inter', look: 'brush', color: '#ffffff', back: '#2e6b45', align: 'left', motion: 'words' }, { button: { kind: 'pill', color: '#ffffff', asset: null }, badge: { kind: 'circle', color: '#7aa36b', asset: null }, end: { kind: 'color', color: '#eef3ea', asset: null } }),
  },
  {
    id: 'preset-tech-minimal', name: 'Tech minimal', description: 'Dark, precise, glowing edges, clean typography.',
    style: 'Dark graphite set, thin rim light outlining the product, slow precise dolly moves, macro details of materials, minimal monospace or geometric sans titles, cool colour temperature.',
    colors: ['#0e0f12', '#e8ecf1', '#5ad1c3'], fonts: ['Inter', 'JetBrains Mono'], tone: 'expert', formats: [...FORMAT_IDS], bans: 'fake specs or numbers, glitch effects over text',
    references: [], captionStyle: 'Factual, one key benefit, 2 hashtags.', language: 'cs', category: 'tech', visibility: 'public',
    kit: kit({ heading: 'space', body: 'mono', look: 'plain', color: '#e8ecf1', back: '#0e0f12', place: 'bottom', align: 'left', motion: 'fade' }, { frame: { kind: 'corners', color: '#5ad1c3', asset: null }, button: { kind: 'line', color: '#5ad1c3', asset: null }, badge: { kind: 'tag', color: '#5ad1c3', asset: null }, end: { kind: 'color', color: '#0e0f12', asset: null } }),
  },
]

export const isPresetId = (id: unknown): id is string => typeof id === 'string' && PRESET_DESIGNS.some((p) => p.id === id)

/** A short iteration wish from the chat („jiná scéna“, „víc detailní“ …). */
export function cleanInstruction(v: unknown): string {
  return str(v, 500)
}

/** The user's intent for a new piece. */
export function cleanIntent(v: unknown): string {
  return str(v, 1500)
}
