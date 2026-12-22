import type { ReactNode } from 'react'
import { tornPaths } from '@/components/cream/torn'

export type Paper = 'cream' | 'orange' | 'pink' | 'green' | 'yellow' | 'blue' | 'black' | 'peach' | 'lilac'

/** One sheet of coloured paper, a screen tall, its upper edge torn (`torn` = the seed of the tear).
 *  `back` is drawn over the whole sheet behind the content: the ribbon, a bag, doodles. */
export function Section({ id, paper, torn, className = '', back, children }: { id: string; paper: Paper; torn?: number; className?: string; back?: ReactNode; children: ReactNode }) {
  const t = torn === undefined ? null : tornPaths(torn)
  return (
    <section id={id} className={`cm-sec ${paper} ${className}`}>
      {t && (
        <svg className="cm-torn" viewBox="0 0 2400 60" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <path d={t.fibre} className="fibre" />
          <path d={t.sheet} fill="var(--sheet)" />
        </svg>
      )}
      {back}
      <div className="cm-in">{children}</div>
    </section>
  )
}

/** The outlined label over a heading. */
export const Badge = ({ children }: { children: ReactNode }) => (
  <span className="cm-badge">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 6.5 3.5 9 10 10-6.5 1-9 3.5-10 10-1-6.5-3.5-9-10-10 6.5-1 9-3.5 10-10z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>
    {children}
  </span>
)
