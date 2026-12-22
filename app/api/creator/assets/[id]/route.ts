// DELETE /api/creator/assets/[id] — removes an own logo, font or graphic. Designs that used it fall
// back to the built-in look; pieces being made and approved library designs keep their copy.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { deleteAsset } from '@/lib/creator/asset-store'

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  return (await deleteAsset(userId, (await params).id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Not found.' }, { status: 404 })
}
