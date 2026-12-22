// Content Creator — what a shop's page says about its brand: the colours its buttons and accents have,
// the two fonts its headings and texts are set in, and its logo. Pure; the page is read by brand.ts.
import { attr, absUrl, decodeEntities, fontName } from '../qscan/extract.ts'

export interface ShopBrand { colors: string[]; fonts: [string | null, string | null]; logo: { url: string } | { svg: string } | null }

const HEX = /^#([0-9a-f]{3,8})$/i
/** A CSS colour as #rrggbb; null for see-through ones and names we don't read. */
export function cssColor(v: string): string | null {
  const s = v.trim().toLowerCase()
  const h = HEX.exec(s)
  if (h) {
    const x = h[1].length <= 4 ? [...h[1]].map((c) => c + c).join('') : h[1]
    return x.length === 6 || (x.length === 8 && parseInt(x.slice(6), 16) > 200) ? `#${x.slice(0, 6)}` : null
  }
  const n = /^(rgb|hsl)a?\(\s*([^)]+)\)$/.exec(s)
  // Tailwind and others keep bare numbers in variables: 17 94 89 or 160 84% 39%.
  const bare = /^(\d{1,3})[ ,]+(\d{1,3})(%?)[ ,]+(\d{1,3})(%?)$/.exec(s)
  const parts = n ? n[2].split(/[\s,/]+/).filter(Boolean) : bare ? [bare[1], bare[2] + bare[3], bare[4] + bare[5]] : null
  if (!parts || parts.length < 3 || (parts[3] && parseFloat(parts[3]) < (parts[3].endsWith('%') ? 80 : 0.8))) return s === 'white' ? '#ffffff' : s === 'black' ? '#000000' : null
  const p = parts.slice(0, 3).map(parseFloat)
  if (p.some((x) => !Number.isFinite(x))) return null
  const rgb = (n ? n[1] === 'hsl' : !!bare && bare[3] === '%') ? hsl(p[0], p[1] / 100, p[2] / 100) : p
  return '#' + rgb.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')
}
const hsl = (h: number, s: number, l: number) => [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) })

const rgbOf = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const vivid = (c: string) => { const [r, g, b] = rgbOf(c); const max = Math.max(r, g, b); return max === 0 ? 0 : (max - Math.min(r, g, b)) / max }
const light = (c: string) => { const [r, g, b] = rgbOf(c); return (r * 0.299 + g * 0.587 + b * 0.114) / 255 }
const apart = (a: string, b: string) => { const [x, y] = [rgbOf(a), rgbOf(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }

/** Colours every framework brings along, whatever the brand is, and those of social networks. */
const COMMON = new Set(['#0d6efd', '#0b5ed7', '#0a58ca', '#007bff', '#0056b3', '#6c757d', '#198754', '#28a745', '#dc3545', '#ffc107', '#0dcaf0', '#17a2b8', '#1877f2', '#3b5998', '#1da1f2', '#e4405f', '#c13584', '#ff0000', '#25d366', '#0a66c2', '#0077b5', '#bd081c', '#4285f4', '#ea4335', '#fbbc05', '#34a853', '#0693e3', '#cf2e2e', '#9b51e0', '#fcb900', '#00d084', '#8ed1fc', '#7bdcb5', '#abb8c3', '#f78da7', '#ff6900', '#0000ee', '#0000ff', '#7f54b3', '#2271b1', '#007cba'])

/** Colours that say something went wrong or right belong to the form, not to the brand. */
const STATE = /error|danger|alert|success|warning|invalid|notice|woocommerce-(message|info)|cookie|calendar|rating|star/

/** The rules of a stylesheet, those inside @media included. */
function rulesOf(css: string): [selector: string, body: string][] {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/([^{}]{1,2000})\{([^{}]{1,20000})\}/g)].slice(0, 30_000).map((m) => [m[1].trim().toLowerCase(), m[2]])
}
function variables(rules: [string, string][]): Map<string, string> {
  const out = new Map<string, string>()
  for (const [sel, body] of rules) {
    // Plain settings win over a dark theme or a component that sets the same name for itself.
    const base = /(^|,)\s*(:root|html|body)(\s*(,|$))/.test(sel) || sel.includes(':host')
    for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) if (!out.has(m[1]) || base) { if (!/dark|night/.test(sel)) out.set(m[1], m[2].replace(/!important/, '').trim()) }
  }
  return out
}
function resolve(v: string, vars: Map<string, string>, depth = 0): string {
  const m = /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/.exec(v)
  if (!m || depth > 5) return v
  return resolve(v.replace(m[0], vars.get(m[1]) ?? m[2] ?? ''), vars, depth + 1)
}

/**
 * The palette of a shop, ready for a Brand kit: ink, main accent, light ground, then further accents.
 * What a colour is used for counts more than how often it is written down: buttons first, then the
 * theme's own named colours, then everything else. Empty = no brand colour was found.
 */
export function brandColors(css: string, themeColor: string | null): string[] {
  const rules = rulesOf(css)
  const vars = variables(rules)
  const score = new Map<string, number>()
  const add = (raw: string, w: number) => { const c = cssColor(resolve(raw, vars)); if (c && !COMMON.has(c)) score.set(c, (score.get(c) ?? 0) + w) }
  for (const [name, v] of vars) {
    if (/^--(wp--preset|bs-|tw-|swiper|fa-)/.test(name) || STATE.test(name)) continue
    if (/accent|primary|brand|main|theme|button|btn|cta/.test(name) && !/text|foreground|contrast|border|hover|disabled|on-/.test(name)) add(v, 14)
    else if (/^--(c-|color|clr)/.test(name)) add(v, 3)
  }
  for (const [sel, body] of rules) {
    if (STATE.test(sel)) continue
    const w = /(btn|button|submit|add-to-cart|\bcta\b|buy)/.test(sel) && !/(disabled|close|slick|swiper|cookie|:hover|:focus|social|secondary|outline)/.test(sel) ? 5 : /(header|nav|hero|banner|badge|price|footer|title)/.test(sel) ? 2 : 1
    for (const m of body.matchAll(/(?:^|[;\s])(background(?:-color)?|color|border-color|fill)\s*:\s*([^;]+)/g)) {
      const v = m[2].replace(/!important/, '').trim()
      const one = resolve(v, vars).match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)|^\s*\d{1,3}[ ,]+\d{1,3}%?[ ,]+\d{1,3}%?\s*$/i)?.[0]
      if (one) add(one, m[1] === 'color' || m[1] === 'fill' ? Math.min(w, 2) : w)
    }
  }
  if (themeColor) add(themeColor, 12)
  const order = [...score].sort((a, b) => b[1] - a[1]).map(([c]) => c)
  // A theme that names its text and its ground says it better than any count.
  const named = (re: RegExp, ok: (c: string) => boolean) => { for (const [n, v] of vars) if (re.test(n)) { const c = cssColor(resolve(v, vars)); if (c && ok(c)) return c } return null }
  const accents: string[] = []
  for (const c of order) if (accents.length < 4 && vivid(c) > 0.3 && light(c) > 0.15 && light(c) < 0.94 && accents.every((a) => apart(a, c) > 60)) accents.push(c)
  const dark = order.filter((c) => light(c) < 0.25 && c !== accents[0])
  const ink = named(/^--(color-|c-|clr-)?(text|foreground|ink|body-color|base-text|text-color)$/, (c) => light(c) < 0.3) ?? dark.find((c) => c !== '#000000') ?? dark[0] ?? '#1d1b18'
  // White is every page's ground; an own light tint says more about the brand.
  const ground = named(/^--(color-|c-|clr-)?(bg|background|base-background|page|body-bg)$/, (c) => light(c) > 0.85) ?? order.find((c) => light(c) > 0.88 && c !== '#ffffff' && vivid(c) > 0.015) ?? '#ffffff'
  const main = accents.shift()
  if (!main) return order.length > 2 ? [ink, ground] : []
  return [ink, main, ground, ...accents.filter((c) => apart(c, ink) > 60)].slice(0, 5)
}

/** The families of headings and of running text; null = a font of the system, which says nothing. */
export function brandFonts(css: string, listed: readonly string[]): [string | null, string | null] {
  const rules = rulesOf(css)
  const vars = variables(rules)
  const votes = [new Map<string, number>(), new Map<string, number>()]
  const vote = (i: 0 | 1, raw: string, w: number) => { const f = fontName(resolve(raw, vars)); if (f) votes[i].set(f, (votes[i].get(f) ?? 0) + w) }
  for (const [sel, body] of rules) {
    const v = /(?:^|[;\s])font-family\s*:\s*([^;]+)/.exec(body)?.[1]
    if (!v || sel.startsWith('@font-face')) continue
    if (/(^|[\s,>])h[1-3]\b|heading|headline|title/.test(sel)) vote(0, v, /(^|[\s,>])h[12]\b/.test(sel) ? 4 : 2)
    if (/(^|,)\s*(body|html|:root|\*|p)\s*(,|$)/.test(sel)) vote(1, v, 6)
    else vote(1, v, 1)
  }
  for (const [name, v] of vars) if (/font/.test(name) && !/size|weight|style|features?|mono|icon/.test(name)) { if (/head|title|display|serif$/.test(name)) vote(0, v, 3); else if (/body|text|base|sans|primary/.test(name)) vote(1, v, 3) }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const body = top(votes[1]) ?? listed[0] ?? null
  return [top(votes[0]) ?? listed.find((f) => f !== body) ?? body, body]
}

/** The logo of a page: a drawing inside the header's logo link, or a picture that calls itself a logo. */
export function brandLogo(html: string, pageUrl: string): ShopBrand['logo'] {
  const page = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|noscript|style|template)\b[\s\S]*?<\/\1>/gi, ' ')
  const head = /<header\b[\s\S]*?<\/header>/i.exec(page)?.[0] ?? page.slice(0, 60_000)
  const home = [...head.matchAll(/<(a|div|span|h1|p)\b[^>]*>(?:(?!<\/\1>)[\s\S]){0,60000}/gi)].map((m) => m[0]).filter((b) => {
    const tag = b.slice(0, b.indexOf('>') + 1)
    const href = attr(tag, 'href')
    return /logo|brand/i.test(`${attr(tag, 'class')} ${attr(tag, 'id')} ${attr(tag, 'aria-label')}`) || (/^<a/i.test(tag) && !!href && [new URL('/', pageUrl).href, pageUrl].includes(absUrl(href, pageUrl) ?? ''))
  })
  const picture = (block: string): string | null => {
    for (const t of block.match(/<img\b[^>]*>/gi) ?? []) {
      const u = absUrl(decodeEntities(attr(t, 'data-src') || attr(t, 'src')), pageUrl)
      if (u && !/\.(gif)(\?|$)|pixel|spacer|flag|icon[-_]?(cart|search|user|menu)/i.test(u)) return u
    }
    return null
  }
  for (const b of home) {
    const url = picture(b)
    if (url) return { url }
    const svg = /<svg\b[\s\S]*?<\/svg>/i.exec(b)?.[0]
    if (svg && svg.length < 200_000 && !/<use\b/i.test(svg)) return { svg }
  }
  for (const t of page.match(/<img\b[^>]*>/gi) ?? []) if (/logo/i.test(`${attr(t, 'class')} ${attr(t, 'id')} ${attr(t, 'alt')} ${attr(t, 'src')} ${attr(t, 'data-src')}`)) { const url = picture(t); if (url) return { url } }
  return null
}

/** An SVG from somebody's page as a drawing only: no scripts, no foreign content, nothing from outside. */
export function plainSvg(raw: string): { svg: string; w: number; h: number } | null {
  const at = raw.search(/<svg\b/i)
  const end = raw.toLowerCase().lastIndexOf('</svg>')
  if (at < 0 || end < at) return null
  let s = raw.slice(at, end + 6).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|foreignObject|iframe|animate\w*|set|a)\b[\s\S]*?<\/\1>/gi, '').replace(/<(script|foreignObject|iframe|animate\w*|set)\b[^>]*\/>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/\s(?:xlink:)?href\s*=\s*("(?!#|data:image\/(?:png|jpe?g|webp);)[^"]*"|'(?!#|data:image\/(?:png|jpe?g|webp);)[^']*')/gi, '').replace(/@import[^;]*;?/gi, '').replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, 'none')
  const tag = /^<svg\b[^>]*>/i.exec(s)?.[0]
  if (!tag) return null
  const box = attr(tag, 'viewBox').trim().split(/[\s,]+/).map(Number)
  const size = (n: string) => { const v = attr(tag, n); return /^[\d.]+(px)?$/.test(v) ? parseFloat(v) : 0 }
  const [w, h] = box.length === 4 && box[2] > 0 && box[3] > 0 ? [box[2], box[3]] : [size('width'), size('height')]
  if (!(w > 0) || !(h > 0) || w / h > 40 || h / w > 10) return null
  // Its real size stands in the tag, whatever the page's styles did with it.
  const clean = tag.replace(/\s(width|height|class|style|x|y|preserveAspectRatio)\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/^<svg/i, `<svg width="${w}" height="${h}"${box.length === 4 ? '' : ` viewBox="0 0 ${w} ${h}"`}`)
  s = clean + s.slice(tag.length)
  return { svg: /\sxmlns\s*=/.test(clean) ? s : s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'), w, h }
}
