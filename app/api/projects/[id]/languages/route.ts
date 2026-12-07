// /api/projects/[id]/languages — the store's languages (Studio → Settings → Market & language,
// CLAUDE.md §13zh). Owner only, free.
//   GET  → { ready, main, settings, offered, store: { live, liveVersion, outdated, building, canUpdate },
//            job: { status, missing, error, corpusSize, finishedAt, sentThisMonth, monthlyCap } | null,
//            translated: { de: 412, … } }
//          ready = false until supabase/migration-store-i18n.sql has run
//   PUT  { languages: ['cs', 'en', …] } — the languages the store offers (the main one always is);
//          the store shows the change within minutes, no rebuild. New languages are translated in the
//          background.
//   POST { action: 'translate' } — look at the store now and translate what is new (a few a minute).
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { getOwnedProject } from '@/lib/auth/project'
import { rateLimit } from '@/lib/rate-limit'
import { getScaffoldStatus } from '@/lib/hosting/scaffold-rollout'
import { configLanguage, readI18nRaw, readJob, runStoreTranslation, translatedCounts } from '@/lib/store-i18n/jobs'
import {
  MONTHLY_TEXT_CAP, cleanI18nSettings, monthOf, needsUpdate, offeredLanguages, readI18nSettings,
} from '@/lib/store-i18n/model'

export const maxDuration = 300

async function owned(params: Promise<{ id: string }>): Promise<{ userId: string; projectId: string } | NextResponse> {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const project = await getOwnedProject<{ id: string }>(id, userId, 'id')
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return { userId, projectId: project.id }
}

/** The store's main language: data/config.ts of the newest code version (only that file is read). */
async function mainLanguage(projectId: string) {
  const { data } = await supabaseAdmin
    .from('code_versions')
    .select('config:files->>"data/config.ts"')
    .eq('project_id', projectId)
    .order('version_no', { ascending: false })
    .limit(1)
    .maybeSingle()
  const config = (data as { config?: string | null } | null)?.config
  return configLanguage({ 'data/config.ts': typeof config === 'string' ? config : '' })
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await owned(params)
  if (who instanceof NextResponse) return who
  if (!rateLimit(`languages:get:${who.userId}`, 60, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  }
  const [settings, jobRead, main, status] = await Promise.all([
    readI18nRaw(who.projectId),
    readJob(who.projectId),
    mainLanguage(who.projectId),
    getScaffoldStatus(who.projectId),
  ])
  const ready = settings.ready && jobRead.ready
  const current = readI18nSettings(settings.raw)
  const job = jobRead.job
  const month = monthOf(new Date())
  return NextResponse.json({
    ready,
    main,
    settings: current,
    offered: offeredLanguages(current, main),
    store: {
      live: status.liveVersion !== null,
      liveVersion: status.liveVersion,
      outdated: needsUpdate(status.liveVersion),
      building: status.building,
      canUpdate: status.canUpdate,
    },
    job: job
      ? {
          status: job.status,
          missing: job.missing ?? 0,
          error: job.error,
          corpusSize: job.corpus_size ?? 0,
          finishedAt: job.finished_at,
          sentThisMonth: job.month === month ? (job.sent_month ?? 0) : 0,
          monthlyCap: MONTHLY_TEXT_CAP,
        }
      : null,
    translated: ready ? await translatedCounts(who.projectId, main) : {},
  })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await owned(params)
  if (who instanceof NextResponse) return who
  if (!rateLimit(`languages:put:${who.userId}`, 20, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  }
  const cleaned = cleanI18nSettings(await req.json().catch(() => null))
  if ('error' in cleaned) return NextResponse.json({ error: cleaned.error }, { status: 400 })

  const { error } = await supabaseAdmin
    .from('project_secrets')
    .upsert(
      { project_id: who.projectId, user_id: who.userId, i18n_json: cleaned.settings, updated_at: new Date().toISOString() },
      { onConflict: 'project_id' },
    )
  if (error) {
    console.error('[projects/languages] save failed:', error.message)
    const notSetUp = /i18n_json/.test(error.message)
    return NextResponse.json(
      { error: notSetUp ? 'Languages are not set up on the server yet (database migration pending).' : 'Saving failed. Try again.' },
      { status: notSetUp ? 503 : 500 },
    )
  }
  // A language just switched on gets its translations now, not at the next visitor.
  after(() => runStoreTranslation(who.projectId, { force: true }).then(() => undefined, (e) => console.error('[projects/languages] run failed:', e)))
  return NextResponse.json({ settings: cleaned.settings })
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await owned(params)
  if (who instanceof NextResponse) return who
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null
  if (body?.action !== 'translate') return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  if (!rateLimit(`languages:translate:${who.userId}`, 6, 10 * 60_000).allowed) {
    return NextResponse.json({ error: 'Translating is already under way. Try again in a few minutes.' }, { status: 429 })
  }
  const { ready, job } = await readJob(who.projectId)
  if (!ready) return NextResponse.json({ error: 'Languages are not set up on the server yet (database migration pending).' }, { status: 503 })
  if (job?.status === 'running') return NextResponse.json({ started: false, running: true })
  after(() => runStoreTranslation(who.projectId, { force: true }).then(() => undefined, (e) => console.error('[projects/languages] run failed:', e)))
  return NextResponse.json({ started: true })
}
