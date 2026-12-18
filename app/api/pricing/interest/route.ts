// POST /api/pricing/interest — the Pro interest test (lib/pro-interest.ts). Public, no account:
// the Agency page's calculator sends { plan: 'pro', event: 'view' | 'click', locale, credits, hosted }.
// One row per IP hash, day and event (duplicates are ignored). Nothing is charged, nothing e-mailed,
// no personal data stored. Without supabase/migration-pro-interest.sql it answers 204 and stores
// nothing — the page works the same.
import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isBot } from '@/lib/assetra/bot'
import { cleanInterest } from '@/lib/pro-interest'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { supabaseAdmin } from '@/lib/supabase/admin'

function hashIp(ip: string) {
  const salt = process.env.LEAD_IP_SALT || process.env.SECRETS_ENCRYPTION_KEY || 'assetra-leads'
  return createHash('sha256').update(salt + '|pro-interest|' + ip).digest('hex').slice(0, 32)
}

export async function POST(request: Request) {
  const row = cleanInterest(await request.json().catch(() => null))
  if (!row) return NextResponse.json({ error: 'Bad request.' }, { status: 400 })
  const ip = getClientIp(request)
  if (!rateLimit(`pro-interest:${ip}`, 10, 10 * 60_000).allowed) return new NextResponse(null, { status: 204 })
  if (await isBot('pro-interest')) return new NextResponse(null, { status: 204 })
  const { error } = await supabaseAdmin
    .from('pricing_interest')
    .upsert({ ...row, ip_hash: hashIp(ip) }, { onConflict: 'plan,event,ip_hash,day', ignoreDuplicates: true })
  if (error && error.code !== '42P01' && error.code !== 'PGRST205') console.error('[pricing/interest]', error.message)
  return new NextResponse(null, { status: 204 })
}
