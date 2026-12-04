// GET /api/qads/voices — the voices and music beds a Qads user can pick for a voice-over, and its
// price. Signed-in only; nothing here costs anything. `configured: false` hides the feature.

import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { listQadsVoices, voiceConfigured } from '@/lib/qads/voice/provider'
import { MAX_VOICE_CHARS, MUSIC_BEDS, QADS_VOICE_CREDITS } from '@/lib/qads/voice/model'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!voiceConfigured()) {
    return NextResponse.json({ configured: false, voices: [], music: MUSIC_BEDS, credits: QADS_VOICE_CREDITS, maxChars: MAX_VOICE_CHARS })
  }
  const voices = await listQadsVoices()
  return NextResponse.json(
    { configured: voices.length > 0, voices, music: MUSIC_BEDS, credits: QADS_VOICE_CREDITS, maxChars: MAX_VOICE_CHARS },
    { headers: { 'cache-control': 'private, max-age=600' } },
  )
}
