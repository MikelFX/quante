// POST /api/qads/generations/[id]/voice — lay a narrator + music bed over one finished video of
// the caller's generation. { itemId, text, voiceId, music, language?, captions?, cta?, endTitle? }
// captions (default on) burns word-by-word captions + the cta end card in (lib/qads/captions).
//
// Charged QADS_VOICE_CREDITS up front against the generation's reservation (Agency: included, no
// ledger row), refunded when anything after the charge fails (lib/qads/voice/run.ts). Runs inline
// and answers with the finished voice-over, so the user hears the result in the same request.
// The silent original is kept; re-voicing adds a new row.

import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { isAgencyUser } from '@/lib/tier'
import {
  reserveGeneratorCredits,
  refundGeneratorCredits,
  QADS_BILLING_HOLD_MESSAGE,
} from '@/lib/qads/credits'
import { TIKTOKER_STYLE, CHARACTER_STYLE } from '@/lib/qads/tiktoker'
import { listQadsVoices, voiceConfigured } from '@/lib/qads/voice/provider'
import { checkVoiceText, isMusicBed, MUSIC_BEDS, QADS_VOICE_CREDITS, VOICE_LANGUAGES, VOICE_PER_HOUR, type VoiceLanguage } from '@/lib/qads/voice/model'
import { insertVoiceovers, isMissingVoiceTable, loadVoiceovers, VOICE_TABLE } from '@/lib/qads/voice/queue'
import { runVoiceover } from '@/lib/qads/voice/run'
import { cleanCta, cleanTitle } from '@/lib/qads/captions/model'

export const maxDuration = 120

const BODY = z.object({
  itemId: z.string().uuid(),
  text: z.string().min(1).max(2000),
  voiceId: z.string().regex(/^[A-Za-z0-9]{8,40}$/),
  music: z.enum(MUSIC_BEDS).default('none'),
  language: z.enum(VOICE_LANGUAGES).optional(),
  captions: z.boolean().optional().default(true),
  cta: z.string().max(200).optional(),
  endTitle: z.string().max(200).optional(),
})

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id: generationId } = await ctx.params
  if (!z.string().uuid().safeParse(generationId).success) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  let body: z.infer<typeof BODY>
  try {
    body = BODY.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid body', code: 'bad_request' }, { status: 400 })
  }
  if (!voiceConfigured()) {
    return NextResponse.json({ error: 'Voice-over is not set up yet.', code: 'voice_unavailable' }, { status: 503 })
  }

  const [{ data: generation }, { data: item }] = await Promise.all([
    supabaseAdmin.from('qads_generations').select('id, style, language, video_duration_s').eq('id', generationId).eq('user_id', userId).maybeSingle(),
    supabaseAdmin.from('qads_items').select('id, kind, status').eq('id', body.itemId).eq('generation_id', generationId).eq('user_id', userId).maybeSingle(),
  ])
  if (!generation || !item) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  // Talking Character videos already carry their own lip-synced speech.
  if (generation.style === TIKTOKER_STYLE || generation.style === CHARACTER_STYLE) {
    return NextResponse.json({ error: 'Character videos already speak.', code: 'bad_request' }, { status: 400 })
  }
  if (item.kind !== 'video' || item.status !== 'completed') {
    return NextResponse.json({ error: 'The video is not finished yet.', code: 'not_ready' }, { status: 409 })
  }

  const language = (body.language ?? (VOICE_LANGUAGES.includes(generation.language) ? generation.language : 'cs')) as VoiceLanguage
  const check = checkVoiceText(body.text, Number(generation.video_duration_s ?? 0), language)
  if (!check.ok) {
    return NextResponse.json({ error: check.error === 'empty' ? 'Write what the voice should say.' : 'The text is too long.', code: `text_${check.error}`, budget: check.budget }, { status: 400 })
  }
  // Only a voice from the current shortlist — never an arbitrary (cloned / famous) voice id.
  const voice = (await listQadsVoices()).find(v => v.id === body.voiceId)
  if (!voice) return NextResponse.json({ error: 'Unknown voice.', code: 'bad_request' }, { status: 400 })
  if (!isMusicBed(body.music)) return NextResponse.json({ error: 'Unknown music.', code: 'bad_request' }, { status: 400 })

  // Free checks before the charge: the table exists, nothing already running for this video,
  // the hourly cap.
  const since = new Date(Date.now() - 3_600_000).toISOString()
  const [{ count: busy, error: busyErr }, { count: recent }] = await Promise.all([
    supabaseAdmin.from(VOICE_TABLE).select('id', { count: 'exact', head: true }).eq('item_id', item.id).in('status', ['pending', 'working']),
    supabaseAdmin.from(VOICE_TABLE).select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since),
  ])
  if (busyErr) {
    if (isMissingVoiceTable(busyErr)) return NextResponse.json({ error: 'Voice-over is not set up yet.', code: 'voice_unavailable' }, { status: 503 })
    return NextResponse.json({ error: 'Could not start the voice-over.', code: 'db_error' }, { status: 500 })
  }
  if ((busy ?? 0) > 0) return NextResponse.json({ error: 'A voice-over for this video is already being made.', code: 'busy' }, { status: 409 })
  if ((recent ?? 0) >= VOICE_PER_HOUR) {
    return NextResponse.json({ error: `Limit reached — max ${VOICE_PER_HOUR} voice-overs per hour.`, code: 'rate_limited' }, { status: 429 })
  }

  const agency = await isAgencyUser(userId)
  const credits = agency ? 0 : QADS_VOICE_CREDITS
  if (credits > 0) {
    const reserve = await reserveGeneratorCredits({ userId, amount: credits, generationId })
    if (!reserve.ok) {
      if (reserve.error === 'insufficient_credits') {
        return NextResponse.json({ error: 'insufficient_credits', code: 'insufficient_credits', balance: reserve.balance, needed: reserve.needed }, { status: 402 })
      }
      if (reserve.error === 'billing_hold') return NextResponse.json({ error: QADS_BILLING_HOLD_MESSAGE, code: 'billing_hold' }, { status: 402 })
      return NextResponse.json({ error: 'Failed to reserve credits', code: 'db_error' }, { status: 500 })
    }
  }

  const { data: rows, error: insErr } = await insertVoiceovers([{
    userId, generationId, itemId: item.id as string, language, text: check.text,
    voiceId: voice.id, voiceName: voice.name, music: body.music, credits,
    captions: body.captions, cta: cleanCta(body.cta), endTitle: cleanTitle(body.endTitle),
  }])
  if (insErr || !rows[0]) {
    if (credits > 0) await refundGeneratorCredits({ userId, generationId, amount: credits, reason: 'qads_voice_failed' })
    if (insErr?.code === '23505') {
      return NextResponse.json({ error: 'A voice-over for this video is already being made.', code: 'busy' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Could not start the voice-over.', code: 'db_error' }, { status: 500 })
  }

  const outcome = await runVoiceover(rows[0].id)
  const view = (await loadVoiceovers(generationId, userId)).find(v => v.id === rows[0].id) ?? null
  if (outcome !== 'completed' || !view || view.status !== 'completed') {
    const code = view?.errorCode ?? 'mix'
    const status = code === 'too_long' ? 422 : 502
    return NextResponse.json({ error: 'voice_failed', code: `voice_${code}`, voiceover: view, refunded: credits }, { status })
  }
  return NextResponse.json({ voiceover: view, credits })
}
