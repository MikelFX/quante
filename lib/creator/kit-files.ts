// Content Creator — which files may become a logo, a font or a graphic of a design. Pure: the page
// offers these types, the upload route checks them and the server reads the real type from the bytes.
import type { AssetSlot } from './kit.ts'

export const UPLOAD_KINDS = {
  logo: { maxBytes: 10 * 1024 * 1024, exts: ['png', 'jpg', 'webp'] },
  logoMotion: { maxBytes: 30 * 1024 * 1024, exts: ['gif', 'webm', 'mp4', 'mov', 'png'] },
  font: { maxBytes: 5 * 1024 * 1024, exts: ['ttf', 'otf'] },
  graphic: { maxBytes: 10 * 1024 * 1024, exts: ['png', 'jpg', 'webp'] },
} as const
export const uploadKind = (slot: AssetSlot) => UPLOAD_KINDS[slot === 'logo' || slot === 'logoMotion' || slot === 'font' ? slot : 'graphic']
export const EXT_MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', webm: 'video/webm', mp4: 'video/mp4', mov: 'video/quicktime', ttf: 'font/ttf', otf: 'font/otf',
}

/** The real type of a kit upload, from its first bytes. */
export function sniffKit(b: Uint8Array): keyof typeof EXT_MIME | null {
  const a = (s: number, e: number) => String.fromCharCode(...b.subarray(s, e))
  if (b.length < 12) return null
  if (b[0] === 0x89 && a(1, 4) === 'PNG') return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (a(0, 4) === 'RIFF' && a(8, 12) === 'WEBP') return 'webp'
  if (a(0, 4) === 'GIF8') return 'gif'
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm'
  if (a(4, 8) === 'ftyp') return a(8, 12) === 'qt  ' ? 'mov' : /^(avif|avis|heic|heix|mif1|msf1)$/.test(a(8, 12)) ? null : 'mp4'
  if (a(0, 4) === 'OTTO') return 'otf'
  if ((b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) || a(0, 4) === 'true') return 'ttf'
  return null
}

export const isKitUpload = (userId: string, path: unknown): path is string => {
  if (typeof path !== 'string' || !userId) return false
  const esc = userId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${esc}/in/[0-9a-f-]{36}\\.(png|jpg|webp|gif|webm|mp4|mov|ttf|otf)$`).test(path)
}
