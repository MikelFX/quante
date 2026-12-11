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

/** 12 345 → „12 345“ with a non-breaking space, the way Czech writes numbers. */
export function fmt(n: number): string {
  const s = Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',')
  const [int, dec] = s.split(',')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return dec ? `${grouped},${dec}` : grouped
}

/** The Czech word after a number of working days (the range's last number decides). */
export function daysWord(n: number): string {
  if (!Number.isInteger(n)) return 'pracovního dne'
  if (n === 1) return 'pracovní den'
  if (n >= 2 && n <= 4) return 'pracovní dny'
  return 'pracovních dní'
}

/** „26–39“, or one number when both ends are the same. */
export function range(lo: number, hi: number): string {
  return lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`
}

export interface IdeaMessageInput {
  idea: string
  /** What the visitor typed for „Váš nápad“ (optional). */
  own?: string
  hoursPerWeek: number
  people: number
  rate?: number
  result: Savings
}

/**
 * The text the lead form's message field is filled with. The visitor sees and can edit it before
 * sending; it is plain text (the server cleans it again, max 4000 chars).
 */
export function ideaMessage(m: IdeaMessageInput): string {
  const r = m.result
  const lines = [`Nápad: ${m.idea}`]
  const own = (m.own ?? '').replace(/\s+/g, ' ').trim().slice(0, 600)
  if (own) lines.push(`Co by AI měla dělat: ${own}`)
  lines.push(`Dnes: ${fmt(m.hoursPerWeek)} h týdně × ${fmt(m.people)} ${m.people === 1 ? 'člověk' : m.people < 5 ? 'lidé' : 'lidí'} (≈ ${fmt(r.hoursNow)} h měsíčně)`)
  let est = `Odhad úspory z kalkulačky: ${range(r.hoursLo, r.hoursHi)} h měsíčně (${r.saveLo}–${r.saveHi} % času)`
  if (r.czkLo != null && r.czkHi != null && m.rate) est += `, ≈ ${range(r.czkLo, r.czkHi)} Kč měsíčně při ${fmt(m.rate)} Kč/h`
  lines.push(est)
  lines.push('', 'Doplňte prosím, jak to u vás dnes probíhá:')
  return lines.join('\n').slice(0, 4000)
}
