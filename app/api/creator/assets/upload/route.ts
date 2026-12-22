// POST /api/creator/assets/upload { slot, type, size } — a one-time signed upload URL into the private
// creator-kits bucket. What arrived is checked by /assets/confirm before anything may use it.
import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rate-limit'
import { reserveUpload } from '@/app/api/upload/_lib/quota'
import { KIT_BUCKET, MAX_ASSETS, countAssets } from '@/lib/creator/asset-store'
import { EXT_MIME, uploadKind } from '@/lib/creator/kit-files'
import { ASSET_SLOTS, type AssetSlot } from '@/lib/creator/kit'

const DAILY = { maxFiles: 60, maxBytes: 300 * 1024 * 1024 }

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-asset:${userId}`, 20, 60_000).allowed) return NextResponse.json({ error: 'Too many uploads. Try again in a minute.', code: 'rate_limited' }, { status: 429 })
  const b = (await request.json().catch(() => null)) as { slot?: unknown; ext?: unknown; size?: unknown } | null
  if (!b || !ASSET_SLOTS.includes(b.slot as AssetSlot) || b.slot === 'module') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const kind = uploadKind(b.slot as AssetSlot)
  const ext = b.ext === 'jpeg' ? 'jpg' : b.ext
  if (typeof ext !== 'string' || !(kind.exts as readonly string[]).includes(ext)) return NextResponse.json({ error: `Use one of: ${kind.exts.join(', ')}.`, code: 'type' }, { status: 415 })
  const size = Number(b.size)
  if (!(size > 0) || size > kind.maxBytes) return NextResponse.json({ error: `The file is too big (max ${Math.round(kind.maxBytes / 1024 / 1024)} MB).`, code: 'size' }, { status: 413 })
  const have = await countAssets(userId)
  if (have === null) return NextResponse.json({ error: 'Designs with own graphics are not set up yet.', code: 'not_ready' }, { status: 503 })
  if (have >= MAX_ASSETS) return NextResponse.json({ error: `You can keep up to ${MAX_ASSETS} files. Delete some first.`, code: 'full' }, { status: 409 })

  const quota = await reserveUpload(userId, KIT_BUCKET, size, DAILY, userId)
  if (!quota.ok) return NextResponse.json({ error: quota.error, code: 'quota' }, { status: quota.status })
  const path = `${userId}/in/${randomUUID()}.${ext}`
  const { data, error } = await supabaseAdmin.storage.from(KIT_BUCKET).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) {
    await quota.release()
    return NextResponse.json({ error: 'Uploads are not set up yet.', code: 'not_ready' }, { status: 503 })
  }
  return NextResponse.json({ path, uploadUrl: data.signedUrl, type: EXT_MIME[ext] })
}
