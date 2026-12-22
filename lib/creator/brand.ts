// Content Creator — fills a Brand kit from the address of the owner's own shop (server-only). One
// public page and its stylesheets are read through the Import fetcher; what they say is worked out in
// shop-brand.ts. A font is taken from our library, or from Google Fonts under its name (all of them
// are free to use); a logo becomes an asset of the owner. No model, nothing else of the page is kept.
import 'server-only'
import { createElement } from 'react'
import { ImageResponse } from 'next/og'
import { scanFetch, ScanFetchError } from '@/lib/qscan/fetch'
import { brandName, extractPage } from '@/lib/qscan/extract'
import { MAX_ASSETS, assetTable, countAssets } from './asset-store'
import { createFromBytes } from './assets'
import { FONT_LIBRARY } from './font-metrics'
import { brandColors, brandFonts, brandLogo, plainSvg, type ShopBrand } from './shop-brand'

export interface BrandFound { colors: string[]; fonts: [string | null, string | null]; logo: string | null; name: string | null }
export type BrandResult = { ok: true; brand: BrandFound } | { ok: false; code: 'shop_closed' | 'shop_missing' }

const SHEETS = 5
const quiet = async <T,>(f: Promise<T>): Promise<T | null> => f.catch(() => null)
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')

/** A family from Google Fonts as a whole TTF; asked for by its name only. */
async function googleFont(family: string, weight: number): Promise<Buffer | null> {
  if (!/^[\p{L}\p{N} .-]{2,40}$/u.test(family)) return null
  for (const w of [`:wght@${weight}`, '']) {
    const css = await quiet(scanFetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}${w}`, { timeoutMs: 8000, accept: 'text/css' }))
    const src = css?.status === 200 ? /url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.(?:ttf|otf))\)/.exec(css.body.toString('utf8'))?.[1] : null
    if (!src) continue
    const file = await quiet(scanFetch(src, { timeoutMs: 10_000, accept: '*/*', maxBytes: 8 << 20 }))
    if (file?.status === 200) return file.body
  }
  return null
}

/** The font a shop uses: from our library, one the owner already has, or fetched for them. */
async function fontFor(userId: string, family: string | null, bold: boolean): Promise<string | null> {
  if (!family) return null
  // "Poppins Bold", "InterVariable" and "Inter" are one family.
  const clean = family.replace(/[-_ ]?(variable|vf|webfont|regular|medium|semi-?bold|extra-?bold|bold|black|light|roman|italic)\b/gi, '').trim() || family
  const lib = FONT_LIBRARY.find((f) => plain(f.name) === plain(clean) || plain(f.name.replace(/ \d$/, '')) === plain(clean))
  if (lib) return lib.id
  const name = `${clean}${bold ? ' Bold' : ''}`
  const { data } = await assetTable().select('id').eq('user_id', userId).eq('slot', 'font').eq('status', 'ready').eq('name', name).is('deleted_at', null).limit(1).maybeSingle()
  if (data) return data.id as string
  const file = await googleFont(clean, bold ? 700 : 400)
  const made = file && (await createFromBytes({ userId, buf: file, slot: 'font', name, cutOut: false }))
  return made && made.ok ? made.asset.id : null
}

/** An SVG drawn as a picture big enough for every use of a logo. */
async function svgPicture(raw: string): Promise<Buffer | null> {
  const s = plainSvg(raw)
  if (!s) return null
  const k = Math.min(1200 / s.w, 900 / s.h)
  const [width, height] = [Math.max(8, Math.round(s.w * k)), Math.max(8, Math.round(s.h * k))]
  try {
    // next/og reads nothing but the data it is given; an img tag is how it takes a drawing.
    const img = createElement('img', { src: `data:image/svg+xml;base64,${Buffer.from(s.svg).toString('base64')}`, width, height })
    return Buffer.from(await new ImageResponse(createElement('div', { style: { display: 'flex', width, height } }, img), { width, height }).arrayBuffer())
  } catch { return null }
}

async function logoFor(userId: string, logo: ShopBrand['logo'], name: string): Promise<string | null> {
  if (!logo) return null
  let buf: Buffer | null = null
  if ('svg' in logo) buf = await svgPicture(logo.svg)
  else {
    const file = await quiet(scanFetch(logo.url, { timeoutMs: 10_000, accept: 'image/png,image/svg+xml,image/webp,image/jpeg,*/*;q=0.5', maxBytes: 5 << 20 }))
    if (file?.status === 200) buf = /svg/.test(file.contentType) || /^\s*(<\?xml[\s\S]{0,400}?)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg/i.test(file.body.subarray(0, 2000).toString('utf8')) ? await svgPicture(file.body.toString('utf8')) : file.body
  }
  const made = buf && (await createFromBytes({ userId, buf, slot: 'logo', name, cutOut: true }))
  // A logo smaller than a thumb on the phone would only look torn when it is made bigger.
  return made && made.ok && Math.max(made.asset.w, made.asset.h) >= 60 ? made.asset.id : null
}

export async function brandFromShop(userId: string, address: URL): Promise<BrandResult> {
  let page: Awaited<ReturnType<typeof scanFetch>>
  try { page = await scanFetch(address, { timeoutMs: 15_000 }) } catch (e) { return { ok: false, code: e instanceof ScanFetchError && e.status ? 'shop_closed' : 'shop_missing' } }
  if (page.status >= 400) return { ok: false, code: [401, 403, 429, 503].includes(page.status) ? 'shop_closed' : 'shop_missing' }
  if (!/html/.test(page.contentType)) return { ok: false, code: 'shop_missing' }
  const html = page.body.toString('utf8')
  const data = extractPage(html, page.url)
  const sheets = await Promise.all(data.stylesheets.slice(0, SHEETS).map((href) => quiet(scanFetch(href, { timeoutMs: 8000, accept: 'text/css', maxBytes: 2 << 20 }))))
  const css = [...sheets.map((s) => (s?.status === 200 ? s.body.toString('utf8') : '')), data.inlineCss].join('\n')
  const name = brandName(data).slice(0, 60) || null
  const room = (await countAssets(userId)) ?? MAX_ASSETS
  const fonts = brandFonts(css, data.fonts)
  const own = room < MAX_ASSETS - 3
  const [logo, head, body] = await Promise.all([
    own ? logoFor(userId, brandLogo(html, page.url), name ?? 'Logo') : null,
    own ? fontFor(userId, fonts[0], true) : null,
    own ? fontFor(userId, fonts[1], false) : null,
  ])
  return { ok: true, brand: { colors: brandColors(css, data.themeColor), fonts: [head ?? body, body], logo, name } }
}
