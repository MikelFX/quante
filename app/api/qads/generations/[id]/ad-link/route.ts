// GET /api/qads/generations/[id]/ad-link[?store=<projectId>] — where this ad's link can lead
// (CLAUDE.md §13zd): the owner's live stores, and for the chosen one (default: the generation's own
// store, else the newest live store) the product's page when its name matches. The link itself is
// built in the browser (lib/qads/ad-link.ts), so changing the network or the version is instant.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/auth/project'
import { adDestinationPath } from '@/lib/qads/ad-link'
import { liveStores } from '@/lib/qads/ad-sales'
import { loadStoreProductSlugs } from '@/lib/qads/store-catalog'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: gen } = await supabaseAdmin
    .from('qads_generations').select('id, product_name, project_id').eq('id', id).eq('user_id', userId).maybeSingle()
  if (!gen) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const g = gen as { id: string; product_name: string | null; project_id: string | null }

  try {
    const stores = await liveStores(userId)
    const wanted = new URL(request.url).searchParams.get('store')
    const chosen = stores.find((s) => s.id === wanted) ?? stores.find((s) => s.id === g.project_id) ?? stores[0] ?? null
    const productPath = chosen ? adDestinationPath(g.product_name ?? '', await loadStoreProductSlugs(chosen.id).catch(() => [])) : null
    return NextResponse.json({
      productName: g.product_name ?? '',
      projectId: g.project_id,
      stores,
      store: chosen?.id ?? null,
      productPath,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[qads/ad-link] failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Could not read your stores.' }, { status: 500 })
  }
}
