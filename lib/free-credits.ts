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
export { ruPlural }

export type FreeGoal = 'new' | 'scan' | 'ads' | 'qgent'
export type FreeLocale = 'cs' | 'en' | 'de' | 'ru'

const kr = (n: number) => (n === 1 ? '1 kredit' : n >= 2 && n <= 4 ? `${n} kredity` : `${n} kreditů`)
const cr = (n: number) => (n === 1 ? '1 credit' : `${n} credits`)
const upravy = (n: number) => (n === 1 ? '1 úprava' : n >= 2 && n <= 4 ? `${n} úpravy` : `${n} úprav`)
const fotek = (n: number) => (n === 1 ? '1 fotka' : n >= 2 && n <= 4 ? `${n} fotky` : `${n} fotek`)

const ruCr = ruCredits
const deCr = (n: number) => (n === 1 ? '1 Credit' : `${n} Credits`)

/** One line for a goal card: what the free credits buy there. */
export function freeNote(goal: FreeGoal, locale: FreeLocale, f: typeof freeCredits = freeCredits): string {
  const s = FREE_VIDEO_SECONDS
  if (locale === 'de') {
    switch (goal) {
      case 'new':
        return f.store.fits
          ? `Ihre ${deCr(f.credits)} gratis reichen für den Shop (${f.store.cost})${f.store.edits ? ` und ${f.store.edits} ${f.store.edits === 1 ? 'Änderung' : 'Änderungen'} im Chat` : ''}.`
          : `Ein Shop kostet ${deCr(f.store.cost)}; Sie starten mit ${f.credits} gratis.`
      case 'scan':
        return `Der Scan ist kostenlos. Der Aufbau des neuen Shops kostet ${f.store.cost} Ihrer ${f.credits} Gratis-Credits.`
      case 'ads':
        return `Ihre ${deCr(f.credits)} gratis reichen für ${f.photos} ${f.photos === 1 ? 'Werbefoto' : 'Werbefotos'}${f.preview.fits ? ` oder eine ${s}-s-Videovorschau (${f.preview.cost})` : ''}.${f.final.fits ? '' : ` Nicht für ein finales 1080p-Video: ${s} s kosten ${f.final.cost}.`}`
      case 'qgent':
        return `Eine Prüfung kostet ${deCr(f.reviewCost)}: Ihre ${f.credits} gratis reichen für ${f.reviews}.`
    }
  }
  if (locale === 'ru') {
    switch (goal) {
      case 'new':
        return f.store.fits
          ? `Из ${f.credits} бесплатных кредитов: магазин (${f.store.cost})${f.store.edits ? ` и ${f.store.edits} ${ruPlural(f.store.edits, 'правка', 'правки', 'правок')} в чате` : ''}.`
          : `Магазин стоит ${ruCr(f.store.cost)}, бесплатно у вас ${f.credits}.`
      case 'scan':
        return `Скан бесплатный. Построение нового магазина займёт ${f.store.cost} из ваших ${f.credits} бесплатных кредитов.`
      case 'ads':
        return `Из ${f.credits} бесплатных кредитов: ${f.photos} ${ruPlural(f.photos, 'рекламное фото', 'рекламных фото', 'рекламных фото')}${f.preview.fits ? ` или ${s}-секундное превью видео (${f.preview.cost})` : ''}.${f.final.fits ? '' : ` На финальное видео 1080p не хватит: ${s} с стоят ${f.final.cost}.`}`
      case 'qgent':
        return `Проверка стоит ${ruCr(f.reviewCost)}: бесплатных хватит на ${f.reviews}.`
    }
  }
  if (locale === 'en') {
    switch (goal) {
      case 'new':
        return f.store.fits
          ? `Your ${cr(f.credits)} free cover the store (${f.store.cost})${f.store.edits ? ` and ${f.store.edits} chat ${f.store.edits === 1 ? 'edit' : 'edits'}` : ''}.`
          : `A store costs ${cr(f.store.cost)}; you start with ${f.credits} free.`
      case 'scan':
        return `Scanning is free. Building the new store takes ${f.store.cost} of your ${f.credits} free credits.`
      case 'ads':
        return `Your ${cr(f.credits)} free cover ${f.photos} ad ${f.photos === 1 ? 'photo' : 'photos'}${f.preview.fits ? `, or a ${s} s video preview (${f.preview.cost})` : ''}.${f.final.fits ? '' : ` Not a final 1080p video: ${s} s costs ${f.final.cost}.`}`
      case 'qgent':
        return `A review costs ${cr(f.reviewCost)}: your ${f.credits} free cover ${f.reviews}.`
    }
  }
  switch (goal) {
    case 'new':
      return f.store.fits
        ? `Z ${f.credits} kreditů zdarma: e-shop (${f.store.cost})${f.store.edits ? ` a ${upravy(f.store.edits)} v chatu` : ''}.`
        : `E-shop stojí ${kr(f.store.cost)}, zdarma jich máte ${f.credits}.`
    case 'scan':
      return `Sken je zdarma. Postavení obchodu vezme ${f.store.cost} z vašich ${f.credits} kreditů zdarma.`
    case 'ads':
      return `Z ${f.credits} kreditů zdarma: ${fotek(f.photos)}${f.preview.fits ? `, nebo ${s} s náhled videa (${f.preview.cost})` : ''}.${f.final.fits ? '' : ` Na finální video v 1080p nestačí: ${s} s stojí ${f.final.cost}.`}`
    case 'qgent':
      return `Kontrola stojí ${kr(f.reviewCost)}: z ${f.credits} zdarma jich zvládnete ${f.reviews}.`
  }
}
