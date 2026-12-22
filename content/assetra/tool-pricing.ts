// Prices of the tools (the Terms, the assistant), read from the code that charges them — never typed in by hand:
// lib/credit-packs.ts (what Stripe sells), lib/config.ts (what each action debits, hosting,
// Agency) and lib/qads/pricing.ts (Qads). Prices are USD, as Stripe charges them.

import { AGENCY_ANNUAL_USD, AGENCY_BATCH_CONCURRENCY, AGENCY_BATCH_SIZE, AGENCY_FAIR_USE, AGENCY_MONTHLY_USD, CREDIT_COSTS, HOSTING_ANNUAL_USD, HOSTING_MONTHLY_USD, QSCAN_DAILY_SCANS, USD_CZK_APPROX, annualSavingsPercent } from '@/lib/config'
import { CREDIT_PACKS, CREDIT_PROMO, packStandardCredits, type CreditPack } from '@/lib/credit-packs'
import { QADS_EDIT_CREDITS, QADS_GENERATOR_CREDIT_COSTS as QADS, TIKTOKER_LAUNCH, characterCredits, computeTiktokerCost } from '@/lib/qads/pricing'
import { QADS_VOICE_CREDITS } from '@/lib/qads/voice/model'
/** The tools that charge credits, in the order of the price table. */
export type ToolSlug = 'studio' | 'import' | 'edit' | 'audit' | 'ads'
import type { SiteLang } from '@/lib/site-lang'
import { PRICE_WORDS, costRowsIntl, priceTableIntl } from './tool-pricing-intl'

/** 1 kredit · 2–4 kredity · 5+ kreditů */
export function kredity(n: number) {
  if (n === 1) return '1 kredit'
  if (n >= 2 && n <= 4) return `${n} kredity`
  return `${n} kreditů`
}

/** 999 → "9,99" (no locale data involved, identical on server and client) */
export function usd(cents: number) {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`
}

// Discounts (owner 2026-12-05) — every number from lib/credit-packs.ts + lib/config.ts. The
// holiday offer is data with fixed dates; whether it is running is decided where it is shown
// (PromoGate / isCreditPromoActive), so this copy never changes by itself.
function packOffer(p: CreditPack) {
  const standard = packStandardCredits(p)
  const promoBonus = Math.round((p.credits * CREDIT_PROMO.percent) / 100)
  return {
    baseCredits: p.credits,
    bonus: p.bonusCredits ?? 0,
    standard,
    promoBonus,
    promoTotal: standard + promoBonus,
    /** Cents per credit, standard and during the offer (rounded, for display only). */
    perCreditCents: Math.round(p.priceCents / standard),
    promoPerCreditCents: Math.round(p.priceCents / (standard + promoBonus)),
    /** ≈ how many stores the pack generates (CREDIT_COSTS.generate each), standard and during the offer. */
    stores: Math.floor(standard / CREDIT_COSTS.generate),
    promoStores: Math.floor((standard + promoBonus) / CREDIT_COSTS.generate),
  }
}

export const toolOffers = {
  promo: { ...CREDIT_PROMO },
  agencyAnnualUsd: AGENCY_ANNUAL_USD,
  agencyMonthsFree: 12 - AGENCY_ANNUAL_USD / AGENCY_MONTHLY_USD,
  agencySavePct: annualSavingsPercent(AGENCY_MONTHLY_USD, AGENCY_ANNUAL_USD),
  agencySaveUsd: AGENCY_MONTHLY_USD * 12 - AGENCY_ANNUAL_USD,
  hostingMonthlyUsd: HOSTING_MONTHLY_USD,
  hostingSavePct: annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD),
}

function pragueDayCs(ms: number): string {
  const [d, m, y] = new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'Europe/Prague' }).split('/')
  return `${Number(d)}. ${Number(m)}. ${y}`
}
/** "5. 12. 2026" — the offer's first day in Prague, fixed text. */
export const promoFirstDayCs = () => pragueDayCs(Date.parse(CREDIT_PROMO.startsAt))
/** "31. 12. 2026" — the offer's last day in Prague (endsAt is exclusive), fixed text. */
export const promoLastDayCs = () => pragueDayCs(Date.parse(CREDIT_PROMO.endsAt) - 1)
const pragueDayEn = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Prague' })
export const promoFirstDayEn = () => pragueDayEn(Date.parse(CREDIT_PROMO.startsAt))
export const promoLastDayEn = () => pragueDayEn(Date.parse(CREDIT_PROMO.endsAt) - 1)

const free = 'zdarma'
const credits = (n: number) => (n === 0 ? free : kredity(n))
const videoExample = Math.ceil(QADS.videoPerSecond * 5)
const videoLongest = Math.ceil(QADS.videoPerSecond * 30)

// Qads Character: the regular price. The launch offer (at cost, TIKTOKER_LAUNCH) ended on its
// fixed date, so the copy no longer mentions it (owner 2026-12-09: „propadlé datum“); the app
// charges by the day anyway (lib/qads/pricing.ts). Priced at the first moment after the offer.
const AFTER_LAUNCH = new Date(TIKTOKER_LAUNCH.endsAt)
function tiktokerRows() {
  const video = `${kredity(computeTiktokerCost(1, 15, AFTER_LAUNCH).totalCredits)} za 15 s, ${kredity(computeTiktokerCost(1, 10, AFTER_LAUNCH).totalCredits)} za 10 s`
  return [
    { label: 'AI postava do reklam', value: kredity(characterCredits(AFTER_LAUNCH)) },
    { label: 'Video s mluvící AI postavou', value: video },
  ]
}

// Approximate Kč next to the USD prices on the Czech pages (lib/config.ts USD_CZK_APPROX) —
// display only. Rounded to tens of Kč (to whole Kč under 100), thin spaces as in Czech prices.
export function approxCzk(usdAmount: number): string {
  const kc = usdAmount * USD_CZK_APPROX.rate
  const n = kc < 100 ? Math.round(kc) : Math.round(kc / 10) * 10
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0Kč`
}
const [fxY, fxM, fxD] = USD_CZK_APPROX.asOf.split('-').map(Number)
/** The rate behind the Kč amounts, for the fine print: "22,50 Kč za 1 USD" + "8. 12. 2026". */
export const czkRate = {
  rate: USD_CZK_APPROX.rate.toFixed(2).replace('.', ','),
  asOf: `${fxD}. ${fxM}. ${fxY}`,
}

export const toolPricing = {
  packs: CREDIT_PACKS.map((p) => {
    const o = packOffer(p)
    return {
      id: p.id,
      label: p.label,
      credits: o.standard,
      price: usd(p.priceCents),
      czk: approxCzk(p.priceCents / 100),
      perCredit: usd(o.perCreditCents),
      promoPerCredit: usd(o.promoPerCreditCents),
      popular: !!p.popular,
      ...o,
    }
  }),
  welcomeCredits: CREDIT_COSTS.welcome_grant,
  costs: [
    { label: 'Vygenerování e-shopu', value: credits(CREDIT_COSTS.generate) },
    { label: 'Úprava v chatu', value: credits(CREDIT_COSTS.iterate) },
    { label: 'Automatické opravy buildu', value: credits(CREDIT_COSTS.fix) },
    { label: 'Ruční úpravy (Edit)', value: free },
    { label: 'AI úprava (Edit)', value: credits(CREDIT_COSTS.iterate) },
    { label: 'Kontrola e-shopu 20 agenty (Audit)', value: credits(CREDIT_COSTS.qgent_swarm) },
    { label: 'Kontrola kódu obchodu ve Studiu', value: credits(CREDIT_COSTS.qgent_review) },
    { label: 'Změna podle auditu', value: `${credits(CREDIT_COSTS.qgent_apply)}, vrácení zdarma` },
    { label: 'Reklamní fotka v Ads', value: credits(QADS.imagePerVariant) },
    { label: 'Reklamní video v Ads', value: `${kredity(videoExample)} za 5 s` },
    { label: 'Příprava reklam v Ads', value: `${kredity(QADS.strategyPerGeneration)} za generování` },
    ...tiktokerRows(),
    { label: 'Stažení kódu jako ZIP', value: `${credits(CREDIT_COSTS.export)} za obchod, další stažení zdarma` },
  ],
  hosting: { annualUsd: HOSTING_ANNUAL_USD, monthlyUsd: HOSTING_MONTHLY_USD, savePct: annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD), trialDays: 30 },
  // What Agency includes (lib/agency-plan.ts is the app's list; the numbers come from lib/config.ts).
  agency: {
    monthlyUsd: AGENCY_MONTHLY_USD,
    annualUsd: AGENCY_ANNUAL_USD,
    summary: `neomezeně obchodů · hromadné generování až ${AGENCY_BATCH_SIZE} obchodů · generování, úpravy a Ads bez kreditů (fair use) · export bez naší značky · hosting v ceně`,
    fairUse: `${AGENCY_FAIR_USE.generationsPerDay} generování obchodu, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} sekund videa a ${AGENCY_FAIR_USE.qadsPhotosPerDay} fotek v Ads denně`,
    bulkExport: AGENCY_BATCH_SIZE,
  },
}

/** The cost rows that belong on a module page. */
export function moduleCosts(slug: ToolSlug): { label: string; value: string }[] {
  switch (slug) {
    case 'studio':
      return [
        { label: 'Vygenerování e-shopu', value: credits(CREDIT_COSTS.generate) },
        { label: 'Úprava v chatu', value: credits(CREDIT_COSTS.iterate) },
        { label: 'Automatické opravy buildu', value: credits(CREDIT_COSTS.fix) },
        { label: 'Stažení kódu jako ZIP', value: `${credits(CREDIT_COSTS.export)} za obchod, další stažení zdarma` },
        { label: 'Hosting', value: `${HOSTING_ANNUAL_USD} USD ročně, první měsíc zdarma` },
      ]
    case 'import':
      return [
        { label: 'Sken obchodu', value: `${free}, až ${QSCAN_DAILY_SCANS} skenů denně` },
        { label: 'Postavení nového obchodu', value: credits(CREDIT_COSTS.generate) },
        { label: 'Hosting', value: `${String(HOSTING_MONTHLY_USD).replace('.', ',')} USD měsíčně, nebo ${HOSTING_ANNUAL_USD} USD ročně` },
        { label: 'Stažení kódu jako ZIP', value: `${credits(CREDIT_COSTS.export)} za obchod, další stažení zdarma` },
      ]
    case 'edit':
      return [
        { label: 'Ruční úpravy', value: free },
        { label: 'AI akce na prvku', value: `${credits(CREDIT_COSTS.iterate)}, při chybě se vrací` },
      ]
    case 'audit':
      return [
        { label: 'Kontrola e-shopu 20 agenty', value: `${credits(CREDIT_COSTS.qgent_swarm)}, při chybě se vrací` },
        { label: 'Nový e-shop podle starého', value: credits(CREDIT_COSTS.generate) },
        { label: 'Kontrola kódu obchodu ve Studiu', value: `${credits(CREDIT_COSTS.qgent_review)}, při chybě se vrací` },
        { label: 'Provedení potvrzené změny', value: `${credits(CREDIT_COSTS.qgent_apply)}, při chybě se vrací` },
        { label: 'Zamítnutí a vrácení změny', value: free },
      ]
    case 'ads':
      return [
        { label: 'Fotka', value: `${kredity(QADS.imagePerVariant)} za kus` },
        { label: 'Video (1080p, 4–30 s)', value: Number.isInteger(QADS.videoPerSecond)
          ? `${kredity(QADS.videoPerSecond)} za sekundu (5 s = ${kredity(videoExample)}, 30 s = ${kredity(videoLongest)})`
          : `${QADS.videoPerSecond.toString().replace('.', ',')} kreditu za sekundu, zaokrouhleno nahoru (5 s = ${kredity(videoExample)}, 30 s = ${kredity(videoLongest)})` },
        { label: 'Příprava reklam a textů', value: `${kredity(QADS.strategyPerGeneration)} za generování` },
        ...tiktokerRows(),
      ]
    default:
      return []
  }
}

// ── English ─────────────────────────────────────────────────────────────
// The same numbers from the same config, in English words. Keep the rows in step with the Czech ones.

/** 1 credit · 10 credits */
export const creditsEn = (n: number) => (n === 1 ? '1 credit' : `${n} credits`)
/** 999 → "9.99" */
export const usdEn = (cents: number) => usd(cents).replace(',', '.')

export const toolPricingEn = {
  packs: CREDIT_PACKS.map((p) => {
    const o = packOffer(p)
    return {
      id: p.id,
      label: p.label,
      credits: o.standard,
      price: usdEn(p.priceCents),
      czk: approxCzk(p.priceCents / 100),
      perCredit: usdEn(o.perCreditCents),
      promoPerCredit: usdEn(o.promoPerCreditCents),
      popular: !!p.popular,
      ...o,
    }
  }),
  welcomeCredits: CREDIT_COSTS.welcome_grant,
  costs: costRowsIntl('en'),
  hosting: { annualUsd: HOSTING_ANNUAL_USD, monthlyUsd: HOSTING_MONTHLY_USD, savePct: annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD), trialDays: 30 },
  agency: {
    monthlyUsd: AGENCY_MONTHLY_USD,
    annualUsd: AGENCY_ANNUAL_USD,
    summary: PRICE_WORDS.en.summary,
    fairUse: PRICE_WORDS.en.fairUse,
  },
}

// ── The dense price table of the overview (owner 2026-12-10: „hustá tabulka seskupená podle
// modulů“) — the module pages' own rows (moduleCosts), each price once, plus Qads' 720p preview and
// voice-over, and the plans. Numbers only from the charging code.
export interface PriceGroup { slug: ToolSlug | 'plans'; name: string; rows: { label: string; value: string }[] }

/** `agency: false` leaves the Agency row out (the overview's pricing, owner 2026-12-16: Agency has
 *  its own page); the Terms print the whole table. */
export function toolPriceTable(locale: SiteLang, { agency = true }: { agency?: boolean } = {}): PriceGroup[] {
  if (locale !== 'cs') return priceTableIntl(locale, { agency })
  const rows = (slug: ToolSlug) => moduleCosts(slug)
  const n = (x: number) => String(x).replace('.', ',')
  const cr = (x: number) => kredity(x)
  const preview5 = Math.ceil(QADS.videoPreviewPerSecond * 5)
  const E = QADS_EDIT_CREDITS
  // Every action that debits credits is in this table once (owner 2026-12-14: the Terms print this
  // same table, so the pricing and the Terms can never say different things —
  // __tests__/terms-pricing.test.mjs checks every CREDIT_COSTS key that is charged).
  return [
    {
      slug: 'studio',
      name: 'Studio',
      rows: [
        ...rows('studio').filter((r) => !/^Hosting/.test(r.label)),
        { label: 'Stažení kódu i s administrací', value: `${cr(CREDIT_COSTS.export_admin)} za obchod` },
        { label: 'Starší obchody ze sekcí', value: `nová sekce ${cr(CREDIT_COSTS.section)}, vlastní komponenta ${cr(CREDIT_COSTS.custom_component)}` },
        { label: 'Zápis obchodu do registru pro AI agenty', value: `${cr(CREDIT_COSTS.agent_shop_listing)} jednou za obchod` },
      ],
    },
    { slug: 'import', name: 'Převod obchodu', rows: rows('import').slice(0, 1) },
    { slug: 'edit', name: 'Edit', rows: rows('edit') },
    { slug: 'audit', name: 'Audit', rows: rows('audit').filter((r) => !/^Nový e-shop/.test(r.label)) },
    {
      slug: 'ads',
      name: 'Ads',
      rows: [
        ...rows('ads').slice(0, 2),
        { label: 'Náhled videa (720p)', value: `${n(QADS.videoPreviewPerSecond)} kreditu za sekundu, zaokrouhleno nahoru (5 s = ${cr(preview5)})` },
        { label: 'Namluvení s titulky', value: `${cr(QADS_VOICE_CREDITS)} za video` },
        ...rows('ads').slice(2),
        { label: 'Plán reklam', value: `${cr(CREDIT_COSTS.qads_plan)} za plán` },
        { label: 'Úprava: text, logo, střih, AI změna fotky', value: `${cr(Math.max(E.basic, E.aiImage))} za úpravu` },
        { label: 'AI změna přímo ve videu', value: `koncept (480p) ${cr(E.aiVideoDraftPerSecond)} za sekundu, finál 1080p ${cr(E.aiVideoFinalPerSecond)} za sekundu (4–30 s)` },
      ],
    },
    {
      slug: 'plans',
      name: 'Hosting a tarify',
      rows: [
            { label: 'Hosting obchodu', value: `${n(HOSTING_MONTHLY_USD)} USD měsíčně, nebo ${HOSTING_ANNUAL_USD} USD ročně (ušetříte ${annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD)} %), první měsíc zdarma` },
            ...(agency ? [{ label: 'Agency', value: `${AGENCY_MONTHLY_USD} USD měsíčně, nebo ${thousandsCs(AGENCY_ANNUAL_USD)} USD ročně: neomezeně obchodů, generování, úpravy a Ads bez kreditů (fair use)` }] : []),
          ],
    },
  ]
}

const thousandsCs = (x: number) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
