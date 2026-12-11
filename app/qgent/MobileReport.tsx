'use client'
// Qgent's mobile report (§13zp): the same Lighthouse mobile measurement as the sample stores on the
// overview, here for the store the merchant typed in — measured by Google's PageSpeed Insights API
// while the agents read the page. Real-visitor numbers (Chrome UX Report) only when Google has them.
import { clsText, rating, seconds, type MobileReport as Report, type Rating } from '@/lib/mobile-speed'

const WORD: Record<Rating, string> = { good: 'Good', needs: 'Needs work', poor: 'Poor' }
const REASON: Record<string, string> = {
  quota: 'Google’s speed test is busy right now — run the review again later for the phone report.',
  unreachable: 'Google could not load the page on a phone, so there is no speed report.',
  failed: 'The phone speed test did not finish this time.',
}

export function MobileReport({ report, reason, waiting }: { report: Report | null; reason: string | null; waiting: boolean }) {
  if (waiting) return <div className="qg-mob" aria-live="polite"><p className="qg-mob-h">Phone speed</p><p className="qg-mob-w">Measuring on a simulated phone…</p></div>
  if (!report) return reason ? <p className="qg-note">{REASON[reason] ?? REASON.failed}</p> : null
  const { lab, field } = report
  const cells: Array<[string, string, Rating]> = [
    ['Score', `${lab.score}/100`, rating('score', lab.score)],
    ['LCP', seconds(lab.lcp, 'en'), rating('lcp', lab.lcp)],
    ['CLS', clsText(lab.cls, 'en'), rating('cls', lab.cls)],
    ['TBT', `${lab.tbt} ms`, rating('tbt', lab.tbt)],
  ]
  return (
    <div className="qg-mob" data-testid="mobile-report">
      <p className="qg-mob-h">Phone speed <span>Lighthouse {report.lighthouse} · mobile</span></p>
      <dl className="qg-mob-grid">
        {cells.map(([k, v, r]) => (
          <div key={k} data-r={r}><dt>{k}</dt><dd>{v}</dd><span>{WORD[r]}</span></div>
        ))}
      </dl>
      {field && (field.lcp !== null || field.inp !== null) && (
        <p className="qg-mob-f">
          Real visitors{field.scope === 'origin' ? ' (whole site)' : ''}, last 28 days:
          {field.lcp !== null && <> LCP {seconds(field.lcp, 'en')}</>}
          {field.inp !== null && <> · INP {Math.round(field.inp)} ms</>}
          {field.cls !== null && <> · CLS {clsText(field.cls, 'en')}</>}
        </p>
      )}
      <p className="qg-mob-f">
        Simulated mid-range phone on slow 4G, one run — numbers vary a little run to run.{' '}
        <a href={`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(report.url)}&form_factor=mobile`} target="_blank" rel="noopener noreferrer">Full report ↗</a>
      </p>
    </div>
  )
}
