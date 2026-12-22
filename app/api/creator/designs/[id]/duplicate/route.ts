// POST /api/creator/designs/[id]/duplicate — copies the caller's own design or a preset into a new
// private design.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { assetsById, mentionedAssets } from '@/lib/creator/asset-store'
import { PRESET_DESIGNS } from '@/lib/creator/model'
import { designToRow, loadOwnRow, rowToDesign, viewOf, type DesignRow } from '@/lib/creator/designs'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const id = (await params).id
  const preset = PRESET_DESIGNS.find((p) => p.id === id)
  const row = preset ? null : await loadOwnRow(id, userId)
  if (!preset && !row) return NextResponse.json({ error: 'Design not found.' }, { status: 404 })
  const base = preset ? (({ id: _i, ...d }) => d)(preset) : rowToDesign(row as DesignRow, await assetsById(userId, mentionedAssets(row?.kit)))
  const copy = { ...base, name: `${base.name} (copy)`.slice(0, 60), visibility: 'private' as const }
  const { data, error } = await supabaseAdmin
    .from('creator_designs')
    .insert({ user_id: userId, ...designToRow(copy), copied_from: row?.id ?? null })
    .select('*')
    .single()
  if (error || !data) return NextResponse.json({ error: 'Content Creator is not set up yet.' }, { status: 503 })
  return NextResponse.json({ design: await viewOf(data as DesignRow, userId) })
}
