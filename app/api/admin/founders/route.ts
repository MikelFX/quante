// Admin → Founders (CLAUDE.md §13zza): applications to „Prvních 20 obchodů“.
//
// GET   /api/admin/founders → { setUp, seats, taken, left, full, perkMonths, applications: [...newest 200] }
// PATCH /api/admin/founders { id, status?: pending|approved|rejected, name?, text?, url? }
//
// Admin only (lib/admin.ts requireAdmin; fails closed). Approving goes through the founder_decide RPC
// (never past FOUNDERS.seats, even with two admins at once) and then gives the perk once:
// FOUNDERS.perkMonths of free hosting for the store (lib/founders/perk.ts), claimed first through
// perk_granted_at so it is never given twice. Every change revalidates the overview.

import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { FOUNDERS, parseDecision, seatsFrom } from '@/lib/founders/model'
import { missingTable } from '@/lib/founders/store'
import { grantHostingPerk, withHostingUntil } from '@/lib/founders/perk'

const err = (status: number, error: string) => NextResponse.json({ error }, { status })
const SELECT = 'id, created_at, user_id, project_id, store_name, store_url, public_text, note, consent_reference, status, decided_at, perk_granted_at, withdrawn_at'

export async function GET() {
  if (!(await requireAdmin())) return err(403, 'Admins only.')
  const { data, error } = await supabaseAdmin.from('founder_applications').select(SELECT)
    .order('created_at', { ascending: false }).limit(200)
  if (missingTable(error)) return NextResponse.json({ setUp: false, applications: [], perkMonths: FOUNDERS.perkMonths, ...seatsFrom(0) })
  if (error) return err(500, 'Could not load the applications.')
  const rows = data ?? []
  const taken = rows.filter((r) => r.status === 'approved').length
  return NextResponse.json({ setUp: true, applications: await withHostingUntil(rows), perkMonths: FOUNDERS.perkMonths, ...seatsFrom(taken) })
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin()
  if (!admin) return err(403, 'Admins only.')
  const d = parseDecision(await request.json().catch(() => null))
  if (!d.ok) return err(400, d.error)

  const edits: Record<string, string> = {}
  if (d.name !== undefined) edits.store_name = d.name
  if (d.text !== undefined) edits.public_text = d.text
  if (d.url) edits.store_url = d.url
  if (Object.keys(edits).length) {
    const { error } = await supabaseAdmin.from('founder_applications').update(edits).eq('id', d.id)
    if (error) return err(missingTable(error) ? 503 : 500, 'Could not save.')
  }

  if (d.status) {
    const { data, error } = await supabaseAdmin.rpc('founder_decide', { p_id: d.id, p_status: d.status, p_seats: FOUNDERS.seats, p_admin: admin })
    const res = (data ?? {}) as { ok?: boolean; error?: string }
    if (error || !res.ok) {
      const why = res.error === 'full' ? `All ${FOUNDERS.seats} seats are taken.` : res.error === 'withdrawn' ? 'The merchant withdrew this application.'
        : res.error === 'not_found' ? 'Application not found.' : 'Could not save the decision.'
      return err(res.error === 'not_found' ? 404 : res.error ? 409 : 500, why)
    }
  }

  const { data: row, error } = await supabaseAdmin.from('founder_applications').select(SELECT).eq('id', d.id).single()
  if (error || !row) return err(500, 'Saved, but could not read it back.')

  // The perk: once per application, only when approved (a re-approval after a reject gives nothing new).
  // Claim first (perk_granted_at), give, then record until when — or release the claim for a retry.
  let perkError: string | null = null
  let perkNote: string | null = null
  if (row.status === 'approved' && !row.perk_granted_at && FOUNDERS.perkMonths > 0) {
    const claimedAt = new Date().toISOString()
    const { data: claim } = await supabaseAdmin.from('founder_applications').update({ perk_granted_at: claimedAt })
      .eq('id', row.id).eq('status', 'approved').is('perk_granted_at', null).select('id')
    if (claim?.length) {
      const g = await grantHostingPerk(row.project_id as string | null, row.user_id as string)
      if (g.ok) {
        Object.assign(row, { perk_granted_at: claimedAt })
        if (g.relaunch) perkNote = 'Approved with free hosting. The store was paused for unpaid hosting: its owner must press Q-LIVE once to bring it back.'
      } else {
        await supabaseAdmin.from('founder_applications').update({ perk_granted_at: null }).eq('id', row.id).eq('perk_granted_at', claimedAt)
        perkError = `Approved, but the free hosting was not given: ${g.error} Use “Retry free hosting”.`
      }
    }
  }

  revalidatePath('/l/[lang]/quante', 'page')
  const [application] = await withHostingUntil([row])
  return NextResponse.json({ application, perkError, perkNote })
}
