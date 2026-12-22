// The savings calculator under the AI ideas on assetradigital.agency (section „Nápady“).
// Pure maths + the text that goes into the lead form. No imports — tested in
// __tests__/assetra-ideas.test.mjs. Every number it prints is an estimate from the share the idea
// names (`save` in content/assetra/ai.ts) and the visitor's own hours, people and rate.

/** 52 weeks / 12 months. */
export const WEEKS_PER_MONTH = 52 / 12
/** A working day for „to je zhruba N pracovních dní“. */
export const HOURS_PER_DAY = 8

export const LIMITS = {
  hours: { min: 0, max: 60 },
  people: { min: 1, max: 500 },
  rate: { min: 0, max: 20000 },
} as const

export interface SavingsInput {
  /** Hours a week ONE person spends on the task today. */
  hoursPerWeek: number
  people: number
  /** Kč an hour (with everything the hour costs the company); 0 / empty = no money shown. */
  rate?: number
  /** Share of that time the AI usually takes over, in percent: [low, high]. */
  save: readonly [number, number]
}

export interface Savings {
  /** Hours the task takes the company a month today. */
  hoursNow: number
  hoursLo: number
  hoursHi: number
  daysLo: number
  daysHi: number
  /** null without a rate. */
  czkLo: number | null
  czkHi: number | null
  saveLo: number
  saveHi: number
}

const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min)

/** Reads a field the visitor typed (Czech decimal comma allowed). Empty / nonsense → NaN. */
export function readNumber(raw: string): number {
  const t = raw.replace(/\s+/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN
  return Number(t)
}

export function savings(input: SavingsInput): Savings {
  const hours = clamp(input.hoursPerWeek, LIMITS.hours.min, LIMITS.hours.max)
  const people = Math.round(clamp(input.people, LIMITS.people.min, LIMITS.people.max))
  const rate = input.rate == null ? 0 : clamp(input.rate, LIMITS.rate.min, LIMITS.rate.max)
  const lo = clamp(Math.min(input.save[0], input.save[1]), 0, 100)
  const hi = clamp(Math.max(input.save[0], input.save[1]), 0, 100)

  const monthly = hours * people * WEEKS_PER_MONTH
  // Both ends to the nearest hour: an estimate, not an invoice.
  const hoursLo = Math.round((monthly * lo) / 100)
  const hoursHi = Math.round((monthly * hi) / 100)
  const czk = (h: number) => Math.round((h * rate) / 100) * 100
  return {
    hoursNow: Math.round(monthly),
    hoursLo,
    hoursHi,
    daysLo: Math.round((hoursLo / HOURS_PER_DAY) * 10) / 10,
    daysHi: Math.round((hoursHi / HOURS_PER_DAY) * 10) / 10,
    czkLo: rate > 0 ? czk(hoursLo) : null,
    czkHi: rate > 0 ? czk(hoursHi) : null,
    saveLo: lo,
    saveHi: hi,
  }
}

/** Thousands and decimals the way each language writes them (Czech and Russian: a non-breaking space and a comma). */
const MARKS: Record<IdeaLang, [string, string]> = { cs: ['\u00a0', ','], ru: ['\u00a0', ','], en: [',', '.'], de: ['.', ','] }

/** 12345.6 → „12 345,6“, in English "12,345.6". */
export function fmt(n: number, lang: IdeaLang = 'cs'): string {
  const [thousands, point] = MARKS[lang]
  const [int, dec] = (Number.isInteger(n) ? String(n) : n.toFixed(1)).split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, thousands)
  return dec ? grouped + point + dec : grouped
}

type IdeaLang = 'cs' | 'en' | 'de' | 'ru'

/** The word after a number of working days (the range's last number decides). Czech by default. */
export function daysWord(n: number, lang: IdeaLang = 'cs'): string {
  const whole = Number.isInteger(n)
  if (lang === 'en') return whole && n === 1 ? 'working day' : 'working days'
  if (lang === 'de') return whole && n === 1 ? 'Arbeitstag' : 'Arbeitstage'
  if (lang === 'ru') {
    if (!whole) return 'рабочего дня'
    const m10 = n % 10, m100 = n % 100
    if (m10 === 1 && m100 !== 11) return 'рабочий день'
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'рабочих дня'
    return 'рабочих дней'
  }
  if (!whole) return 'pracovního dne'
  if (n === 1) return 'pracovní den'
  if (n >= 2 && n <= 4) return 'pracovní dny'
  return 'pracovních dní'
}

/** „26–39“, or one number when both ends are the same. */
export function range(lo: number, hi: number, lang: IdeaLang = 'cs'): string {
  return lo === hi ? fmt(lo, lang) : `${fmt(lo, lang)}–${fmt(hi, lang)}`
}

export interface IdeaMessageInput {
  idea: string
  /** What the visitor typed for „Váš nápad“ (optional). */
  own?: string
  hoursPerWeek: number
  people: number
  rate?: number
  result: Savings
  /** the language of the page the visitor fills the form on (default Czech) */
  lang?: IdeaLang
}

const MSG: Record<IdeaLang, { idea: string; own: string; today: string; people: (n: number) => string; month: string; est: string; time: string; at: string; ask: string; cur: string }> = {
  cs: { idea: 'Nápad', own: 'Co by AI měla dělat', today: 'Dnes', people: (n) => (n === 1 ? 'člověk' : n < 5 ? 'lidé' : 'lidí'), month: 'měsíčně', est: 'Odhad úspory z kalkulačky', time: 'času', at: 'při', ask: 'Doplňte prosím, jak to u vás dnes probíhá:', cur: 'Kč' },
  en: { idea: 'Idea', own: 'What the AI should do', today: 'Today', people: (n) => (n === 1 ? 'person' : 'people'), month: 'a month', est: 'Savings estimate from the calculator', time: 'of the time', at: 'at', ask: 'Please add how this works at your company today:', cur: 'CZK' },
  de: { idea: 'Idee', own: 'Was die KI tun soll', today: 'Heute', people: (n) => (n === 1 ? 'Person' : 'Personen'), month: 'pro Monat', est: 'Geschätzte Ersparnis laut Rechner', time: 'der Zeit', at: 'bei', ask: 'Bitte ergänzen Sie, wie das bei Ihnen heute abläuft:', cur: 'CZK' },
  ru: { idea: 'Идея', own: 'Что должен делать ИИ', today: 'Сейчас', people: (n) => { const a = n % 10, b = n % 100; return a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'человека' : 'человек' }, month: 'в месяц', est: 'Оценка экономии по калькулятору', time: 'времени', at: 'при', ask: 'Пожалуйста, опишите, как это устроено у вас сейчас:', cur: 'крон' },
}
const WEEK: Record<IdeaLang, string> = { cs: 'týdně', en: 'a week', de: 'pro Woche', ru: 'в неделю' }

/**
 * The text the lead form's message field is filled with. The visitor sees and can edit it before
 * sending; it is plain text (the server cleans it again, max 4000 chars).
 */
export function ideaMessage(m: IdeaMessageInput): string {
  const r = m.result
  const w = MSG[m.lang ?? 'cs']
  const lines = [`${w.idea}: ${m.idea}`]
  const own = (m.own ?? '').replace(/\s+/g, ' ').trim().slice(0, 600)
  if (own) lines.push(`${w.own}: ${own}`)
  lines.push(`${w.today}: ${fmt(m.hoursPerWeek, m.lang)} h ${WEEK[m.lang ?? 'cs']} × ${fmt(m.people, m.lang)} ${w.people(m.people)} (≈ ${fmt(r.hoursNow, m.lang)} h ${w.month})`)
  let est = `${w.est}: ${range(r.hoursLo, r.hoursHi, m.lang)} h ${w.month} (${r.saveLo}–${r.saveHi} % ${w.time})`
  if (r.czkLo != null && r.czkHi != null && m.rate) est += `, ≈ ${range(r.czkLo, r.czkHi, m.lang)} ${w.cur} ${w.month} ${w.at} ${fmt(m.rate, m.lang)} ${w.cur}/h`
  lines.push(est)
  lines.push('', w.ask)
  return lines.join('\n').slice(0, 4000)
}
