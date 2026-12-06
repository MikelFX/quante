// Qads captions + call to action (owner 2026-12-06: „Titulky a CTA automaticky“). Pure rules: a
// finished voice-over gets captions that follow the narrator word by word — timings from the voice
// provider's per-character alignment, or an even estimate when it sent none — and a call-to-action
// end card. lib/qads/voice/run.ts burns both into the mixed video in one ffmpeg + libass pass.
//
// No text is trusted: words and the CTA are stripped of ASS override codes and line breaks before
// any of our own tags are added around them.

import { ADVANCE, EM_PER_SIZE, UNITS_PER_EM } from './font-metrics.ts'

export interface TimedWord { text: string; start: number; end: number }
export interface CaptionChunk { words: TimedWord[]; start: number; end: number }

export const CTA_MAX = 32
export const TITLE_MAX = 44
export const CAPTION_FONT = 'Inter Display ExtraBold'

/**
 * The burned look as CSS colours — the one source for the ASS file below and for the browser's
 * WYSIWYG preview (lib/qads/captions/preview.ts, app/qads/QadsStage.tsx). These are video content,
 * not app chrome: the spoken word in warm yellow, white text with a near-black outline, the white
 * call-to-action pill with dark text, the frame dimmed to `dim` opacity under the end card.
 */
export const CAPTION_LOOK = {
  text: '#FFFFFF',
  highlight: '#FFD84D',
  outline: '#101010',
  pill: '#FFFFFF',
  pillText: '#141414',
  /** ASS alpha &H78 (0 = opaque): the black dim layer of the end card. */
  dim: 1 - 0x78 / 255,
  /** ASS BackColour alpha &H8C: the captions' drop shadow. */
  shadow: 1 - 0x8c / 255,
} as const

/** #RRGGBB → the ASS colour &HBBGGRR&. */
export function assColor(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) throw new Error('bad colour')
  return `&H${(m[3] + m[2] + m[1]).toUpperCase()}&`
}

const HIGHLIGHT = assColor(CAPTION_LOOK.highlight)
const WHITE = assColor(CAPTION_LOOK.text)

const round2 = (n: number) => Math.round(n * 100) / 100
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** One word or a CTA as it may appear in the ASS file: no override blocks, escapes or breaks. */
export function cleanWord(raw: string): string {
  return raw.replace(/[{}\\]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** The call to action: one short line, or '' for none. */
export function cleanCta(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const t = cleanWord(raw)
  if (t.length <= CTA_MAX) return t
  // Cut at a word boundary, never mid-word.
  const cut = t.slice(0, CTA_MAX + 1)
  const sp = cut.lastIndexOf(' ')
  return (sp > 8 ? cut.slice(0, sp) : t.slice(0, CTA_MAX)).trim()
}

/** The end card's title (the product): at most two short lines — a longer one is left out, never cut. */
export function cleanTitle(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const t = cleanWord(raw)
  return t.length <= TITLE_MAX ? t : ''
}

/** How a spoken word is shown: no quotes or brackets, no trailing comma / full stop (? and ! stay). */
export function displayWord(raw: string): string {
  return cleanWord(raw)
    .replace(/^[„“”"'‚‘’«»(\[]+/, '')
    .replace(/[„“”"'‚‘’«»)\]]+$/, '')
    .replace(/[,.;:–—-]+$/, '')
    .replace(/…$/, '')
    .trim()
}

// ─── Words with times ────────────────────────────────────────────────────

/**
 * Words from the voice provider's alignment of the ORIGINAL text: `characters` with start / end
 * seconds each. Whitespace separates words. Returns null when the alignment is unusable.
 */
export function wordsFromAlignment(raw: unknown): TimedWord[] | null {
  const a = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  if (!a) return null
  const chars = a.characters
  const starts = a.character_start_times_seconds
  const ends = a.character_end_times_seconds
  if (!Array.isArray(chars) || !Array.isArray(starts) || !Array.isArray(ends)) return null
  if (!chars.length || chars.length !== starts.length || chars.length !== ends.length) return null
  const words: TimedWord[] = []
  let text = ''
  let start = 0
  let end = 0
  const flush = () => {
    const t = cleanWord(text)
    if (t) words.push({ text: t, start: round2(start), end: round2(Math.max(end, start + 0.05)) })
    text = ''
  }
  for (let i = 0; i < chars.length; i++) {
    const ch = typeof chars[i] === 'string' ? (chars[i] as string) : ''
    const s = starts[i]
    const e = ends[i]
    if (!finite(s) || !finite(e) || s < 0 || e < 0) return null
    if (/^\s*$/.test(ch)) { flush(); continue }
    if (!text) start = s
    text += ch
    end = Math.max(end, e)
  }
  flush()
  // Times must move forward; a provider glitch falls back to the estimate.
  for (let i = 1; i < words.length; i++) if (words[i].start + 0.05 < words[i - 1].start) return null
  return words.length ? words : null
}

/** Without an alignment: spread the words over the speech by their length (a pause after . , ! ?). */
export function estimateWords(text: string, speechSeconds: number): TimedWord[] {
  const raw = cleanWord(text).split(' ').filter(Boolean)
  if (!raw.length || !(speechSeconds > 0)) return []
  const lead = Math.min(0.12, speechSeconds * 0.05)
  const span = Math.max(0.2, speechSeconds - lead - Math.min(0.3, speechSeconds * 0.08))
  const weight = (w: string) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length) + (/[.!?…]$/.test(w) ? 4 : /[,;:–—]$/.test(w) ? 2 : 0) + 1
  const total = raw.reduce((n, w) => n + weight(w), 0)
  let t = lead
  return raw.map(w => {
    const d = (weight(w) / total) * span
    const word = { text: w, start: round2(t), end: round2(t + d * 0.92) }
    t += d
    return word
  })
}

/** Speech time → clip time: the voice starts `leadIn` s into the clip and plays `tempo`× faster. */
export function toClipTimeline(words: TimedWord[], p: { leadIn: number; tempo: number; clipSeconds: number }): TimedWord[] {
  const tempo = p.tempo > 0 ? p.tempo : 1
  return words
    .map(w => ({ text: w.text, start: round2(p.leadIn + w.start / tempo), end: round2(p.leadIn + w.end / tempo) }))
    .filter(w => w.start < p.clipSeconds - 0.05)
    .map(w => ({ ...w, end: Math.min(w.end, round2(p.clipSeconds)) }))
}

// ─── Chunks: what is on screen at once ───────────────────────────────────

export interface ChunkRules { maxWords: number; maxChars: number; maxGap: number }

const ONE_LETTER = /^[\p{L}]$/u

/**
 * Groups words into short caption lines: at most `maxWords` words / `maxChars` characters, a new
 * line after a sentence or clause ends and after a pause. A one-letter word (Czech „a“, „v“, „s“, „k“,
 * „z“, „o“, „u“, „i“) never ends a line. Lines stay up until the next one starts when the gap is short.
 */
export function chunkWords(input: TimedWord[], rules: ChunkRules, clipSeconds: number): CaptionChunk[] {
  // A free-standing dash or similar ends the clause of the word before it.
  const words: Array<TimedWord & { raw: string }> = []
  for (const w of input) {
    const text = displayWord(w.text)
    if (text) words.push({ ...w, text, raw: w.text })
    else if (words.length && /[–—\-.,;:!?…]/.test(w.text)) words[words.length - 1].raw += w.text
  }
  const groups: (typeof words)[] = []
  let cur: typeof words = []
  const len = (g: typeof words) => g.reduce((n, w) => n + w.text.length, 0) + Math.max(0, g.length - 1)
  for (const w of words) {
    const prev = cur[cur.length - 1]
    const breakAfterPrev = !!prev && /[.!?…,;:–—]["”“’)]*$/.test(prev.raw)
    const pause = !!prev && w.start - prev.end > rules.maxGap
    const full = cur.length >= rules.maxWords || (cur.length > 0 && len([...cur, w]) > rules.maxChars)
    if (cur.length && (breakAfterPrev || pause || full)) {
      // Carry a dangling one-letter word over to the next line (unless it is the only word).
      const last = cur[cur.length - 1]
      if (!breakAfterPrev && !pause && cur.length > 1 && ONE_LETTER.test(last.text)) {
        cur.pop()
        groups.push(cur)
        cur = [last, w]
        continue
      }
      groups.push(cur)
      cur = []
    }
    cur.push(w)
  }
  if (cur.length) groups.push(cur)

  const chunks: CaptionChunk[] = groups.map(g => ({
    words: g.map(w => ({ text: w.text, start: w.start, end: w.end })),
    start: g[0].start,
    end: Math.max(g[g.length - 1].end, g[0].start + 0.35),
  }))
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i]
    const next = chunks[i + 1]
    if (i > 0) c.start = Math.max(c.start, chunks[i - 1].end)
    // Hold the line until the next one when the gap is short, so captions don't blink.
    if (next && next.start - c.end < 0.3) c.end = Math.max(c.end, next.start)
    if (!next) c.end = c.end + 0.25
    c.start = round2(clamp(c.start, 0, clipSeconds))
    c.end = round2(clamp(c.end, c.start, clipSeconds))
  }
  return chunks.filter(c => c.end - c.start >= 0.1)
}

// ─── Layout ─────────────────────────────────────────────────────────────

export type CaptionFormat = '9:16' | '4:5' | '1:1' | '16:9'

/** Which of our formats a w×h frame is (nearest aspect). */
export function formatOf(width: number, height: number): CaptionFormat {
  const r = width / Math.max(1, height)
  const list: Array<[CaptionFormat, number]> = [['9:16', 9 / 16], ['4:5', 4 / 5], ['1:1', 1], ['16:9', 16 / 9]]
  return list.reduce((best, cur) => (Math.abs(Math.log(cur[1] / r)) < Math.abs(Math.log(best[1] / r)) ? cur : best))[0]
}

export interface CaptionLayout {
  size: number      // ASS Fontsize of the captions
  marginV: number   // caption baseline distance from the bottom, px
  marginH: number
  rules: ChunkRules
  ctaSize: number   // ASS Fontsize of the call to action
  titleSize: number // ASS Fontsize of the end card's title (the product)
  ctaY: number      // centre of the call-to-action pill, px from the top
}

/**
 * Captions sit in the lower third, clear of the bottom strip where TikTok / Reels draw their own
 * name and description (9:16); the call to action is centred a little below the middle.
 */
export function captionLayout(width: number, height: number): CaptionLayout {
  const f = formatOf(width, height)
  const u = Math.min(width, height)
  const size = Math.round(u * 0.072)
  const bottom: Record<CaptionFormat, number> = { '9:16': 0.3, '4:5': 0.17, '1:1': 0.15, '16:9': 0.12 }
  const rules: Record<CaptionFormat, ChunkRules> = {
    '9:16': { maxWords: 3, maxChars: 16, maxGap: 0.45 },
    '4:5': { maxWords: 3, maxChars: 18, maxGap: 0.45 },
    '1:1': { maxWords: 4, maxChars: 20, maxGap: 0.45 },
    '16:9': { maxWords: 4, maxChars: 26, maxGap: 0.45 },
  }
  return {
    size,
    marginV: Math.round(height * bottom[f]),
    marginH: Math.round(width * 0.08),
    rules: rules[f],
    ctaSize: Math.round(u * 0.078),
    titleSize: Math.round(u * 0.074),
    ctaY: Math.round(height * (f === '9:16' ? 0.55 : 0.58)),
  }
}

/** Width of a line of text in px, from the font's advance widths (kerning ignored, ±3 %). */
export function textWidth(text: string, size: number): number {
  const fallback = ADVANCE.n ?? UNITS_PER_EM * 0.6
  let units = 0
  for (const ch of text) units += ADVANCE[ch] ?? fallback
  return (units / UNITS_PER_EM) * size * EM_PER_SIZE
}

/** How long the end card stays: about a fifth of the clip, 1.6–2.6 s. Null when the clip is too short. */
export function ctaWindow(clipSeconds: number): { start: number; end: number } | null {
  if (!(clipSeconds >= 3)) return null
  const len = clamp(clipSeconds * 0.22, 1.6, 2.6)
  return { start: round2(clipSeconds - len), end: round2(clipSeconds) }
}

// ─── The ASS file ───────────────────────────────────────────────────────

function assTime(s: number): string {
  const t = Math.max(0, s)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const sec = t % 60
  return `${h}:${String(m).padStart(2, '0')}:${sec.toFixed(2).padStart(5, '0')}`
}

/** A rounded rectangle (pill when r = h/2) as an ASS drawing with its top-left at 0,0. */
export function pillPath(w: number, h: number, r = h / 2): string {
  const k = 0.5523 * r
  const W = Math.round(w)
  const H = Math.round(h)
  const R = Math.min(Math.round(r), Math.floor(W / 2), Math.floor(H / 2))
  const K = Math.round(Math.min(k, R))
  return [
    `m ${R} 0`,
    `l ${W - R} 0`,
    `b ${W - R + K} 0 ${W} ${R - K} ${W} ${R}`,
    `l ${W} ${H - R}`,
    `b ${W} ${H - R + K} ${W - R + K} ${H} ${W - R} ${H}`,
    `l ${R} ${H}`,
    `b ${R - K} ${H} 0 ${H - R + K} 0 ${H - R}`,
    `l 0 ${R}`,
    `b 0 ${R - K} ${R - K} 0 ${R} 0`,
  ].join(' ')
}

export interface EndCard {
  cta: string           // the button; '' = no end card
  title?: string | null // a line above it (the product), optional
}

export interface CaptionAssInput {
  width: number
  height: number
  duration: number
  words: TimedWord[]    // on the clip's timeline (toClipTimeline); [] = no captions
  endCard: EndCard | null
}

/**
 * The whole overlay: karaoke captions (the spoken word in yellow, each line pops in) and, in the
 * last seconds, an end card — the frame dims, the product's name and a white pill with the call to
 * action scale in, and the pill pulses once.
 */
export function buildCaptionAss(p: CaptionAssInput): string | null {
  const L = captionLayout(p.width, p.height)
  const chunks = chunkWords(p.words, L.rules, p.duration)
  const cta = cleanCta(p.endCard?.cta ?? '')
  const title = cta ? cleanTitle(p.endCard?.title ?? '') : ''
  const win = cta ? ctaWindow(p.duration) : null
  if (!chunks.length && !win) return null

  const outline = Math.max(2, Math.round(L.size * 0.09))
  const shadow = Math.max(1, Math.round(L.size * 0.045))
  const side = Math.round(p.width * 0.1)
  const styles = [
    `Style: Cap,${CAPTION_FONT},${L.size},&H00FFFFFF,&H00FFFFFF,&H00101010,&H8C000000,0,0,0,0,100,100,0,0,1,${outline},${shadow},2,${L.marginH},${L.marginH},${L.marginV},1`,
    `Style: Card,${CAPTION_FONT},${L.ctaSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,${side},${side},0,1`,
  ]
  const events: string[] = []

  chunks.forEach((c, ci) => {
    const last = ci === chunks.length - 1
    c.words.forEach((w, i) => {
      const start = i === 0 ? c.start : Math.max(c.start, w.start)
      const end = i < c.words.length - 1 ? Math.max(start, c.words[i + 1].start) : c.end
      if (end - start < 0.01) return
      const line = c.words
        .map((x, j) => (j === i ? `{\\1c${HIGHLIGHT}}${x.text}{\\1c${WHITE}}` : x.text))
        .join(' ')
      const pop = i === 0 ? '{\\fscx86\\fscy86\\t(0,90,\\fscx100\\fscy100)}' : ''
      const fade = last && i === c.words.length - 1 ? '{\\fad(0,150)}' : ''
      events.push(`Dialogue: 5,${assTime(start)},${assTime(end)},Cap,,0,0,0,,${pop}${fade}${line}`)
    })
  })

  if (win) {
    // Shrink the call to action until its pill fits 84 % of the width.
    let size = L.ctaSize
    while (size > 12 && textWidth(cta, size) * 1.0 + size * 1.9 > p.width * 0.84) size = Math.floor(size * 0.94)
    const pillH = Math.round(size * 1.62)
    const pillW = Math.round(textWidth(cta, size) + size * 1.9)
    const cx = Math.round(p.width / 2)
    const cy = L.ctaY
    const t = `${assTime(win.start)},${assTime(win.end)}`
    const grow = '\\fscx84\\fscy84\\t(0,260,0.6,\\fscx100\\fscy100)\\t(1100,1350,\\fscx105\\fscy105)\\t(1350,1600,\\fscx100\\fscy100)'
    const shade = Math.max(2, Math.round(size * 0.08))
    events.push(`Dialogue: 0,${t},Card,,0,0,0,,{\\an7\\pos(0,0)\\1c&H000000&\\1a&H78&\\fad(300,0)\\p1}m 0 0 l ${p.width} 0 l ${p.width} ${p.height} l 0 ${p.height}{\\p0}`)
    events.push(`Dialogue: 1,${t},Card,,0,0,0,,{\\an5\\pos(${cx},${cy + shade})\\1c&H000000&\\1a&H70&\\blur${shade * 2}\\fad(220,0)${grow}\\p1}${pillPath(pillW, pillH)}{\\p0}`)
    events.push(`Dialogue: 2,${t},Card,,0,0,0,,{\\an5\\pos(${cx},${cy})\\1c&HFFFFFF&\\fad(220,0)${grow}\\p1}${pillPath(pillW, pillH)}{\\p0}`)
    events.push(`Dialogue: 3,${t},Card,,0,0,0,,{\\an5\\pos(${cx},${cy})\\fs${size}\\1c&H141414&\\fad(220,0)${grow}}${cta}`)
    if (title) {
      // Above the pill, bottom-anchored so a two-line title grows upwards; rises in a little later.
      const ty = cy - Math.round(pillH / 2) - Math.round(L.titleSize * 0.42)
      const rise = Math.round(L.titleSize * 0.35)
      events.push(`Dialogue: 3,${t},Card,,0,0,0,,{\\an2\\move(${cx},${ty + rise},${cx},${ty},80,380)\\fs${L.titleSize}\\1c&HFFFFFF&\\4c&H000000&\\4a&H60&\\shad${Math.max(1, Math.round(L.titleSize * 0.05))}\\fad(380,0)}${title}`)
    }
  }

  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${p.width}`, `PlayResY: ${p.height}`,
    'WrapStyle: 0', 'ScaledBorderAndShadow: yes', 'YCbCr Matrix: TV.709', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...styles, '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events, '',
  ].join('\n')
}

// ─── The burn ───────────────────────────────────────────────────────────

/**
 * Draws the ASS file onto the mixed voice-over. The video is re-encoded (fast preset: a 30 s 1080p
 * clip must finish inside one function run); the mixed audio is copied untouched.
 */
export function captionBurnArgs(f: { input: string; output: string; ass: string; fontsDir: string }): string[] {
  const safe = (s: string) => { if (/[:'"\\,;[\]=]/.test(s)) throw new Error('unsafe path'); return s }
  return [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', f.input,
    '-vf', `crop=trunc(iw/2)*2:trunc(ih/2)*2,ass=${safe(f.ass)}:fontsdir=${safe(f.fontsDir)},format=yuv420p`,
    '-map', '0:v:0', '-map', '0:a?',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-profile:v', 'high',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'copy', '-movflags', '+faststart', f.output,
  ]
}
