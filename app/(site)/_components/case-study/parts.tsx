import { Button, delay } from '@ad/ui'
import type { CaseStudy, StudyMetric } from '@/content/assetra/case-studies'
import { L } from '@/content/assetra/i18n'

// Pieces of a case study that other pages use too (the homepage showcase, the product page). Kept apart
// from CaseStudyPage.tsx, which imports from ai/sections, so the homepage does not import it back.

export function StudyMetrics({ items, className = '', glass = true }: { items: StudyMetric[]; className?: string; glass?: boolean }) {
  return (
    <dl className={`cs-nums ${className}`.trim()}>
      {items.map((m, i) => (
        <div key={m.label} className={glass ? 'cs-num glass rv' : 'cs-num rv'} style={delay(0.06 * i)}>
          <dt>{m.label}</dt>
          <dd>{m.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The strip that leads to a study: its figures + a link (never a second green action on the page). */
export function StudyTeaser({ study }: { study: CaseStudy }) {
  const s = L(study)
  return (
    <div className="cs-teaser glass rv">
      <div>
        <p className="br-kick">{s.teaser.kicker}</p>
        <h3>{s.teaser.title}</h3>
      </div>
      <StudyMetrics items={s.metrics} className="cs-nums-sm" glass={false} />
      <Button href={s.path} arrow>{s.teaser.cta}</Button>
    </div>
  )
}
