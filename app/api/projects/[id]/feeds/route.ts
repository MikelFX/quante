// GET /api/projects/[id]/feeds — the store's product feeds (Dashboard → Feeds, CLAUDE.md §13ze).
// Owner only, free, changes nothing. The feeds are the store's own (/feeds/<channel>.xml, built by
// the store from its catalog, live stock and shipping); here the platform only tells the owner
// where they are and reads the store's /feeds/check.json — through the Qscan fetcher, like every
// read of a store — to show what each feed holds and what was left out and why.
// → { state: 'not_live' }
//   { state: 'update', origin, building, canUpdate }   the live build is older than the feeds (free update)
//   { state: 'unreachable', origin, error }
//   { state: 'ready', origin, check }
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getOwnedProject } from '@/lib/auth/project'
import { rateLimit } from '@/lib/rate-limit'
import { getHostingGate } from '@/lib/hosting/gate'
import { getScaffoldStatus } from '@/lib/hosting/scaffold-rollout'
import { getStoreOrigins } from '@/app/api/store/_lib/store-origin'
import { ScanFetchError, scanFetch } from '@/lib/qscan/fetch'
import { CHECK_PATH, needsUpdate, parseFeedCheck, type FeedsState } from '@/lib/feeds/model'

export const maxDuration = 30

async function liveOrigin(projectId: string): Promise<string | null> {
  const gate = await getHostingGate(projectId)
  if (!gate.everLive || !gate.canDeployProduction) return null
  const { canonical } = await getStoreOrigins(projectId)
  return canonical && canonical.startsWith('https://') ? canonical : null
}

async function readCheck(origin: string): Promise<FeedsState> {
  let res
  try {
    res = await scanFetch(origin + CHECK_PATH, { timeoutMs: 15_000, maxBytes: 512 * 1024, accept: 'application/json' })
  } catch (e) {
    return { state: 'unreachable', origin, error: e instanceof ScanFetchError ? e.message : 'Could not reach the store.' }
  }
  // A build from before the feeds answers the store's own 404 page.
  if (res.status === 404) return { state: 'update', origin, building: false, canUpdate: true }
  if (res.status !== 200) return { state: 'unreachable', origin, error: `The store answered HTTP ${res.status}.` }
  let raw: unknown
  try {
    raw = JSON.parse(res.body.toString('utf8'))
  } catch {
    return { state: 'update', origin, building: false, canUpdate: true }
  }
  const check = parseFeedCheck(raw)
  return check ? { state: 'ready', origin, check } : { state: 'unreachable', origin, error: 'The store’s feed check did not make sense.' }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const project = await getOwnedProject<{ id: string }>(id, userId, 'id')
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!rateLimit(`feeds:${userId}`, 30, 60_000).allowed) return NextResponse.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 })

  const origin = await liveOrigin(project.id)
  if (!origin) return NextResponse.json({ state: 'not_live' } satisfies FeedsState)

  const status = await getScaffoldStatus(project.id)
  if (needsUpdate(status.liveVersion)) {
    return NextResponse.json({ state: 'update', origin, building: status.building, canUpdate: status.canUpdate } satisfies FeedsState)
  }
  const state = await readCheck(origin)
  // The store still on its old build while the update is being built.
  if (state.state === 'update' && status.building) state.building = true
  return NextResponse.json(state)
}
