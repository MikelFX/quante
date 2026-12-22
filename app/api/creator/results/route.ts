// GET /api/creator/results — what the user's Creator pieces brought as ads: per piece and per Brand
// kit (visits, orders, sales from their own shops). Free, changes nothing (lib/creator/ad.ts).
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { creatorResults } from '@/lib/creator/ads'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  try {
    return NextResponse.json(await creatorResults(userId), { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[creator/results] not read:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Could not read the results.' }, { status: 500 })
  }
}
