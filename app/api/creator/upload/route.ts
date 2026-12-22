// POST /api/creator/upload — a one-time signed upload URL into the private creator-inputs bucket.
// Videos are too big for a Vercel request body, so the browser PUTs the file straight to storage;
// POST /api/creator/upload/confirm then checks what actually arrived before anything may use it.
import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rate-limit'
import { reserveUpload } from '@/app/api/upload/_lib/quota'
import { CREATOR_INPUT_BUCKET, INPUT_LIMITS } from '@/lib/creator/model'

export const maxDuration = 20

const EXT: Record<string, string> = {
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
}
const DAILY = { maxFiles: 40, maxBytes: 1024 * 1024 * 1024 }

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!rateLimit(`creator-upload:${userId}`, 20, 60_000).allowed) return NextResponse.json({ error: 'Too many uploads. Try again in a minute.' }, { status: 429 })
  const body = (await request.json().catch(() => null)) as { type?: unknown; size?: unknown } | null
  const type = typeof body?.type === 'string' ? body.type : ''
  const size = Number(body?.size)
  const ext = EXT[type]
  if (!ext) return NextResponse.json({ error: 'Upload a video (MP4, MOV, WebM), a photo (JPEG, PNG, WebP) or a PDF.' }, { status: 415 })
  const limit = type.startsWith('video/') ? INPUT_LIMITS.video.maxBytes : type.startsWith('image/') ? INPUT_LIMITS.image.maxBytes : INPUT_LIMITS.file.maxBytes
  if (!(size > 0) || size > limit) return NextResponse.json({ error: `The file is too big (max ${Math.round(limit / 1024 / 1024)} MB).` }, { status: 413 })

  const quota = await reserveUpload(userId, CREATOR_INPUT_BUCKET, size, DAILY, `${userId}/creator`)
  if (!quota.ok) return NextResponse.json({ error: quota.error }, { status: quota.status })
  const path = `${userId}/creator/${randomUUID()}.${ext}`
  const { data, error } = await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) {
    await quota.release()
    return NextResponse.json({ error: 'Uploads are not set up yet.' }, { status: 503 })
  }
  return NextResponse.json({ path, uploadUrl: data.signedUrl })
}
