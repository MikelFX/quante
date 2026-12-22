// POST /api/creator/assets/confirm { path, slot, name, cutOut, rights, typed? } — turns an upload into a logo,
// a font, a
// photo or a graphic: the real type from its bytes, the plain background cut away, the size the
// layout needs. `typed` = what an own typeface was drawn from, so it can be drawn further. The raw file
// is deleted either way.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit } from '@/lib/rate-limit'
import { assetItem, assetName } from '@/lib/creator/asset-store'
import { createFromUpload, type AssetError } from '@/lib/creator/assets'
import { isKitUpload } from '@/lib/creator/kit-files'
import { ASSET_SLOTS, type AssetSlot } from '@/lib/creator/kit'
import { normalizeType } from '@/lib/creator/type-build'

export const maxDuration = 300

const ERRORS: Record<AssetError, [number, string]> = {
  missing: [404, 'The upload did not arrive. Try again.'],
  type: [415, 'This file type cannot be used here.'],
  size: [413, 'The file is too big.'],
  read: [415, 'The file could not be read.'],
  font: [415, 'This font could not be read. Use a TTF or OTF file.'],
  still: [415, 'This file does not move. Upload it as a still logo.'],
  empty: [415, 'There is nothing to see in this file.'],
  save: [500, 'Could not save. Try again.'],
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-asset:${userId}`, 20, 60_000).allowed) return NextResponse.json({ error: 'Too many uploads. Try again in a minute.', code: 'rate_limited' }, { status: 429 })
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!b || !ASSET_SLOTS.includes(b.slot as AssetSlot) || b.slot === 'module' || !isKitUpload(userId, b.path)) return NextResponse.json({ error: 'Unknown upload.' }, { status: 400 })
  if (b.rights !== true) return NextResponse.json({ error: 'Confirm that you may use this file.', code: 'rights' }, { status: 400 })
  const name = assetName(b.name)
  const made = await createFromUpload({ userId, path: b.path, slot: b.slot as AssetSlot, name, cutOut: b.cutOut === true, ...(b.slot === 'font' && b.typed ? { typed: normalizeType(b.typed) } : {}) })
  if (!made.ok) return NextResponse.json({ error: ERRORS[made.code][1], code: made.code }, { status: ERRORS[made.code][0] })
  return NextResponse.json({ asset: await assetItem(made.asset), missing: made.missing ?? '' })
}
