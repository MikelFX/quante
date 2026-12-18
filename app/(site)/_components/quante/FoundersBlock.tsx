import type { Locale } from '@/content/assetra/modules'
import { appHref } from '@/lib/domains'
import { FOUNDER_COPY } from '@/lib/founders/copy'
import type { FounderOverview } from '@/lib/founders/store'

// „Prvních 20 obchodů“ (owner 2026-12-18, CLAUDE.md §13zx): the honest „no reviews yet“ turned into the
// founders' program. One glass pane under the stores: what it is, the seats left as 20 squares (taken =
// filled), the one action. The numbers come from the database (loadFounderOverview), never typed;
// without the migration the pane is not rendered at all.
export function FoundersBlock({ locale = 'cs', data }: { locale?: Locale; data: FounderOverview }) {
  if (!data.setUp) return null
  const c = FOUNDER_COPY[locale]
  const href = `${appHref('/founders')}${locale === 'cs' ? '' : `?lang=${locale}`}`
  return (
    <aside className="q-fd glass" id="zakladatele" aria-labelledby="q-fd-h">
      <div className="q-fd-t">
        <span className="q-fd-lbl">{c.lbl}</span>
        <h3 id="q-fd-h">{c.title(data.seats)}</h3>
        <p>{c.text(data.perkCredits)}</p>
        <p className="q-fd-terms">{c.terms}</p>
      </div>
      <div className="q-fd-side">
        <p className="q-fd-left" aria-live="polite">
          {data.full ? c.full(data.seats) : (
            <>
              <b aria-hidden="true">{data.left}</b>
              <span>{c.left(data.left, data.seats)}</span>
            </>
          )}
        </p>
        <ol className="q-fd-seats" role="img" aria-label={c.seatsAria(data.taken, data.seats)}>
          {Array.from({ length: data.seats }, (_, i) => <li key={i} data-taken={i < data.taken ? '' : undefined} />)}
        </ol>
        {!data.full && <a className="btn gl q-fd-go" href={href}>{c.cta}<span aria-hidden="true">→</span></a>}
      </div>
    </aside>
  )
}
