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
}

export async function insertVoiceovers(rows: NewVoiceover[]) {
  if (!rows.length) return { data: [] as { id: string; item_id: string }[], error: null }
  const { data, error } = await supabaseAdmin
    .from(VOICE_TABLE)
    .insert(rows.map(r => ({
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
    })))
    .select('id, item_id')
  return { data: (data ?? []) as { id: string; item_id: string }[], error }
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
}

/** Every voice-over of a generation, newest first, completed ones with a 1 h signed URL. */
export async function loadVoiceovers(generationId: string, userId: string): Promise<VoiceoverView[]> {
  const { data, error } = await supabaseAdmin
    .from(VOICE_TABLE)
    .select('id, item_id, status, language, text, voice_id, voice_name, music, error_code, storage_bucket, storage_path, created_at')
    .eq('generation_id', generationId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error || !data) return []
  return Promise.all(data.map(async r => {
    let downloadUrl: string | null = null
    if (r.status === 'completed' && r.storage_bucket && r.storage_path) {
      const { data: signed } = await supabaseAdmin.storage.from(r.storage_bucket as string).createSignedUrl(r.storage_path as string, 60 * 60)
      downloadUrl = signed?.signedUrl ?? null
    }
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
        if (runs >= limit) continue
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
