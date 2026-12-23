'use client'

// Content Creator — the owner's logos, fonts and graphics in the browser: the list, uploads (signed
// URL → the server reads the real type and prepares the file), deleting, and orders of graphics drawn
// by AI, polled until every piece is ready or refunded.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AssetSlot, GraphicSlot, KitAsset } from '@/lib/creator/kit'
import type { Look } from '@/lib/creator/kit-edit'
import { uploadKind } from '@/lib/creator/kit-files'
import type { TypePlan } from '@/lib/creator/type-build'
import { creditsChanged, signedFetch } from '@/lib/client/session'
import type { PreviewAssets } from '../KitPreview'

export interface Item extends KitAsset { status: 'waiting' | 'generating' | 'processing' | 'ready' | 'failed'; batch: string | null; error: string | null; url: string | null; /** One's own element. */ look: Look | null; /** What an own typeface was drawn from. */ typed: TypePlan | null }
export const isOpen = (i: Item) => i.status !== 'ready' && i.status !== 'failed'
export type Res<T> = { ok: true; data: T } | { ok: false; code: string; error?: string }

/** What may be paid in credits: the bar reads the balance again after each of these. */
const PAID = /^\/api\/creator\/(?:jobs|ask|shop|library|assets\/generate)\b/

export async function api<T>(url: string, method = 'GET', body?: unknown): Promise<Res<T>> {
  try {
    const res = await signedFetch(url, { method, cache: 'no-store', headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
    const data = await res.json().catch(() => ({}))
    // Signed out in the meantime: the bar finds out, too.
    if (res.status === 401 || (method !== 'GET' && PAID.test(url))) creditsChanged()
    return res.ok ? { ok: true, data: data as T } : { ok: false, code: data.code ?? (data.fields ? 'fields' : res.status === 401 ? 'sign_in' : res.status === 404 ? 'not_found' : res.status === 429 ? 'rate_limited' : res.status === 503 ? 'not_ready' : 'other'), error: data.error }
  } catch {
    return { ok: false, code: 'other' }
  }
}

/** SVG → PNG in the browser: the server never opens an SVG (it can carry scripts and links). */
async function rasterise(file: File): Promise<File | null> {
  const url = URL.createObjectURL(new Blob([await file.text()], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = 1200 / Math.max(img.naturalWidth || 300, img.naturalHeight || 150)
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round((img.naturalWidth || 300) * k))
    c.height = Math.max(1, Math.round((img.naturalHeight || 150) * k))
    c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
    const png = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'))
    return png ? new File([png], file.name.replace(/\.svg$/i, '.png'), { type: 'image/png' }) : null
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** A photo from a phone: turned the way it was taken and small enough to send. */
async function shrink(file: File): Promise<File> {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const k = Math.min(1, 1920 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.width * k))
    c.height = Math.max(1, Math.round(img.height * k))
    c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
    const type = /png|webp/.test(file.type) ? 'image/png' : 'image/jpeg'
    const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, type, 0.93))
    return out ? new File([out], `${file.name.replace(/\.[^.]+$/, '')}.${type === 'image/png' ? 'png' : 'jpg'}`, { type }) : file
  } catch {
    return file
  }
}

/** `on` = signed in: without an account there is nothing to load and nowhere to upload. */
export function useAssets(known: PreviewAssets, on = true) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [ready, setReady] = useState(true)
  const [batch, setBatch] = useState<string | null>(null)
  const [first, setFirst] = useState(known)

  const load = useCallback(async (b?: string | null) => {
    const r = await api<{ items: Item[]; ready: boolean }>(`/api/creator/assets${b ? `?batch=${b}` : ''}`)
    if (!r.ok) return null
    setItems(r.data.items)
    setReady(r.data.ready)
    return r.data.items
  }, [])

  useEffect(() => {
    if (!on) return
    // An order that was still being drawn when the page was closed goes on.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on mount
    load().then((l) => { const open = l?.find(isOpen); if (open?.batch) setBatch(open.batch) })
  }, [load, on])

  useEffect(() => {
    if (!batch) return
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      const l = await load(batch)
      if (stop) return
      // What could not be drawn was returned.
      if (l && !l.some((i) => i.batch === batch && isOpen(i))) { setBatch(null); creditsChanged(); return }
      timer = setTimeout(tick, 4000)
    }
    timer = setTimeout(tick, 2500)
    return () => { stop = true; clearTimeout(timer) }
  }, [batch, load])

  const assets = useMemo<PreviewAssets>(
    () => ({ ...first, ...Object.fromEntries((items ?? []).filter((i) => i.status === 'ready').map((i) => [i.id, i])) }),
    [items, first],
  )

  const upload = useCallback(async (slot: AssetSlot, picked: File, cutOut: boolean, typed?: TypePlan): Promise<Res<{ asset: Item; missing: string }>> => {
    const svg = picked.type === 'image/svg+xml' || /\.svg$/i.test(picked.name)
    if (svg && (slot === 'font' || slot === 'logoMotion')) return { ok: false, code: 'type' }
    const file = svg ? await rasterise(picked) : slot === 'photo' ? await shrink(picked) : picked
    if (!file) return { ok: false, code: 'read' }
    const kind = uploadKind(slot)
    const ext = (file.name.split('.').pop() ?? '').toLowerCase().replace('jpeg', 'jpg').replace('apng', 'png')
    if (!(kind.exts as readonly string[]).includes(ext)) return { ok: false, code: 'type' }
    if (file.size > kind.maxBytes) return { ok: false, code: 'size' }
    const start = await api<{ path: string; uploadUrl: string; type: string }>('/api/creator/assets/upload', 'POST', { slot, ext, size: file.size })
    if (!start.ok) return start
    const put = await fetch(start.data.uploadUrl, { method: 'PUT', headers: { 'content-type': start.data.type, 'x-upsert': 'false' }, body: file }).catch(() => null)
    if (!put?.ok) return { ok: false, code: 'missing' }
    const done = await api<{ asset: Item; missing: string }>('/api/creator/assets/confirm', 'POST', { path: start.data.path, slot, name: picked.name.replace(/\.[^.]+$/, ''), cutOut, rights: true, typed })
    if (done.ok) setItems((l) => [done.data.asset, ...(l ?? [])])
    return done
  }, [])

  /** Keeps picked elements as one's own element. */
  const keep = useCallback(async (name: string, look: Look): Promise<Res<{ asset: Item }>> => {
    const r = await api<{ asset: Item }>('/api/creator/assets/module', 'POST', { name, look })
    if (r.ok) setItems((l) => [r.data.asset, ...(l ?? [])])
    return r
  }, [])

  const remove = useCallback(async (id: string) => {
    const r = await api(`/api/creator/assets/${id}`, 'DELETE')
    if (r.ok) { setFirst((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== id))); setItems((l) => (l ?? []).filter((i) => i.id !== id)) }
    return r.ok
  }, [])

  const draw = useCallback(async (o: { slots: GraphicSlot[]; idea: string; style: string; colors: string[]; like: string | null }): Promise<Res<{ batch: string; credits: number }>> => {
    const r = await api<{ batch: string; credits: number }>('/api/creator/assets/generate', 'POST', { ...o, confirm: true })
    if (r.ok) { await load(); setBatch(r.data.batch) }
    return r
  }, [load])

  return { items, ready, assets, batch, watch: setBatch, reload: load, upload, keep, remove, draw }
}
