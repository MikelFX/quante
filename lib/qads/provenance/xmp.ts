// Machine-readable AI marking of Qads outputs (EU AI Act Art. 50(2)), layer 1: the IPTC digital
// source type in an XMP packet, written into the file's own container — PNG iTXt chunk, JPEG APP1
// segment, WebP "XMP " chunk (+ the VP8X flag), MP4/MOV top-level uuid box. Pure: no I/O, no native
// code, so it always runs. The C2PA manifest (layer 2, ./c2pa.ts) is signed over these bytes
// afterwards — never write XMP after signing, it would break the manifest's hash.

export const IPTC_TRAINED = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'
export const IPTC_COMPOSITE = 'http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia'

/** generated = the model made it (a Higgsfield result, a preview of one); composite = our own
 *  pass put AI media together with other things (voice-over + music, burned text, a logo). */
export type AiSource = 'generated' | 'composite'

export const sourceTypeUri = (source: AiSource): string => (source === 'composite' ? IPTC_COMPOSITE : IPTC_TRAINED)

export function aiXmpPacket(source: AiSource): string {
  return [
    '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about=""',
    ' xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"',
    ' xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
    ` Iptc4xmpExt:DigitalSourceType="${sourceTypeUri(source)}"`,
    ' xmp:CreatorTool="AssetraDigital Ads"/>',
    '</rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n')
}

/** The marked file, or null when the format isn't one we write (or the bytes aren't what the type
 *  says) — the caller then keeps the file as it was. */
export function embedAiXmp(buf: Buffer, mimeType: string, source: AiSource): Buffer | null {
  const xmp = Buffer.from(aiXmpPacket(source), 'utf8')
  switch (mimeType.toLowerCase()) {
    case 'image/png': return embedPng(buf, xmp)
    case 'image/jpeg':
    case 'image/jpg': return embedJpeg(buf, xmp)
    case 'image/webp': return embedWebp(buf, xmp)
    case 'video/mp4':
    case 'video/quicktime': return embedBmff(buf, xmp)
    default: return null
  }
}

/** What a file we marked before says it is: 'composite' when its XMP says so, else 'generated'
 *  (also for a file from before marking — AI-made, which is what must be said, holds either way). */
export const aiSourceOf = (buf: Buffer): AiSource => (readDigitalSourceType(buf) === IPTC_COMPOSITE ? 'composite' : 'generated')

/** The DigitalSourceType URI of the first XMP packet that carries one, else null. */
export function readDigitalSourceType(buf: Buffer): string | null {
  const name = 'Iptc4xmpExt:DigitalSourceType'
  let at = buf.indexOf(name)
  while (at >= 0) {
    const tail = buf.toString('latin1', at + name.length, at + name.length + 200)
    const m = /^\s*=\s*"([^"]+)"/.exec(tail) ?? /^\s*>\s*([^<\s]+)\s*</.exec(tail)
    if (m) return m[1]
    at = buf.indexOf(name, at + name.length)
  }
  return null
}

// ─── PNG ─────────────────────────────────────────────────────────────

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PNG_XMP_KEY = 'XML:com.adobe.xmp'

let CRC_TABLE: Uint32Array | null = null
function crc32(data: Buffer): number {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      CRC_TABLE[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, crc])
}

function embedPng(buf: Buffer, xmp: Buffer): Buffer | null {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIG)) return null
  // iTXt: keyword, NUL, compression flag 0, method 0, empty language tag + NUL, empty translated keyword + NUL, text.
  const itxt = pngChunk('iTXt', Buffer.concat([Buffer.from(PNG_XMP_KEY + '\0\0\0\0\0', 'latin1'), xmp]))
  const parts: Buffer[] = [PNG_SIG]
  let off = 8
  let placed = false
  let ended = false
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('latin1', off + 4, off + 8)
    const end = off + 12 + len
    if (end > buf.length) return null
    const oldXmp = type === 'iTXt' && buf.toString('latin1', off + 8, off + 9 + PNG_XMP_KEY.length) === PNG_XMP_KEY + '\0'
    if (!oldXmp) parts.push(buf.subarray(off, end))
    // Right after the header: before any image data, where every reader looks.
    if (type === 'IHDR') { parts.push(itxt); placed = true }
    off = end
    if (type === 'IEND') { ended = true; break }
  }
  return placed && ended ? Buffer.concat(parts) : null
}

// ─── JPEG ────────────────────────────────────────────────────────────

const JPEG_XMP_NS = Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1')

function embedJpeg(buf: Buffer, xmp: Buffer): Buffer | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  const payload = Buffer.concat([JPEG_XMP_NS, xmp])
  if (payload.length + 2 > 0xffff) return null
  const head = Buffer.from([0xff, 0xe1, 0, 0])
  head.writeUInt16BE(payload.length + 2, 2)
  const app1 = Buffer.concat([head, payload])
  // Walk the leading APPn / COM segments: drop an old XMP packet, keep JFIF and Exif first.
  const kept: Buffer[] = []
  let insertAt = 0
  let off = 2
  while (off + 4 <= buf.length && buf[off] === 0xff) {
    const marker = buf[off + 1]
    if (!((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe)) break
    const len = buf.readUInt16BE(off + 2)
    const end = off + 2 + len
    if (len < 2 || end > buf.length) return null
    const oldXmp = marker === 0xe1 && buf.subarray(off + 4, off + 4 + JPEG_XMP_NS.length).equals(JPEG_XMP_NS)
    if (!oldXmp) {
      kept.push(buf.subarray(off, end))
      const exif = marker === 0xe1 && buf.toString('latin1', off + 4, off + 10) === 'Exif\0\0'
      if (marker === 0xe0 || exif) insertAt = kept.length
    }
    off = end
  }
  kept.splice(insertAt, 0, app1)
  return Buffer.concat([buf.subarray(0, 2), ...kept, buf.subarray(off)])
}

// ─── WebP ────────────────────────────────────────────────────────────

interface RiffChunk { fourcc: string; data: Buffer }

function embedWebp(buf: Buffer, xmp: Buffer): Buffer | null {
  if (buf.length < 20 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') return null
  const riffEnd = Math.min(buf.length, 8 + buf.readUInt32LE(4))
  const chunks: RiffChunk[] = []
  let off = 12
  while (off + 8 <= riffEnd) {
    const fourcc = buf.toString('latin1', off, off + 4)
    const size = buf.readUInt32LE(off + 4)
    const start = off + 8
    if (start + size > riffEnd) return null
    if (fourcc !== 'XMP ') chunks.push({ fourcc, data: buf.subarray(start, start + size) })
    off = start + size + (size & 1)
  }
  if (!chunks.length) return null
  const ext = chunks.findIndex((c) => c.fourcc === 'VP8X')
  if (ext >= 0) {
    const data = Buffer.from(chunks[ext].data)
    if (data.length < 10) return null
    data[0] |= 0x04 // the XMP flag
    chunks[ext] = { fourcc: 'VP8X', data }
  } else {
    // A simple WebP: it needs the extended header (with the canvas size) before it may carry XMP.
    const size = simpleWebpSize(chunks[0])
    if (!size) return null
    const data = Buffer.alloc(10)
    data[0] = 0x04 | (size.alpha ? 0x10 : 0)
    data.writeUIntLE(size.width - 1, 4, 3)
    data.writeUIntLE(size.height - 1, 7, 3)
    chunks.unshift({ fourcc: 'VP8X', data })
  }
  chunks.push({ fourcc: 'XMP ', data: xmp })
  const body = Buffer.concat(chunks.map((c) => {
    const head = Buffer.alloc(8)
    head.write(c.fourcc, 0, 'latin1')
    head.writeUInt32LE(c.data.length, 4)
    return c.data.length & 1 ? Buffer.concat([head, c.data, Buffer.alloc(1)]) : Buffer.concat([head, c.data])
  }))
  const riff = Buffer.alloc(12)
  riff.write('RIFF', 0, 'latin1')
  riff.writeUInt32LE(4 + body.length, 4)
  riff.write('WEBP', 8, 'latin1')
  return Buffer.concat([riff, body])
}

function simpleWebpSize(c: RiffChunk): { width: number; height: number; alpha: boolean } | null {
  const d = c.data
  if (c.fourcc === 'VP8 ' && d.length >= 10 && d[3] === 0x9d && d[4] === 0x01 && d[5] === 0x2a) {
    const width = d.readUInt16LE(6) & 0x3fff
    const height = d.readUInt16LE(8) & 0x3fff
    return width && height ? { width, height, alpha: false } : null
  }
  if (c.fourcc === 'VP8L' && d.length >= 5 && d[0] === 0x2f) {
    const bits = d.readUInt32LE(1)
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, alpha: ((bits >>> 28) & 1) === 1 }
  }
  return null
}

// ─── MP4 / MOV (ISO base media) ──────────────────────────────────────

const XMP_UUID = Buffer.from('be7acfcb97a942e89c71999491e3afac', 'hex')

function embedBmff(buf: Buffer, xmp: Buffer): Buffer | null {
  const boxes: { type: string; start: number; size: number; header: number; toEnd: boolean }[] = []
  let off = 0
  while (off + 8 <= buf.length) {
    let size = buf.readUInt32BE(off)
    const type = buf.toString('latin1', off + 4, off + 8)
    let header = 8
    const toEnd = size === 0
    if (size === 1) {
      if (off + 16 > buf.length) return null
      const big = buf.readBigUInt64BE(off + 8)
      if (big > BigInt(buf.length - off)) return null
      size = Number(big)
      header = 16
    } else if (toEnd) {
      size = buf.length - off
    }
    if (size < header || off + size > buf.length) return null
    boxes.push({ type, start: off, size, header, toEnd })
    off += size
  }
  if (off !== buf.length || !boxes.some((b) => b.type === 'moov') || !/^[\x20-\x7e]{4}$/.test(boxes[0]?.type ?? '')) return null
  // Media offsets in moov are absolute, so nothing before the last mdat may move: an old XMP box is
  // dropped only when it sits after all media data, otherwise it stays and ours goes after it.
  const lastMdat = boxes.reduce((at, b, i) => (b.type === 'mdat' ? i : at), -1)
  const parts: Buffer[] = []
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    const oldXmp = b.type === 'uuid' && b.size >= b.header + 16 && buf.subarray(b.start + b.header, b.start + b.header + 16).equals(XMP_UUID)
    if (oldXmp && i > lastMdat) continue
    let box = buf.subarray(b.start, b.start + b.size)
    if (b.toEnd) {
      // "Runs to the end of the file" would swallow the box we add: give it its real size. One
      // that doesn't fit 32 bits would need a longer header, which moves the media — leave it.
      if (b.size > 0xffffffff) return null
      box = Buffer.from(box)
      box.writeUInt32BE(b.size, 0)
    }
    parts.push(box)
  }
  const head = Buffer.alloc(8)
  head.writeUInt32BE(8 + 16 + xmp.length, 0)
  head.write('uuid', 4, 'latin1')
  parts.push(Buffer.concat([head, XMP_UUID, xmp]))
  return Buffer.concat(parts)
}
