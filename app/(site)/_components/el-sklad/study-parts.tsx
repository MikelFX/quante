import { Button, delay } from '@ad/ui'
import { elSkladStudy, type StudyMetric } from '@/content/assetra/el-sklad-studie'
import { L } from '@/content/assetra/i18n'

// Pieces of the El. Sklad case study that the homepage showcase uses too (kept apart from study.tsx,
// which imports from ai/sections, so the homepage does not import it back).

export function StudyMetrics({ items, className = '', glass = true }: { items?: StudyMetric[]; className?: string; glass?: boolean }) {
  items ??= L(elSkladStudy.metrics)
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

/** The homepage strip inside the El. Sklad showcase: the figures + a link to the study. */
export function StudyTeaser() {
  const s = L(elSkladStudy)
  return (
    <div className="cs-teaser glass rv">
      <div>
        <p className="br-kick">{s.teaser.kicker}</p>
        <h3>{s.teaser.title}</h3>
      </div>
      <StudyMetrics className="cs-nums-sm" glass={false} />
      <Button href={s.path} arrow>{s.teaser.cta}</Button>
    </div>
  )
}
