// Which ad link brought a store order (2026-12-07). Pure — no imports, safe in the browser.
//
// A Quante store keeps the ad link's utm_* parameters and the ad networks' click ids in a
// first-party cookie, only after the shopper accepted cookies (lib/store-template/attribution.ts),
// and its checkout proxy sends them with the order. Here they are cleaned again — the request body
// of a public endpoint is a wish list — and stored as store_orders.attribution
// (supabase/migration-order-attribution.sql). The rules are the store core's, kept in step by
// __tests__/order-attribution.test.mjs.

export const ATTRIBUTION_PARAMS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id',
  'gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid',
] as const

export type AttributionParam = typeof ATTRIBUTION_PARAMS[number]
/** The parameters of the ad click that led to an order; at = when it happened (Unix seconds). */
export type OrderAttribution = { [K in AttributionParam]?: string } & { at?: number }

const MAX_VALUE = 200

function cleanValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_VALUE).trim()
  return s || undefined
}

/** Only the listed parameters, each a short clean string; null when none has a value. */
export function cleanAttribution(raw: unknown): OrderAttribution | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const src = raw as Record<string, unknown>
  const out: OrderAttribution = {}
  let any = false
  for (const key of ATTRIBUTION_PARAMS) {
    const v = cleanValue(src[key])
    if (v) {
      out[key] = v
      any = true
    }
  }
  if (!any) return null
  const at = Number(src.at)
  if (Number.isInteger(at) && at > 1_500_000_000 && at < 4_102_444_800) out.at = at
  return out
}

// ─── Counting orders ─────────────────────────────────────────────────────────────────────────

export interface AttributedOrderRow {
  status: string | null
  payment_status: string | null
  payment_method?: string | null
  total_cents: number | null
  currency: string | null
}

export interface MoneySum { currency: string; cents: number }

export interface OrderTally {
  /** Orders that count: paid ones plus cash-on-delivery and bank-transfer orders still on their way. */
  orders: number
  /** Of those, already paid. */
  paid: number
  /** Their totals, one entry per currency (largest first). */
  revenue: MoneySum[]
}

export const EMPTY_TALLY: OrderTally = { orders: 0, paid: 0, revenue: [] }

/** What counting needs of an order: its state and how it is paid. */
export type OrderStatusRow = Pick<AttributedOrderRow, 'status' | 'payment_status' | 'payment_method'>

const VOID_PAYMENT = ['test_paid', 'failed', 'refunded', 'cancelled']

/**
 * An order an ad really brought: not a sandbox payment, not failed, cancelled or refunded; paid
 * online, or cash on delivery / bank transfer (placed, money comes later). An unpaid card order is a
 * payment that never happened.
 */
export function countsAsOrder(o: OrderStatusRow): boolean {
  if (VOID_PAYMENT.includes(o.payment_status ?? '')) return false
  if (o.status === 'cancelled' || o.status === 'refunded') return false
  if (o.payment_status === 'paid') return true
  return o.payment_method === 'dobirka' || o.payment_method === 'prevod'
}

/**
 * Where an order stands for the ad networks' purchase event (store /success page, scaffold 10):
 * 'paid' and 'placed' (cash on delivery / bank transfer on its way) count — the same rule as
 * countsAsOrder —, 'pending' is an online payment not confirmed yet (ask again), 'void' never counts
 * (failed, cancelled, refunded or a sandbox payment).
 */
export type OrderState = 'paid' | 'placed' | 'pending' | 'void'

export function orderState(o: OrderStatusRow): OrderState {
  if (countsAsOrder(o)) return o.payment_status === 'paid' ? 'paid' : 'placed'
  if (VOID_PAYMENT.includes(o.payment_status ?? '')) return 'void'
  if (o.status === 'cancelled' || o.status === 'refunded') return 'void'
  return 'pending'
}

export function tallyOrders(rows: AttributedOrderRow[]): OrderTally {
  const sums = new Map<string, number>()
  let orders = 0
  let paid = 0
  for (const o of rows) {
    if (!countsAsOrder(o)) continue
    orders++
    if (o.payment_status === 'paid') paid++
    const cur = (o.currency || 'czk').toUpperCase()
    const cents = Number(o.total_cents)
    sums.set(cur, (sums.get(cur) ?? 0) + (Number.isFinite(cents) ? cents : 0))
  }
  return {
    orders,
    paid,
    revenue: [...sums].map(([currency, cents]) => ({ currency, cents })).sort((a, b) => b.cents - a.cents),
  }
}

/** Money for people: 1 290 Kč / €12.50 style, by the browser's locale. */
export function formatMoney(cents: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
  } catch {
    return `${Math.round(cents / 100)} ${currency}`
  }
}
