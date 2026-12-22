// Content Creator ↔ Ads (server-only): an ad made in Ads gets the user's Brand kit — logo, colours,
// fonts and layers — over its clean picture, as a new version next to it. The same engine as a finished
// piece (composite), so it needs no model and costs nothing; the original always stays.
import 'server-only'
import { randomUUID } from 'crypto'
import { readFile } from 'fs/promises'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { markAiOutput } from '@/lib/qads/provenance/mark'
import { QADS_CREATOR_MODEL, QADS_EDIT_MODEL } from '@/lib/qads/pricing'
import { CHARACTER_STYLE } from '@/lib/qads/tiktoker'
import { KIT_AD_FORMATS, dressMark, dressTexts, kitAdFormat, type DressWords } from './ad'
import { composite } from './composite'
import { designForJob } from './designs'
import { OUTPUT_BUCKET } from './job'
import { kitEnd, kitRoles } from './kit'
import { planTexts } from './kit-text'
import { download, probe, withTemp } from './media'
import { CREATOR_FORMATS, cropTo } from './model'

/** Models whose picture already carries burned-in words: a second layer would sit on the first. */
const WORDS_IN_PICTURE: readonly string[] = [QADS_CREATOR_MODEL, QADS_EDIT_MODEL]

export type DressResult = { ok: true; itemId: string } | { ok: false; code: 'not_found' | 'not_ready' | 'format' | 'design' | 'paid' | 'failed' }

export async function dressAd(userId: string, r: { generationId: string; itemId: string; voiceoverId?: string; designId: string; words: DressWords }): Promise<DressResult> {
  const [{ data: gen }, { data: item }] = await Promise.all([
    supabaseAdmin.from('qads_generations').select('id, style').eq('id', r.generationId).eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('qads_items').select('id, kind, format, variant_idx, status, higgsfield_model, storage_bucket, storage_path').eq('id', r.itemId).eq('generation_id', r.generationId).eq('user_id', userId).maybeSingle(),
  ])
  if (!gen || !item || gen.style === CHARACTER_STYLE) return { ok: false, code: 'not_found' }
  if (item.status !== 'completed' || !item.storage_bucket || !item.storage_path) return { ok: false, code: 'not_ready' }
  const format = kitAdFormat(item.format as string)
  if (!format || WORDS_IN_PICTURE.includes(item.higgsfield_model as string)) return { ok: false, code: 'format' }

  const design = await designForJob(userId, { id: r.designId })
  if (!design) return { ok: false, code: 'design' }
  // A library design paid for each use is charged with a piece made in Creator, not here.
  if (design.listing?.fee) return { ok: false, code: 'paid' }

  let from = { bucket: item.storage_bucket as string, path: item.storage_path as string }
  if (r.voiceoverId) {
    const { data: vo } = await supabaseAdmin.from('qads_voiceovers').select('*').eq('id', r.voiceoverId).eq('item_id', item.id).eq('user_id', userId).maybeSingle()
    if (vo?.status !== 'completed' || !vo.storage_bucket || !vo.storage_path) return { ok: false, code: 'not_ready' }
    // The voice comes along without its burned-in captions.
    from = { bucket: vo.storage_bucket, path: vo.plain_path || vo.storage_path }
  }

  const { kit, kitAssets } = design.snapshot
  const fmt = CREATOR_FORMATS[KIT_AD_FORMATS[format]]
  const video = item.kind === 'video'
  const file = await withTemp(async (dir, bin) => {
    const local = await download(from.bucket, from.path, dir, 'ad')
    const p = local ? await probe(bin, local) : null
    if (!local || !p) return null
    const seconds = video ? p.duration : 0
    if (video && !(seconds > 0)) return null
    const crop = cropTo(p.width, p.height, fmt)
    const made = await composite({
      bin, dir, file: local, video, crop, kit, assets: kitAssets ?? {}, fmt, seconds, name: 'dressed',
      texts: planTexts(dressTexts(r.words, seconds), { seconds, slides: 1, end: kitEnd(kit), roles: kitRoles(kit) }),
      width: video ? Math.min(fmt.width, Math.max(480, Math.round(crop.w / 2) * 2)) : fmt.width,
    })
    return made ? readFile(made.file) : null
  })
  if (!file) return { ok: false, code: 'failed' }

  const id = randomUUID()
  const mime = video ? 'video/mp4' : 'image/jpeg'
  const path = `${userId}/${r.generationId}/${id}.${video ? 'mp4' : 'jpg'}`
  const { error } = await supabaseAdmin.storage.from(OUTPUT_BUCKET).upload(path, await markAiOutput(file, mime, 'composite'), { contentType: mime, upsert: true })
  if (error) return { ok: false, code: 'failed' }
  const { error: e2 } = await supabaseAdmin.from('qads_items').insert({
    id, generation_id: r.generationId, user_id: userId, kind: item.kind, format, variant_idx: item.variant_idx, prompt_used: dressMark(r.designId, design.snapshot.name, item.id as string), higgsfield_model: QADS_CREATOR_MODEL,
    storage_bucket: OUTPUT_BUCKET, storage_path: path, mime_type: mime, status: 'completed', credits_charged: 0, completed_at: new Date().toISOString(),
  })
  if (e2) { await supabaseAdmin.storage.from(OUTPUT_BUCKET).remove([path]); return { ok: false, code: 'failed' } }
  return { ok: true, itemId: id }
}
