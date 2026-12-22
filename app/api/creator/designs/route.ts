// GET  /api/creator/designs — the caller's designs + AssetraDigital presets.
// POST /api/creator/designs — save a new design (cleaned by normalizeDesign: own references only,
// assets only, hex colours). Offering it in the library is /designs/[id]/listing.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rate-limit'
import { assetsById, mentionedAssets } from '@/lib/creator/asset-store'
import { normalizeDesign } from '@/lib/creator/model'
import { designToRow, listDesigns, newShareToken, viewOf, type DesignRow } from '@/lib/creator/designs'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  return NextResponse.json(await listDesigns(userId))
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-design:${userId}`, 30, 60_000).allowed) return NextResponse.json({ error: 'Too many changes. Try again in a minute.' }, { status: 429 })
  const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!raw) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const { design, errors } = normalizeDesign(raw, userId, await assetsById(userId, mentionedAssets(raw.kit)))
  if (errors.length) return NextResponse.json({ error: 'Fill in a name and describe the style (at least 10 characters).', fields: errors }, { status: 400 })
  const { count } = await supabaseAdmin.from('creator_designs').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('deleted_at', null)
  if ((count ?? 0) >= 200) return NextResponse.json({ error: 'You can keep up to 200 designs.' }, { status: 409 })
  const { data, error } = await supabaseAdmin
    .from('creator_designs')
    .insert({ user_id: userId, ...designToRow(design), share_token: design.visibility === 'link' ? newShareToken() : null })
    .select('*')
    .single()
  if (error || !data) return NextResponse.json({ error: 'Content Creator is not set up yet.' }, { status: 503 })
  return NextResponse.json({ design: await viewOf(data as DesignRow, userId) })
}
