// Admin → Audits (2026-12-01): the free-audit requests from the slide-in panel (AuditOffer.tsx).
//
// GET   /api/admin/audit            → { setUp, requests: [...newest 200] }
// PATCH /api/admin/audit { id, status?, sampleUrl?, note? }
//
// Admin only (lib/admin.ts requireAdmin; fails closed). Metadata only: nothing here e-mails the
// visitor — the owner sends the sample from their own mailbox (the notification has Reply-To set).

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin'
import { parseAuditUpdate } from '@/lib/assetra/audit'
import { supabaseAdmin } from '@/lib/supabase/admin'

const err = (status: number, error: string) => NextResponse.json({ error }, { status })
const missingTable = (e: { code?: string } | null) => !!e && (e.code === '42P01' || e.code === 'PGRST205')

export async function GET() {
  if (!(await requireAdmin())) return err(403, 'Admins only.')
  const { data, error } = await supabaseAdmin
    .from('audit_requests')
    .select('id, created_at, url, email, lang, host, page, status, sample_url, sent_at, note, notified_at')
    .order('created_at', { ascending: false })
    .limit(200)
  if (missingTable(error)) return NextResponse.json({ setUp: false, requests: [] })
  if (error) return err(500, 'Could not load the audit requests.')
  return NextResponse.json({ setUp: true, requests: data ?? [] })
}

export async function PATCH(request: Request) {
  if (!(await requireAdmin())) return err(403, 'Admins only.')
  const parsed = parseAuditUpdate(await request.json().catch(() => null))
  if (!parsed.ok) return err(400, parsed.error)
  const { data, error } = await supabaseAdmin
    .from('audit_requests')
    .update(parsed.update)
    .eq('id', parsed.id)
    .select('id, created_at, url, email, lang, host, page, status, sample_url, sent_at, note, notified_at')
    .single()
  if (error) return err(error.code === 'PGRST116' ? 404 : 500, 'Could not save.')
  return NextResponse.json({ request: data })
}
