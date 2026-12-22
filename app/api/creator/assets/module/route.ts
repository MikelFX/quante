// POST /api/creator/assets/module { name, look } — keeps picked layers of a design as an element of
// one's own. The layers are cleaned like a whole design; files in them must be the caller's own.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { MAX_ASSETS, assetItem, assetName, assetsById, countAssets, mentionedAssets, saveModule } from '@/lib/creator/asset-store'
import { cleanLook } from '@/lib/creator/kit-edit'

const MAX_BYTES = 200_000

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-asset:${userId}`, 20, 60_000).allowed) return NextResponse.json({ error: 'Too many at once. Try again in a minute.', code: 'rate_limited' }, { status: 429 })
  const text = await request.text()
  if (text.length > MAX_BYTES) return NextResponse.json({ error: 'This element is too big.', code: 'size' }, { status: 413 })
  let b: { name?: unknown; look?: unknown }
  try { b = JSON.parse(text) } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const name = assetName(b?.name)
  const look = cleanLook(b?.look, await assetsById(userId, mentionedAssets(b?.look)))
  if (!name || !look) return NextResponse.json({ error: 'Pick something first and give it a name.' }, { status: 400 })
  const have = await countAssets(userId)
  if (have === null) return NextResponse.json({ error: 'Own elements are not set up yet.', code: 'not_ready' }, { status: 503 })
  if (have >= MAX_ASSETS) return NextResponse.json({ error: `You can keep up to ${MAX_ASSETS} files. Delete some first.`, code: 'full' }, { status: 409 })
  const row = await saveModule(userId, name, look)
  return row ? NextResponse.json({ asset: await assetItem(row) }) : NextResponse.json({ error: 'Could not save. Try again.', code: 'save' }, { status: 503 })
}
