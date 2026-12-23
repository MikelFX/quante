// "Ready to sell?" on the Studio's Admin home (CLAUDE.md §13zzg). Pure rules, no database and
// no Next.js, tested in __tests__/store-health.test.mjs. A step is done only when shoppers
// really get it, and its button opens the very place where it gets done:
//   business, payments, shipping, e-mails  Admin, Settings (project_secrets, MerchantPanel.tsx)
//   products                               Admin, Products
//   a store that was not built yet         Build, Chat
// The legal pages, the contact page and the cookie banner come with every built store
// (lib/store-template) and are never among the files the AI wrote, so they are not looked for
// there: the pages are written live from the business info, the banner is always on.
// It informs, it never blocks going live.

import type { BusinessInfo, PaymentsInfo, ShippingInfo } from '@/types/business'
import type { StoreProduct } from '@/types/store-code'

/** Where a step's button leads: a part of Admin, Settings, the products, or the chat that builds. */
export type HealthActionTarget = 'business' | 'payments' | 'shipping' | 'emails' | 'products' | 'chat'

export interface HealthCheckItem {
  id: string
  label: string
  done: boolean
  detail: string
  actionLabel?: string
  actionTarget?: HealthActionTarget
}

export interface StoreHealthResult {
  score: number // 0-100
  doneCount: number
  totalCount: number
  readyToSell: boolean
  items: HealthCheckItem[]
  live: { isLive: boolean; url: string | null; hasCustomDomain: boolean }
}

export interface StoreHealthInput {
  merchant: BusinessInfo | null
  payments: PaymentsInfo | null
  shipping: ShippingInfo | null
  products: StoreProduct[] | null
  /** The store was built at least once: it has its legal pages and its cookie banner. */
  hasStore: boolean
  deployment: {
    status: string | null
    domain: string | null
    customDomain: string | null
    customDomainVerified: boolean
  } | null
  emailTestSentAt: string | null
}

// Czech company numbers have 8 digits (that is what the register lookup works with); anywhere
// else any number will do. No country picked yet reads as Czech in the form, but not here.
function taxIdOk(b: BusinessInfo): boolean {
  const id = (b.taxId ?? '').replace(/\s/g, '')
  return b.country === 'CZ' ? /^\d{8}$/.test(id) : id.length > 0
}

/** What the business info still lacks, in the words of the form. Empty = complete. */
export function missingBusinessInfo(b: BusinessInfo | null): string[] {
  const has = (v: string | undefined | null) => !!v?.trim()
  return [
    [!!b && taxIdOk(b), b?.country === 'CZ' ? 'IČO' : 'company number'],
    [has(b?.name), 'business name'],
    [has(b?.street), 'street'],
    [has(b?.city), 'city'],
    [has(b?.postalCode), 'postal code'],
    [has(b?.email), 'e-mail'],
  ].filter(([ok]) => !ok).map(([, name]) => name as string)
}

const sentence = (parts: string[]) => parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? ''

export function computeStoreHealth(input: StoreHealthInput): StoreHealthResult {
  const { merchant, payments, shipping, products, hasStore, deployment, emailTestSentAt } = input

  const missing = missingBusinessInfo(merchant)
  const merchantComplete = missing.length === 0
  // An untouched form says what it is for, a half-filled one says what is left.
  const merchantStarted = !merchantComplete && !!merchant && missing.length < 6

  const legalDone = hasStore && merchantComplete

  // Cards work in every store from the first day; saving the choice is what makes it theirs.
  const ways = [
    'Card',
    ...(payments?.bankTransfer?.enabled ? ['bank transfer'] : []),
    ...(payments?.cod?.enabled ? ['cash on delivery'] : []),
    ...(payments?.providers ?? []).map((p) => (p === 'gopay' ? 'GoPay' : 'Comgate')),
  ]

  const shippingMethods = shipping?.methods ?? []
  const shippingDone = shippingMethods.length > 0 && shippingMethods.every((sm) => typeof sm.price === 'number' && sm.price >= 0)

  const sellableProduct = (products ?? []).find(
    (p) => p.images?.length > 0 && typeof p.price === 'number' && p.price > 0 && p.available !== false
  )

  // Bonus signal (not a separate scored item, surfaced via deployment item's detail):
  const isLive = deployment?.status === 'ready'
  const hasCustomDomain = !!deployment?.customDomain && deployment.customDomainVerified

  const items: HealthCheckItem[] = [
    {
      id: 'merchant',
      label: 'Business info',
      done: merchantComplete,
      detail: merchantComplete
        ? `${merchant!.name}, ${merchant!.taxId}`
        : merchantStarted ? `Still missing: ${sentence(missing)}.` : 'Your name, tax number and address.',
      actionLabel: merchantStarted ? 'Finish it' : 'Fill in',
      actionTarget: 'business',
    },
    {
      id: 'legal_pages',
      label: 'Legal pages',
      done: legalDone,
      detail: legalDone
        ? 'Terms, privacy, cookies and contact are written.'
        : merchantComplete ? 'They come with your store. Build it first.' : 'They write themselves from your business info.',
      ...(merchantComplete ? { actionLabel: 'Build it', actionTarget: 'chat' as const } : { actionLabel: 'Fill in', actionTarget: 'business' as const }),
    },
    {
      id: 'payment',
      label: 'Payments',
      done: !!payments,
      detail: payments ? `${sentence(ways)}.` : 'Cards already work. Add bank transfer or cash on delivery.',
      actionLabel: 'Set up',
      actionTarget: 'payments',
    },
    {
      id: 'shipping',
      label: 'Shipping',
      done: shippingDone,
      detail: shippingDone
        ? `${shippingMethods.length} way${shippingMethods.length === 1 ? '' : 's'} to deliver.`
        : 'At least one way to deliver, with a price.',
      actionLabel: 'Set up',
      actionTarget: 'shipping',
    },
    {
      id: 'email_test',
      label: 'Test e-mail',
      done: !!emailTestSentAt,
      detail: emailTestSentAt
        ? `Sent on ${new Date(emailTestSentAt).toLocaleDateString('en-GB')}.`
        : 'Send yourself the e-mail your customers get.',
      actionLabel: 'Send it',
      actionTarget: 'emails',
    },
    {
      id: 'product',
      label: 'A product to sell',
      done: !!sellableProduct,
      detail: sellableProduct
        ? `"${sellableProduct.name}" is ready to sell.`
        : 'At least one product with a photo and a price.',
      actionLabel: 'Add it',
      actionTarget: 'products',
    },
    {
      id: 'cookie_bar',
      label: 'Cookie banner',
      done: hasStore,
      detail: hasStore ? 'Your store asks visitors about cookies.' : 'It comes with your store. Build it first.',
      actionLabel: 'Build it',
      actionTarget: 'chat',
    },
  ]

  const doneCount = items.filter((i) => i.done).length
  const totalCount = items.length
  const score = Math.round((doneCount / totalCount) * 100)

  return {
    score,
    doneCount,
    totalCount,
    readyToSell: doneCount === totalCount,
    items,
    // Live/domain status isn't scored (publishing is a deliberate action, not a
    // readiness checklist item) but is useful context for the UI to show alongside.
    live: {
      isLive,
      url: deployment?.customDomain && deployment.customDomainVerified
        ? deployment.customDomain
        : deployment?.domain ?? null,
      hasCustomDomain,
    },
  }
}
