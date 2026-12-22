// Content Creator — a user's own logos, fonts and graphics (server-only): checks what was uploaded,
// turns it into the files a design kit needs, and has graphics drawn by AI. Everything lives in the
// private bucket creator-kits under the owner's folder; other people only ever see what an owner
// published in the library, through signed links.
//
// Drawn graphics: one order (batch) = one price. The first picture sets the style, the rest are drawn
// "like this one". A picture whose background cannot be cut out is drawn once more on us; what still
// fails is refunded. The browser's polling moves an order forward (advanceBatch), the sweep finishes
// orders nobody is watching.
import 'server-only'
import { randomUUID } from 'crypto'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { debitCredits, refundDebit } from '@/lib/credits'
import { getHiggsfieldCredentialsFromEnv } from '@/lib/qads/media/providers/higgsfield'
import { getRequestStatus, submitMuseImage } from '@/lib/qads/media/providers/higgsfield/client'
import { parseFont } from './font-file'
import { aspectOf, graphicPrompt, graphicQuote, isCutOut, picturePrompt, type Picture } from './graphics'
import { EXT_MIME, sniffKit, uploadKind } from './kit-files'
import { bounds, borderColor, centreColor, crop, hasAlpha, inkFor, keyFor, keyOut, openMiddle, rgbOf, type Pixels } from './key'
import type { AssetSlot, GraphicSlot } from './kit'
import type { TypePlan } from './type-build'
import { download, pixels, probe, run, withTemp, writePng } from './media'
import { KIT_BUCKET, assetFiles, assetTable, assetsById, type AssetRow } from './asset-store'

/** Frames, end cards and photos may fill the whole picture, the rest only a part of it. */
const BIG: AssetSlot[] = ['frame', 'end', 'photo']
const stillMax = (slot: AssetSlot) => (BIG.includes(slot) ? 1920 : 1200)
const MOTION_MAX = 480
const MOTION_SECONDS = 6
const previewMax = (slot: AssetSlot) => (BIG.includes(slot) ? 1080 : 600)
const STUCK_MS = 15 * 60_000

const table = assetTable
const store = assetFiles

async function saveStill(bin: string, dir: string, userId: string, id: string, slot: AssetSlot, p: Pixels): Promise<{ path: string; preview_path: string } | null> {
  const png = await writePng(bin, dir, p, 'still')
  const webp = await writePng(bin, dir, p, 'preview', previewMax(slot))
  if (!png || !webp) return null
  const path = `${userId}/${id}.png`
  const preview_path = `${userId}/${id}-s.webp`
  const a = await store().upload(path, png, { contentType: 'image/png', upsert: true })
  const b = await store().upload(preview_path, webp, { contentType: 'image/webp', upsert: true })
  return a.error || b.error ? null : { path, preview_path }
}

// ─── Uploads ─────────────────────────────────────────────────────────────────────────────────────

export type AssetError = 'missing' | 'type' | 'size' | 'read' | 'font' | 'still' | 'empty' | 'save'
type Made = { ok: true; asset: AssetRow; missing?: string } | { ok: false; code: AssetError }

interface NewAsset { userId: string; slot: AssetSlot; name: string; cutOut: boolean; typed?: TypePlan }

/** Turns a checked upload into a ready asset. The raw file is always deleted. */
export async function createFromUpload(p: NewAsset & { path: string }): Promise<Made> {
  const { data } = await store().download(p.path)
  const made: Made = !data ? { ok: false, code: 'missing' } : data.size > uploadKind(p.slot).maxBytes ? { ok: false, code: 'size' } : await createFromBytes({ ...p, buf: Buffer.from(await data.arrayBuffer()) })
  await store().remove([p.path])
  return made
}

/** Turns a file into a ready asset: checked by what it is, not by its name. */
export async function createFromBytes(p: NewAsset & { buf: Buffer }): Promise<Made> {
  const id = randomUUID()
  const { buf } = p
  const made = await withTemp(async (dir, bin): Promise<{ row: Partial<AssetRow>; missing?: string } | AssetError> => {
    const kind = uploadKind(p.slot)
    if (buf.length > kind.maxBytes) return 'size'
    const ext = sniffKit(new Uint8Array(buf.subarray(0, 64)))
    if (!ext || !(kind.exts as readonly string[]).includes(ext)) return 'type'
    const raw = join(dir, `raw.${ext}`)
    await writeFile(raw, buf)

    if (p.slot === 'font') {
      const f = parseFont(new Uint8Array(buf))
      if (!f) return 'font'
      const path = `${p.userId}/${id}.${ext}`
      const { error } = await store().upload(path, buf, { contentType: EXT_MIME[ext], upsert: true })
      return error ? 'save' : { row: { name: p.name || f.name, path, mime: EXT_MIME[ext], font: f.metrics, ...(p.typed ? { data: { typed: p.typed } } : {}) }, missing: f.missing.join(' ') }
    }
    if (p.slot === 'logoMotion') return motionLogo(bin, dir, raw, ext, p.userId, id, p.cutOut)

    let px = await pixels(bin, dir, raw, stillMax(p.slot))
    if (!px) return 'read'
    if (p.slot !== 'end') {
      if (p.cutOut && !hasAlpha(px)) {
        // A frame's plain part is its middle, everything else stands on a plain background.
        const b = p.slot === 'frame' ? centreColor(px) : borderColor(px)
        if (b.share > 0.8) px = keyOut(px, b.color)
      }
      if (p.slot !== 'frame' && (p.slot !== 'photo' || p.cutOut)) {
        const b = bounds(px, 0)
        if (!b) return 'empty'
        px = crop(px, b)
      }
    }
    const files = await saveStill(bin, dir, p.userId, id, p.slot, px)
    return files ? { row: { ...files, mime: 'image/png', w: px.w, h: px.h, ink: inkFor(px) } } : 'save'
  })
  if (!made) return { ok: false, code: 'read' }
  if (typeof made === 'string') return { ok: false, code: made }
  const { data, error } = await table().insert({ id, user_id: p.userId, slot: p.slot, status: 'ready', ...made.row, name: (made.row.name || p.name).slice(0, 80) }).select('*').single()
  if (error || !data) return { ok: false, code: 'save' }
  return { ok: true, asset: data as AssetRow, ...(made.missing ? { missing: made.missing } : {}) }
}

/** GIF, WebM, MP4, MOV or animated PNG → a see-through WebM for our render + an animated WebP for browsers. */
async function motionLogo(bin: string, dir: string, raw: string, ext: string, userId: string, id: string, cutOut: boolean): Promise<{ row: Partial<AssetRow> } | AssetError> {
  // ffmpeg's own VP9 decoder drops the alpha plane; libvpx keeps it.
  const dec = ext === 'webm' ? ['-c:v', 'libvpx-vp9'] : ext === 'png' ? ['-f', 'apng'] : []
  const count = await run(bin, ['-hide_banner', '-loglevel', 'error', ...dec, '-i', raw, '-t', String(MOTION_SECONDS), '-map', '0:v:0', '-progress', 'pipe:2', '-f', 'null', '-'], 60_000)
  const seconds = Math.min(MOTION_SECONDS, Math.max(0, ...[...count.stderr.matchAll(/out_time_us=(\d+)/g)].map((m) => Number(m[1]) / 1e6)))
  const framesSeen = Math.max(0, ...[...count.stderr.matchAll(/frame=(\d+)/g)].map((m) => Number(m[1])))
  if (count.failed || framesSeen < 1) return 'read'
  if (framesSeen < 3 || seconds < 0.2) return 'still'

  // One look at the first frame decides whether a plain background goes away.
  const first = await pixels(bin, dir, raw, MOTION_MAX, dec)
  if (!first) return 'read'
  const chain: string[] = []
  if (cutOut && !hasAlpha(first)) {
    const b = borderColor(first)
    if (b.share > 0.8) {
      const hex = b.color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
      chain.push(`colorkey=0x${hex}:0.10:0.10`)
    }
  }
  // Where anything is ever visible: an empty border around a logo would make it tiny.
  const small = join(dir, 'look.raw')
  const p = await probe(bin, raw)
  if (!p || !(p.width > 0)) return 'read'
  const k = Math.min(1, 200 / Math.max(p.width, p.height))
  const sw = Math.max(2, Math.round(p.width * k))
  const sh = Math.max(2, Math.round(p.height * k))
  const look = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...dec, '-i', raw, '-t', String(MOTION_SECONDS), '-vf', ['format=rgba', ...chain, 'fps=6', `scale=${sw}:${sh}`, 'format=rgba'].join(','), '-f', 'rawvideo', small], 60_000)
  if (look.failed) return 'read'
  const buf = new Uint8Array(await readFile(small))
  const size = sw * sh * 4
  const union = new Uint8Array(size)
  for (let f = 0; f + size <= buf.length; f += size) for (let i = 3; i < size; i += 4) if (buf[f + i] > union[i]) union[i] = buf[f + i]
  const b = bounds({ data: union, w: sw, h: sh }, 0.01)
  if (!b) return 'empty'
  const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2)
  const cw = Math.min(p.width, Math.ceil(b.w / k)); const ch = Math.min(p.height, Math.ceil(b.h / k))
  chain.push(`crop=${cw}:${ch}:${Math.min(p.width - cw, Math.floor(b.x / k))}:${Math.min(p.height - ch, Math.floor(b.y / k))}`)
  const s = Math.min(1, MOTION_MAX / Math.max(cw, ch))
  const w = even(cw * s); const h = even(ch * s)
  const vf = ['format=rgba', ...chain, 'fps=30', `scale=${w}:${h}:flags=lanczos`]

  const webm = join(dir, 'logo.webm')
  const webp = join(dir, 'logo.webp')
  const a = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...dec, '-i', raw, '-t', String(MOTION_SECONDS), '-an', '-vf', [...vf, 'format=yuva420p'].join(','), '-c:v', 'libvpx-vp9', '-crf', '24', '-b:v', '0', '-row-mt', '1', '-cpu-used', '4', '-auto-alt-ref', '0', webm], 90_000)
  const c = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...dec, '-i', raw, '-t', String(MOTION_SECONDS), '-an', '-vf', [...vf.slice(0, -2), 'fps=20', `scale=${even(w * 0.75)}:${even(h * 0.75)}:flags=lanczos`, 'format=yuva420p'].join(','), '-c:v', 'libwebp_anim', '-quality', '78', '-loop', '0', webp], 90_000)
  if (a.failed || c.failed) return 'read'
  const path = `${userId}/${id}.webm`
  const preview_path = `${userId}/${id}-s.webp`
  const u1 = await store().upload(path, await readFile(webm), { contentType: 'video/webm', upsert: true })
  const u2 = await store().upload(preview_path, await readFile(webp), { contentType: 'image/webp', upsert: true })
  return u1.error || u2.error ? 'save' : { row: { path, preview_path, mime: 'video/webm', w, h, loop_s: Math.round(seconds * 100) / 100 } }
}

// ─── Graphics drawn by AI ────────────────────────────────────────────────────────────────────────

const GRAPHIC_REASON = 'creator_graphic'
const GRAPHIC_REFUND = 'creator_graphic_failed'

export type OrderResult =
  | { ok: true; batchId: string; credits: number }
  | { ok: false; status: number; code: string; balance?: number; needed?: number }

/** Orders graphics in one style. `like` = an own graphic whose style they should take. */
/** What a row's `prompt` holds. `picture` = ordered inside the editor, each one by itself. */
interface Order { idea?: string; style?: string; colors?: string[]; like?: string | null; picture?: Pick<Picture, 'cut' | 'aspect' | 'from'> }
const orderOf = (r: AssetRow): Order => { try { return JSON.parse(r.prompt ?? '{}') as Order } catch { return {} } }

interface Wanted { id: string; slot: AssetSlot; name: string; order: Order; key: string | null }
/** Reserves the price and writes the order down; nothing is drawn yet. */
async function place(userId: string, wanted: Wanted[]): Promise<OrderResult> {
  if (!getHiggsfieldCredentialsFromEnv()) return { ok: false, status: 503, code: 'not_ready' }
  const credits = graphicQuote(wanted.length)
  const batchId = randomUUID()
  const debit = await debitCredits(userId, credits, GRAPHIC_REASON, batchId)
  if (!debit.ok) return { ok: false, status: debit.error === 'rpc_error' ? 500 : 402, code: debit.error, balance: debit.balance, needed: credits }
  const { error } = await table().insert(wanted.map((w, seq) => ({
    id: w.id, user_id: userId, slot: w.slot, name: w.name.slice(0, 60), status: 'waiting', batch_id: batchId, seq, batch_credits: seq === 0 ? credits : 0, prompt: JSON.stringify(w.order), key_color: w.key,
  })))
  if (error) {
    await refundDebit(userId, batchId, GRAPHIC_REASON, GRAPHIC_REFUND)
    return { ok: false, status: 503, code: 'not_ready' }
  }
  return { ok: true, batchId, credits }
}

/** One or more parts of a design, drawn in one style. */
export async function orderGraphics(p: { userId: string; slots: GraphicSlot[]; idea: string; style: string; colors: string[]; like: string | null }): Promise<OrderResult> {
  const key = keyFor(p.colors)
  return place(p.userId, p.slots.map((slot) => ({ id: randomUUID(), slot, name: p.idea, order: { idea: p.idea, style: p.style, colors: p.colors, like: p.like }, key: isCutOut(slot) ? key.hex : null })))
}
/** Pictures the editor's AI asked for: drawn anew, or made of the owner's photo. */
export async function orderPictures(p: { userId: string; pictures: Picture[]; colors: string[] }): Promise<OrderResult> {
  const key = keyFor(p.colors)
  return place(p.userId, p.pictures.map((x) => ({ id: x.id, slot: x.slot, name: x.idea, order: { idea: x.idea, colors: p.colors, picture: { cut: x.cut, aspect: x.aspect, from: x.from } }, key: x.cut ? key.hex : null })))
}

async function rowsOf(batchId: string): Promise<AssetRow[]> {
  const { data } = await table().select('*').eq('batch_id', batchId).order('seq', { ascending: true })
  return (data ?? []) as AssetRow[]
}

const wins = async (id: string, from: AssetRow['status'], values: Record<string, unknown>) => {
  const { data } = await table().update({ ...values, claimed_at: new Date().toISOString() }).eq('id', id).eq('status', from).select('id').maybeSingle()
  return !!data
}

/** Moves an order as far as it can go now. Every step is claimed, so parallel calls are safe. */
export async function advanceBatch(batchId: string): Promise<void> {
  const creds = getHiggsfieldCredentialsFromEnv()
  const rows = await rowsOf(batchId)
  if (!rows.length) return
  const first = rows[0]
  const leadDone = first.status === 'ready' || first.status === 'failed'
  await Promise.all(rows.map(async (r) => {
    const age = Date.now() - Date.parse(r.claimed_at ?? r.created_at)
    if ((r.status === 'generating' || r.status === 'processing') && age > STUCK_MS) { await fail(r, r.status, 'The drawing took too long.'); return }
    const pic = orderOf(r).picture
    if (r.status === 'waiting' && creds && (r.seq === 0 || leadDone || pic)) {
      if (!(await wins(r.id, 'waiting', { status: 'processing' }))) return
      try {
        const ref = await styleReference(r, first)
        if (pic?.from && !ref) throw new Error('the photo is gone')
        const res = await submitMuseImage(creds, { prompt: promptOf(r, !!ref), aspect_ratio: pic?.aspect ?? aspectOf(r.slot as GraphicSlot), resolution: '2k', ...(ref ? { image_urls: [ref] } : {}) })
        await table().update({ status: 'generating', status_url: res.status_url }).eq('id', r.id)
      } catch (err) {
        console.error('[creator] graphic submit failed:', err instanceof Error ? err.message : err)
        await fail(r, 'processing', 'The drawing could not start.')
      }
      return
    }
    if (r.status === 'generating' && creds && r.status_url) {
      const st = await getRequestStatus(creds, r.status_url).catch(() => null)
      if (!st) return
      const s = st.status.toLowerCase()
      if (s === 'completed' && st.images?.[0]?.url) {
        if (!(await wins(r.id, 'generating', { status: 'processing' }))) return
        try { await finishDrawing(r, st.images[0].url) } catch (err) {
          console.error('[creator] graphic processing failed:', err instanceof Error ? err.message : err)
          await fail(r, 'processing', 'The drawing could not be processed.')
        }
      } else if (['failed', 'nsfw', 'canceled', 'cancelled'].includes(s)) await fail(r, 'generating', s === 'nsfw' ? 'The model refused this picture.' : 'The drawing failed.')
    }
  }))
  await settle(batchId)
}

function promptOf(r: AssetRow, like: boolean): string {
  const o = orderOf(r)
  const key = r.key_color ? keyFor(o.colors ?? []) : null
  if (o.picture) return picturePrompt({ idea: o.idea ?? '', cut: o.picture.cut, from: !!o.picture.from }, { colors: o.colors ?? [], key, second: r.attempt > 0 })
  return graphicPrompt(r.slot as GraphicSlot, { idea: o.idea ?? '', style: o.style ?? '', colors: o.colors ?? [], key, like, second: r.attempt > 0 })
}

/** The picture this one is made of, or whose style it takes: the order's first graphic, or the one the user named. */
async function styleReference(r: AssetRow, first: AssetRow): Promise<string | null> {
  const o = orderOf(r)
  let path = !o.picture && r.seq > 0 && first.status === 'ready' ? first.path : null
  const like = o.picture ? o.picture.from : o.like
  if (!path && like) path = (await assetsById(r.user_id, [like]))[like]?.path ?? null
  if (!path) return null
  return (await store().createSignedUrl(path, 3 * 3600)).data?.signedUrl ?? null
}

async function finishDrawing(r: AssetRow, url: string): Promise<void> {
  const u = new URL(url)
  if (u.protocol !== 'https:') throw new Error('unexpected result address')
  const res = await fetch(url, { signal: AbortSignal.timeout(40_000) })
  if (!res.ok) throw new Error(`result ${res.status}`)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (bytes.length > 30 * 1024 * 1024) throw new Error('result too big')
  const o = orderOf(r)
  const made = await withTemp(async (dir, bin): Promise<Partial<AssetRow> | 'again' | null> => {
    const file = join(dir, 'drawn')
    await writeFile(file, bytes)
    let px = await pixels(bin, dir, file, stillMax(r.slot))
    if (!px) return null
    if (r.key_color) {
      const b = borderColor(px)
      const want = rgbOf(r.key_color)
      const off = Math.hypot(b.color[0] - want[0], b.color[1] - want[1], b.color[2] - want[2])
      // The frame's own ornament may touch the edge, so its middle is the test.
      if (r.slot === 'frame') {
        px = keyOut(px, off < 160 && b.share > 0.4 ? b.color : want)
        if (openMiddle(px) < 0.9) return 'again'
      } else {
        if (b.share < 0.9 || off > 160) return 'again'
        px = keyOut(px, b.color)
        const box = bounds(px, 0)
        if (!box || box.w * box.h < px.w * px.h * 0.03) return 'again'
        px = crop(px, box)
      }
    }
    const files = await saveStill(bin, dir, r.user_id, r.id, r.slot, px)
    return files ? { ...files, mime: 'image/png', w: px.w, h: px.h, ink: inkFor(px, o.colors ?? []) } : null
  })
  if (made === 'again' && r.attempt < 1) {
    await table().update({ status: 'waiting', status_url: null, attempt: r.attempt + 1, claimed_at: null }).eq('id', r.id)
    return
  }
  if (!made || made === 'again') return fail(r, 'processing', 'The background could not be cut out.')
  await table().update({ ...made, status: 'ready', claimed_at: null }).eq('id', r.id).eq('status', 'processing')
}

async function fail(r: AssetRow, from: AssetRow['status'], error: string): Promise<void> {
  await table().update({ status: 'failed', error }).eq('id', r.id).eq('status', from)
}

/** Once every picture of an order is done, the failed share goes back — once. */
async function settle(batchId: string): Promise<void> {
  const rows = await rowsOf(batchId)
  if (!rows.length || rows[0].settled || rows.some((r) => r.status !== 'ready' && r.status !== 'failed')) return
  const { data: won } = await table().update({ settled: true }).eq('id', rows[0].id).eq('settled', false).select('id').maybeSingle()
  const failed = rows.filter((r) => r.status === 'failed').length
  if (!won || !failed) return
  await refundDebit(rows[0].user_id, batchId, GRAPHIC_REASON, GRAPHIC_REFUND, Math.ceil((rows[0].batch_credits * failed) / rows.length))
}

// ─── Upkeep ──────────────────────────────────────────────────────────────────────────────────────

/** Orders whose page was closed. */
export async function sweepGraphics(limit = 10): Promise<number> {
  const { data, error } = await table().select('batch_id').in('status', ['waiting', 'generating', 'processing']).lt('created_at', new Date(Date.now() - 3 * 60_000).toISOString()).limit(limit * 6)
  if (error || !data) return 0
  const ids = [...new Set(data.map((r) => r.batch_id as string).filter(Boolean))].slice(0, limit)
  for (const id of ids) await advanceBatch(id)
  return ids.length
}

/** Files of assets deleted a week ago (a draft may still be finalised with them until then) — never
 *  those a library listing uses. */
export async function sweepDeletedAssets(limit = 100): Promise<number> {
  const { data, error } = await table().select('id, path, preview_path').not('deleted_at', 'is', null).lt('deleted_at', new Date(Date.now() - 7 * 86_400_000).toISOString()).not('path', 'is', null).limit(limit)
  if (error || !data?.length) return 0
  let n = 0
  for (const r of data) {
    const { count, error: e } = await supabaseAdmin.from('creator_listings').select('id', { count: 'exact', head: true }).or(`snapshot->kitAssets->${r.id}.not.is.null,pending->kitAssets->${r.id}.not.is.null`)
    if (e || (count ?? 0) > 0) continue
    const { error: rm } = await store().remove([r.path, r.preview_path].filter((x): x is string => !!x))
    if (rm) continue
    await table().update({ path: null, preview_path: null }).eq('id', r.id)
    n++
  }
  return n
}
