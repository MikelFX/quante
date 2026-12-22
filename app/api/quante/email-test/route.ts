// POST /api/quante/email-test
// Sends a sample order confirmation email to the merchant's own (verified) address.
// Used in the Studio to verify Resend integration before going live.
//
// Security (audit 2026-09-23): this used to send to manifest.merchant.kontakt.email —
// a free-text field the user controls — with unescaped manifest values in the body, no
// rate limit and no cost. That made it a phishing relay ("order confirmation, pay to
// this IBAN") from Quante's DKIM-signed domain. Now:
//   - the recipient is always one of the signed-in user's VERIFIED Clerk addresses;
//   - every value in the HTML is escaped (centrally, in lib/email-templates.ts);
//   - per-user / per-project hourly limits + a DB-backed cooldown per project.
//
// 2026-12-22: it only knew the first, manifest-made stores, so for every store of today it
// answered "Merchant data not configured" and the checklist's step could never be ticked.
// The name, colour, currency and contact now come from loadStoreEmailContext(), the same
// place the store's real order e-mails read them from, so the test looks like the real one.

import { NextResponse } from 'next/server'
import { auth, clerkClient } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { getOwnedProject } from '@/lib/auth/project'
import { rateLimit } from '@/lib/rate-limit'
import { loadStoreEmailContext } from '@/lib/order-emails'
import { orderConfirmationEmail, sendEmail, getProjectFromEmail } from '@/lib/email-templates'

const USER_LIMIT_PER_HOUR = 5
const PROJECT_LIMIT_PER_HOUR = 5
// Persisted across serverless instances (the in-memory limiter is per instance).
const PROJECT_COOLDOWN_MS = 60_000
const DEFAULT_ACCENT = '#111111'

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let projectId: unknown
  try { ({ projectId } = await request.json()) }
  catch { return NextResponse.json({ error: 'Invalid request body' }, { status: 400 }) }
  if (!projectId) return NextResponse.json({ error: 'projectId required' }, { status: 400 })

  const project = await getOwnedProject<{ id: string }>(projectId, userId, 'id')
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  const userLimit = rateLimit(`email-test:${userId}`, USER_LIMIT_PER_HOUR, 3_600_000)
  const projectLimit = rateLimit(`email-test-project:${project.id}`, PROJECT_LIMIT_PER_HOUR, 3_600_000)
  if (!userLimit.allowed || !projectLimit.allowed) {
    return NextResponse.json({ error: 'That is a lot of test e-mails. Try again in an hour.' }, { status: 429 })
  }

  const { data: secrets } = await supabaseAdmin
    .from('project_secrets')
    .select('email_test_sent_at')
    .eq('project_id', project.id)
    .maybeSingle()
  const lastSent = secrets?.email_test_sent_at ? Date.parse(secrets.email_test_sent_at as string) : NaN
  if (Number.isFinite(lastSent) && Date.now() - lastSent < PROJECT_COOLDOWN_MS) {
    return NextResponse.json({ error: 'A test was sent a moment ago. Wait a minute and try again.' }, { status: 429 })
  }

  const store = await loadStoreEmailContext(project.id)
  if (!store) return NextResponse.json({ error: 'Build your store first. The e-mail carries its name and colours.' }, { status: 422 })

  // Recipient: only an address the signed-in user has verified with Clerk. Prefer the
  // store's contact e-mail when it IS one of those, else the primary one.
  const to = await resolveVerifiedRecipient(userId, store.merchantEmail)
  if (!to) {
    return NextResponse.json({ error: 'Your account has no verified e-mail address to send the test to.' }, { status: 400 })
  }

  // Raw (plain-text) values only: lib/email-templates.ts escapes every interpolated value
  // itself, so escaping here too would double-encode ("Káva &amp;amp; Čaj") and would also
  // leak entities into the plain-text subject and break the template's isValidEmail().
  const currency = /^[A-Z]{3}$/.test(store.currency ?? '') ? store.currency! : 'CZK'
  const { subject, html } = orderConfirmationEmail({
    orderNumber: `${new Date().getFullYear()}-TEST`,
    customerName: store.merchant?.zodpovedna_osoba || store.merchantName,
    customerEmail: to,
    items: [{ name: 'Testovací produkt', quantity: 1, price: 499, currency }],
    subtotal: 499,
    shippingCost: 79,
    dobirkaFee: 0,
    total: 578,
    currency,
    paymentMethod: 'prevod',
    storeName: store.storeName,
    accentColor: /^#[0-9a-fA-F]{3,8}$/.test(store.accentColor) ? store.accentColor : DEFAULT_ACCENT,
    merchantEmail: to,
    merchantName: store.merchantName,
    bankovniUcet: store.bankAccount || undefined,
  })

  const from = await getProjectFromEmail(project.id, store.storeName)
  const ok = await sendEmail(to, `[TEST] ${subject}`, html, from)

  if (!ok) return NextResponse.json({ error: 'The e-mail did not go out. Try again in a few minutes.' }, { status: 500 })

  // Record the send for the Store Health Score checklist (lib/store-health.ts) — also
  // the persistent cooldown above. See supabase/migration-store-health.sql.
  await supabaseAdmin
    .from('project_secrets')
    .upsert({ project_id: project.id, user_id: userId, email_test_sent_at: new Date().toISOString() }, { onConflict: 'project_id' })

  return NextResponse.json({ ok: true, sentTo: to })
}

async function resolveVerifiedRecipient(userId: string, preferred: unknown): Promise<string | null> {
  try {
    const clerk = await clerkClient()
    const user = await clerk.users.getUser(userId)
    const verified = user.emailAddresses.filter((e) => e.verification?.status === 'verified')
    if (verified.length === 0) return null
    if (typeof preferred === 'string') {
      const match = verified.find((e) => e.emailAddress.toLowerCase() === preferred.trim().toLowerCase())
      if (match) return match.emailAddress
    }
    const primary = verified.find((e) => e.id === user.primaryEmailAddressId)
    return (primary ?? verified[0]).emailAddress
  } catch (err) {
    console.error('[email-test] Clerk user lookup failed:', err)
    return null
  }
}
