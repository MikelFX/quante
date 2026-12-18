// Founders' program „Prvních 20 obchodů“ (CLAUDE.md §13zza), the merchant's side. Free; nothing here
// charges, grants or e-mails anything — the perk is granted only when the operator approves
// (/api/admin/founders).
//
// GET    → { setUp, seats, taken, left, full, perkMonths, signedIn, application, stores }
// POST   { projectId, text, note?, consent: true } → apply with one of your live stores
// DELETE → withdraw your open application (an approved store leaves the overview)

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rate-limit'
import { liveStores } from '@/lib/qads/ad-sales'
import { withHostingUntil } from '@/lib/founders/perk'
import { FOUNDERS, LIMITS, cleanLine, cleanStoreUrl, parseApplication, seatsFrom } from '@/lib/founders/model'
import { missingTable } from '@/lib/founders/store'

const err = (status: number, error: string) => NextResponse.json({ error }, { status })
const APP_SELECT = 'id, created_at, project_id, store_name, store_url, public_text, status, decided_at, perk_granted_at'

async function approvedCount(): Promise<number | null> {
  const { count, error } = await supabaseAdmin
    .from('founder_applications').select('id', { count: 'exact', head: true }).eq('status', 'approved')
  return error ? null : count ?? 0
}

export async function GET() {
  const { userId } = await auth()
  const taken = await approvedCount()
  if (taken === null) return NextResponse.json({ setUp: false, signedIn: !!userId, perkMonths: FOUNDERS.perkMonths, ...seatsFrom(0) })
  const base = { setUp: true, signedIn: !!userId, perkMonths: FOUNDERS.perkMonths, ...seatsFrom(taken) }
  if (!userId) return NextResponse.json(base)
  const [app, stores] = await Promise.all([
    supabaseAdmin.from('founder_applications').select(APP_SELECT).eq('user_id', userId)
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
    liveStores(userId),
  ])
  return NextResponse.json({
    ...base,
    application: app.data ? (await withHostingUntil([app.data]))[0] : null,
    stores: stores.map((s) => ({ id: s.id, name: s.name, url: s.origin })),
  })
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return err(401, 'sign_in')
  if (!rateLimit(`founders:apply:${userId}`, 5, 60_000).allowed) return err(429, 'slow_down')
  const parsed = parseApplication(await request.json().catch(() => null))
  if (!parsed.ok) return err(400, parsed.error)
  const { projectId, text, note } = parsed.app

  const taken = await approvedCount()
  if (taken === null) return err(503, 'not_set_up')
  if (seatsFrom(taken).full) return err(409, 'full')

  // Only the caller's own store that is live on Q-LIVE (the reference must be a real, open store).
  const store = (await liveStores(userId)).find((s) => s.id === projectId)
  if (!store) return err(400, 'not_live')
  const url = cleanStoreUrl(store.origin)
  if (!url) return err(400, 'not_live')

  const { data, error } = await supabaseAdmin.from('founder_applications').insert({
    user_id: userId,
    project_id: projectId,
    store_name: cleanLine(store.name, LIMITS.name) || 'Store',
    store_url: url,
    public_text: text,
    note,
    consent_reference: true,
  }).select(APP_SELECT).single()
  if (error) {
    if (missingTable(error)) return err(503, 'not_set_up')
    if (error.code === '23505') return err(409, 'already')
    console.error('[founders] apply failed:', error.message)
    return err(500, 'save_failed')
  }
  return NextResponse.json({ application: data })
}

export async function DELETE() {
  const { userId } = await auth()
  if (!userId) return err(401, 'sign_in')
  if (!rateLimit(`founders:withdraw:${userId}`, 5, 60_000).allowed) return err(429, 'slow_down')
  const { data, error } = await supabaseAdmin.from('founder_applications')
    .update({ status: 'withdrawn', withdrawn_at: new Date().toISOString() })
    .eq('user_id', userId).in('status', ['pending', 'approved'])
    .select(APP_SELECT)
  if (error) return err(missingTable(error) ? 503 : 500, missingTable(error) ? 'not_set_up' : 'save_failed')
  // The overview is pre-rendered per language: a store that leaves must leave it now, not in 10 minutes.
  revalidatePath('/l/[lang]/quante', 'page')
  return NextResponse.json({ application: data?.[0] ?? null })
}
