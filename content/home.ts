// Words and numbers of the AssetraDigital homepage + pricing (app/(home), owner's brief 2026-12-22).
// English for everybody. Rules of the brief, kept by __tests__/home-cream.test.mjs: no invented
// numbers or ratings, no „no card“, no „real stores“ (the shown stores are our own samples), no
// company form or registration numbers, no VAT wording, no product named Quante. Every credit price
// comes from the code that charges it (lib/config.ts, lib/qads/pricing.ts).
import { AGENCY_BATCH_SIZE, AGENCY_FAIR_USE, AGENCY_MONTHLY_USD, CREDIT_COSTS, HOSTING_ANNUAL_USD, HOSTING_MONTHLY_USD, MAX_AUTO_FIX_ATTEMPTS } from '@/lib/config'
import { QADS_GENERATOR_CREDIT_COSTS } from '@/lib/qads/pricing'
import type { LeadNeed } from '@/lib/assetra/lead'
import { CREDIT_PACKS, packStandardCredits } from '@/lib/credit-packs'
import { appHref } from '@/lib/domains'
import { LINKS as CLIENT_LINKS } from './home-links'

export const cr = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`

export const COST = {
  store: CREDIT_COSTS.generate,
  edit: CREDIT_COSTS.iterate,
  audit: CREDIT_COSTS.qgent_swarm,
  adPhoto: QADS_GENERATOR_CREDIT_COSTS.imagePerVariant,
  adPrep: QADS_GENERATOR_CREDIT_COSTS.strategyPerGeneration,
  code: CREDIT_COSTS.export,
  free: CREDIT_COSTS.welcome_grant,
} as const

/** What a pack gives on any day (its permanent bonus included, never the time-limited offer). */
export const PACKS = CREDIT_PACKS.map((p) => ({ credits: packStandardCredits(p), price: (p.priceCents / 100).toFixed(2) }))

/** `?lang=en`: the pages behind these links speak four languages and open in Czech without it. */
export const LINKS = {
  start: appHref('/start?lang=en'),
  studio: appHref('/start?goal=new&lang=en'),
  ads: appHref('/qads?lang=en'),
  audit: appHref('/qgent?lang=en'),
  /** The free phone measurement inside Audit, with what real visitors on phones saw. */
  phoneSpeed: appHref('/qgent?mode=speed&lang=en'),
  edit: appHref('/dashboard'),
  sandbox: appHref('/qbox?lang=en'),
  login: appHref('/login'),
  /** Billing: where the Agency plan is ordered. */
  agency: appHref('/billing#agency'),
  /** The page with the custom AI work, the former homepage (its own words, four languages). */
  custom: '/custom?lang=en',
  ...CLIENT_LINKS,
} as const

export type ToolId = 'studio' | 'ads' | 'audit' | 'edit' | 'sandbox'
/** `page` = what the tool is about (this website), `href` = the tool itself (the app). */
export const TOOLS: ReadonlyArray<{ id: ToolId; page: `/${ToolId}`; name: string; line: string; text: string; cta: string; href: string }> = [
  { id: 'studio', page: '/studio', name: 'Studio', line: 'build the store', text: 'Describe your shop and get the whole store. No code, no designer needed.', cta: 'See how it builds', href: LINKS.studio },
  { id: 'ads', page: '/ads', name: 'Ads', line: 'one photo, ads that sell', text: 'Turn a single product photo into photo and video ads, sized for every feed.', cta: 'See what it makes', href: LINKS.ads },
  { id: 'audit', page: '/audit', name: 'Audit', line: '20 agents, one verdict', text: 'Twenty specialist agents check speed, trust and checkout. You get one clear verdict.', cta: 'Meet the agents', href: LINKS.audit },
  { id: 'edit', page: '/edit', name: 'Edit', line: 'click, edit, done', text: 'Change any text, image or color right on the page. What you click is what you change.', cta: 'Try it here', href: LINKS.edit },
  { id: 'sandbox', page: '/sandbox', name: 'Sandbox', line: 'for agents', text: 'A closed-off computer in the cloud where your AI agents can run code safely.', cta: 'Look inside', href: LINKS.sandbox },
]

/** Our own sample stores, made with Studio to show the range. Never customers' stores. */
export const SAMPLES = [
  { id: 'mamut', tab: 'Toys', name: 'Mamut', sells: 'Wooden toys', look: 'Warm, loud and a little silly. Big friendly serif, crayon colors.', url: 'https://mamut.stores.quantecode.com', ink: ['#fcf6ed', '#d3832a', '#7b8f5e', '#c45a37'], bar: '#fcf6ed' },
  { id: 'axiom', tab: 'Tech', name: 'Axiom', sells: 'Mechanical keyboards', look: 'Dark, sharp, exact. Monospace type and one electric blue.', url: 'https://axiom.stores.quantecode.com', ink: ['#0a0a0c', '#16161b', '#3d7bff', '#f2f2f2'], bar: '#0a0a0c', dark: true },
  { id: 'seve', tab: 'Perfume', name: 'Maison Sève', sells: 'Fine fragrance', look: 'Quiet and slow. Thin serif, stone and linen tones, a lot of air.', url: 'https://maison-s-ve.stores.quantecode.com', ink: ['#f3f0ea', '#d9d2c5', '#8b8375', '#2b2a26'], bar: '#fbf9f5' },
  { id: 'koen', tab: 'Kitchen', name: 'Kōen', sells: 'A single chef’s knife', look: 'Almost nothing on the page. White space does the talking.', url: 'https://k-en.stores.quantecode.com', ink: ['#fafaf8', '#e6e6e2', '#8a8a86', '#1a1a1a'], bar: '#fafbf8' },
  { id: 'ardmore', tab: 'Whisky', name: 'Ardmore & Black', sells: 'Single malt', look: 'Near-black and gold, set like an old label. Asks your age at the door.', url: 'https://ardmore-black.stores.quantecode.com', ink: ['#0c0b09', '#2a2118', '#b88a3c', '#f1ece2'], bar: '#0b0907', dark: true },
] as const

/** The example report: which of the 20 agents found something. The verdict is counted from it. */
export const REPORT: Readonly<Record<string, string>> = {
  speed: 'All images load at once',
  trust: 'No visible way to contact you',
  shipping: 'No delivery information',
}

export interface Plan { id: 'starter' | 'growth' | 'scale'; name: string; who: string; price: string; need: LeadNeed; hot?: boolean; items: readonly string[] }
/** Done for you: names, prices and contents from the owner's pricing mockup (2026-12-22). */
export const PLANS: readonly Plan[] = [
  { id: 'starter', name: 'Starter', who: 'For a clean launch', price: '14 990', need: 'E-shop', items: ['Store website', 'Mobile-first design', 'Up to 20 products', 'Basic SEO setup', 'Launch in 7 days'] },
  { id: 'growth', name: 'Growth', who: 'For stores ready to sell', price: '49 990', need: 'E-shop', hot: true, items: ['Everything in Starter', 'Up to 100 products', 'Ads setup included', 'Copywriting polish', 'Analytics and pixels', '30 days of support'] },
  { id: 'scale', name: 'Scale', who: 'For brands that scale', price: '89 990', need: 'E-shop', items: ['Everything in Growth', 'Unlimited products', 'Custom features', 'Brand and UX design', 'Priority delivery', '90 days of support'] },
]

/** What happens after „Start with …“ is pressed. */
export const NEXT = [
  { h: 'You write', t: 'A few lines about what you sell. You hear back within 24 hours.' },
  { h: 'We agree', t: 'On the scope and the date, before any work starts.' },
  { h: 'You launch', t: 'You see the store before it goes live. Then it’s yours.' },
] as const

export const AGENCY = {
  price: AGENCY_MONTHLY_USD,
  /** Every line is true in code: lib/agency-plan.ts. */
  items: [
    'Unlimited stores',
    'Store builds and edits without credits',
    'Ads included',
    'Hosting for every store included',
    `Build up to ${AGENCY_BATCH_SIZE} stores from one list`,
    'White-label code export',
  ],
  fine: `Fair use: ${AGENCY_FAIR_USE.generationsPerDay} store builds, ${AGENCY_FAIR_USE.qadsPhotosPerDay} ad photos and ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} seconds of ad video a day.`,
} as const

export const FAQ: ReadonlyArray<{ id: string; q: string; a: string }> = [
  { id: 'who', q: 'Do you build it, or do I?', a: 'Your choice. Tell us what you need and it gets built for a one-time price, or open the tools and build it yourself with credits. You can start one way and switch to the other.' },
  { id: 'credits', q: 'Do credits expire?', a: `No, not while your account exists. They can’t be moved to another account, and the ${COST.free} you get free at sign-up aren’t paid out in money.` },
  { id: 'fail', q: 'What if something fails?', a: `Credits are charged up front and come back when an action fails. Automatic fixes of a store build are free; if it still won’t build after ${MAX_AUTO_FIX_ATTEMPTS} fixes, you get the credits back.` },
  { id: 'own', q: 'Do I own what gets built?', a: `Yes. Download the whole store as a Next.js project for ${cr(COST.code)}, once per store, and run it anywhere. There is no branding of ours in it.` },
  { id: 'hosting', q: 'What does hosting cost?', a: `Running a store with us is ${HOSTING_MONTHLY_USD} USD a month or ${HOSTING_ANNUAL_USD} USD a year, per store, and the first month is free once per account. It includes HTTPS, publishing changes and connecting your own domain. Prefer your own server? Take the code and skip it.` },
  { id: 'lang', q: 'Which languages can my store speak?', a: 'A store hosted here speaks English, Czech, Slovak, German and French. Shoppers switch in the top bar and the whole store follows, cart and cookie bar included.' },
  { id: 'sub', q: 'Do I need a subscription?', a: 'No. Credits are a one-time purchase, made when you need them. The only subscriptions are hosting, if you want it here, and the Agency plan.' },
]
