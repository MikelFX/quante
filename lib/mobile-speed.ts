// Mobile speed as Lighthouse measures it (mobile profile: a mid-range phone on slow 4G, simulated
// throttling) — one shape for the overview's sample stores (measured by scripts/store-speed.mjs,
// stored in content/assetra/store-speed.ts) and for Qgent's mobile report of any store (Google's
// PageSpeed Insights API runs the same Lighthouse). Pure: no imports, tests load this file directly.
// Thresholds are Google's published ones (web.dev/articles/vitals, Lighthouse scoring docs).

export type Rating = 'good' | 'needs' | 'poor'

/** One Lighthouse run (lab data), rounded for display and storage. */
export interface LabSpeed {
  /** performance score 0–100 */
  score: number
  /** Largest Contentful Paint, ms */
  lcp: number
  /** Cumulative Layout Shift, unitless */
  cls: number
  /** Total Blocking Time, ms (the lab stand-in for INP) */
  tbt: number
  /** First Contentful Paint, ms */
  fcp: number
  /** Speed Index, ms */
  si: number
}

/** Real visitors (Chrome UX Report, 75th percentile of the last 28 days), when Google has enough of them. */
export interface FieldSpeed {
  lcp: number | null
  cls: number | null
  inp: number | null
  /** 'page' = data for this address, 'origin' = for the whole site */
  scope: 'page' | 'origin'
}

export interface MobileReport {
  url: string
  lab: LabSpeed
  field: FieldSpeed | null
  lighthouse: string
  /** ISO time of the measurement */
  at: string
}

/** good ≤ first, poor > second. */
export const THRESHOLDS = {
  score: [90, 50],
  lcp: [2500, 4000],
  cls: [0.1, 0.25],
  tbt: [200, 600],
  inp: [200, 500],
  fcp: [1800, 3000],
} as const

export function rating(metric: keyof typeof THRESHOLDS, value: number): Rating {
  const [good, poor] = THRESHOLDS[metric]
  if (metric === 'score') return value >= good ? 'good' : value >= poor ? 'needs' : 'poor'
  return value <= good ? 'good' : value <= poor ? 'needs' : 'poor'
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

/** A Lighthouse result (the CLI's JSON or PSI's `lighthouseResult`) → lab numbers, or null. */
export function labFromLighthouse(lhr: unknown): LabSpeed | null {
  const l = (lhr && typeof lhr === 'object' ? lhr : {}) as {
    categories?: { performance?: { score?: unknown } }
    audits?: Record<string, { numericValue?: unknown }>
    runtimeError?: unknown
  }
  if (l.runtimeError) return null
  const score = num(l.categories?.performance?.score)
  const a = l.audits ?? {}
  const v = (id: string) => num(a[id]?.numericValue)
  const lcp = v('largest-contentful-paint')
  const cls = v('cumulative-layout-shift')
  const tbt = v('total-blocking-time')
  if (score === null || lcp === null || cls === null || tbt === null) return null
  return {
    score: Math.round(score * 100),
    lcp: Math.round(lcp),
    cls: Math.round(cls * 1000) / 1000,
    tbt: Math.round(tbt),
    fcp: Math.round(v('first-contentful-paint') ?? 0),
    si: Math.round(v('speed-index') ?? 0),
  }
}

/** PSI's `loadingExperience` / `originLoadingExperience` → field numbers, or null when it has none. */
export function fieldFromPsi(exp: unknown, scope: FieldSpeed['scope']): FieldSpeed | null {
  const m = ((exp && typeof exp === 'object' ? exp : {}) as { metrics?: Record<string, { percentile?: unknown }> }).metrics
  if (!m) return null
  const p = (id: string) => num(m[id]?.percentile)
  const lcp = p('LARGEST_CONTENTFUL_PAINT_MS')
  const clsRaw = p('CUMULATIVE_LAYOUT_SHIFT_SCORE') // PSI sends CLS × 100
  const inp = p('INTERACTION_TO_NEXT_PAINT')
  if (lcp === null && clsRaw === null && inp === null) return null
  return { lcp, cls: clsRaw === null ? null : clsRaw / 100, inp, scope }
}

/** A whole PSI v5 answer → report, or null when Lighthouse could not run. */
export function reportFromPsi(json: unknown, url: string, at: string): MobileReport | null {
  const j = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const lab = labFromLighthouse(j.lighthouseResult)
  if (!lab) return null
  const lv = (j.lighthouseResult as { lighthouseVersion?: unknown }).lighthouseVersion
  const field = fieldFromPsi(j.loadingExperience, 'page') ?? fieldFromPsi(j.originLoadingExperience, 'origin')
  return { url, lab, field, lighthouse: typeof lv === 'string' ? lv.slice(0, 20) : '', at }
}

export function median(values: readonly number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Median of several runs, metric by metric (Lighthouse varies run to run; Google advises ≥ 5). */
export function medianLab(runs: readonly LabSpeed[]): LabSpeed {
  const m = (k: keyof LabSpeed) => median(runs.map((r) => r[k]))
  return {
    score: Math.round(m('score')),
    lcp: Math.round(m('lcp')),
    cls: Math.round(m('cls') * 1000) / 1000,
    tbt: Math.round(m('tbt')),
    fcp: Math.round(m('fcp')),
    si: Math.round(m('si')),
  }
}

/** "2,0 s" / "2.0 s" */
export function seconds(ms: number, locale: 'cs' | 'en'): string {
  const s = (Math.round(ms / 100) / 10).toFixed(1)
  return `${locale === 'cs' ? s.replace('.', ',') : s} s`
}

/** "0" / "0,04" / "0.04" */
export function clsText(cls: number, locale: 'cs' | 'en'): string {
  const s = cls < 0.005 ? '0' : cls.toFixed(2)
  return locale === 'cs' ? s.replace('.', ',') : s
}

export interface SpeedIssue {
  metric: 'score' | 'lcp' | 'cls' | 'tbt'
  severity: 'high' | 'medium'
  title: string
  why: string
}

/**
 * What a lab report says the store should fix, as plain advice (rules, never a model). Only
 * metrics outside "good"; poor = high, needs improvement = medium. English (the /qgent UI's language).
 */
export function speedIssues(lab: LabSpeed): SpeedIssue[] {
  const out: SpeedIssue[] = []
  const r = (k: 'lcp' | 'cls' | 'tbt') => rating(k, lab[k])
  if (r('lcp') !== 'good') {
    out.push({
      metric: 'lcp', severity: r('lcp') === 'poor' ? 'high' : 'medium',
      title: `The main content appears after ${seconds(lab.lcp, 'en')} on a phone`,
      why: `Largest Contentful Paint should be under 2.5 s. Usually the hero image is too heavy, loaded late (lazy) or behind scripts — serve it in WebP/AVIF at phone size and give it priority.`,
    })
  }
  if (r('cls') !== 'good') {
    out.push({
      metric: 'cls', severity: r('cls') === 'poor' ? 'high' : 'medium',
      title: `The page jumps while loading (CLS ${clsText(lab.cls, 'en')})`,
      why: `Layout shift should stay under 0.1. Give images and banners a fixed width and height, and don't push content down with late cookie bars or fonts.`,
    })
  }
  if (r('tbt') !== 'good') {
    out.push({
      metric: 'tbt', severity: r('tbt') === 'poor' ? 'high' : 'medium',
      title: `Scripts block the phone for ${Math.round(lab.tbt)} ms`,
      why: `Total Blocking Time should be under 200 ms, or taps feel sluggish. Remove unused apps and widgets, and load chat, review and tracking scripts after the page.`,
    })
  }
  if (!out.length && rating('score', lab.score) !== 'good') {
    out.push({
      metric: 'score', severity: 'medium',
      title: `Mobile speed score ${lab.score}/100`,
      why: 'The core numbers pass, but the page still loads slowly overall. Compress images and drop scripts the store does not need.',
    })
  }
  return out
}
