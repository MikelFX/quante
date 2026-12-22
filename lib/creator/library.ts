// Content Creator — the design library (server-only): offering a design, getting one, paying for it,
// rating and reporting it, and the operator's decisions. People see and use the approved snapshot, so
// an owner's later edit changes nothing until it is approved again. Prices are in credits: the buyer
// pays, the author's share waits PAYOUT_DAYS and is then credited once, our fee is what is left.
import 'server-only'
import { randomUUID } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { debitCredits, grantCredits, refundDebit } from '@/lib/credits'
import { hasPaidPurchase } from '@/lib/qbox/store'
import { assetViews } from './asset-store'
import type { AssetView, JobDesign } from './designs'
import { kitAssetIds } from './kit'
import { PAYOUT_DAYS, mayRate, publishBlock, ratingOf, split, type ListingStatus, type PriceType, type SortBy } from './market'
import type { DesignSnapshot } from './model'

export interface ListingRow {
  id: string; design_id: string; user_id: string; author_name: string; name: string; category: string; status: ListingStatus
  price_type: PriceType; price_credits: number; snapshot: DesignSnapshot | null; pending: (DesignSnapshot & { listing?: { author: string; type: PriceType; credits: number } }) | null
  note: string | null; gets: number; uses: number; rating_sum: number; rating_count: number; approved_at: string | null; created_at: string; updated_at: string
}

const listings = () => supabaseAdmin.from('creator_listings')
const sales = () => supabaseAdmin.from('creator_design_sales')

/** A design as everybody may see it. The words of a paid one stay hidden until it is theirs. */
export interface ListingView {
  id: string; name: string; description: string; author: string; category: string; tone: string; formats: string[]; colors: string[]; fonts: string[]
  priceType: PriceType; price: number; uses: number; gets: number; rating: number | null; ratings: number
  kit: DesignSnapshot['kit']; assets: Record<string, AssetView>; style: string | null; own: boolean; has: boolean; myStars: number | null; mayRate: boolean
}

async function view(r: ListingRow, o: { own: boolean; has: boolean; myStars?: number | null; mayRate?: boolean }): Promise<ListingView> {
  const s = r.snapshot as DesignSnapshot
  const files = kitAssetIds(s.kit).map((id) => s.kitAssets?.[id]).filter((a) => !!a)
  return {
    id: r.id, name: r.name, description: s.description, author: r.author_name, category: r.category, tone: s.tone, formats: s.formats, colors: s.colors, fonts: s.fonts,
    priceType: r.price_type, price: r.price_credits, uses: r.uses, gets: r.gets, rating: ratingOf(r.rating_sum, r.rating_count), ratings: r.rating_count,
    kit: s.kit, assets: await assetViews(files), style: r.price_type === 'free' || o.own || o.has ? s.style : null,
    own: o.own, has: o.has, myStars: o.myStars ?? null, mayRate: o.mayRate ?? false,
  }
}

async function ownedIds(userId: string | null, ids: string[]): Promise<Set<string>> {
  if (!userId || !ids.length) return new Set()
  const { data } = await sales().select('listing_id').eq('buyer_id', userId).eq('kind', 'get').neq('status', 'refunded').in('listing_id', ids)
  return new Set((data ?? []).map((r) => r.listing_id as string))
}

export const PAGE = 24

export async function browse(userId: string | null, q: { search: string; category: string | null; sort: SortBy; free: boolean; page: number }): Promise<{ items: ListingView[]; more: boolean; ready: boolean }> {
  let query = listings().select('*').eq('status', 'approved')
  if (q.category) query = query.eq('category', q.category)
  if (q.free) query = query.eq('price_type', 'free')
  const word = q.search.replace(/[%_\\,()"*]/g, ' ').trim().slice(0, 60)
  if (word) query = query.ilike('name', `%${word}%`)
  query = q.sort === 'price' ? query.order('price_credits', { ascending: true }) : q.sort === 'new' ? query.order('approved_at', { ascending: false }) : q.sort === 'rating' ? query.order('rating_sum', { ascending: false }) : query.order('uses', { ascending: false })
  const { data, error } = await query.order('id', { ascending: true }).range(q.page * PAGE, q.page * PAGE + PAGE)
  if (error) return { items: [], more: false, ready: false }
  let rows = (data ?? []) as ListingRow[]
  const more = rows.length > PAGE
  rows = rows.slice(0, PAGE)
  if (q.sort === 'rating') rows.sort((a, b) => (ratingOf(b.rating_sum, b.rating_count) ?? 0) - (ratingOf(a.rating_sum, a.rating_count) ?? 0) || b.rating_count - a.rating_count)
  const mine = await ownedIds(userId, rows.map((r) => r.id))
  return { items: await Promise.all(rows.map((r) => view(r, { own: r.user_id === userId, has: mine.has(r.id) }))), more, ready: true }
}

const UUID = /^[0-9a-f-]{36}$/
async function load(id: string): Promise<ListingRow | null> {
  if (!UUID.test(id)) return null
  const { data } = await listings().select('*').eq('id', id).maybeSingle()
  return (data as ListingRow | null) ?? null
}

async function finishedWith(userId: string, listingId: string): Promise<boolean> {
  const { count } = await supabaseAdmin.from('creator_jobs').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('listing_id', listingId).eq('status', 'completed')
  return (count ?? 0) > 0
}

export async function detail(userId: string | null, id: string): Promise<ListingView | null> {
  const r = await load(id)
  if (!r || !r.snapshot) return null
  const own = r.user_id === userId
  const has = (await ownedIds(userId, [r.id])).has(r.id)
  if (r.status !== 'approved' && !own && !has) return null
  let stars: number | null = null
  let rate = false
  if (userId && has && !own) {
    const { data } = await supabaseAdmin.from('creator_design_ratings').select('stars').eq('listing_id', r.id).eq('user_id', userId).maybeSingle()
    stars = (data?.stars as number | undefined) ?? null
    rate = mayRate({ isAuthor: own, has, finishedWithIt: await finishedWith(userId, r.id) })
  }
  return view(r, { own, has, myStars: stars, mayRate: rate })
}

/** The library designs a person has, for the picker on /creator. A design taken down for breaking the
 *  rules disappears from here; one its author withdrew stays with those who have it. */
export async function acquired(userId: string): Promise<ListingView[]> {
  const { data } = await sales().select('listing_id').eq('buyer_id', userId).eq('kind', 'get').neq('status', 'refunded').order('created_at', { ascending: false }).limit(100)
  const ids = (data ?? []).map((r) => r.listing_id as string)
  if (!ids.length) return []
  const { data: rows } = await listings().select('*').in('id', ids).neq('status', 'removed')
  const by = new Map(((rows ?? []) as ListingRow[]).filter((r) => r.snapshot).map((r) => [r.id, r]))
  return Promise.all(ids.map((id) => by.get(id)).filter((r): r is ListingRow => !!r).map((r) => view(r, { own: false, has: true })))
}

/** For a job: the approved look and what the author asks for this use. */
export async function listingForUse(userId: string, id: string): Promise<JobDesign | null> {
  const r = await load(id)
  if (!r || !r.snapshot || r.status === 'removed') return null
  if (r.user_id !== userId && !(await ownedIds(userId, [r.id])).has(r.id)) return null
  return { id: r.design_id, snapshot: r.snapshot, listing: { id: r.id, fee: r.price_type === 'per_use' && r.user_id !== userId ? r.price_credits : 0 } }
}

// ─── Getting and paying ──────────────────────────────────────────────────────────────────────────

const GET_REASON = 'creator_design_get'
export type LibraryResult = { ok: true } | { ok: false; status: number; code: string; balance?: number; needed?: number }
const no = (status: number, code: string, more: { balance?: number; needed?: number } = {}): LibraryResult => ({ ok: false, status, code, ...more })
const payoutAt = () => new Date(Date.now() + PAYOUT_DAYS * 86_400_000).toISOString()

/** Adds a design to the caller's own: free, or for its one-time price. A pay-per-use design is added
 *  for free and pays with every piece. Once per person: the row is there before anything is charged. */
export async function getDesign(userId: string, id: string): Promise<LibraryResult> {
  const r = await load(id)
  if (!r || r.status !== 'approved' || !r.snapshot) return no(404, 'not_found')
  if (r.user_id === userId) return no(409, 'own')
  if (r.price_type !== 'free' && !(await hasPaidPurchase(userId))) return no(402, 'purchase_needed')
  const price = r.price_type === 'one_time' ? r.price_credits : 0
  const { author, fee } = split(price)
  const sale = randomUUID()
  const { error } = await sales().insert({
    id: sale, listing_id: r.id, buyer_id: userId, author_id: r.user_id, kind: 'get', price, author_credits: author, fee_credits: fee,
    status: price ? 'held' : 'free', payout_at: price ? payoutAt() : null,
  })
  if (error) return error.code === '23505' ? { ok: true } : no(503, 'not_ready')
  if (price) {
    const debit = await debitCredits(userId, price, GET_REASON, sale)
    if (!debit.ok) {
      await sales().delete().eq('id', sale)
      return no(debit.error === 'rpc_error' ? 500 : 402, debit.error, { balance: debit.balance, needed: price })
    }
  }
  await supabaseAdmin.rpc('creator_listing_bump', { p_id: r.id, p_gets: 1, p_uses: 0 })
  return { ok: true }
}

/** After a piece made with a library design is finished: count the use and book the author's share. */
export async function bookUse(job: { id: string; user_id: string; listing_id?: string | null; design_fee?: number }): Promise<void> {
  if (!job.listing_id) return
  const r = await load(job.listing_id)
  if (!r || r.user_id === job.user_id) return
  const price = job.design_fee ?? 0
  const { author, fee } = split(price)
  const { error } = await sales().insert({
    listing_id: r.id, buyer_id: job.user_id, author_id: r.user_id, kind: 'use', job_id: job.id, price, author_credits: author, fee_credits: fee,
    status: price ? 'held' : 'free', payout_at: price ? payoutAt() : null,
  })
  if (!error) await supabaseAdmin.rpc('creator_listing_bump', { p_id: r.id, p_gets: 0, p_uses: 1 })
}

/** Credits authors whose waiting time is over. Idempotent: one grant per sale. */
export async function payAuthors(limit = 200): Promise<number> {
  const { data, error } = await sales().select('id, author_id, author_credits').eq('status', 'held').lt('payout_at', new Date().toISOString()).limit(limit)
  if (error || !data) return 0
  let n = 0
  for (const s of data) {
    if ((s.author_credits as number) > 0) {
      const g = await grantCredits(s.author_id as string, s.author_credits as number, 'creator_design_income', s.id as string)
      if (!g.ok) continue
    }
    await sales().update({ status: 'paid' }).eq('id', s.id).eq('status', 'held')
    n++
  }
  return n
}

// ─── Offering ────────────────────────────────────────────────────────────────────────────────────

export interface OwnListing { id: string; status: ListingStatus; waiting: boolean; author: string; priceType: PriceType; price: number; uses: number; gets: number; rating: number | null; ratings: number; note: string | null; earned: number; onTheWay: number }

export async function ownListing(userId: string, designId: string): Promise<OwnListing | null> {
  const { data } = await listings().select('*').eq('design_id', designId).eq('user_id', userId).maybeSingle()
  const r = data as ListingRow | null
  if (!r) return null
  const { data: s } = await sales().select('author_credits, status').eq('listing_id', r.id).in('status', ['held', 'paid']).limit(5000)
  const sum = (st: string) => (s ?? []).filter((x) => x.status === st).reduce((n, x) => n + (x.author_credits as number), 0)
  return {
    id: r.id, status: r.status, waiting: !!r.pending, author: r.author_name, priceType: r.price_type, price: r.price_credits, uses: r.uses, gets: r.gets,
    rating: ratingOf(r.rating_sum, r.rating_count), ratings: r.rating_count, note: r.note, earned: sum('paid'), onTheWay: sum('held'),
  }
}

/** Sends a design (or its change) for approval. What is already public stays as it was until then. */
export async function offer(p: { userId: string; design: { id: string; copied_from: string | null }; snapshot: DesignSnapshot; author: string; type: PriceType; credits: number }): Promise<LibraryResult> {
  const { data } = await listings().select('*').eq('design_id', p.design.id).maybeSingle()
  const cur = data as ListingRow | null
  let copy = false
  if (p.design.copied_from) {
    const { data: src } = await supabaseAdmin.from('creator_designs').select('user_id').eq('id', p.design.copied_from).maybeSingle()
    copy = !!src && src.user_id !== p.userId
  }
  const block = publishBlock({ copiedFromLibrary: copy, author: p.author, listing: cur?.status ?? null })
  if (block) return no(409, block)
  const pending = { ...p.snapshot, listing: { author: p.author, type: p.type, credits: p.credits } }
  const now = new Date().toISOString()
  if (cur) {
    if (cur.user_id !== p.userId) return no(404, 'not_found')
    // An approved design stays in the library as it is; anything else waits as a whole.
    const { error } = await listings().update({ pending, status: cur.status === 'approved' ? 'approved' : 'pending', note: null, updated_at: now }).eq('id', cur.id)
    return error ? no(500, 'save') : { ok: true }
  }
  const { error } = await listings().insert({
    design_id: p.design.id, user_id: p.userId, author_name: p.author, name: p.snapshot.name, category: p.snapshot.category, status: 'pending', price_type: p.type, price_credits: p.credits, pending,
  })
  return error ? no(503, 'not_ready') : { ok: true }
}

/** Takes the caller's design out of the library. Those who have it keep the look they got. */
export async function withdraw(userId: string, designId: string): Promise<LibraryResult> {
  const { data } = await listings().update({ status: 'withdrawn', pending: null, updated_at: new Date().toISOString() }).eq('design_id', designId).eq('user_id', userId).neq('status', 'removed').select('id').maybeSingle()
  return data ? { ok: true } : no(404, 'not_found')
}

// ─── Rating and reporting ────────────────────────────────────────────────────────────────────────

export async function rate(userId: string, id: string, stars: number): Promise<LibraryResult> {
  const r = await load(id)
  if (!r || !Number.isInteger(stars) || stars < 1 || stars > 5) return no(400, 'invalid')
  const has = (await ownedIds(userId, [id])).has(id)
  if (!mayRate({ isAuthor: r.user_id === userId, has, finishedWithIt: await finishedWith(userId, id) })) return no(403, 'not_used')
  const { error } = await supabaseAdmin.rpc('creator_listing_rate', { p_id: id, p_user: userId, p_stars: stars })
  return error ? no(500, 'save') : { ok: true }
}

export const REPORT_REASONS = ['copyright', 'person', 'offensive', 'other'] as const

export async function report(userId: string, id: string, reason: string, note: string): Promise<LibraryResult> {
  const r = await load(id)
  if (!r || !(REPORT_REASONS as readonly string[]).includes(reason)) return no(400, 'invalid')
  const { error } = await supabaseAdmin.from('creator_design_reports').insert({ listing_id: id, user_id: userId, reason, note })
  return error && error.code !== '23505' ? no(500, 'save') : { ok: true }
}

// ─── The operator ────────────────────────────────────────────────────────────────────────────────

export interface AdminListing {
  id: string; status: ListingStatus; name: string; author: string; userId: string; priceType: PriceType; price: number; uses: number; gets: number; note: string | null
  waiting: (DesignSnapshot & { priceType: PriceType; price: number }) | null; current: DesignSnapshot | null; assets: Record<string, AssetView>; reports: { reason: string; note: string; at: string }[]; updatedAt: string
}

export async function adminList(): Promise<{ items: AdminListing[]; ready: boolean }> {
  const { data, error } = await listings().select('*').order('updated_at', { ascending: false }).limit(200)
  if (error) return { items: [], ready: false }
  const { data: rep } = await supabaseAdmin.from('creator_design_reports').select('listing_id, reason, note, created_at').eq('status', 'open').limit(500)
  const items = await Promise.all(((data ?? []) as ListingRow[]).map(async (r) => {
    const files = [r.pending, r.snapshot].flatMap((s) => Object.values(s?.kitAssets ?? {}))
    const { listing: l, ...waiting } = r.pending ?? ({} as NonNullable<ListingRow['pending']>)
    return {
      id: r.id, status: r.status, name: r.name, author: r.author_name, userId: r.user_id, priceType: r.price_type, price: r.price_credits, uses: r.uses, gets: r.gets, note: r.note,
      waiting: r.pending ? { ...waiting, priceType: l?.type ?? 'free', price: l?.credits ?? 0 } : null, current: r.snapshot, assets: await assetViews(files),
      reports: (rep ?? []).filter((x) => x.listing_id === r.id).map((x) => ({ reason: x.reason as string, note: x.note as string, at: x.created_at as string })), updatedAt: r.updated_at,
    }
  }))
  // First what waits for a decision, then what was reported.
  const rank = (i: AdminListing) => (i.waiting ? 0 : i.reports.length ? 1 : 2)
  return { items: items.sort((a, b) => rank(a) - rank(b)), ready: true }
}

/** Approve what waits, turn it down, or take a design out of the library for good. */
export async function decide(id: string, op: 'approve' | 'reject' | 'remove' | 'dismiss', note: string): Promise<LibraryResult> {
  const r = await load(id)
  if (!r) return no(404, 'not_found')
  const now = new Date().toISOString()
  if (op === 'dismiss') {
    await supabaseAdmin.from('creator_design_reports').update({ status: 'closed' }).eq('listing_id', id).eq('status', 'open')
    return { ok: true }
  }
  if (op === 'approve') {
    if (!r.pending) return no(409, 'nothing_waiting')
    const { listing: l, ...snapshot } = r.pending
    const { data } = await listings().update({
      status: 'approved', snapshot, pending: null, note: null, name: snapshot.name, category: snapshot.category, author_name: l?.author ?? r.author_name,
      price_type: l?.type ?? r.price_type, price_credits: l?.credits ?? r.price_credits, approved_at: r.approved_at ?? now, updated_at: now,
    }).eq('id', id).not('pending', 'is', null).select('id').maybeSingle()
    return data ? { ok: true } : no(409, 'nothing_waiting')
  }
  if (op === 'reject') {
    const { error } = await listings().update({ status: r.snapshot && r.status === 'approved' ? 'approved' : 'rejected', pending: null, note: note || null, updated_at: now }).eq('id', id)
    return error ? no(500, 'save') : { ok: true }
  }
  // Removed: nobody can use it any more, and payments still waiting go back to the buyers.
  const { error } = await listings().update({ status: 'removed', pending: null, note: note || null, updated_at: now }).eq('id', id)
  if (error) return no(500, 'save')
  await supabaseAdmin.from('creator_design_reports').update({ status: 'closed' }).eq('listing_id', id).eq('status', 'open')
  const { data: held } = await sales().select('id, buyer_id, kind, price').eq('listing_id', id).eq('status', 'held').limit(2000)
  for (const s of held ?? []) {
    const { data: won } = await sales().update({ status: 'refunded' }).eq('id', s.id).eq('status', 'held').select('id').maybeSingle()
    // A use was paid inside the piece's own price and the piece was delivered: only the author's share stops.
    if (won && s.kind === 'get') await refundDebit(s.buyer_id as string, s.id as string, GET_REASON, 'creator_design_removed')
  }
  return { ok: true }
}
