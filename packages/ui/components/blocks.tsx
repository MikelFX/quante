import { cx, delay } from './primitives'

/** Cards that pile onto each other while scrolling (sticky, each 16 px lower). */
export function StackCards({ items, top = 100, step = 16 }: { items: { title: string; code: string }[]; top?: number; step?: number }) {
  return (
    <div className="stack">
      {items.map((it, i) => (
        <div className="sc glass" key={it.title} style={{ top: top + i * step }}>
          <h3>{it.title}</h3>
          <code>{it.code}</code>
        </div>
      ))}
    </div>
  )
}

/** A number in a price: plain text, non-breaking spaces between the thousands so a price never breaks. */
export function SlotNumber({ value }: { value: string }) {
  return <>{value.replace(/ /g, '\u00a0')}</>
}

export interface TimelineStep {
  hash: string
  title: string
  text: string
}

/** Steps on a rail whose glowing line fills as you scroll. */
export function Timeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <div className="proc">
      <div className="rail" aria-hidden="true"><i /></div>
      {steps.map((s, i) => (
        <div className={cx('pst glass spot rv')} style={delay(0.1 * (i + 1))} key={s.title}>
          <span className="nd" aria-hidden="true" />
          <div><span className="hs" aria-hidden="true">{s.hash}</span><h3>{s.title}</h3></div>
          <p>{s.text}</p>
        </div>
      ))}
    </div>
  )
}
