// GET /api/creator/designs/shared/[token] — a design its owner shared by link: the style only (name,
// description, words, colours, type, tone, formats). Never the owner's reference files or account.
import { NextResponse } from 'next/server'
import { loadByShareToken, rowToDesign } from '@/lib/creator/designs'

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const row = await loadByShareToken((await params).token)
  if (!row) return NextResponse.json({ error: 'This link is not valid any more.' }, { status: 404 })
  const { references: _r, visibility: _v, ...style } = rowToDesign(row)
  return NextResponse.json({ design: { ...style, version: row.version } })
}
