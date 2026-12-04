import { InView, delay } from '@ad/ui'
import { aiProductNames } from '@/content/assetra/ai'
import { productNameFontVars } from './product-name-fonts'

/**
 * The products we have built, as names only, each in its own typeface (owner, 2026-12-04), right
 * under the hero. A light walks across the names one after another (an opacity loop on a lit copy
 * of each name, nothing repaints); hover or focus lights one up. Reduced motion / animations off:
 * the names stand still, fully readable. Styles `.ad .nw-*` in site.css.
 */
export function ProductNames() {
  const { label, items } = aiProductNames
  return (
    <InView className={'nw ' + productNameFontVars} aria-label={label}>
      <div className="w">
        <div className="nw-top rv">
          <span className="lbl">{label}</span>
          <span className="nw-c" aria-hidden="true">{String(items.length).padStart(2, '0')}</span>
        </div>
        <ul className="nw-row">
          {items.map((p, i) => {
            const external = /^https?:\/\//.test(p.href)
            return (
              <li key={p.name} className="rv" style={{ ...delay(0.1 + 0.07 * i), ['--i' as string]: i }}>
                <a
                  href={p.href}
                  className={'nw-a nw-' + p.font}
                  aria-label={`${p.name} – ${p.kind}`}
                  {...(external ? { target: '_blank', rel: 'noopener' } : {})}
                >
                  <span className="nw-i" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <span className="nw-name" aria-hidden="true">
                    <span className="nw-t">{p.name}</span>
                    <span className="nw-l">{p.name}</span>
                  </span>
                  <span className="nw-k" aria-hidden="true">{p.kind}<b>↗</b></span>
                  <span className="nw-bar" aria-hidden="true" />
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </InView>
  )
}
