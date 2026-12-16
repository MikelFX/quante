// Quante prices in English, German and Russian (owner 2026-12-16: EN / CS / DE / RU on every page).
// The same numbers from the same config as the Czech copy in ./quante-pricing.ts — only the words
// differ. Keep the rows in step with the Czech ones (moduleCosts, quantePricing.costs,
// quantePriceTable, agencyFeatures).

import { AGENCY_ANNUAL_USD, AGENCY_BATCH_CONCURRENCY, AGENCY_BATCH_SIZE, AGENCY_FAIR_USE, AGENCY_MONTHLY_USD, CREDIT_COSTS, HOSTING_ANNUAL_USD, HOSTING_MONTHLY_USD, QSCAN_DAILY_SCANS, annualSavingsPercent } from '@/lib/config'
import { QADS_EDIT_CREDITS, QADS_GENERATOR_CREDIT_COSTS as QADS, TIKTOKER_LAUNCH, characterCredits, computeTiktokerCost } from '@/lib/qads/pricing'
import { QADS_VOICE_CREDITS } from '@/lib/qads/voice/model'
import { ruCredits } from '@/lib/site-lang'
import type { ModuleSlug } from './modules'

export type IntlLang = 'en' | 'de' | 'ru'

interface Words {
  cr: (n: number) => string
  free: string
  dec: (x: number) => string
  thousands: (x: number) => string
  // rows
  generate: string; chatEdit: string; buildFixes: string; zip: string; zipValue: (c: string) => string
  hosting: string; hostingYear: (y: number) => string; hostingMonthOrYear: (m: string, y: number) => string
  handQdit: string; aiQdit: string; review20q: string; reviewStudio: string; qgentChange: string; undoFree: (c: string) => string
  adPhoto: string; adVideo: string; per5s: (c: string) => string; adPrep: string; perGeneration: (c: string) => string
  character: string; talkingVideo: string; talking: (a: string, b: string) => string
  scan: string; scanValue: (n: number) => string; buildNew: string
  handEdit: string; aiAction: string; refunded: (c: string) => string
  review20: string; newFromOld: string; codeReview: string; confirmedChange: string; rejectUndo: string
  photo: string; each: (c: string) => string; videoLabel: string; perSecond: (c: string) => string; perSecondFrac: (x: string) => string
  examples: (a: string, b: string) => string; prepCopy: string
  zipAdmin: string; perStore: (c: string) => string; olderStores: string; olderValue: (a: string, b: string) => string
  registry: string; oncePerStore: (c: string) => string
  preview720: string; previewValue: (x: string, c: string) => string; voice: string; perVideo: (c: string) => string
  plan: string; perPlan: (c: string) => string; edit: string; perEdit: (c: string) => string
  aiVideo: string; aiVideoValue: (a: string, b: string) => string
  plans: string; storeHosting: string; hostingFull: (m: string, y: number, pct: number) => string; agencyRow: (m: number, y: string) => string
  summary: string; fairUse: string
  features: { title: string; text: string }[]
}

const F = AGENCY_FAIR_USE
const B = AGENCY_BATCH_SIZE

export const PRICE_WORDS: Record<IntlLang, Words> = {
  en: {
    cr: (n) => (n === 1 ? '1 credit' : `${n} credits`),
    free: 'free',
    dec: (x) => String(x),
    thousands: (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ','),
    generate: 'Generating a store', chatEdit: 'A change in the chat', buildFixes: 'Automatic build fixes',
    zip: 'Code download as a ZIP', zipValue: (c) => `${c} per store, later downloads free`,
    hosting: 'Hosting', hostingYear: (y) => `${y} USD a year, first month free`, hostingMonthOrYear: (m, y) => `${m} USD a month or ${y} USD a year`,
    handQdit: 'Editing by hand in Qdit', aiQdit: 'AI in Qdit', review20q: 'Store review by 20 agents in Qgent', reviewStudio: 'Store review by Qgent in the Studio',
    qgentChange: 'A change made by Qgent', undoFree: (c) => `${c}, undo free`,
    adPhoto: 'Ad photo in Qads', adVideo: 'Ad video in Qads', per5s: (c) => `${c} for 5 s`, adPrep: 'Ad preparation in Qads', perGeneration: (c) => `${c} per generation`,
    character: 'AI character for Qads Character', talkingVideo: 'Video with a talking AI character', talking: (a, b) => `${a} for 15 s, ${b} for 10 s`,
    scan: 'Scanning a store', scanValue: (n) => `free, up to ${n} scans a day`, buildNew: 'Building the new store',
    handEdit: 'Editing by hand', aiAction: 'AI action on an element', refunded: (c) => `${c}, refunded on failure`,
    review20: 'Store review by 20 agents', newFromOld: 'A new store from the old one', codeReview: 'Code review of a store in the Studio', confirmedChange: 'Making a confirmed change', rejectUndo: 'Rejecting or undoing a change',
    photo: 'Photo', each: (c) => `${c} each`, videoLabel: 'Video (1080p, 4–30 s)', perSecond: (c) => `${c} a second`, perSecondFrac: (x) => `${x} credits a second, rounded up`,
    examples: (a, b) => `(5 s = ${a}, 30 s = ${b})`, prepCopy: 'Preparing ads and copy',
    zipAdmin: 'Code download with the admin panel', perStore: (c) => `${c} per store`, olderStores: 'Older section-based stores', olderValue: (a, b) => `redo a section ${a}, custom component ${b}`,
    registry: 'Listing a store in the registry for AI agents', oncePerStore: (c) => `${c} once per store`,
    preview720: 'Video preview (720p)', previewValue: (x, c) => `${x} credits a second, rounded up (5 s = ${c})`, voice: 'Voice-over with captions', perVideo: (c) => `${c} per video`,
    plan: 'Ad plan (Qads Plan)', perPlan: (c) => `${c} per plan`, edit: 'Edit: text, logo, cut, AI photo change', perEdit: (c) => `${c} per edit`,
    aiVideo: 'AI change inside a video', aiVideoValue: (a, b) => `draft (480p) ${a} a second, 1080p final ${b} a second (4–30 s)`,
    plans: 'Hosting and plans', storeHosting: 'Store hosting',
    hostingFull: (m, y, pct) => `${m} USD a month or ${y} USD a year (save ${pct}%), first month free`,
    agencyRow: (m, y) => `${m} USD a month or ${y} USD a year: unlimited stores, generation, edits and Qads without credits (fair use)`,
    summary: `unlimited stores · batch generation of up to ${B} stores · generation, edits and Qads without credits (fair use) · export without Quante branding · hosting included`,
    fairUse: `${F.generationsPerDay} store generations, ${F.qadsVideoSecondsPerDay} seconds of video and ${F.qadsPhotosPerDay} photos in Qads a day`,
    features: [
      { title: 'Unlimited stores', text: 'No project limit. One account for every client store.' },
      { title: 'Batch generation', text: `Up to ${B} stores from one list of briefs, ${AGENCY_BATCH_CONCURRENCY} at a time.` },
      { title: 'Generation without credits', text: `New stores cost no credits. Fair use ${F.generationsPerDay} generations a day.` },
      { title: 'Edits without credits', text: 'Chat, visual editor and Qgent edits, image actions, insights and the agent-registry listing.' },
      { title: 'Qads included', text: `Ad photos and videos without credits. Fair use ${F.qadsVideoSecondsPerDay} seconds of video and ${F.qadsPhotosPerDay} photos a day.` },
      { title: 'White-label bulk export', text: `Up to ${B} stores in one ZIP, without Quante branding. The code is your client’s.` },
      { title: 'Hosting included', text: 'Production hosting for every store, no per-store hosting fee.' },
    ],
  },
  de: {
    cr: (n) => (n === 1 ? '1 Credit' : `${n} Credits`),
    free: 'kostenlos',
    dec: (x) => String(x).replace('.', ','),
    thousands: (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
    generate: 'Generierung eines Shops', chatEdit: 'Eine Änderung im Chat', buildFixes: 'Automatische Build-Korrekturen',
    zip: 'Code-Download als ZIP', zipValue: (c) => `${c} pro Shop, weitere Downloads kostenlos`,
    hosting: 'Hosting', hostingYear: (y) => `${y} USD pro Jahr, erster Monat gratis`, hostingMonthOrYear: (m, y) => `${m} USD pro Monat oder ${y} USD pro Jahr`,
    handQdit: 'Bearbeiten von Hand in Qdit', aiQdit: 'KI in Qdit', review20q: 'Shop-Prüfung durch 20 Agenten in Qgent', reviewStudio: 'Shop-Prüfung durch Qgent im Studio',
    qgentChange: 'Eine Änderung durch Qgent', undoFree: (c) => `${c}, Rückgängigmachen kostenlos`,
    adPhoto: 'Werbefoto in Qads', adVideo: 'Werbevideo in Qads', per5s: (c) => `${c} für 5 s`, adPrep: 'Vorbereitung der Werbung in Qads', perGeneration: (c) => `${c} pro Generierung`,
    character: 'KI-Figur für Qads Character', talkingVideo: 'Video mit sprechender KI-Figur', talking: (a, b) => `${a} für 15 s, ${b} für 10 s`,
    scan: 'Scan eines Shops', scanValue: (n) => `kostenlos, bis zu ${n} Scans pro Tag`, buildNew: 'Aufbau des neuen Shops',
    handEdit: 'Bearbeiten von Hand', aiAction: 'KI-Aktion an einem Element', refunded: (c) => `${c}, bei Fehlern erstattet`,
    review20: 'Shop-Prüfung durch 20 Agenten', newFromOld: 'Ein neuer Shop aus dem alten', codeReview: 'Code-Prüfung eines Shops im Studio', confirmedChange: 'Ausführen einer bestätigten Änderung', rejectUndo: 'Ablehnen oder Rückgängigmachen einer Änderung',
    photo: 'Foto', each: (c) => `${c} pro Stück`, videoLabel: 'Video (1080p, 4–30 s)', perSecond: (c) => `${c} pro Sekunde`, perSecondFrac: (x) => `${x} Credits pro Sekunde, aufgerundet`,
    examples: (a, b) => `(5 s = ${a}, 30 s = ${b})`, prepCopy: 'Vorbereitung von Werbung und Texten',
    zipAdmin: 'Code-Download mit Verwaltung', perStore: (c) => `${c} pro Shop`, olderStores: 'Ältere Shops aus Abschnitten', olderValue: (a, b) => `neuer Abschnitt ${a}, eigene Komponente ${b}`,
    registry: 'Eintrag des Shops ins Register für KI-Agenten', oncePerStore: (c) => `${c} einmal pro Shop`,
    preview720: 'Videovorschau (720p)', previewValue: (x, c) => `${x} Credits pro Sekunde, aufgerundet (5 s = ${c})`, voice: 'Sprecherstimme mit Untertiteln', perVideo: (c) => `${c} pro Video`,
    plan: 'Werbeplan (Qads Plan)', perPlan: (c) => `${c} pro Plan`, edit: 'Bearbeitung: Text, Logo, Schnitt, KI-Fotoänderung', perEdit: (c) => `${c} pro Bearbeitung`,
    aiVideo: 'KI-Änderung direkt im Video', aiVideoValue: (a, b) => `Entwurf (480p) ${a} pro Sekunde, Finale in 1080p ${b} pro Sekunde (4–30 s)`,
    plans: 'Hosting und Tarife', storeHosting: 'Shop-Hosting',
    hostingFull: (m, y, pct) => `${m} USD pro Monat oder ${y} USD pro Jahr (Sie sparen ${pct} %), erster Monat gratis`,
    agencyRow: (m, y) => `${m} USD pro Monat oder ${y} USD pro Jahr: unbegrenzt viele Shops, Generierung, Änderungen und Qads ohne Credits (Fair Use)`,
    summary: `unbegrenzt viele Shops · Stapel-Generierung von bis zu ${B} Shops · Generierung, Änderungen und Qads ohne Credits (Fair Use) · Export ohne Quante-Branding · Hosting inklusive`,
    fairUse: `${F.generationsPerDay} Shop-Generierungen, ${F.qadsVideoSecondsPerDay} Sekunden Video und ${F.qadsPhotosPerDay} Fotos in Qads pro Tag`,
    features: [
      { title: 'Unbegrenzt viele Shops', text: 'Kein Projektlimit. Ein Konto für die Shops aller Kunden.' },
      { title: 'Stapel-Generierung', text: `Bis zu ${B} Shops aus einer Liste von Briefings, ${AGENCY_BATCH_CONCURRENCY} gleichzeitig.` },
      { title: 'Generierung ohne Credits', text: `Neue Shops kosten keine Credits. Fair Use ${F.generationsPerDay} Generierungen pro Tag.` },
      { title: 'Änderungen ohne Credits', text: 'Änderungen im Chat, im visuellen Editor und durch Qgent, Bildaktionen, Auswertungen und der Eintrag ins Agentenregister.' },
      { title: 'Qads inklusive', text: `Werbefotos und -videos ohne Credits. Fair Use ${F.qadsVideoSecondsPerDay} Sekunden Video und ${F.qadsPhotosPerDay} Fotos pro Tag.` },
      { title: 'Stapel-Export ohne Branding', text: `Bis zu ${B} Shops in einem ZIP, ohne Quante-Branding. Der Code gehört Ihrem Kunden.` },
      { title: 'Hosting inklusive', text: 'Produktives Hosting für jeden Shop, ohne Hosting-Gebühr pro Shop.' },
    ],
  },
  ru: {
    cr: ruCredits,
    free: 'бесплатно',
    dec: (x) => String(x).replace('.', ','),
    thousands: (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ' '),
    generate: 'Генерация магазина', chatEdit: 'Правка в чате', buildFixes: 'Автоматические исправления сборки',
    zip: 'Скачивание кода в ZIP', zipValue: (c) => `${c} за магазин, повторные скачивания бесплатно`,
    hosting: 'Хостинг', hostingYear: (y) => `${y} USD в год, первый месяц бесплатно`, hostingMonthOrYear: (m, y) => `${m} USD в месяц или ${y} USD в год`,
    handQdit: 'Ручные правки в Qdit', aiQdit: 'ИИ в Qdit', review20q: 'Проверка магазина 20 агентами в Qgent', reviewStudio: 'Проверка магазина Qgent в Studio',
    qgentChange: 'Изменение от Qgent', undoFree: (c) => `${c}, отмена бесплатно`,
    adPhoto: 'Рекламное фото в Qads', adVideo: 'Рекламное видео в Qads', per5s: (c) => `${c} за 5 с`, adPrep: 'Подготовка рекламы в Qads', perGeneration: (c) => `${c} за генерацию`,
    character: 'ИИ-персонаж для Qads Character', talkingVideo: 'Видео с говорящим ИИ-персонажем', talking: (a, b) => `${a} за 15 с, ${b} за 10 с`,
    scan: 'Скан магазина', scanValue: (n) => `бесплатно, до ${n} сканов в день`, buildNew: 'Построение нового магазина',
    handEdit: 'Ручные правки', aiAction: 'ИИ-действие с элементом', refunded: (c) => `${c}, при ошибке возвращаем`,
    review20: 'Проверка магазина 20 агентами', newFromOld: 'Новый магазин по старому', codeReview: 'Проверка кода магазина в Studio', confirmedChange: 'Внесение подтверждённого изменения', rejectUndo: 'Отклонение и отмена изменения',
    photo: 'Фото', each: (c) => `${c} за штуку`, videoLabel: 'Видео (1080p, 4–30 с)', perSecond: (c) => `${c} в секунду`, perSecondFrac: (x) => `${x} кредита в секунду, с округлением вверх`,
    examples: (a, b) => `(5 с = ${a}, 30 с = ${b})`, prepCopy: 'Подготовка рекламы и текстов',
    zipAdmin: 'Скачивание кода вместе с админкой', perStore: (c) => `${c} за магазин`, olderStores: 'Старые магазины из секций', olderValue: (a, b) => `новая секция ${a}, свой компонент ${b}`,
    registry: 'Внесение магазина в реестр для ИИ-агентов', oncePerStore: (c) => `${c} один раз за магазин`,
    preview720: 'Превью видео (720p)', previewValue: (x, c) => `${x} кредита в секунду, с округлением вверх (5 с = ${c})`, voice: 'Озвучка с субтитрами', perVideo: (c) => `${c} за видео`,
    plan: 'План рекламы (Qads Plan)', perPlan: (c) => `${c} за план`, edit: 'Правка: текст, логотип, монтаж, ИИ-изменение фото', perEdit: (c) => `${c} за правку`,
    aiVideo: 'ИИ-изменение прямо в видео', aiVideoValue: (a, b) => `черновик (480p) ${a} в секунду, финал 1080p ${b} в секунду (4–30 с)`,
    plans: 'Хостинг и тарифы', storeHosting: 'Хостинг магазина',
    hostingFull: (m, y, pct) => `${m} USD в месяц или ${y} USD в год (экономия ${pct} %), первый месяц бесплатно`,
    agencyRow: (m, y) => `${m} USD в месяц или ${y} USD в год: неограниченное число магазинов, генерация, правки и Qads без кредитов (fair use)`,
    summary: `неограниченное число магазинов · пакетная генерация до ${B} магазинов · генерация, правки и Qads без кредитов (fair use) · экспорт без бренда Quante · хостинг включён`,
    fairUse: `${F.generationsPerDay} генераций магазина, ${F.qadsVideoSecondsPerDay} секунд видео и ${F.qadsPhotosPerDay} фото в Qads в день`,
    features: [
      { title: 'Неограниченное число магазинов', text: 'Без лимита проектов. Один аккаунт для магазинов всех клиентов.' },
      { title: 'Пакетная генерация', text: `До ${B} магазинов по одному списку заданий, по ${AGENCY_BATCH_CONCURRENCY} одновременно.` },
      { title: 'Генерация без кредитов', text: `Новые магазины не стоят кредитов. Fair use: ${F.generationsPerDay} генераций в день.` },
      { title: 'Правки без кредитов', text: 'Правки в чате, в визуальном редакторе и от Qgent, работа с изображениями, отчёты и внесение в реестр для ИИ-агентов.' },
      { title: 'Qads включён', text: `Рекламные фото и видео без кредитов. Fair use: ${F.qadsVideoSecondsPerDay} секунд видео и ${F.qadsPhotosPerDay} фото в день.` },
      { title: 'Пакетный экспорт без бренда', text: `До ${B} магазинов в одном ZIP, без бренда Quante. Код принадлежит вашему клиенту.` },
      { title: 'Хостинг включён', text: 'Боевой хостинг для каждого магазина, без отдельной платы за хостинг.' },
    ],
  },
}

const AFTER_LAUNCH = new Date(TIKTOKER_LAUNCH.endsAt)
const videoExample = Math.ceil(QADS.videoPerSecond * 5)
const videoLongest = Math.ceil(QADS.videoPerSecond * 30)

function tiktokerRows(w: Words) {
  return [
    { label: w.character, value: w.cr(characterCredits(AFTER_LAUNCH)) },
    { label: w.talkingVideo, value: w.talking(w.cr(computeTiktokerCost(1, 15, AFTER_LAUNCH).totalCredits), w.cr(computeTiktokerCost(1, 10, AFTER_LAUNCH).totalCredits)) },
  ]
}

/** The pricing section's cost rows. */
export function costRowsIntl(lang: IntlLang) {
  const w = PRICE_WORDS[lang]
  const c = (n: number) => (n === 0 ? w.free : w.cr(n))
  return [
    { label: w.generate, value: c(CREDIT_COSTS.generate) },
    { label: w.chatEdit, value: c(CREDIT_COSTS.iterate) },
    { label: w.buildFixes, value: c(CREDIT_COSTS.fix) },
    { label: w.handQdit, value: w.free },
    { label: w.aiQdit, value: c(CREDIT_COSTS.iterate) },
    { label: w.review20q, value: c(CREDIT_COSTS.qgent_swarm) },
    { label: w.reviewStudio, value: c(CREDIT_COSTS.qgent_review) },
    { label: w.qgentChange, value: w.undoFree(c(CREDIT_COSTS.qgent_apply)) },
    { label: w.adPhoto, value: c(QADS.imagePerVariant) },
    { label: w.adVideo, value: w.per5s(w.cr(videoExample)) },
    { label: w.adPrep, value: w.perGeneration(w.cr(QADS.strategyPerGeneration)) },
    ...tiktokerRows(w),
    { label: w.zip, value: w.zipValue(c(CREDIT_COSTS.export)) },
  ]
}

/** The cost rows of a module page (same rows as the Czech moduleCosts). */
export function moduleCostsIntl(slug: ModuleSlug, lang: IntlLang): { label: string; value: string }[] {
  const w = PRICE_WORDS[lang]
  const c = (n: number) => (n === 0 ? w.free : w.cr(n))
  switch (slug) {
    case 'generate':
      return [
        { label: w.generate, value: c(CREDIT_COSTS.generate) },
        { label: w.chatEdit, value: c(CREDIT_COSTS.iterate) },
        { label: w.buildFixes, value: c(CREDIT_COSTS.fix) },
        { label: w.zip, value: w.zipValue(c(CREDIT_COSTS.export)) },
        { label: w.hosting, value: w.hostingYear(HOSTING_ANNUAL_USD) },
      ]
    case 'qscan':
      return [
        { label: w.scan, value: w.scanValue(QSCAN_DAILY_SCANS) },
        { label: w.buildNew, value: c(CREDIT_COSTS.generate) },
        { label: w.hosting, value: w.hostingMonthOrYear(w.dec(HOSTING_MONTHLY_USD), HOSTING_ANNUAL_USD) },
        { label: w.zip, value: w.zipValue(c(CREDIT_COSTS.export)) },
      ]
    case 'qdit':
      return [
        { label: w.handEdit, value: w.free },
        { label: w.aiAction, value: w.refunded(c(CREDIT_COSTS.iterate)) },
      ]
    case 'qgent':
      return [
        { label: w.review20, value: w.refunded(c(CREDIT_COSTS.qgent_swarm)) },
        { label: w.newFromOld, value: c(CREDIT_COSTS.generate) },
        { label: w.codeReview, value: w.refunded(c(CREDIT_COSTS.qgent_review)) },
        { label: w.confirmedChange, value: w.refunded(c(CREDIT_COSTS.qgent_apply)) },
        { label: w.rejectUndo, value: w.free },
      ]
    case 'qads':
      return [
        { label: w.photo, value: w.each(w.cr(QADS.imagePerVariant)) },
        { label: w.videoLabel, value: `${Number.isInteger(QADS.videoPerSecond) ? w.perSecond(w.cr(QADS.videoPerSecond)) : w.perSecondFrac(w.dec(QADS.videoPerSecond))} ${w.examples(w.cr(videoExample), w.cr(videoLongest))}` },
        { label: w.prepCopy, value: w.perGeneration(w.cr(QADS.strategyPerGeneration)) },
        ...tiktokerRows(w),
      ]
    default:
      return []
  }
}

export interface PriceGroupIntl { slug: ModuleSlug | 'plans'; name: string; rows: { label: string; value: string }[] }

/** The dense price table (same groups and rows as the Czech quantePriceTable). */
export function priceTableIntl(lang: IntlLang, { agency = true }: { agency?: boolean } = {}): PriceGroupIntl[] {
  const w = PRICE_WORDS[lang]
  const rows = (slug: ModuleSlug) => moduleCostsIntl(slug, lang)
  const cr = w.cr
  const preview5 = Math.ceil(QADS.videoPreviewPerSecond * 5)
  const E = QADS_EDIT_CREDITS
  return [
    {
      slug: 'generate',
      name: 'Quante Generate',
      rows: [
        ...rows('generate').filter((r) => r.label !== w.hosting),
        { label: w.zipAdmin, value: w.perStore(cr(CREDIT_COSTS.export_admin)) },
        { label: w.olderStores, value: w.olderValue(cr(CREDIT_COSTS.section), cr(CREDIT_COSTS.custom_component)) },
        { label: w.registry, value: w.oncePerStore(cr(CREDIT_COSTS.agent_shop_listing)) },
      ],
    },
    { slug: 'qscan', name: 'Qscan', rows: rows('qscan').slice(0, 1) },
    { slug: 'qdit', name: 'Qdit', rows: rows('qdit') },
    { slug: 'qgent', name: 'Qgent', rows: rows('qgent').filter((r) => r.label !== w.newFromOld) },
    {
      slug: 'qads',
      name: 'Qads',
      rows: [
        ...rows('qads').slice(0, 2),
        { label: w.preview720, value: w.previewValue(w.dec(QADS.videoPreviewPerSecond), cr(preview5)) },
        { label: w.voice, value: w.perVideo(cr(QADS_VOICE_CREDITS)) },
        ...rows('qads').slice(2),
        { label: w.plan, value: w.perPlan(cr(CREDIT_COSTS.qads_plan)) },
        { label: w.edit, value: w.perEdit(cr(Math.max(E.basic, E.aiImage))) },
        { label: w.aiVideo, value: w.aiVideoValue(cr(E.aiVideoDraftPerSecond), cr(E.aiVideoFinalPerSecond)) },
      ],
    },
    {
      slug: 'plans',
      name: w.plans,
      rows: [
        { label: w.storeHosting, value: w.hostingFull(w.dec(HOSTING_MONTHLY_USD), HOSTING_ANNUAL_USD, annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD)) },
        ...(agency ? [{ label: 'Agency', value: w.agencyRow(AGENCY_MONTHLY_USD, w.thousands(AGENCY_ANNUAL_USD)) }] : []),
      ],
    },
  ]
}

export const agencyFeaturesIntl = (lang: IntlLang) => PRICE_WORDS[lang].features
