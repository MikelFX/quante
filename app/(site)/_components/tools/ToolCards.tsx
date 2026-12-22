import { Button, InView, SectionLabel, SectionTitle, Sub, delay } from '@ad/ui'
import { assetraTools } from '@/content/assetra/tools'
import { L } from '@/content/assetra/i18n'
import { siteHref } from '@/lib/domains'

/** Our five tools as cards, each to its own page. */
export function ToolCards() {
  const c = L(assetraTools)
  return (
    <ul className="tl-row">
      {c.items.map((x, i) => (
        <li key={x.id} className="rv" style={delay(0.05 * i)}>
          <a className={`tl-card glass c-${x.id}`} href={siteHref(x.href)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/home/i-${x.id}.webp`} width={230} height={215} alt="" loading="lazy" />
            <h3>{x.name}</h3>
            <p className="tl-kind">{x.kind}</p>
            <p>{x.text}</p>
            <span className="tl-go">{c.more} <i aria-hidden="true">→</i></span>
          </a>
        </li>
      ))}
    </ul>
  )
}

/** The section on the pages in four languages (/web-eshop, /custom): do it yourself instead. */
export function ToolsSection({ id = 'nastroje' }: { id?: string }) {
  const c = L(assetraTools)
  return (
    <InView className="sec" id={id}>
      <div className="w">
        <SectionLabel>{c.label}</SectionLabel>
        <SectionTitle>{c.title}</SectionTitle>
        <Sub>{c.sub}</Sub>
        <ToolCards />
        <p className="tl-more rv">{c.prices.text} <Button href={siteHref(c.prices.href)} variant="plain">{c.prices.label}</Button></p>
      </div>
    </InView>
  )
}
