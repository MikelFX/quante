// POST /api/creator/upload/confirm { path } — checks an upload that went straight to storage: the
// type from its first bytes (never the browser's label), the size, and for a video its length and
// picture. A file that fails is deleted. Only confirmed uploads (creator_uploads rows) can be used.
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { readFile, stat } from 'fs/promises'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { CREATOR_INPUT_BUCKET, INPUT_LIMITS, isOwnCreatorInput, sniffMedia } from '@/lib/creator/model'
import { download, probe, withTemp } from '@/lib/creator/media'

export const maxDuration = 60

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = (await request.json().catch(() => null)) as { path?: unknown } | null
  const path = body?.path
  if (!isOwnCreatorInput(userId, path)) return NextResponse.json({ error: 'Unknown upload.' }, { status: 400 })

  const reject = async (error: string, status = 415) => {
    await supabaseAdmin.storage.from(CREATOR_INPUT_BUCKET).remove([path])
    return NextResponse.json({ error }, { status })
  }
  const checked = await withTemp(async (dir, bin) => {
    const local = await download(CREATOR_INPUT_BUCKET, path, dir, 'upload')
    if (!local) return { error: 'The upload did not arrive. Try again.', status: 404 }
    const bytes = (await stat(local)).size
    const head = (await readFile(local)).subarray(0, 64)
    const kind = sniffMedia(new Uint8Array(head))
    if (!kind) return { error: 'This file type is not supported.', status: 415 }
    if (!path.endsWith('.' + kind.ext) && !(kind.ext === 'mp4' && path.endsWith('.mov')) && !(kind.ext === 'mov' && path.endsWith('.mp4'))) {
      return { error: 'The file is not what its name says.', status: 415 }
    }
    const limit = INPUT_LIMITS[kind.kind].maxBytes
    if (bytes > limit) return { error: `The file is too big (max ${Math.round(limit / 1024 / 1024)} MB).`, status: 413 }
    if (kind.kind === 'file') return { meta: { kind: kind.kind, mime: kind.mime, bytes, duration: 0, width: 0, height: 0 } }
    const p = await probe(bin, local)
    if (!p || !(p.width > 0)) return { error: 'The file could not be read.', status: 415 }
    if (kind.kind === 'video' && (p.duration <= 0.5 || p.duration > INPUT_LIMITS.video.maxSeconds)) {
      return { error: `Videos can be up to ${INPUT_LIMITS.video.maxSeconds} seconds long.`, status: 413 }
    }
    return { meta: { kind: kind.kind, mime: kind.mime, bytes, duration: kind.kind === 'video' ? Number(p.duration.toFixed(2)) : 0, width: p.width, height: p.height } }
  })
  if (!checked) return NextResponse.json({ error: 'Checking uploads is not available right now.' }, { status: 503 })
  if ('error' in checked) return reject(checked.error as string, checked.status as number)

  const { error } = await supabaseAdmin.from('creator_uploads').upsert({ path, user_id: userId, ...checked.meta })
  if (error) return NextResponse.json({ error: 'Content Creator is not set up yet.' }, { status: 503 })
  return NextResponse.json({ path, ...checked.meta })
}
