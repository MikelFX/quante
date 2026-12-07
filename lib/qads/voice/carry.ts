// A voice-over that comes along to a new video of the same ad (Qads Editor phase 2, 2026-12-06):
// an AI change of a video re-renders the SILENT original, and its 1080p final is another new video —
// so the narrator, music, captions and end card the user had on the source are copied as a pending
// row onto the new video. It runs by itself once that video lands (webhook / results poll →
// kickVoiceovers) and is failed + refunded if the video fails. Server-only.

import { supabaseAdmin } from '@/lib/supabase/admin'
import { isMusicBed, VOICE_LANGUAGES, type MusicBed, type VoiceLanguage } from './model'
import { insertVoiceovers, VOICE_TABLE } from './queue'
import { failVoiceover } from './run'

export interface CarriedVoice {
  userId: string
  generationId: string
  language: VoiceLanguage
  text: string
  voiceId: string
  voiceName: string | null
  music: MusicBed
  captions: boolean
  cta: string | null
  endTitle: string | null
}

/** The finished voice-over `voiceoverId` of `itemId` (the caller's own), as settings to copy. */
export async function carriedVoiceover(voiceoverId: string, itemId: string, userId: string): Promise<CarriedVoice | null> {
  const { data: r } = await supabaseAdmin
    .from(VOICE_TABLE)
    // '*' so the caption columns are read when the migration has run and never break the query when not.
    .select('*')
    .eq('id', voiceoverId)
    .eq('item_id', itemId)
    .eq('user_id', userId)
    .maybeSingle()
  if (!r || r.status !== 'completed') return null
  const language = (VOICE_LANGUAGES as readonly string[]).includes(r.language as string) ? (r.language as VoiceLanguage) : null
  if (!language || typeof r.text !== 'string' || !r.text || typeof r.voice_id !== 'string' || !isMusicBed(r.music as string)) return null
  return {
    userId,
    generationId: r.generation_id as string,
    language,
    text: r.text,
    voiceId: r.voice_id,
    voiceName: (r.voice_name as string | null) ?? null,
    music: r.music as MusicBed,
    captions: r.captions === true,
    cta: typeof r.cta === 'string' ? r.cta : null,
    endTitle: typeof r.end_title === 'string' ? r.end_title : null,
  }
}

export interface CarriedRow {
  id: string
  user_id: string
  generation_id: string
  item_id: string
  language: VoiceLanguage
  text: string
  voice_id: string
  music: string
  credits_charged: number
}

/** Puts the copy on `itemId` as a pending row. null when it could not be saved (the caller refunds). */
export async function carryVoiceover(v: CarriedVoice, to: { itemId: string; credits: number }): Promise<CarriedRow | null> {
  const { data, error } = await insertVoiceovers([{
    userId: v.userId,
    generationId: v.generationId,
    itemId: to.itemId,
    language: v.language,
    text: v.text,
    voiceId: v.voiceId,
    voiceName: v.voiceName,
    music: v.music,
    credits: to.credits,
    captions: v.captions,
    cta: v.cta,
    endTitle: v.endTitle,
  }])
  const row = data?.[0]
  if (error || !row) {
    console.error('[qads/voice] could not carry the voice-over:', error?.message ?? 'no row')
    return null
  }
  return {
    id: row.id, user_id: v.userId, generation_id: v.generationId, item_id: to.itemId,
    language: v.language, text: v.text, voice_id: v.voiceId, music: v.music, credits_charged: to.credits,
  }
}

/** The new video never started: fail the copied row and refund it (only the call that flips it). */
export async function dropCarriedVoiceover(row: CarriedRow): Promise<void> {
  await failVoiceover(row, 'video_missing', 'the new video could not start')
}
