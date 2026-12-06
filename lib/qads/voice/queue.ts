// Qads voice-over rows: create, load for the results view, and move waiting ones forward.
// Server-only. A voice-over asked for at Generate waits ('pending') until its video finishes;
// the Higgsfield webhook and every results poll call kickVoiceovers(), so it runs as soon as the
// video lands even if the user closed the page.

import { supabaseAdmin } from '@/lib/supabase/admin'
import { failVoiceover, runVoiceover, VOICE_STALE_MS } from './run'
import type { MusicBed, VoiceLanguage } from './model'

export const VOICE_TABLE = 'qads_voiceovers'

export function isMissingVoiceTable(e: { code?: string; message?: string } | null | undefined): boolean {
  return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /qads_voiceovers/.test(e.message ?? '') && /does not exist|could not find/i.test(e.message ?? ''))
}

/** A column added by a later migration (supabase/migration-qads-captions.sql) is not there yet. */
export function isMissingColumn(e: { code?: string; message?: string } | null | undefined): boolean {
  return !!e && (e.code === '42703' || e.code === 'PGRST204')
}

// One kick never starts a new voice-over after this long: with captions a run can take ~30 s and
// the routes that kick (webhook, results poll) have 120 s. What is left waits for the next kick.
const KICK_BUDGET_MS = 40_000

export interface NewVoiceover {
  userId: string
  generationId: string
  itemId: string
  language: VoiceLanguage
  text: string
  voiceId: string
  voiceName: string | null
  music: MusicBed
  credits: number
  /** Burn captions + the call-to-action end card (lib/qads/captions). Free — part of the voice-over. */
  captions?: boolean
  cta?: string | null       // cleaned with cleanCta; '' / null = captions only, no end card
  endTitle?: string | null  // cleaned with cleanTitle; the line above the button
}

/**
 * Inserts waiting voice-overs. Without supabase/migration-qads-captions.sql the caption columns are
 * missing: the rows are inserted again without them (voice-overs then come without captions) and
 * `captionsDropped` says so.
 */
export async function insertVoiceovers(rows: NewVoiceover[]) {
  if (!rows.length) return { data: [] as { id: string; item_id: string }[], error: null, captionsDropped: false }
  const base = (r: NewVoiceover) => ({
    user_id: r.userId,
    generation_id: r.generationId,
    item_id: r.itemId,
    language: r.language,
    text: r.text,
    voice_id: r.voiceId,
    voice_name: r.voiceName,
    music: r.music,
    chars: r.text.length,
    credits_charged: r.credits,
    status: 'pending',
  })
  const withCaptions = rows.some(r => r.captions)
  const first = await supabaseAdmin
    .from(VOICE_TABLE)
    .insert(rows.map(r => (withCaptions
      ? { ...base(r), captions: !!r.captions, cta: r.captions ? (r.cta || null) : null, end_title: r.captions ? (r.endTitle || null) : null }
      : base(r))))
    .select('id, item_id')
  if (withCaptions && isMissingColumn(first.error)) {
    console.error('[qads/voice] caption columns missing (run supabase/migration-qads-captions.sql) — voicing without captions')
    const again = await supabaseAdmin.from(VOICE_TABLE).insert(rows.map(base)).select('id, item_id')
    return { data: (again.data ?? []) as { id: string; item_id: string }[], error: again.error, captionsDropped: true }
  }
  return { data: (first.data ?? []) as { id: string; item_id: string }[], error: first.error, captionsDropped: false }
}

export interface VoiceoverView {
  id: string
  itemId: string
  status: 'pending' | 'working' | 'completed' | 'failed'
  language: string
  text: string
  voiceId: string
  voiceName: string | null
  music: string
  errorCode: string | null
  createdAt: string
  downloadUrl: string | null
  /** Captions + end card were asked for; `plainUrl` is the same video without them (when burned). */
  captions: boolean
  cta: string | null
  endTitle: string | null
  plainUrl: string | null
}

/** Every voice-over of a generation, newest first, completed ones with a 1 h signed URL. */
export async function loadVoiceovers(generationId: string, userId: string): Promise<VoiceoverView[]> {
  const { data, error } = await supabaseAdmin
    .from(VOICE_TABLE)
    // '*' so the caption columns are read when present and never break the query when not.
    .select('*')
    .eq('generation_id', generationId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error || !data) return []
  const sign = async (bucket: unknown, path: unknown) => {
    if (typeof bucket !== 'string' || typeof path !== 'string' || !bucket || !path) return null
    const { data: signed } = await supabaseAdmin.storage.from(bucket).createSignedUrl(path, 60 * 60)
    return signed?.signedUrl ?? null
  }
  return Promise.all(data.map(async r => {
    const completed = r.status === 'completed'
    const [downloadUrl, plainUrl] = completed
      ? await Promise.all([sign(r.storage_bucket, r.storage_path), sign(r.storage_bucket, r.plain_path)])
      : [null, null]
    return {
      id: r.id as string,
      itemId: r.item_id as string,
      status: r.status as VoiceoverView['status'],
      language: r.language as string,
      text: r.text as string,
      voiceId: r.voice_id as string,
      voiceName: (r.voice_name as string | null) ?? null,
      music: r.music as string,
      errorCode: (r.error_code as string | null) ?? null,
      createdAt: r.created_at as string,
      downloadUrl,
      captions: r.captions === true,
      cta: typeof r.cta === 'string' ? r.cta : null,
      endTitle: typeof r.end_title === 'string' ? r.end_title : null,
      plainUrl,
    }
  }))
}

/**
 * Runs waiting voice-overs of one generation whose video is done, fails (and refunds) those whose
 * video failed, and those stuck in 'working' past VOICE_STALE_MS. Sequential, at most `limit` runs.
 * Never throws.
 */
export async function kickVoiceovers(generationId: string, limit = 4): Promise<void> {
  try {
    const { data: open, error } = await supabaseAdmin
      .from(VOICE_TABLE)
      .select('id, user_id, generation_id, item_id, language, text, voice_id, music, credits_charged, status, started_at')
      .eq('generation_id', generationId)
      .in('status', ['pending', 'working'])
      .limit(32)
    if (error || !open?.length) return
    const itemIds = [...new Set(open.map(r => r.item_id as string))]
    const { data: items } = await supabaseAdmin.from('qads_items').select('id, status').in('id', itemIds)
    const itemStatus = new Map((items ?? []).map(i => [i.id as string, i.status as string]))
    let runs = 0
    const started = Date.now()
    for (const r of open) {
      const row = r as Parameters<typeof failVoiceover>[0] & { status: string; started_at: string | null }
      if (row.status === 'working') {
        if (row.started_at && Date.now() - Date.parse(row.started_at) > VOICE_STALE_MS) {
          await failVoiceover(row, 'mix', 'timed out')
        }
        continue
      }
      const s = itemStatus.get(row.item_id)
      if (s === 'completed') {
        if (runs >= limit || (runs > 0 && Date.now() - started > KICK_BUDGET_MS)) continue
        runs++
        await runVoiceover(row.id)
      } else if (s && s !== 'queued' && s !== 'generating') {
        await failVoiceover(row, 'video_missing', `video ${s}`)
      }
    }
  } catch (err) {
    console.error('[qads/voice] kick failed:', err instanceof Error ? err.message : err)
  }
}
