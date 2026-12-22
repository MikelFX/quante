// Content Creator — the words on the picture: which ones, when, and how they break into lines at what
// size. Pure; widths come from the font files themselves (font-metrics.ts), so the preview, the
// finished file and a phone break the same text in the same place.
import type { FontMetrics } from './font-metrics.ts'
import { TEXT_MAX, TEXT_ROLES, type TextRole } from './kit.ts'

export interface OverlayText { role: TextRole; text: string; start: number; end: number; slide: number }
/** What a finished piece has room for: its length, its slides, the seconds the closing card covers. */
export interface TextPlan { seconds: number; slides: number; end: number; roles?: readonly TextRole[] }
const MIN_SHOW = 1.2
const r2 = (n: number) => Math.round(n * 100) / 100

/** One line, no emoji or symbols a font would not have, cut at a word. */
export function cleanOverlay(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  const t = v.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D|[\u{E0000}-\u{E007F}]/gu, '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max + 1)
  return (cut.lastIndexOf(' ') > max * 0.5 ? cut.slice(0, cut.lastIndexOf(' ')) : t.slice(0, max)).replace(/[\s,;:–-]+$/, '')
}

/**
 * Cleans the words and their times: known roles the design has a place for, one badge and one call to
 * action, headlines one after another (never two at once in the same place), everything inside the
 * clip and long enough to read. Only the call to action may stand on the closing card.
 */
export function planTexts(raw: unknown, o: TextPlan): OverlayText[] {
  const S = o.seconds
  const last = o.end > 0 ? Math.max(MIN_SHOW, S - o.end) : S
  const roles = o.roles ?? TEXT_ROLES
  const seen = new Set<string>()
  const items = (Array.isArray(raw) ? raw : []).slice(0, 16).map((x) => {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const role = TEXT_ROLES.find((k) => k === r.role) ?? 'headline'
    const num = (v: unknown, def: number) => { const n = Number(v); return Number.isFinite(n) ? n : def }
    return { role, text: cleanOverlay(r.text, TEXT_MAX[role]), start: num(r.start, 0), end: num(r.end, S), slide: Math.min(o.slides, Math.max(1, Math.round(num(r.slide, 1)))) }
  }).filter((t) => {
    const k = `${t.slide}|${t.text.toLowerCase()}`
    if (!t.text || seen.has(k) || !roles.includes(t.role)) return false
    seen.add(k)
    return true
  })
  if (!(S > 0)) {
    // Photos: one of each role per slide.
    const taken = new Set<string>()
    return items.filter((t) => { const k = `${t.slide}|${t.role}`; if (taken.has(k)) return false; taken.add(k); return true }).map((t) => ({ ...t, start: 0, end: 0 }))
  }
  const out: OverlayText[] = []
  for (const role of TEXT_ROLES) {
    const max = role === 'headline' ? 4 : role === 'sub' ? 3 : 1
    const list = items.filter((t) => t.role === role).slice(0, max).sort((a, b) => a.start - b.start)
    const lim = role === 'cta' && o.end > 0 ? S : last
    let from = 0
    list.forEach((t, i) => {
      // Leave room for the ones still to come.
      const room = lim - (list.length - 1 - i) * MIN_SHOW
      const start = Math.min(Math.max(from, t.start), Math.max(from, room - MIN_SHOW))
      const next = list[i + 1]
      const want = next && next.start > start + MIN_SHOW ? Math.min(t.end, next.start) : t.end
      const end = Math.min(room, Math.max(start + MIN_SHOW, want))
      out.push({ ...t, slide: 1, start: r2(start), end: r2(end) })
      from = end
    })
  }
  return out
}

// ─── Measuring and breaking lines ────────────────────────────────────────────────────────────────
/** Width in px at a font size; `gap` = extra px after every letter but the last. */
export function widthOf(text: string, m: FontMetrics, size: number, gap = 0): number {
  let w = 0
  let n = 0
  for (const ch of text) {
    let c = ch.codePointAt(0) as number
    if (c === 0xa0) c = 0x20
    if (c < 0x20 || c > 0x7e) c = ch.normalize('NFD').codePointAt(0) as number
    w += c >= 0x20 && c <= 0x7e ? m.adv[c - 0x20] : m.adv[0x6e - 0x20] * 1.15
    n++
  }
  return (w / m.upm) * size + Math.max(0, n - 1) * gap
}

/** Words that may stand on one line; a one-letter word (a, v, s, k …) stays with the next one. */
function wordsOf(text: string): string[] {
  const out: string[] = []
  for (const w of text.split(' ').filter(Boolean)) {
    const prev = out[out.length - 1]
    if (prev && /(^|\u00a0)\p{L}$/u.test(prev)) out[out.length - 1] = `${prev}\u00a0${w}`
    else out.push(w)
  }
  return out
}

function greedy(words: string[], m: FontMetrics, size: number, gap: number, maxW: number): string[] {
  const lines: string[] = []
  for (const w of words) {
    const cur = lines[lines.length - 1]
    if (cur !== undefined && widthOf(`${cur} ${w}`, m, size, gap) <= maxW) lines[lines.length - 1] = `${cur} ${w}`
    else lines.push(w)
  }
  return lines
}

/** As few lines as fit, then evened out: the narrowest width that still needs no more lines. */
export function breakLines(text: string, m: FontMetrics, size: number, maxW: number, gap = 0): string[] {
  const words = wordsOf(text)
  const best = greedy(words, m, size, gap, maxW)
  if (best.length < 2) return best
  let lo = maxW * 0.35
  let hi = maxW
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    const g = greedy(words, m, size, gap, mid)
    if (g.length <= best.length && g.every((l) => widthOf(l, m, size, gap) <= maxW)) hi = mid
    else lo = mid
  }
  return greedy(words, m, size, gap, hi)
}

export interface Fitted { lines: string[]; size: number; cap: number; pitch: number; gap: number; widths: number[]; w: number; h: number }
export interface FitBox { cap: number; w: number; h: number; rows: number; upper: boolean; /** % of a capital's height */ spacing: number; /** % of the usual line height */ line: number; /** Room around the words, in capitals: [side, top and bottom]. */ pad?: [number, number] }

/** The biggest text not above `cap` (px of a capital letter) that fits the box with its padding. */
export function fit(text: string, m: FontMetrics, o: FitBox): Fitted {
  let c = o.cap
  for (;;) {
    const size = (c * m.upm) / m.cap
    const gap = (o.spacing / 100) * c
    const maxW = o.w - 2 * c * (o.pad?.[0] ?? 0)
    const maxH = o.h - 2 * c * (o.pad?.[1] ?? 0)
    const lines = breakLines(text, m, size, Math.max(10, maxW), gap)
    const pitch = (o.upper ? c * 1.46 : Math.max(c * 1.62, size * 1.04)) * (o.line / 100)
    const widths = lines.map((l) => widthOf(l, m, size, gap))
    const w = Math.max(0, ...widths)
    const h = c + (lines.length - 1) * pitch
    if ((lines.length <= o.rows && w <= maxW && h <= maxH) || c <= 12) return { lines, size, cap: c, pitch, gap, widths, w, h }
    c *= 0.95
  }
}
