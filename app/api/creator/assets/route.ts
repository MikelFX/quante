// GET /api/creator/assets[?batch=<id>] — the caller's logos, fonts and graphics, with links to draw
// them. With `batch` the page is waiting for drawn graphics: the order is moved on after the answer.
import { after, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { assetList } from '@/lib/creator/asset-store'
import { advanceBatch } from '@/lib/creator/assets'

export const maxDuration = 300

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const batch = new URL(request.url).searchParams.get('batch')
  const res = await assetList(userId)
  if (batch && res.items.some((a) => a.batch === batch && a.status !== 'ready' && a.status !== 'failed')) after(() => advanceBatch(batch))
  return NextResponse.json(res)
}
