// Content Creator → the Studio (server-only): elements put into one's own shop in one step, and the
// shop dressed in the Brand kit. Everything is a DRAFT version of the shop, like any edit in the
// Studio: shoppers see it only after the owner publishes. Files are copied to the shop's own public
// storage, because what one makes here is not kept.
import 'server-only'
import { randomUUID } from 'crypto'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { assetsBase, getBrandKit, saveBrandKit } from '@/lib/brand-kit/store'
import { MAX_PHOTOS } from '@/lib/brand-kit/model'
import { debitUnlessAgency, refundDebit } from '@/lib/credits'
import { isAgencyUser } from '@/lib/tier'
import { askElementEdit } from '@/lib/editor/ai'
import { orderStoreFiles, runElementEdit, type ContextFile } from '@/lib/editor/element-edit'
import { parsesCleanly } from '@/lib/editor/oid'
import { loadLatestVersion, saveVersion, workingFiles, type VersionRow } from '@/lib/qgent/shop'
import { markAiOutput } from '@/lib/qads/provenance/mark'
import { PLATFORM_LOCKED_FILES, filterAiStoreFiles, isAllowedStorePath } from '@/lib/store-template/build'
import { withTokenClasses } from '@/lib/store-template/style-codemod'
import { CONFIG_FILE, readTheme, writeTheme } from '@/lib/store-theme'
import { autoDeployCodeVersion } from '@/app/api/quante/iterate/deploy'
import { reserveUpload } from '@/app/api/upload/_lib/quota'
import { sensitiveReasons } from '@ad/qgent/shop'
import type { CodeVersionFiles } from '@/types/store-code'
import { KIT_BUCKET, drawnByAi } from './asset-store'
import { kitAssetIds, libraryFont, type DesignKit } from './kit'
import { probe, run, withTemp } from './media'
import type { SavedAssets } from './model'
import { toCredits } from './pricing'
import { renderDesign, type RenderInput } from './render'
import { fontStack, homeFile, pictureSection, placeOnHome, restyleRequest, shopColors, withShopFonts, type Place, type ShopFont } from './shop-look'

const BUCKET = 'store-assets'
/** Public like the shop's photos: a shop loads its font from here. In migration-creator-designs.sql. */
const FONT_BUCKET = 'store-fonts'
const DAILY = { maxFiles: 200, maxBytes: 500 * 1024 * 1024 }
const CSS_FILE = 'styles/store.css'

export type ShopCode = 'shop_gone' | 'empty' | 'shop_full' | 'shop_home' | 'shop_theme' | 'shop_font' | 'shop_changed' | 'quota' | 'shop_ai' | 'other' | 'insufficient_credits' | 'billing_hold' | 'rpc_error' | 'rate_limited'
export type ShopResult = { ok: true; url: string; said?: string } | { ok: false; status: number; code: ShopCode; balance?: number; needed?: number }
const no = (status: number, code: ShopCode): ShopResult => ({ ok: false, status, code })
type Project = { id: string; name: string | null }

// ─── Which shops ─────────────────────────────────────────────────────────────────────────────────
/** The caller's shops made in the Studio, the last touched first. */
export async function myShops(userId: string): Promise<{ id: string; name: string }[]> {
  const { data } = await supabaseAdmin.from('projects').select('id, name').eq('user_id', userId).neq('status', 'archived').order('updated_at', { ascending: false }).limit(30)
  const list = (data ?? []) as Project[]
  if (!list.length) return []
  const { data: made } = await supabaseAdmin.from('code_versions').select('project_id').in('project_id', list.map((p) => p.id)).eq('version_no', 1)
  const has = new Set((made ?? []).map((r) => (r as { project_id: string }).project_id))
  return list.filter((p) => has.has(p.id)).map((p) => ({ id: p.id, name: p.name || 'Shop' }))
}

// Claude Opus 5.5: $4 input / $20 output per million tokens (Anthropic model table, checked
// 2026-12-22). A whole shop is up to CONTEXT_CHARS of code; thinking is billed as output.
const OPUS = { inUsdPerM: 4, outUsdPerM: 20 } as const
const CONTEXT_CHARS = 250_000
export const RESTYLE_BUDGET = { inTokens: 80_000, outTokens: 30_000 } as const
export const restyleQuote = () => toCredits((RESTYLE_BUDGET.inTokens * OPUS.inUsdPerM + RESTYLE_BUDGET.outTokens * OPUS.outUsdPerM) / 1_000_000)
/** What the owner pays: work on a shop is included in Agency. */
export const restylePrice = async (userId: string) => ((await isAgencyUser(userId)) ? 0 : restyleQuote())

/** A new draft version and its build. A build that did not start is no failure: the Studio starts it. */
async function draft(p: Project, userId: string, latest: VersionRow, files: CodeVersionFiles, label: string, id?: string): Promise<'ok' | 'shop_changed' | 'other'> {
  const saved = await saveVersion(p.id, userId, latest, files, label, id)
  if (!saved.ok) return saved.conflict ? 'shop_changed' : 'other'
  await autoDeployCodeVersion({ projectId: p.id, projectName: p.name, userId, files, version: { id: saved.id, version_no: saved.version_no }, logTag: 'creator' })
    .catch((err) => console.error('[creator] shop build did not start:', err instanceof Error ? err.message : err))
  return 'ok'
}

// ─── A picture into the shop ─────────────────────────────────────────────────────────────────────
/** A light file for a web page: webp keeps the see-through parts. */
async function forWeb(data: Buffer, ai: boolean): Promise<{ data: Buffer; w: number; h: number } | null> {
  const made = await withTemp(async (dir, bin) => {
    const [from, to] = [join(dir, 'in.png'), join(dir, 'out.webp')]
    await writeFile(from, data)
    const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', from, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86', '-compression_level', '4', to], 40_000)
    const size = r.failed ? null : await probe(bin, from)
    return size ? { data: await readFile(to), w: size.width, h: size.height } : null
  })
  return made && (ai ? { ...made, data: await markAiOutput(made.data, 'image/webp', 'composite') } : made)
}

export async function putIntoShop(p: { project: Project; input: RenderInput; place: Place; name: string }): Promise<ShopResult> {
  const { project, input, place, name } = p
  const { userId } = input
  const small = input.kind === 'pick'
  const [made, ai, latest] = await Promise.all([renderDesign(input), drawnByAi(userId, kitAssetIds(input.kit)), loadLatestVersion(project.id)])
  if (!made.ok) return no(made.code === 'empty' ? 400 : 500, made.code)
  if (!latest) return no(404, 'shop_gone')
  const file = await forWeb(made.data, ai)
  if (!file) return no(500, 'other')
  const path = `${userId}/${project.id}/creator-${randomUUID()}.webp`
  const url = `${assetsBase()}${path}`
  // Where it goes is settled before anything is stored.
  let files: CodeVersionFiles | null = null
  if (place !== 'photos') {
    const at = homeFile(latest.files)
    const home = latest.files[at]
    const next = typeof home === 'string' ? placeOnHome(home, pictureSection({ url, name, w: file.w, h: file.h, small }), place) : null
    if (!next || !filterAiStoreFiles({ [at]: next }).files[at]) return no(422, 'shop_home')
    files = { ...latest.files, [at]: next }
  }
  const kit = await getBrandKit(project.id, userId)
  if (place === 'photos' && kit.kit.photos.length >= MAX_PHOTOS) return no(409, 'shop_full')
  const room = await reserveUpload(userId, BUCKET, file.data.length, DAILY, userId)
  if (!room.ok) return no(room.status, 'quota')
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, file.data, { contentType: 'image/webp', cacheControl: '31536000' })
  if (error) { console.error('[creator] shop picture not stored:', error.message); await room.release(); return no(500, 'other') }
  const undo = async () => { await supabaseAdmin.storage.from(BUCKET).remove([path]); await room.release() }
  if (files) {
    const r = await draft(project, userId, latest, files, `Creator: ${name}`)
    if (r !== 'ok') { await undo(); return no(r === 'shop_changed' ? 409 : 500, r) }
  }
  // Among the shop's photos as well, so that it can be used again in Edit and in ads.
  const kept = kit.ready && kit.kit.photos.length < MAX_PHOTOS && (await saveBrandKit(project.id, userId, { ...kit.kit, photos: [...kit.kit.photos, url] })).ok
  if (!files && !kept) { await undo(); return no(500, 'other') }
  return { ok: true, url: files ? `/project/${project.id}` : `/project/${project.id}?tab=edit` }
}

// ─── The Brand kit on a shop ─────────────────────────────────────────────────────────────────────
/** An own font where the shop can load it. The same font is stored once per shop. */
async function shopFont(userId: string, projectId: string, id: string, assets: SavedAssets): Promise<ShopFont | null> {
  const lib = libraryFont(id)
  if (lib) return { name: lib.name }
  const a = assets[id]
  if (!a?.path) return null
  const { data } = await supabaseAdmin.storage.from(KIT_BUCKET).download(a.path)
  if (!data) return null
  const otf = a.path.endsWith('.otf')
  const path = `${userId}/${projectId}/${id}.${otf ? 'otf' : 'ttf'}`
  const { error } = await supabaseAdmin.storage.from(FONT_BUCKET).upload(path, Buffer.from(await data.arrayBuffer()), { contentType: otf ? 'font/otf' : 'font/ttf', cacheControl: '31536000', upsert: true })
  if (error) { console.error('[creator] shop font not stored:', error.message); return null }
  return { id, otf, url: supabaseAdmin.storage.from(FONT_BUCKET).getPublicUrl(path).data.publicUrl }
}

/** The shop's files with the kit's colours and fonts in its theme. Free, no AI. */
async function dressed(userId: string, project: Project, files: CodeVersionFiles, kit: DesignKit, assets: SavedAssets): Promise<{ files: CodeVersionFiles; loaded: ShopFont[]; fonts: [string, string]; colors: ReturnType<typeof shopColors> } | ShopCode> {
  const config = files[CONFIG_FILE]
  const now = typeof config === 'string' ? readTheme(config) : null
  if (!now) return 'shop_theme'
  const [head, body] = [await shopFont(userId, project.id, kit.fonts[0], assets), await shopFont(userId, project.id, kit.fonts[1], assets)]
  const [h, b] = [head && fontStack(head), body && fontStack(body)]
  if (!head || !body || !h || !b) return 'shop_font'
  const colors = shopColors(kit.colors)
  const next = writeTheme(config as string, { colors, fonts: { heading: h, body: b }, radius: now.radius })
  const css = workingFiles(files)[CSS_FILE] ?? files[CSS_FILE] ?? '@import "tailwindcss";\n'
  if (!next) return 'shop_theme'
  const out = { [CONFIG_FILE]: next, [CSS_FILE]: withShopFonts(css, [head, body]) }
  if (Object.keys(filterAiStoreFiles(out).files).length !== 2) return 'shop_theme'
  return { files: { ...files, ...out }, loaded: [head, body], fonts: [h, b], colors }
}

const AI_MS = 225_000
/** Only what shoppers look at: no data, no cart, nothing the engine owns. */
const looks = (path: string) => isAllowedStorePath(path) && !PLATFORM_LOCKED_FILES.has(path) && !/^app\/(cart|success|checkout)\//.test(path) && (/^(app|components)\/.+\.tsx$/.test(path) || /^styles\/.+\.css$/.test(path))
const shown = (files: ContextFile[]) => files.map((f) => `=== ${f.path} ===\n${f.content}`).join('\n\n')

export async function dressShop(p: { project: Project; input: RenderInput; withAi: boolean; name: string; style: string; lang: 'cs' | 'en' }): Promise<ShopResult> {
  const { project, input, withAi, name } = p
  const { userId, kit, assets } = input
  const latest = await loadLatestVersion(project.id)
  if (!latest) return no(404, 'shop_gone')
  const base = await dressed(userId, project, latest.files, kit, assets)
  if (typeof base === 'string') return no(base === 'shop_font' ? 500 : 422, base)
  const url = `/project/${project.id}`
  if (!withAi) {
    const r = await draft(project, userId, latest, base.files, `Brand kit: ${name}`)
    return r === 'ok' ? { ok: true, url } : no(r === 'shop_changed' ? 409 : 500, r)
  }

  const id = randomUUID()
  const credits = restyleQuote()
  const debit = await debitUnlessAgency(userId, credits, 'creator_shop', id)
  if (!debit.ok) return { ok: false, status: debit.error === 'rpc_error' ? 500 : 402, code: debit.error as ShopCode, balance: debit.balance, needed: credits }
  const back = async (status: number, code: ShopCode): Promise<ShopResult> => { if (!('agency' in debit && debit.agency)) await refundDebit(userId, id, 'creator_shop', 'creator_shop_failed'); return no(status, code) }
  try {
    const until = Date.now() + AI_MS
    const shot = kit.layers.length ? await renderDesign({ ...input, kind: 'jpg' }).then((r) => (r.ok ? r.data.toString('base64') : null)).catch(() => null) : null
    const text = workingFiles(base.files)
    const seen = orderStoreFiles({ text, visible: (f) => looks(f) || f === CONFIG_FILE, priority: [], budget: CONTEXT_CHARS }).shown
    const may = new Set(seen.map((f) => f.path).filter(looks))
    let good: CodeVersionFiles = {}
    const outcome = await runElementEdit({
      first: [
        { type: 'text', text: `THE SHOP'S FILES:\n\n${shown(seen)}`, cache_control: { type: 'ephemeral' } },
        ...(shot ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: shot } }] : []),
        { type: 'text', text: restyleRequest({ name, colors: base.colors, fonts: base.fonts, style: p.style, lang: p.lang, shot: !!shot }) },
      ],
      text,
      canWrite: (f, exists) => exists && may.has(f),
      ask: (messages) => askElementEdit(messages, until - Date.now()),
      timeLeft: () => until - Date.now(), minRepairMs: 75_000, maxRounds: 2,
      verify: async (changed) => {
        const checked = filterAiStoreFiles(withTokenClasses(changed))
        if (checked.dropped.length) return checked.dropped.map((d) => `${d.path}: rejected by the store safety check (${d.reason})`).join('\n')
        const broken = Object.entries(checked.files).filter(([f, c]) => f.endsWith('.tsx') && !parsesCleanly(f, c)).map(([f]) => f)
        if (broken.length) return `these files have a syntax error: ${broken.join(', ')}`
        const money = sensitiveReasons(text, checked.files as Record<string, string>)
        if (money.length) return `only the look may change, but your answer ${money.join(', ')}`
        good = checked.files
        return null
      },
    })
    if (!outcome.ok || !Object.keys(good).length) { if (!outcome.ok) console.error('[creator] restyle:', outcome.error); return back(422, 'shop_ai') }
    // The kit's fonts stay loaded whatever AI did to the stylesheet.
    if (typeof good[CSS_FILE] === 'string') good = { ...good, [CSS_FILE]: withShopFonts(good[CSS_FILE], base.loaded) }
    const r = await draft(project, userId, latest, { ...base.files, ...good }, `Brand kit with AI: ${name}`, id)
    return r === 'ok' ? { ok: true, url, said: outcome.reply } : back(r === 'shop_changed' ? 409 : 500, r)
  } catch (err) {
    console.error('[creator] restyle failed:', err instanceof Error ? err.message : err)
    return back(502, 'other')
  }
}
