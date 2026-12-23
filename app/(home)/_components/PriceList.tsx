import Image from 'next/image'
import { PRO_NOTE } from '@/content/home'
import { PRICE_LIST } from '@/content/tools'
import { Arrow } from '@/components/cream/bits'
import { Section } from './Section'

const IMG: Record<string, string> = { Studio: 'i-studio', Ads: 'i-ads', Audit: 'i-audit', Edit: 'i-edit', Sandbox: 'i-sandbox' }

/** Every credit price like a café menu, tool by tool (content/tools.ts reads them from the code). */
export function PriceList() {
  return (
    <Section id="prices" paper="cream" torn={72} className="cm-menucard">
      <div className="cm-head">
        <h2>Every price <em>there is.</em></h2>
        <p>If an action fails, its credits come back by themselves.</p>
      </div>
      <div className="cm-menus">
        {PRICE_LIST.map((g) => (
          <section key={g.tool} data-tool={g.tool}>
            <h3>
              {IMG[g.tool]
                ? <Image src={`/home/${IMG[g.tool]}.webp`} alt="" width={460} height={430} sizes="66px" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src="/home/bag-green.svg" alt="" width={62} height={59} loading="lazy" />}
              {g.path ? <a href={g.path}>{g.tool}<Arrow /></a> : g.tool}
            </h3>
            <ul>{g.rows.map(([what, price, note]) => <li key={what}><p><span>{what}</span><i /><b>{price}</b></p>{note && <small>{note}</small>}</li>)}</ul>
            {g.tool === 'Subscriptions' && PRO_NOTE && <p className="cm-fine">{PRO_NOTE}</p>}
          </section>
        ))}
      </div>
    </Section>
  )
}
