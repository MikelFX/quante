// /api/projects/[id]/marketing — the store's ad networks (Studio → Settings → Ads & tracking,
// CLAUDE.md §13zf). Owner only, free.
//   GET → { ready, settings, store: { live, liveVersion, outdated, building, canUpdate } }
//         ready = false until supabase/migration-store-marketing.sql has run
//   PUT { meta?, tiktok?, ga4?, googleAds?, googleAdsLabel?, sklik? } — an id each, or the network's
//         pasted code (its id is taken out of it); '' or null switches a network off.
//         → { settings } or 400 { errors } (nothing saved when any field is wrong)
// The store reads the ids at run time (its locked /api/marketing → GET /api/store/marketing), so a
// change shows within minutes without a rebuild once the store runs scaffold 10.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { getOwnedProject } from '@/lib/auth/project'
import { rateLimit } from '@/lib/rate-limit'
import { getScaffoldStatus } from '@/lib/hosting/scaffold-rollout'
import { cleanSettings, needsUpdate, readSettings } from '@/lib/marketing/model'

async function owned(params: Promise<{ id: string }>): Promise<{ userId: string; projectId: string } | NextResponse> {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const project = await getOwnedProject<{ id: string }>(id, userId, 'id')
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return { userId, projectId: project.id }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await owned(params)
  if (who instanceof NextResponse) return who
  if (!rateLimit(`marketing:get:${who.userId}`, 60, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  }
  const [{ data, error }, status] = await Promise.all([
    supabaseAdmin.from('project_secrets').select('marketing_json').eq('project_id', who.projectId).maybeSingle(),
    getScaffoldStatus(who.projectId),
  ])
  const ready = !error
  if (error) console.warn('[projects/marketing] read failed (run supabase/migration-store-marketing.sql?):', error.message)
  return NextResponse.json({
    ready,
    settings: readSettings((data as { marketing_json?: unknown } | null)?.marketing_json),
    store: {
      live: status.liveVersion !== null,
      liveVersion: status.liveVersion,
      outdated: needsUpdate(status.liveVersion),
      building: status.building,
      canUpdate: status.canUpdate,
    },
  })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await owned(params)
  if (who instanceof NextResponse) return who
  if (!rateLimit(`marketing:put:${who.userId}`, 20, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })
  }
  const body = await req.json().catch(() => null)
  const { settings, errors } = cleanSettings(body)
  if (Object.keys(errors).length) return NextResponse.json({ errors }, { status: 400 })

  const { error } = await supabaseAdmin
    .from('project_secrets')
    .upsert(
      { project_id: who.projectId, user_id: who.userId, marketing_json: settings, updated_at: new Date().toISOString() },
      { onConflict: 'project_id' },
    )
  if (error) {
    console.error('[projects/marketing] save failed:', error.message)
    const notSetUp = /marketing_json/.test(error.message)
    return NextResponse.json(
      { error: notSetUp ? 'Ads & tracking is not set up on the server yet (database migration pending).' : 'Saving failed. Try again.' },
      { status: notSetUp ? 503 : 500 },
    )
  }
  return NextResponse.json({ settings })
}
