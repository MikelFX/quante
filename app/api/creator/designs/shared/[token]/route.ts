// GET /api/creator/designs/shared/[token] — a design its owner shared by link: the look only (name,
// description, words, colours, tone, formats and the kit without the owner's logo and own font).
// Never the owner's reference files or account.
import { NextResponse } from 'next/server'
import { assetViews } from '@/lib/creator/asset-store'
import { freezeRow, loadByShareToken } from '@/lib/creator/designs'

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const row = await loadByShareToken((await params).token)
  if (!row) return NextResponse.json({ error: 'This link is not valid any more.' }, { status: 404 })
  const { references: _r, visibility: _v, kitAssets, ...look } = await freezeRow(row, true)
  return NextResponse.json({ design: { ...look, assets: await assetViews(Object.values(kitAssets ?? {})), version: row.version } })
}
