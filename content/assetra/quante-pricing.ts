// Quante prices for the website, read from the code that charges them — never typed in by hand:
// lib/credit-packs.ts (what Stripe sells), lib/config.ts (what each action debits, hosting,
// Agency) and lib/qads/pricing.ts (Qads). Prices are USD, as Stripe charges them.

import { AGENCY_ANNUAL_USD, AGENCY_BATCH_SIZE, AGENCY_FAIR_USE, AGENCY_MONTHLY_USD, CREDIT_COSTS, HOSTING_ANNUAL_USD, HOSTING_MONTHLY_USD, QSCAN_DAILY_SCANS, USD_CZK_APPROX, annualSavingsPercent } from '@/lib/config'
import { CREDIT_PACKS, CREDIT_PROMO, packStandardCredits, type CreditPack } from '@/lib/credit-packs'
import { QADS_GENERATOR_CREDIT_COSTS as QADS, TIKTOKER_LAUNCH, characterCredits, computeTiktokerCost } from '@/lib/qads/pricing'
import { freeCredits } from '@/lib/free-credits'
import type { ModuleSlug } from './modules'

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
  }
}

export const quanteOffers = {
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
    { label: 'AI postava pro Qads Character', value: kredity(characterCredits(AFTER_LAUNCH)) },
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

/** What a new account's free credits cover (lib/free-credits.ts), for the pricing section. */
export const quanteFree = freeCredits

export const quantePricing = {
  packs: CREDIT_PACKS.map((p) => {
    const o = packOffer(p)
    return {
      id: p.id,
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
    { label: 'Ruční úpravy v Qdit', value: free },
    { label: 'AI v Qdit', value: credits(CREDIT_COSTS.iterate) },
    { label: 'Kontrola e-shopu 20 agenty v Qgent', value: credits(CREDIT_COSTS.qgent_swarm) },
    { label: 'Kontrola obchodu v Qgent ve Studiu', value: credits(CREDIT_COSTS.qgent_review) },
    { label: 'Změna od Qgent', value: `${credits(CREDIT_COSTS.qgent_apply)}, vrácení zdarma` },
    { label: 'Reklamní fotka v Qads', value: credits(QADS.imagePerVariant) },
    { label: 'Reklamní video v Qads', value: `${kredity(videoExample)} za 5 s` },
    { label: 'Příprava reklam v Qads', value: `${kredity(QADS.strategyPerGeneration)} za generování` },
    ...tiktokerRows(),
    { label: 'Stažení kódu jako ZIP', value: `${credits(CREDIT_COSTS.export)} za obchod, další stažení zdarma` },
  ],
  hosting: { annualUsd: HOSTING_ANNUAL_USD, monthlyUsd: HOSTING_MONTHLY_USD, savePct: annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD), trialDays: 30 },
  // What Agency includes (lib/agency-plan.ts is the app's list; the numbers come from lib/config.ts).
  agency: {
    monthlyUsd: AGENCY_MONTHLY_USD,
    annualUsd: AGENCY_ANNUAL_USD,
    summary: `neomezeně obchodů · hromadné generování až ${AGENCY_BATCH_SIZE} obchodů · generování, úpravy a Qads bez kreditů (fair use) · export bez značky Quante · hosting v ceně`,
    fairUse: `${AGENCY_FAIR_USE.generationsPerDay} generování obchodu, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} sekund videa a ${AGENCY_FAIR_USE.qadsPhotosPerDay} fotek v Qads denně`,
    bulkExport: AGENCY_BATCH_SIZE,
  },
}

/** The cost rows that belong on a module page. */
export function moduleCosts(slug: ModuleSlug): { label: string; value: string }[] {
  switch (slug) {
    case 'generate':
      return [
        { label: 'Vygenerování e-shopu', value: credits(CREDIT_COSTS.generate) },
        { label: 'Úprava v chatu', value: credits(CREDIT_COSTS.iterate) },
        { label: 'Automatické opravy buildu', value: credits(CREDIT_COSTS.fix) },
        { label: 'Stažení kódu jako ZIP', value: `${credits(CREDIT_COSTS.export)} za obchod, další stažení zdarma` },
        { label: 'Hosting', value: `${HOSTING_ANNUAL_USD} USD ročně, první měsíc zdarma` },
      ]
    case 'qscan':
      return [
        { label: 'Sken obchodu', value: `${free}, až ${QSCAN_DAILY_SCANS} skenů denně` },
        { label: 'Postavení nového obchodu', value: credits(CREDIT_COSTS.generate) },
        { label: 'Hosting', value: `${String(HOSTING_MONTHLY_USD).replace('.', ',')} USD měsíčně, nebo ${HOSTING_ANNUAL_USD} USD ročně` },
        { label: 'Stažení kódu jako ZIP', value: `${credits(CREDIT_COSTS.export)} za obchod, další stažení zdarma` },
      ]
    case 'qdit':
      return [
        { label: 'Ruční úpravy', value: free },
        { label: 'AI akce na prvku', value: `${credits(CREDIT_COSTS.iterate)}, při chybě se vrací` },
      ]
    case 'qgent':
      return [
        { label: 'Kontrola e-shopu 20 agenty', value: `${credits(CREDIT_COSTS.qgent_swarm)}, při chybě se vrací` },
        { label: 'Nový e-shop podle starého', value: credits(CREDIT_COSTS.generate) },
        { label: 'Kontrola kódu obchodu ve Studiu', value: `${credits(CREDIT_COSTS.qgent_review)}, při chybě se vrací` },
        { label: 'Provedení potvrzené změny', value: `${credits(CREDIT_COSTS.qgent_apply)}, při chybě se vrací` },
        { label: 'Zamítnutí a vrácení změny', value: free },
      ]
    case 'qads':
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

// ── English (quantecode.com/en, owner 2026-11-07) ────────────────────────────────────────────────
// The same numbers from the same config, in English words. Keep the rows in step with the Czech ones.

/** 1 credit · 10 credits */
export const creditsEn = (n: number) => (n === 1 ? '1 credit' : `${n} credits`)
/** 999 → "9.99" */
export const usdEn = (cents: number) => usd(cents).replace(',', '.')

const freeEn = 'free'
const cEn = (n: number) => (n === 0 ? freeEn : creditsEn(n))

function tiktokerRowsEn() {
  const video = `${creditsEn(computeTiktokerCost(1, 15, AFTER_LAUNCH).totalCredits)} for 15 s, ${creditsEn(computeTiktokerCost(1, 10, AFTER_LAUNCH).totalCredits)} for 10 s`
  return [
    { label: 'AI character for Qads Character', value: creditsEn(characterCredits(AFTER_LAUNCH)) },
    { label: 'Video with a talking AI character', value: video },
  ]
}

export const quantePricingEn = {
  packs: CREDIT_PACKS.map((p) => {
    const o = packOffer(p)
    return {
      id: p.id,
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
  costs: [
    { label: 'Generating a store', value: cEn(CREDIT_COSTS.generate) },
    { label: 'A change in the chat', value: cEn(CREDIT_COSTS.iterate) },
    { label: 'Automatic build fixes', value: cEn(CREDIT_COSTS.fix) },
    { label: 'Editing by hand in Qdit', value: freeEn },
    { label: 'AI in Qdit', value: cEn(CREDIT_COSTS.iterate) },
    { label: 'Store review by 20 agents in Qgent', value: cEn(CREDIT_COSTS.qgent_swarm) },
    { label: 'Store review by Qgent in the Studio', value: cEn(CREDIT_COSTS.qgent_review) },
    { label: 'A change made by Qgent', value: `${cEn(CREDIT_COSTS.qgent_apply)}, undo free` },
    { label: 'Ad photo in Qads', value: cEn(QADS.imagePerVariant) },
    { label: 'Ad video in Qads', value: `${creditsEn(videoExample)} for 5 s` },
    { label: 'Ad preparation in Qads', value: `${creditsEn(QADS.strategyPerGeneration)} per generation` },
    ...tiktokerRowsEn(),
    { label: 'Code download as a ZIP', value: `${cEn(CREDIT_COSTS.export)} per store, later downloads free` },
  ],
  hosting: { annualUsd: HOSTING_ANNUAL_USD, monthlyUsd: HOSTING_MONTHLY_USD, savePct: annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD), trialDays: 30 },
  agency: {
    monthlyUsd: AGENCY_MONTHLY_USD,
    annualUsd: AGENCY_ANNUAL_USD,
    summary: `unlimited stores · batch generation of up to ${AGENCY_BATCH_SIZE} stores · generation, edits and Qads without credits (fair use) · export without Quante branding · hosting included`,
    fairUse: `${AGENCY_FAIR_USE.generationsPerDay} store generations, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} seconds of video and ${AGENCY_FAIR_USE.qadsPhotosPerDay} photos in Qads a day`,
  },
}

/** The cost rows of an English module page (same rows as moduleCosts). */
export function moduleCostsEn(slug: ModuleSlug): { label: string; value: string }[] {
  switch (slug) {
    case 'generate':
      return [
        { label: 'Generating a store', value: cEn(CREDIT_COSTS.generate) },
        { label: 'A change in the chat', value: cEn(CREDIT_COSTS.iterate) },
        { label: 'Automatic build fixes', value: cEn(CREDIT_COSTS.fix) },
        { label: 'Code download as a ZIP', value: `${cEn(CREDIT_COSTS.export)} per store, later downloads free` },
        { label: 'Hosting', value: `${HOSTING_ANNUAL_USD} USD a year, first month free` },
      ]
    case 'qscan':
      return [
        { label: 'Scanning a store', value: `${freeEn}, up to ${QSCAN_DAILY_SCANS} scans a day` },
        { label: 'Building the new store', value: cEn(CREDIT_COSTS.generate) },
        { label: 'Hosting', value: `${HOSTING_MONTHLY_USD} USD a month or ${HOSTING_ANNUAL_USD} USD a year` },
        { label: 'Code download as a ZIP', value: `${cEn(CREDIT_COSTS.export)} per store, later downloads free` },
      ]
    case 'qdit':
      return [
        { label: 'Editing by hand', value: freeEn },
        { label: 'AI action on an element', value: `${cEn(CREDIT_COSTS.iterate)}, refunded on failure` },
      ]
    case 'qgent':
      return [
        { label: 'Store review by 20 agents', value: `${cEn(CREDIT_COSTS.qgent_swarm)}, refunded on failure` },
        { label: 'A new store from the old one', value: cEn(CREDIT_COSTS.generate) },
        { label: 'Code review of a store in the Studio', value: `${cEn(CREDIT_COSTS.qgent_review)}, refunded on failure` },
        { label: 'Making a confirmed change', value: `${cEn(CREDIT_COSTS.qgent_apply)}, refunded on failure` },
        { label: 'Rejecting or undoing a change', value: freeEn },
      ]
    case 'qads':
      return [
        { label: 'Photo', value: `${creditsEn(QADS.imagePerVariant)} each` },
        { label: 'Video (1080p, 4–30 s)', value: Number.isInteger(QADS.videoPerSecond)
          ? `${creditsEn(QADS.videoPerSecond)} a second (5 s = ${creditsEn(videoExample)}, 30 s = ${creditsEn(videoLongest)})`
          : `${QADS.videoPerSecond} credits a second, rounded up (5 s = ${creditsEn(videoExample)}, 30 s = ${creditsEn(videoLongest)})` },
        { label: 'Preparing ads and copy', value: `${creditsEn(QADS.strategyPerGeneration)} per generation` },
        ...tiktokerRowsEn(),
      ]
    default:
      return []
  }
}
