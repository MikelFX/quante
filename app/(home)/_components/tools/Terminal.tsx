'use client'
import { useHomeT } from '@/content/home-i18n/client'
import { useClock } from './useClock'

// A sample job on a sandbox, told in the order it happens. Times and results are an example.
const LINES: ReadonlyArray<readonly [kind: 'ask' | 'note' | 'cmd' | 'out' | 'bad' | 'good', text: string]> = [
  ['ask', 'Test my app on a clean machine.'],
  ['note', 'New machine: Linux, Node.js 24, 2 vCPUs'],
  ['cmd', 'npm install && npm test'],
  ['bad', '1 test failed: the price has no currency'],
  ['note', 'Fixing format.ts'],
  ['cmd', 'npm test'],
  ['good', 'All tests pass'],
  ['note', 'Machine switched off, unused minutes returned'],
]
const STEP = 1150, LENGTH = LINES.length * STEP + 3600

export function Terminal() {
  const { t: tr } = useHomeT()
  const { ref, t } = useClock<HTMLDivElement>(LENGTH, LENGTH)
  const shown = Math.min(LINES.length, Math.floor(t / STEP) + 1)
  return (
    <div className="cm-term" ref={ref} role="img" aria-label={`${tr('An example:')} ${LINES.map((l) => tr(l[1])).join('. ')}`}>
      <header><i /><i /><i /><b>{tr('your agent')}</b></header>
      <ol aria-hidden="true">{LINES.map(([k, text], i) => <li key={i} className={`${k}${i < shown ? ' in' : ''}`}>{k === 'cmd' ? text : tr(text)}</li>)}</ol>
    </div>
  )
}
