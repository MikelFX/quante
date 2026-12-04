import { InView } from '@ad/ui'
import { aiProductNames } from '@/content/assetra/ai'
import { productNameFontVars } from './product-name-fonts'

/**
 * The products we have built, as names only, each in its own typeface (owner, 2026-12-04), right
 * under the hero: a glass band through which the names slowly ride in from the side, lighting up
 * as they pass the middle. The first run of names is the real list (links, read by screen readers);
 * the copies that make the loop seamless are hidden from assistive tech and the tab order.
 * Styles `.ad .nw-*` in site.css.
 */
const RUNS = 4 // one run is wider than any screen only when repeated; the track moves by -50 %

export function ProductNames() {
  const { label, items } = aiProductNames
  const track = (lit: boolean) => (
    <ul className="nw-track">
      {Array.from({ length: RUNS }, (_, run) =>
        items.map((p) => {
          const real = !lit && run === 0
          const external = /^https?:\/\//.test(p.href)
          return (
            <li key={`${run}-${p.name}`} className={real ? undefined : 'nw-dup'} aria-hidden={real ? undefined : true}>
              <a
                href={p.href}
                className={'nw-a nw-' + p.font}
                aria-label={real ? `${p.name} – ${p.kind}` : undefined}
                tabIndex={real ? undefined : -1}
                {...(external ? { target: '_blank', rel: 'noopener' } : {})}
              >
                {p.name}
              </a>
            </li>
          )
        }),
      )}
    </ul>
  )
  return (
    <InView className={'nw ' + productNameFontVars} aria-label={label}>
      <div className="w nw-top rv">
        <span className="lbl">{label}</span>
        <span className="nw-c" aria-hidden="true">{String(items.length).padStart(2, '0')}</span>
      </div>
      <div className="nw-band rv">
        <div className="nw-lane">{track(false)}</div>
        <div className="nw-lane nw-lit" aria-hidden="true">{track(true)}</div>
      </div>
    </InView>
  )
}
