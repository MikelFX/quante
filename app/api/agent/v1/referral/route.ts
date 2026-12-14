// POST /api/agent/v1/referral {referrer, utm, path} — one person arrived from an AI assistant's
// answer (lib/agents/referrals.ts). Sent once per page load by app/(site)/_components/AiReferral.tsx.
// Counted only for a known assistant and a sane path; nothing about the visitor is stored. Always 204.
import { aiReferralSource, referralPath } from '@/lib/agents/referrals'
import { getClientIp } from '@/lib/rate-limit'

const seen = new Map<string, number[]>()
const LIMIT = 30 // per address per 10 minutes, per instance — a counter, not a target

function limited(ip: string): boolean {
  const now = Date.now()
  const hits = (seen.get(ip) ?? []).filter((t) => now - t < 600_000)
  hits.push(now)
  seen.set(ip, hits)
  if (seen.size > 5000) seen.clear()
  return hits.length > LIMIT
}

const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { referrer?: unknown; utm?: unknown; path?: unknown } | null
  if (!body || typeof body !== 'object') return done()
  const source = aiReferralSource(typeof body.referrer === 'string' ? body.referrer.slice(0, 500) : null, typeof body.utm === 'string' ? body.utm : null)
  const path = referralPath(body.path)
  if (!source || !path || limited(getClientIp(req))) return done()
  try {
    const { supabaseAdmin } = await import('@/lib/supabase/admin')
    await supabaseAdmin.rpc('agent_referral_hit', { p_source: source, p_path: path })
  } catch { /* table not there yet: nothing to count into */ }
  return done()
}
