// GET /api/store/i18n?projectId=…&main=cs[&lang=de] — a code-gen store's languages (CLAUDE.md §13zh).
// Called server-side by the store's locked /api/i18n (lib/store-template/i18n.ts), which the browser
// asks after the page has loaded. Public, like /api/store/marketing: it answers which languages the
// merchant offers and the store's own texts translated into one of them — words the store shows to
// every visitor anyway.
//   no lang → { languages: [main, …offered], version }
//   lang    → { lang, version, entries: [[text, translation], …] }
// A languages request also lets the platform look at the store in the background (after the answer):
// texts that are new since the last look are translated once and kept (lib/store-i18n/jobs.ts).
// Without supabase/migration-store-i18n.sql the store offers its main language only.
import { after, NextResponse } from 'next/server'
import { isUuid } from '@/lib/auth/project'
import { kickStoreTranslation, readEntries, readI18nRaw } from '@/lib/store-i18n/jobs'
import { isStoreLang, mainLang, offeredLanguages, readI18nSettings } from '@/lib/store-i18n/model'

// The background run after the answer translates within this.
export const maxDuration = 300

const HEADERS = { 'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' }

let warned = false

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const projectId = params.get('projectId')
  if (!isUuid(projectId)) return NextResponse.json({ error: 'projectId required' }, { status: 400 })
  const main = mainLang(params.get('main'))
  const lang = params.get('lang')
  if (lang !== null && !isStoreLang(lang)) return NextResponse.json({ error: 'Unknown language' }, { status: 400 })

  const settings = await readI18nRaw(projectId)
  if (!settings.ready) {
    if (!warned) {
      warned = true
      console.warn('[store/i18n] read failed (run supabase/migration-store-i18n.sql?)')
    }
    return lang
      ? NextResponse.json({ lang, version: '', entries: [] }, { headers: HEADERS })
      : NextResponse.json({ languages: [main], version: '' }, { headers: HEADERS })
  }
  const offered = offeredLanguages(readI18nSettings(settings.raw), main)

  if (lang) {
    if (lang === main || !offered.includes(lang)) return NextResponse.json({ lang, version: '', entries: [] }, { headers: HEADERS })
    const { entries, version } = await readEntries(projectId, lang, main)
    return NextResponse.json({ lang, version, entries }, { headers: HEADERS })
  }

  if (offered.length > 1) after(() => kickStoreTranslation(projectId))
  return NextResponse.json({ languages: offered, version: offered.join(',') }, { headers: HEADERS })
}
