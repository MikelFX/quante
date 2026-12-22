'use client'
// The phone report (§13zp): the same Lighthouse mobile measurement as our sample stores have, for the
// store the merchant typed in, measured by Google's PageSpeed Insights API while the agents read the
// page. Numbers from real visitors (Chrome UX Report) only when Google has them.
import { clsText, rating, seconds, type MobileReport as Report, type Rating } from '@/lib/mobile-speed'

const WORD: Record<Rating, string> = { good: 'Good', needs: 'Could be better', poor: 'Slow' }
const REASON: Record<string, string> = {
  quota: 'Google’s speed test is busy right now. Run it again later and you get the phone report too.',
  unreachable: 'Google could not open the page on a phone, so there is no speed report.',
  failed: 'The speed test did not finish this time.',
}

export function MobileReport({ report, reason, waiting }: { report: Report | null; reason: string | null; waiting: boolean }) {
  if (waiting) return <div className="qg-mob" aria-live="polite"><p className="qg-mob-h">On a phone</p><p className="qg-mob-f">Google is opening the store on a slow phone. It takes about half a minute.</p></div>
  if (!report) return reason ? <p className="qg-note">{REASON[reason] ?? REASON.failed}</p> : null
  const { lab, field } = report
  const cells: Array<[string, string, Rating, string]> = [
    ['Score', `${lab.score}/100`, rating('score', lab.score), 'Lighthouse performance score'],
    ['Main content in', seconds(lab.lcp, 'en'), rating('lcp', lab.lcp), 'Largest Contentful Paint (LCP)'],
    ['Jumping around', clsText(lab.cls, 'en'), rating('cls', lab.cls), 'Cumulative Layout Shift (CLS)'],
    ['Does not react for', `${lab.tbt} ms`, rating('tbt', lab.tbt), 'Total Blocking Time (TBT)'],
  ]
  // a layout shift is not slow, it is jumpy
  const word = (k: string, r: Rating) => (r === 'poor' && k === 'Jumping around' ? 'Too much' : WORD[r])
  return (
    <div className="qg-mob" data-testid="mobile-report">
      <p className="qg-mob-h">On a phone</p>
      <dl className="qg-mob-grid">
        {cells.map(([k, v, r, title]) => (
          <div key={k} data-r={r} title={title}><dt>{k}</dt><dd>{v}</dd><span>{word(k, r)}</span></div>
        ))}
      </dl>
      {field && (field.lcp !== null || field.inp !== null) && (
        <p className="qg-mob-f">
          Real visitors{field.scope === 'origin' ? ' of the whole site' : ''} in the last 28 days:{' '}
          {[
            field.lcp !== null && `main content in ${seconds(field.lcp, 'en')}`,
            field.inp !== null && `a tap answered in ${Math.round(field.inp)} ms`,
            field.cls !== null && `jumping around ${clsText(field.cls, 'en')}`,
          ].filter(Boolean).join(', ')}.
        </p>
      )}
      <p className="qg-mob-f">
        One run of Google Lighthouse {report.lighthouse} on a mid-range phone with a slow connection. The numbers differ a little every time.{' '}
        <a href={`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(report.url)}&form_factor=mobile`} target="_blank" rel="noopener noreferrer">See the full report</a>
      </p>
    </div>
  )
}
