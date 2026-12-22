// What the free credits of a new account cover (owner 2026-12-09: „chybí ‚co za to dostanu‘“) —
// computed from the code that charges (lib/config.ts, lib/qads/pricing.ts), never typed. Shown on
// the website's goal cards and pricing, and on the goal cards of /start. Pure: no clock, no I/O.
import { CREDIT_COSTS } from './config.ts'
import { QADS_GENERATOR_CREDIT_COSTS as QADS, computeGeneratorCost } from './qads/pricing.ts'

/** Seconds of the example ad video (the shortest length people usually pick). */
export const FREE_VIDEO_SECONDS = 5

const video = (quality: 'preview' | 'final') =>
  computeGeneratorCost({ outputTypes: ['video'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: FREE_VIDEO_SECONDS, videoQuality: quality }).totalCredits

/** Most ad photos one Qads generation makes within `budget` (formats × variants, each 1–4). */
function photosWithin(budget: number): number {
  let best = 0
  for (let f = 1; f <= 4; f++) for (let v = 1; v <= 4; v++) {
    const cost = computeGeneratorCost({ outputTypes: ['image'], formats: ['9:16', '4:5', '1:1', '16:9'].slice(0, f), variantsPerFormat: v, videoDurationSeconds: 0 }).totalCredits
    if (cost <= budget && f * v > best) best = f * v
  }
  return best
}

const grant = CREDIT_COSTS.welcome_grant
const preview = video('preview')
const final = video('final')

export const freeCredits = {
  credits: grant,
  /** A generated store and the chat edits left after it. */
  store: { cost: CREDIT_COSTS.generate, fits: CREDIT_COSTS.generate <= grant, edits: Math.max(0, Math.floor((grant - CREDIT_COSTS.generate) / CREDIT_COSTS.iterate)) },
  /** Ad photos in one Qads generation (its preparation fee included). */
  photos: photosWithin(grant),
  photoPrep: QADS.strategyPerGeneration,
  /** One ad video of FREE_VIDEO_SECONDS, preparation included: the 720p preview and the 1080p final. */
  preview: { cost: preview, fits: preview <= grant },
  final: { cost: final, fits: final <= grant },
  /** Store reviews by the 20 agents of /qgent. */
  reviews: Math.floor(grant / CREDIT_COSTS.qgent_swarm),
  reviewCost: CREDIT_COSTS.qgent_swarm,
} as const

import { ruCredits, ruPlural } from './site-lang'

export type FreeGoal = 'new' | 'scan' | 'ads'
export type FreeLocale = 'cs' | 'en' | 'de' | 'ru'

const edits = {
  en: (n: number) => (n === 1 ? '1 change' : `${n} changes`),
  cs: (n: number) => (n === 1 ? '1 úpravu' : n >= 2 && n <= 4 ? `${n} úpravy` : `${n} úprav`),
  de: (n: number) => (n === 1 ? '1 Änderung' : `${n} Änderungen`),
  ru: (n: number) => `${n} ${ruPlural(n, 'правку', 'правки', 'правок')}`,
}
const photos = {
  en: (n: number) => (n === 1 ? '1 photo' : `${n} photos`),
  cs: (n: number) => (n === 1 ? '1 fotku' : n >= 2 && n <= 4 ? `${n} fotky` : `${n} fotek`),
  de: (n: number) => (n === 1 ? '1 Foto' : `${n} Fotos`),
  ru: (n: number) => `${n} фото`,
}

/** One line for a goal card of /start: what the free credits buy there, and what they do not. */
export function freeNote(goal: FreeGoal, locale: FreeLocale, f: typeof freeCredits = freeCredits): string {
  const s = FREE_VIDEO_SECONDS
  const e = f.store.edits ? edits[locale](f.store.edits) : ''
  const p = photos[locale](f.photos)
  const v = f.preview.fits, big = !f.final.fits
  switch (locale) {
    case 'cs':
      if (goal === 'ads') return `${f.credits} kreditů zdarma stačí na ${p}${v ? ` nebo na náhled videa na ${s} sekund` : ''}.${big ? ` Hotové video stojí ${f.final.cost}.` : ''}`
      if (goal === 'scan') return `Načtení je zdarma, nový obchod stojí ${f.store.cost} z vašich ${f.credits} kreditů zdarma.`
      return f.store.fits ? `${f.credits} kreditů zdarma stačí na obchod${e ? ` a ${e}` : ''}.` : `Obchod stojí ${f.store.cost} kreditů, ${f.credits} dostanete zdarma.`
    case 'de':
      if (goal === 'ads') return `${f.credits} Gratis-Credits reichen für ${p}${v ? ` oder die Vorschau eines Videos von ${s} Sekunden` : ''}.${big ? ` Das fertige Video kostet ${f.final.cost}.` : ''}`
      if (goal === 'scan') return `Das Einlesen ist kostenlos, der neue Shop kostet ${f.store.cost} Ihrer ${f.credits} Gratis-Credits.`
      return f.store.fits ? `${f.credits} Gratis-Credits reichen für den Shop${e ? ` und ${e}` : ''}.` : `Ein Shop kostet ${f.store.cost} Credits, ${f.credits} bekommen Sie gratis.`
    case 'ru':
      if (goal === 'ads') return `${ruCredits(f.credits)} бесплатно: хватит на ${p}${v ? ` или на превью видео в ${s} секунд` : ''}.${big ? ` Готовое видео стоит ${f.final.cost}.` : ''}`
      if (goal === 'scan') return `Прочитать магазин можно бесплатно, новый стоит ${f.store.cost} из ваших ${f.credits} бесплатных кредитов.`
      return f.store.fits ? `${ruCredits(f.credits)} бесплатно: хватит на магазин${e ? ` и ${e}` : ''}.` : `Магазин стоит ${ruCredits(f.store.cost)}, бесплатно вы получите ${f.credits}.`
    default:
      if (goal === 'ads') return `Your ${f.credits} free credits are enough for ${p}${v ? ` or a preview of a ${s} second video` : ''}.${big ? ` The finished video costs ${f.final.cost}.` : ''}`
      if (goal === 'scan') return `Reading it is free. The new store takes ${f.store.cost} of your ${f.credits} free credits.`
      return f.store.fits ? `Your ${f.credits} free credits are enough for the store${e ? ` and ${e}` : ''}.` : `A store costs ${f.store.cost} credits, ${f.credits} of them are free.`
  }
}
