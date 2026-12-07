// Product feeds — the platform side (CLAUDE.md §13ze). Pure, no `@/` imports: the tests load it
// straight from the .ts file. Every store builds its own feeds (lib/store-template/feeds.ts, store
// files lib/product-feeds*.ts); the Dashboard's Feeds panel only shows the addresses, reads the
// store's /feeds/check.json (what each feed holds, what was left out and why) and says where each
// address goes. The paths here must stay the store's own (__tests__/product-feeds.test.mjs).

export type FeedChannel = 'google' | 'meta' | 'heureka' | 'zbozi'
export const FEED_CHANNELS: readonly FeedChannel[] = ['google', 'meta', 'heureka', 'zbozi']
export const FEED_PATH: Readonly<Record<FeedChannel, string>> = {
  google: '/feeds/google.xml',
  meta: '/feeds/meta.xml',
  heureka: '/feeds/heureka.xml',
  zbozi: '/feeds/zbozi.xml',
}
export const CHECK_PATH = '/feeds/check.json'

/** The first store scaffold that carries the feeds (SCAFFOLD_VERSION in lib/store-template/build.ts). */
export const FEEDS_SCAFFOLD_VERSION = 9

export interface ChannelGuide {
  label: string
  /** What the channel does with the feed, in a few words. */
  what: string
  /** Where the address goes, one short step per line. */
  steps: string[]
  link: { href: string; text: string }
}

// Checked against each channel's help (2026-12-07): Google Merchant Center help 14991445, Meta
// Commerce Manager data feeds, Heureka XML feed help (sluzby.heureka.cz/napoveda/xml-feed: read every
// 2 h on paid listing, every 4 h free), Zboží.cz help (napoveda.zbozi.cz: "Sortiment – Zdroj dat –
// Nastavení"; one feed serves Zboží.cz and Sklik product ads).
export const FEED_GUIDE: Readonly<Record<FeedChannel, ChannelGuide>> = {
  google: {
    label: 'Google Merchant Center',
    what: 'Shopping ads, Performance Max and free listings on Google.',
    steps: [
      'Settings (gear) → Data sources → Product sources',
      'Add product source → Add products from a file',
      'Paste the address, set the schedule to Daily, Save',
    ],
    link: { href: 'https://merchants.google.com/', text: 'Open Merchant Center' },
  },
  meta: {
    label: 'Facebook & Instagram',
    what: 'The Meta catalog: shops and catalog ads on Facebook and Instagram.',
    steps: [
      'Commerce Manager → your catalog → Catalog → Data sources',
      'Add items → Data feed → Scheduled feed',
      'Paste the address and pick a daily update',
    ],
    link: { href: 'https://business.facebook.com/commerce/', text: 'Open Commerce Manager' },
  },
  heureka: {
    label: 'Heureka',
    what: 'Price comparison on Heureka.cz (prices in CZK) or Heureka.sk (EUR).',
    steps: [
      'Register the shop on Heureka for shops, or sign in',
      'Paste the address as the shop’s XML feed',
      'Heureka reads it every 2–4 hours by itself',
    ],
    link: { href: 'https://sluzby.heureka.cz/', text: 'Heureka for shops' },
  },
  zbozi: {
    label: 'Zboží.cz + Sklik',
    what: 'Price comparison on Zboží.cz and Sklik product ads — one feed for both.',
    steps: [
      'Register the shop on Zboží.cz, or sign in',
      'Sortiment → Zdroj dat → ⋯ → Nastavení: paste the address',
      'Sklik product campaigns then pick this shop',
    ],
    link: { href: 'https://admin.zbozi.cz/', text: 'Zboží.cz administration' },
  },
}

export interface FeedSkip { id: string; name: string; reason: string }
export interface ChannelCheck { items: number; skipped: FeedSkip[]; skippedCount: number; note: string | null }
export interface FeedCheck { products: number; currency: string; channels: Record<FeedChannel, ChannelCheck> }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null)
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null)

/**
 * The store's /feeds/check.json, cleaned. It comes from the merchant's own store, but it is still
 * data from outside this process: anything that doesn't look like the store's answer is null.
 */
export function parseFeedCheck(raw: unknown): FeedCheck | null {
  const d = obj(raw)
  if (!d || d.version !== 1) return null
  const products = count(d.products)
  const channels = obj(d.channels)
  if (products === null || !channels) return null
  const out = {} as Record<FeedChannel, ChannelCheck>
  for (const c of FEED_CHANNELS) {
    const ch = obj(channels[c])
    const items = ch ? count(ch.items) : null
    if (!ch || items === null) return null
    const skipped = (Array.isArray(ch.skipped) ? ch.skipped : []).slice(0, 50).flatMap((s): FeedSkip[] => {
      const o = obj(s)
      const reason = o ? str(o.reason, 80) : ''
      return o && reason ? [{ id: str(o.id, 100), name: str(o.name, 120), reason }] : []
    })
    out[c] = {
      items,
      skipped,
      skippedCount: Math.max(skipped.length, count(ch.skippedCount) ?? 0),
      note: typeof ch.note === 'string' && ch.note ? ch.note.slice(0, 200) : null,
    }
  }
  return { products, currency: str(d.currency, 3).toUpperCase(), channels: out }
}

/** "2 out of stock · 1 no photo" — the reasons a channel left products out, most common first. */
export function skipSummary(c: Pick<ChannelCheck, 'skipped' | 'skippedCount'>): string {
  if (!c.skippedCount) return ''
  const by = new Map<string, number>()
  for (const s of c.skipped) by.set(s.reason, (by.get(s.reason) ?? 0) + 1)
  const parts = [...by.entries()].sort((a, b) => b[1] - a[1]).map(([reason, n]) => `${n} ${reason}`)
  const more = c.skippedCount - c.skipped.length
  if (more > 0) parts.push(`${more} more`)
  return parts.join(' · ')
}

export type FeedsState =
  | { state: 'not_live' }
  /** canUpdate false: the live build can't take the free update (an old deployment) — publish again. */
  | { state: 'update'; origin: string; building: boolean; canUpdate: boolean }
  | { state: 'unreachable'; origin: string; error: string }
  | { state: 'ready'; origin: string; check: FeedCheck }

/** Whether the live build can carry the feeds yet (null = unknown: ask the store itself). */
export function needsUpdate(liveVersion: number | null): boolean {
  return liveVersion !== null && liveVersion < FEEDS_SCAFFOLD_VERSION
}

/** Absolute feed address on the store's own origin. */
export function feedUrl(origin: string, channel: FeedChannel): string {
  return origin.replace(/\/+$/, '') + FEED_PATH[channel]
}
