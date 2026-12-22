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
import { readFile, stat, writeFile } from 'fs/promises'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { debitCredits, refundDebit } from '@/lib/credits'
import { getHiggsfieldCredentialsFromEnv } from '@/lib/qads/media/providers/higgsfield'
import { getRequestStatus, submitMuseImage } from '@/lib/qads/media/providers/higgsfield/client'
import { parseFont } from './font-file'
import { aspectOf, graphicPrompt, graphicQuote, isCutOut } from './graphics'
import { EXT_MIME, sniffKit, uploadKind } from './kit-files'
import { bounds, borderColor, centreColor, crop, hasAlpha, inkFor, keyFor, keyOut, openMiddle, rgbOf, type Pixels } from './key'
import type { AssetSlot, GraphicSlot } from './kit'
import { download, probe, run, withTemp } from './media'
import type { SavedAsset, SavedAssets } from './model'

export const KIT_BUCKET = 'creator-kits'
export const MAX_ASSETS = 200
/** Frames and end cards fill the whole picture, the rest only a part of it. */
const stillMax = (slot: AssetSlot) => (slot === 'frame' || slot === 'end' ? 1920 : 1200)
const MOTION_MAX = 480
const MOTION_SECONDS = 6
const PREVIEW_MAX = 480
const STUCK_MS = 15 * 60_000

export interface AssetRow {
  id: string; user_id: string; slot: AssetSlot; name: string; status: 'waiting' | 'generating' | 'processing' | 'ready' | 'failed'
  path: string | null; preview_path: string | null; mime: string | null; w: number; h: number; loop_s: number; ink: string | null
  font: SavedAsset['font'] | null; prompt: string | null; key_color: string | null; status_url: string | null
  batch_id: string | null; seq: number; attempt: number; batch_credits: number; settled: boolean; error: string | null; claimed_at: string | null; created_at: string
}

const table = () => supabaseAdmin.from('creator_assets')
const store = () => supabaseAdmin.storage.from(KIT_BUCKET)

export const savedAsset = (r: AssetRow): SavedAsset => ({
  id: r.id, slot: r.slot, name: r.name, w: r.w, h: r.h, path: r.path ?? '', preview: r.preview_path,
  ...(r.loop_s > 0 ? { loop: Number(r.loop_s) } : {}), ...(r.ink ? { ink: r.ink } : {}), ...(r.font ? { font: r.font } : {}),
})

/** The caller's finished assets; `ready: false` = the second migration has not been run. */
export async function listAssets(userId: string): Promise<{ rows: AssetRow[]; ready: boolean }> {
  const { data, error } = await table().select('*').eq('user_id', userId).is('deleted_at', null).order('created_at', { ascending: false }).limit(MAX_ASSETS)
  return { rows: (data ?? []) as AssetRow[], ready: !error }
}

/** How many files the caller keeps; null = the second migration has not been run. */
export async function countAssets(userId: string): Promise<number | null> {
  const { count, error } = await table().select('id', { count: 'exact', head: true }).eq('user_id', userId).is('deleted_at', null).neq('status', 'failed')
  return error ? null : count ?? 0
}

/** An asset as the editor's shelves show it, also while it is being drawn. */
export interface AssetItem extends Omit<SavedAsset, 'path' | 'preview'> { status: AssetRow['status']; batch: string | null; error: string | null; url: string | null }
const itemOf = (r: AssetRow, views: Awaited<ReturnType<typeof assetViews>>): AssetItem => {
  const { path: _p, preview: _v, ...a } = savedAsset(r)
  return { ...a, status: r.status, batch: r.batch_id, error: r.error, url: views[r.id]?.url ?? null }
}
export const assetItem = async (r: AssetRow) => itemOf(r, await assetViews([savedAsset(r)]))
export async function assetList(userId: string): Promise<{ items: AssetItem[]; ready: boolean }> {
  const { rows, ready } = await listAssets(userId)
  // A failed drawing is worth showing while its order is fresh, not for ever.
  const shown = rows.filter((r) => r.status !== 'failed' || Date.now() - Date.parse(r.created_at) < 3_600_000)
  const views = await assetViews(shown.filter((r) => r.status === 'ready').map(savedAsset))
  return { items: shown.map((r) => itemOf(r, views)), ready }
}

/** Deleted for the owner at once; the files go a week later (sweepDeletedAssets). */
export async function deleteAsset(userId: string, id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return false
  const { data } = await table().update({ deleted_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).is('deleted_at', null).in('status', ['ready', 'failed']).select('id').maybeSingle()
  return !!data
}

/** Exactly the assets a kit names, only the caller's own and finished ones. */
export async function assetsById(userId: string, ids: string[]): Promise<SavedAssets> {
  const clean = [...new Set(ids)].filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 20)
  if (!clean.length) return {}
  const { data } = await table().select('*').eq('user_id', userId).eq('status', 'ready').is('deleted_at', null).in('id', clean)
  return Object.fromEntries(((data ?? []) as AssetRow[]).map((r) => [r.id, savedAsset(r)]))
}

/** Ids a kit from the browser mentions, wherever they stand. */
export function mentionedAssets(kit: unknown): string[] {
  const out: string[] = []
  const walk = (v: unknown, depth: number) => {
    if (typeof v === 'string') { if (/^[0-9a-f-]{36}$/.test(v)) out.push(v) } else if (v && typeof v === 'object' && depth < 3) Object.values(v).forEach((x) => walk(x, depth + 1))
  }
  walk(kit, 0)
  return out
}

/** What the browser needs to draw them: signed links (1 h), light previews; fonts as the file itself. */
export async function assetViews(assets: SavedAsset[]): Promise<Record<string, Omit<SavedAsset, 'path' | 'preview'> & { url: string }>> {
  const path = (a: SavedAsset) => (a.slot === 'font' ? a.path : a.preview ?? a.path)
  const list = assets.filter((a) => path(a))
  if (!list.length) return {}
  const { data } = await store().createSignedUrls(list.map(path), 3600)
  const out: Record<string, Omit<SavedAsset, 'path' | 'preview'> & { url: string }> = {}
  list.forEach((a, i) => {
    const url = data?.[i]?.signedUrl
    if (!url) return
    const { path: _p, preview: _v, ...rest } = a
    out[a.id] = { ...rest, url }
  })
  return out
}

// ─── Pixels in and out of ffmpeg ─────────────────────────────────────────────────────────────────

async function pixels(bin: string, dir: string, file: string, max: number, extra: string[] = []): Promise<Pixels | null> {
  const p = await probe(bin, file)
  if (!p || !(p.width > 0) || p.width * p.height > 60_000_000) return null
  const k = Math.min(1, max / Math.max(p.width, p.height))
  const w = Math.max(1, Math.round(p.width * k))
  const h = Math.max(1, Math.round(p.height * k))
  const out = join(dir, `px-${randomUUID()}.raw`)
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...extra, '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=lanczos,format=rgba`, '-f', 'rawvideo', out], 40_000)
  if (r.failed) return null
  const data = new Uint8Array(await readFile(out))
  return data.length === w * h * 4 ? { data, w, h } : null
}

async function writePng(bin: string, dir: string, p: Pixels, name: string, max?: number): Promise<Buffer | null> {
  const raw = join(dir, `${name}.raw`)
  const out = join(dir, `${name}.${max ? 'webp' : 'png'}`)
  await writeFile(raw, p.data)
  const k = max ? Math.min(1, max / Math.max(p.w, p.h)) : 1
  const vf = k < 1 ? ['-vf', `scale=${Math.max(1, Math.round(p.w * k))}:-1:flags=lanczos`] : []
  const enc = max ? ['-c:v', 'libwebp', '-quality', '86', '-pix_fmt', 'yuva420p'] : []
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${p.w}x${p.h}`, '-i', raw, ...vf, '-frames:v', '1', ...enc, out], 40_000)
  return r.failed ? null : readFile(out)
}

async function saveStill(bin: string, dir: string, userId: string, id: string, p: Pixels): Promise<{ path: string; preview_path: string } | null> {
  const png = await writePng(bin, dir, p, 'still')
  const webp = await writePng(bin, dir, p, 'preview', PREVIEW_MAX)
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

/** Turns a checked upload into a ready asset. The raw file is always deleted. */
export async function createFromUpload(p: { userId: string; path: string; slot: AssetSlot; name: string; cutOut: boolean }): Promise<Made> {
  const id = randomUUID()
  const made = await withTemp(async (dir, bin): Promise<{ row: Partial<AssetRow>; missing?: string } | AssetError> => {
    const kind = uploadKind(p.slot)
    const raw = await download(KIT_BUCKET, p.path, dir, `raw.${p.path.split('.').pop()}`)
    if (!raw) return 'missing'
    if ((await stat(raw)).size > kind.maxBytes) return 'size'
    const buf = await readFile(raw)
    const ext = sniffKit(new Uint8Array(buf.subarray(0, 64)))
    if (!ext || !(kind.exts as readonly string[]).includes(ext)) return 'type'

    if (p.slot === 'font') {
      const f = parseFont(new Uint8Array(buf))
      if (!f) return 'font'
      const path = `${p.userId}/${id}.${ext}`
      const { error } = await store().upload(path, buf, { contentType: EXT_MIME[ext], upsert: true })
      return error ? 'save' : { row: { name: p.name || f.name, path, mime: EXT_MIME[ext], font: f.metrics }, missing: f.missing.join(' ') }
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
      if (p.slot !== 'frame') {
        const b = bounds(px, 0)
        if (!b) return 'empty'
        px = crop(px, b)
      }
    }
    const files = await saveStill(bin, dir, p.userId, id, px)
    return files ? { row: { ...files, mime: 'image/png', w: px.w, h: px.h, ink: inkFor(px) } } : 'save'
  })
  await store().remove([p.path])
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
export async function orderGraphics(p: { userId: string; slots: GraphicSlot[]; idea: string; style: string; colors: string[]; like: string | null }): Promise<OrderResult> {
  if (!getHiggsfieldCredentialsFromEnv()) return { ok: false, status: 503, code: 'not_ready' }
  const credits = graphicQuote(p.slots.length)
  const batchId = randomUUID()
  const debit = await debitCredits(p.userId, credits, GRAPHIC_REASON, batchId)
  if (!debit.ok) return { ok: false, status: debit.error === 'rpc_error' ? 500 : 402, code: debit.error, balance: debit.balance, needed: credits }
  const key = keyFor(p.colors)
  const rows = p.slots.map((slot, seq) => ({
    id: randomUUID(), user_id: p.userId, slot, name: p.idea.slice(0, 60), status: 'waiting', batch_id: batchId, seq, batch_credits: seq === 0 ? credits : 0,
    prompt: JSON.stringify({ idea: p.idea, style: p.style, colors: p.colors, like: p.like }), key_color: isCutOut(slot) ? key.hex : null,
  }))
  const { error } = await table().insert(rows)
  if (error) {
    await refundDebit(p.userId, batchId, GRAPHIC_REASON, GRAPHIC_REFUND)
    return { ok: false, status: 503, code: 'not_ready' }
  }
  return { ok: true, batchId, credits }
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
    if (r.status === 'waiting' && creds && (r.seq === 0 || leadDone)) {
      if (!(await wins(r.id, 'waiting', { status: 'processing' }))) return
      try {
        const ref = await styleReference(r, first)
        const res = await submitMuseImage(creds, { prompt: promptOf(r, !!ref), aspect_ratio: aspectOf(r.slot as GraphicSlot), resolution: '2k', ...(ref ? { image_urls: [ref] } : {}) })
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
  const o = JSON.parse(r.prompt ?? '{}') as { idea?: string; style?: string; colors?: string[] }
  const key = r.key_color ? keyFor(o.colors ?? []) : null
  return graphicPrompt(r.slot as GraphicSlot, { idea: o.idea ?? '', style: o.style ?? '', colors: o.colors ?? [], key, like, second: r.attempt > 0 })
}

/** The picture whose style this one takes: the order's first graphic, or the one the user named. */
async function styleReference(r: AssetRow, first: AssetRow): Promise<string | null> {
  let path = r.seq > 0 && first.status === 'ready' ? first.path : null
  const like = (JSON.parse(r.prompt ?? '{}') as { like?: string | null }).like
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
  const o = JSON.parse(r.prompt ?? '{}') as { colors?: string[] }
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
    const files = await saveStill(bin, dir, r.user_id, r.id, px)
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
