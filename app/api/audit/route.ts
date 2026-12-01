// POST /api/audit — „Audit zdarma + ukázka“ (the slide-in panel on both hosts, AuditOffer.tsx).
//
// Public and unauthenticated, so the same guards as /api/leads: Vercel BotID
// (instrumentation-client.ts), honeypot + minimum fill time (silently dropped), per-IP limits in
// memory and in the database, a global hourly cap, strict validation (lib/assetra/audit.ts) and every
// value HTML-escaped in the notification. The same address + e-mail within 7 days is answered OK
// without a second row or e-mail. The request is stored first (audit_requests,
// supabase/migration-audit-requests.sql) and then e-mailed to LEAD_NOTIFY_EMAIL with Reply-To = the
// visitor. Either copy keeps the request; only when both fail does the visitor see an error.
// Nothing is ever sent to the visitor's address from here (no one can use the form to mail a stranger).

import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isBot } from '@/lib/assetra/bot'
import { AUDIT_CONSENT_VERSION, AUDIT_COPY, auditEmailHtml, auditSubject, checkAudit } from '@/lib/assetra/audit'
import { APP_ORIGIN } from '@/lib/domains'
import { isValidEmail, sendEmail } from '@/lib/email-templates'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { supabaseAdmin } from '@/lib/supabase/admin'

const PER_IP_DAY = 8
const ALL_PER_HOUR = 60
const DEDUPE_DAYS = 7
const DEFAULT_FROM = '"Assetra Digital web" <contact@quantecode.com>'

function hashIp(ip: string) {
  const salt = process.env.LEAD_IP_SALT || process.env.SECRETS_ENCRYPTION_KEY || 'assetra-leads'
  return createHash('sha256').update(salt + '|audit|' + ip).digest('hex').slice(0, 32)
}

const missingTable = (e: { code?: string } | null) => !!e && (e.code === '42P01' || e.code === 'PGRST205')
const cleanHost = (h: string | null) => (h ?? '').toLowerCase().replace(/[^a-z0-9.:-]/g, '').slice(0, 80)

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const t = AUDIT_COPY[(body as { lang?: unknown } | null)?.lang === 'en' ? 'en' : 'cs']

  if (await isBot('audit')) return NextResponse.json({ error: t.errFail }, { status: 403 })

  const ip = getClientIp(request)
  const rl = rateLimit(`audit:${ip}`, 4, 10 * 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: t.errMany },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    )
  }

  const checked = checkAudit(body)
  if (!checked.ok) return NextResponse.json({ error: checked.error, field: checked.field }, { status: 400 })
  if (checked.spam) return NextResponse.json({ ok: true })
  const a = checked.audit

  const ipHash = hashIp(ip)
  const now = new Date()
  const host = cleanHost(request.headers.get('x-forwarded-host') ?? request.headers.get('host'))

  // Fleet-wide limits + duplicate check. If the check itself fails (table not there yet) the
  // request is still taken — losing a real customer is worse than one unchecked request.
  const dayAgo = new Date(now.getTime() - 24 * 3600_000).toISOString()
  const hourAgo = new Date(now.getTime() - 3600_000).toISOString()
  const dedupeFrom = new Date(now.getTime() - DEDUPE_DAYS * 24 * 3600_000).toISOString()
  const [byIp, all, dup] = await Promise.all([
    supabaseAdmin.from('audit_requests').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', dayAgo),
    supabaseAdmin.from('audit_requests').select('id', { count: 'exact', head: true }).gte('created_at', hourAgo),
    supabaseAdmin.from('audit_requests').select('id').eq('email', a.email).eq('url', a.url).gte('created_at', dedupeFrom).limit(1),
  ])
  if (!byIp.error && !all.error && ((byIp.count ?? 0) >= PER_IP_DAY || (all.count ?? 0) >= ALL_PER_HOUR)) {
    if ((all.count ?? 0) >= ALL_PER_HOUR) console.error('[audit] global hourly cap reached')
    return NextResponse.json({ error: t.errMany }, { status: 429 })
  }
  if (!dup.error && (dup.data?.length ?? 0) > 0) return NextResponse.json({ ok: true, duplicate: true })

  let id: string | null = null
  const { data, error } = await supabaseAdmin
    .from('audit_requests')
    .insert({
      url: a.url,
      email: a.email,
      lang: a.lang,
      host,
      page: a.page,
      consent_version: AUDIT_CONSENT_VERSION,
      consent_at: now.toISOString(),
      ip_hash: ipHash,
      user_agent: (request.headers.get('user-agent') ?? '').slice(0, 300),
    })
    .select('id')
    .single()
  if (error) {
    console.error('[audit] insert failed:', error.code, error.message,
      missingTable(error) ? '— run supabase/migration-audit-requests.sql' : '')
  } else {
    id = data.id as string
  }

  const to = process.env.LEAD_NOTIFY_EMAIL?.trim() ?? ''
  let notified = false
  if (isValidEmail(to)) {
    notified = await sendEmail(
      to,
      auditSubject(a),
      auditEmailHtml(a, { id, stored: !!id, at: now, host, scanHref: `${APP_ORIGIN}/qscan?url=${encodeURIComponent(a.url)}` }),
      process.env.LEAD_NOTIFY_FROM || DEFAULT_FROM,
      { replyTo: a.email },
    )
    if (notified && id) {
      await supabaseAdmin.from('audit_requests').update({ notified_at: new Date().toISOString() }).eq('id', id)
    }
  } else {
    console.error('[audit] LEAD_NOTIFY_EMAIL is not set — no notification sent', id ? `(request ${id} stored)` : '(request NOT stored either)')
  }

  if (!id && !notified) return NextResponse.json({ error: t.errFail }, { status: 500 })
  return NextResponse.json({ ok: true })
}
