// The founders' perk (CLAUDE.md §13zza, owner's pick 2026-12-18): FOUNDERS.perkMonths of free hosting
// for the approved store. Server-only; called once per application by the admin route, which claims
// founder_applications.perk_granted_at first (so two admins can never give it twice) and releases the
// claim when this answers ok: false.
//
// Free hosting in Quante = projects.hosting_trial_ends_at in the future (lib/hosting/gate.ts; the daily
// hosting cron reminds 7 / 1 days before it and pauses the store after it). So:
//   1. the store's free period moves to perkEnd(current end, now, months) — never shorter than it was;
//   2. a store that already PAYS for hosting (Stripe subscription active / trialing) would still be
//      charged, so its subscription gets trial_end = perkEnd(its period end, …) with proration
//      'none': the period already paid runs out, then `months` without a charge, then billing as
//      before. The webhook syncs the row (status trialing, new period end). Stripe takes no payment.
//   3. a store paused for unpaid hosting is let out of the pause (the free period now covers it); its
//      owner presses Q-LIVE once to swap the maintenance page back for the store (perk.relaunch).
// The trial update is a compare-and-set on the value read, and is put back when Stripe refuses, so a
// retry never adds the months twice.

import { supabaseAdmin } from '@/lib/supabase/admin'
import { isStripeConfigured, stripe } from '@/lib/stripe'
import { FOUNDERS, perkEnd } from './model'

export type HostingPerk =
  | { ok: true; until: string; subscriptions: number; relaunch: boolean }
  | { ok: false; error: string }

export async function grantHostingPerk(projectId: string | null, userId: string, months: number = FOUNDERS.perkMonths): Promise<HostingPerk> {
  if (!projectId) return { ok: false, error: 'The store was deleted, so there is nothing to host.' }
  const { data: project, error } = await supabaseAdmin.from('projects')
    .select('id, status, hosting_trial_ends_at, hosting_suspended_at')
    .eq('id', projectId).eq('user_id', userId).maybeSingle()
  if (error) return { ok: false, error: 'Could not read the store.' }
  if (!project || project.status === 'deleted') return { ok: false, error: 'The store was deleted, so there is nothing to host.' }
  const before = project.hosting_trial_ends_at as string | null
  if (!before) return { ok: false, error: 'The store has never been on Q-LIVE.' }

  const { data: subs, error: subErr } = await supabaseAdmin.from('hosting_subscriptions')
    .select('stripe_subscription_id, current_period_end')
    .eq('project_id', projectId).in('status', ['active', 'trialing'])
  if (subErr) return { ok: false, error: 'Could not read the hosting subscription.' }
  const paid = (subs ?? []) as Array<{ stripe_subscription_id: string; current_period_end: string | null }>
  if (paid.length > 0 && !isStripeConfigured()) return { ok: false, error: 'The store pays for hosting, but Stripe is not configured here.' }

  const now = Date.now()
  const until = new Date(perkEnd(before, now, months)).toISOString()
  const relaunch = !!project.hosting_suspended_at
  const patch: Record<string, string | null> = { hosting_trial_ends_at: until, updated_at: new Date(now).toISOString() }
  if (relaunch) patch.hosting_suspended_at = null
  const { data: moved, error: upErr } = await supabaseAdmin.from('projects').update(patch)
    .eq('id', projectId).eq('hosting_trial_ends_at', before).select('id')
  if (upErr) return { ok: false, error: 'Could not extend the free hosting.' }
  if (!moved?.length) return { ok: false, error: 'The store changed in the meantime. Try again.' }

  for (const s of paid) {
    try {
      const trialEnd = Math.floor(perkEnd(s.current_period_end, now, months) / 1000)
      await stripe.subscriptions.update(s.stripe_subscription_id, { trial_end: trialEnd, proration_behavior: 'none' })
    } catch (err) {
      console.error('[founders/perk] Stripe trial extension failed:', err)
      const back: Record<string, string | null> = { hosting_trial_ends_at: before }
      if (relaunch) back.hosting_suspended_at = project.hosting_suspended_at as string
      await supabaseAdmin.from('projects').update(back).eq('id', projectId).eq('hosting_trial_ends_at', until)
      return { ok: false, error: 'Stripe did not accept the free months on the hosting subscription. Nothing was changed.' }
    }
  }
  return { ok: true, until, subscriptions: paid.length, relaunch }
}

/**
 * Until when each given store is hosted for free right now (projects.hosting_trial_ends_at), for the
 * applications whose perk was given — read live, so it stays true after a later trial change. Best
 * effort: a failed read leaves the date out.
 */
export async function withHostingUntil<T extends { project_id?: unknown; perk_granted_at?: unknown }>(rows: T[]): Promise<Array<T & { hosting_until: string | null }>> {
  const ids = [...new Set(rows.filter((r) => r.perk_granted_at && typeof r.project_id === 'string').map((r) => r.project_id as string))]
  const ends = new Map<string, string | null>()
  if (ids.length) {
    const { data } = await supabaseAdmin.from('projects').select('id, hosting_trial_ends_at').in('id', ids)
    for (const p of (data ?? []) as Array<{ id: string; hosting_trial_ends_at: string | null }>) ends.set(p.id, p.hosting_trial_ends_at)
  }
  return rows.map((r) => ({ ...r, hosting_until: r.perk_granted_at ? ends.get(r.project_id as string) ?? null : null }))
}
