// Content Creator — reading an uploaded font (TTF / OTF). Pure. The file is parsed just enough to know
// that it really is a font, how wide its letters are (the kit layout breaks lines with these numbers)
// and which letters it lacks, so a merchant hears "this font has no ř" before a video is made.
import type { FontMetrics } from './font-metrics.ts'

export interface FontInfo { name: string; metrics: FontMetrics; missing: string[] }

/** The letters of the caption languages (cs, sk, de) a font should have; the rest is ASCII. */
export const NEEDED_LETTERS = 'ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýžÄÖÜäöüßĽľĹĺŔŕÔô'

export function parseFont(buf: Uint8Array): FontInfo | null {
  try {
    const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
    const tag = d.getUint32(0)
    // 0x00010000 = TrueType, 'OTTO' = CFF, 'true' = old Mac TrueType. No collections, no WOFF.
    if (tag !== 0x00010000 && tag !== 0x4f54544f && tag !== 0x74727565) return null
    const n = d.getUint16(4)
    if (n < 6 || n > 64) return null
    const tables = new Map<string, { off: number; len: number }>()
    for (let i = 0; i < n; i++) {
      const at = 12 + i * 16
      const name = String.fromCharCode(buf[at], buf[at + 1], buf[at + 2], buf[at + 3])
      const off = d.getUint32(at + 8)
      const len = d.getUint32(at + 12)
      if (off + len > buf.length) return null
      tables.set(name, { off, len })
    }
    const need = (t: string) => { const x = tables.get(t); if (!x) throw new Error(t); return x.off }
    if (!tables.has('glyf') && !tables.has('CFF ') && !tables.has('CFF2')) return null
    const upm = d.getUint16(need('head') + 18)
    if (upm < 16 || upm > 16384) return null
    const hhea = need('hhea')
    const asc = d.getInt16(hhea + 4)
    const desc = -d.getInt16(hhea + 6)
    const hCount = d.getUint16(hhea + 34)
    const hmtx = need('hmtx')
    const widthOf = (g: number) => d.getUint16(hmtx + Math.min(g, hCount - 1) * 4)
    const glyphOf = cmapReader(d, need('cmap'))
    if (!glyphOf) return null
    const os2 = tables.get('OS/2')
    const cap = os2 && os2.len >= 90 && d.getUint16(os2.off) >= 2 ? d.getInt16(os2.off + 88) : 0
    const adv = Array.from({ length: 95 }, (_, i) => widthOf(glyphOf(0x20 + i)))
    const missing = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' + NEEDED_LETTERS].filter((c) => glyphOf(c.codePointAt(0) as number) === 0)
    if (!(asc > 0) || missing.length > 60) return null
    return { name: fontName(d, buf, tables.get('name')?.off) || 'Font', metrics: { upm, asc, desc: Math.max(0, desc), cap: cap > 0 ? cap : Math.round(upm * 0.7), adv }, missing }
  } catch {
    return null
  }
}

function cmapReader(d: DataView, off: number): ((cp: number) => number) | null {
  const n = d.getUint16(off + 2)
  let best = -1
  let fmt12 = false
  for (let i = 0; i < n; i++) {
    const p = d.getUint16(off + 4 + i * 8)
    const e = d.getUint16(off + 6 + i * 8)
    const sub = off + d.getUint32(off + 8 + i * 8)
    const f = d.getUint16(sub)
    if (f === 12 && (p === 3 || p === 0)) { best = sub; fmt12 = true } else if (f === 4 && !fmt12 && (p === 0 || (p === 3 && (e === 1 || e === 0)))) best = sub
  }
  if (best < 0) return null
  if (fmt12) {
    const groups = d.getUint32(best + 12)
    return (cp) => {
      for (let i = 0; i < groups; i++) {
        const g = best + 16 + i * 12
        if (cp >= d.getUint32(g) && cp <= d.getUint32(g + 4)) return d.getUint32(g + 8) + cp - d.getUint32(g)
      }
      return 0
    }
  }
  const seg = d.getUint16(best + 6) / 2
  const end = best + 14
  const start = end + seg * 2 + 2
  const delta = start + seg * 2
  const range = delta + seg * 2
  return (cp) => {
    if (cp > 0xffff) return 0
    for (let i = 0; i < seg; i++) {
      if (cp > d.getUint16(end + i * 2)) continue
      const s = d.getUint16(start + i * 2)
      if (cp < s) return 0
      const r = d.getUint16(range + i * 2)
      if (!r) return (cp + d.getUint16(delta + i * 2)) & 0xffff
      const g = d.getUint16(range + i * 2 + r + (cp - s) * 2)
      return g ? (g + d.getUint16(delta + i * 2)) & 0xffff : 0
    }
    return 0
  }
}

/** The family name (name id 1, Windows or Mac record), letters and digits only. */
function fontName(d: DataView, buf: Uint8Array, off?: number): string {
  if (off === undefined) return ''
  const n = d.getUint16(off + 2)
  const strings = off + d.getUint16(off + 4)
  let out = ''
  for (let i = 0; i < n; i++) {
    const r = off + 6 + i * 12
    if (d.getUint16(r + 6) !== 1) continue
    const len = d.getUint16(r + 8)
    const at = strings + d.getUint16(r + 10)
    const bytes = buf.subarray(at, at + len)
    const wide = d.getUint16(r) === 3 || d.getUint16(r) === 0
    out = wide ? Array.from({ length: len >> 1 }, (_, k) => String.fromCharCode((bytes[k * 2] << 8) | bytes[k * 2 + 1])).join('') : String.fromCharCode(...bytes)
    if (d.getUint16(r) === 3) break
  }
  return out.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 40)
}
