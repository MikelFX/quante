// GET / PATCH / DELETE /api/creator/designs/[id] — the owner's own design only (404 for anyone else,
// so a private design's existence is not revealed). A change bumps the version; jobs keep the
// snapshot they were made with, and the library keeps the approved one. Deleting withdraws it there.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { assetsById, mentionedAssets } from '@/lib/creator/asset-store'
import { withdraw } from '@/lib/creator/library'
import { CREATOR_INPUT_BUCKET, normalizeDesign } from '@/lib/creator/model'
import { designToRow, loadOwnRow, newShareToken, viewOf, type DesignRow } from '@/lib/creator/designs'

type Ctx = { params: Promise<{ id: string }> }
const notFound = () => NextResponse.json({ error: 'Design not found.' }, { status: 404 })

export async function GET(_req: Request, { params }: Ctx) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const row = await loadOwnRow((await params).id, userId)
  if (!row) return notFound()
  const design = await viewOf(row, userId)
  // Signed links to the owner's own reference files, for the editor's thumbnails.
  const { data } = design.references.length ? await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).createSignedUrls(design.references, 3600) : { data: null }
  const refUrls = Object.fromEntries((data ?? []).filter((x) => x.path && x.signedUrl).map((x) => [x.path as string, x.signedUrl]))
  return NextResponse.json({ design, refUrls })
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const row = await loadOwnRow((await params).id, userId)
  if (!row) return notFound()
  const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!raw) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const { design, errors } = normalizeDesign(raw, userId, await assetsById(userId, mentionedAssets(raw.kit)))
  if (errors.length) return NextResponse.json({ error: 'Fill in a name and describe the style (at least 10 characters).', fields: errors }, { status: 400 })
  const { data, error } = await supabaseAdmin
    .from('creator_designs')
    .update({
      ...designToRow(design),
      share_token: design.visibility === 'link' ? row.share_token ?? newShareToken() : null,
      version: row.version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('user_id', userId)
    .select('*')
    .single()
  if (error || !data) return NextResponse.json({ error: 'Could not save.' }, { status: 500 })
  return NextResponse.json({ design: await viewOf(data as DesignRow, userId) })
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const row = await loadOwnRow((await params).id, userId)
  if (!row) return notFound()
  await withdraw(userId, row.id)
  await supabaseAdmin.from('creator_designs').update({ deleted_at: new Date().toISOString(), share_token: null, visibility: 'private' }).eq('id', row.id).eq('user_id', userId)
  return NextResponse.json({ ok: true })
}
