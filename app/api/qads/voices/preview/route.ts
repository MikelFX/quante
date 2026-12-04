// GET /api/qads/voices/preview?voice=<id>&lang=cs — a short sample of one shortlisted voice in
// the ad's language (the provider's own previews are English only). Made once per voice and
// language, kept in qads-outputs/voice-previews/, answered as a 1 h signed URL. Free for the user;
// bounded by the shortlist (≤ 8 voices × 4 languages ≈ 4,000 characters in total).

import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { listQadsVoices, synthesize } from '@/lib/qads/voice/provider'
import { VOICE_LANGUAGES, type VoiceLanguage } from '@/lib/qads/voice/model'

export const maxDuration = 60

const BUCKET = 'qads-outputs'
const SAMPLE: Record<VoiceLanguage, string> = {
  cs: 'Tohle je váš nový oblíbený produkt. Vyzkoušejte ho ještě dnes.',
  sk: 'Toto je váš nový obľúbený produkt. Vyskúšajte ho ešte dnes.',
  de: 'Das ist Ihr neues Lieblingsprodukt. Probieren Sie es noch heute aus.',
  en: 'Meet your new favourite product. Try it today.',
}

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const url = new URL(request.url)
  const voiceId = url.searchParams.get('voice') ?? ''
  const lang = (url.searchParams.get('lang') ?? 'cs') as VoiceLanguage
  if (!VOICE_LANGUAGES.includes(lang)) return NextResponse.json({ error: 'Unknown language' }, { status: 400 })
  if (!(await listQadsVoices()).some(v => v.id === voiceId)) return NextResponse.json({ error: 'Unknown voice' }, { status: 404 })

  const path = `voice-previews/${voiceId}-${lang}.mp3`
  const sign = async () => (await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 60 * 60)).data?.signedUrl ?? null
  let signed = await sign()
  if (!signed) {
    try {
      const audio = await synthesize({ text: SAMPLE[lang], voiceId, language: lang })
      const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, audio, { contentType: 'audio/mpeg', upsert: true })
      if (error) throw new Error(error.message)
    } catch (err) {
      console.error('[qads/voice] preview failed:', err instanceof Error ? err.message : err)
      return NextResponse.json({ error: 'Preview unavailable' }, { status: 502 })
    }
    signed = await sign()
  }
  if (!signed) return NextResponse.json({ error: 'Preview unavailable' }, { status: 502 })
  return NextResponse.json({ url: signed }, { headers: { 'cache-control': 'private, max-age=1800' } })
}
