// GET /api/store/marketing?projectId=… — the ad networks a store measures with (CLAUDE.md §13zf).
// Called server-side by a deployed store's locked /api/marketing (lib/store-template/marketing.ts),
// which the shopper's browser asks only after cookie consent. Public, like /api/store/shipping: the
// answer holds only public pixel ids (every page that loads a pixel shows its id) and the VAT rate
// in the store's prices. No access token is ever stored or returned. Without
// supabase/migration-store-marketing.sql the store gets nothing and no pixel loads.
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/auth/project'
import { storeConfig } from '@/lib/marketing/model'

const HEADERS = { 'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' }

let warned = false

export async function GET(request: Request) {
  const projectId = new URL(request.url).searchParams.get('projectId')
  if (!isUuid(projectId)) return NextResponse.json({ error: 'projectId required' }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('project_secrets')
    .select('marketing_json, merchant_json')
    .eq('project_id', projectId)
    .maybeSingle()
  if (error) {
    // Most likely the migration has not run yet: no pixels, said once per instance.
    if (!warned) {
      warned = true
      console.warn('[store/marketing] read failed (run supabase/migration-store-marketing.sql?):', error.message)
    }
    return NextResponse.json({}, { headers: HEADERS })
  }
  const row = data as { marketing_json?: unknown; merchant_json?: { vatRegistered?: unknown } | null } | null
  const cfg = storeConfig((row?.marketing_json ?? {}) as Record<string, string>, row?.merchant_json ?? null)
  return NextResponse.json(cfg, { headers: HEADERS })
}
