// Case studies — one template for every product (owner 2026-12-16: „šablona pro další produkty“).
// A study is DATA of this shape; the page (app/(site)/_components/case-study/), the homepage / product-page
// strip, the agent Markdown page and the sales one-pager are all drawn from it. To add a study for another
// product (DocThink, Kapsa …): write content/assetra/<product>-studie.ts that `satisfies CaseStudy`, add it
// to CASE_STUDIES below, add a route page that renders <CaseStudyPage study={…} />, the path to SITE_PATHS /
// sitemap / agent page ids, and the Czech texts' rows to content/assetra/i18n/content.ts.
//
// Rules (same as the El. Sklad study): never name a customer who did not agree to it; every figure is a
// fact with a source; a part nobody has confirmed (problem, results, quote) stays null / empty and is not
// rendered — never a placeholder on the page.

import type { ProductSlug } from './products'

export type StudyMetric = {
  /** The figure as printed, e.g. „5 týdnů“. */
  value: string
  label: string
  /** 'release' = the product's own release history, 'owner' = given by the owner from the operation. */
  source: 'release' | 'owner'
}

/** A phone screen: the picture (light + dark) and what it shows (title + text, also its alt text). */
export type StudyShot = { src: string; dark?: string; title: string; text: string }

export type CaseStudy = {
  /** The product the study is about (its „Chci podobné“ need and the closing contact form come from it). */
  product: ProductSlug
  productName: string
  productPath: string
  /** The product's status word in the hero pill, e.g. „V provozu“. */
  status: string
  path: string
  label: string
  title: string
  /** Meta description (≤155 characters). */
  description: string
  lead: string
  /** Who the customer is, without a name. */
  client: string
  metrics: StudyMetric[]
  /** Three phone screens in the hero (left, centre, right). Sample data only. */
  shots: StudyShot[]
  problem: { label: string; title: string; text: string | null }
  built: { label: string; title: string; text: string }
  timeline: { label: string; title: string; steps: { hash: string; title: string; text: string }[] }
  results: { label: string; title: string; items: { title: string; before: string; after: string }[]; note: string }
  quote: { text: string; who: string } | null
  /** The call to action for businesses like the customer: fills the contact form (need = the product's). */
  cta: { label: string; title: string; text: string; message: string; bullets: string[]; /** The link to the product's page, e.g. „Více o El. Skladu“. */ more: string }
  teaser: { kicker: string; title: string; cta: string }
}

/** Every study, in the order they are listed. */
export async function caseStudies(): Promise<CaseStudy[]> {
  const { elSkladStudy } = await import('./el-sklad-studie')
  return [elSkladStudy]
}

/** Sections a study renders, in order, with their anchors — the page, the agent page and the tests share it. */
export function studySections(s: CaseStudy): ('vychozi-stav' | 'reseni' | 'vyvoj' | 'vysledky' | 'pro-vas')[] {
  const out: ('vychozi-stav' | 'reseni' | 'vyvoj' | 'vysledky' | 'pro-vas')[] = []
  if (s.problem.text) out.push('vychozi-stav')
  out.push('reseni', 'vyvoj')
  if (s.results.items.length || s.quote) out.push('vysledky')
  out.push('pro-vas')
  return out
}
