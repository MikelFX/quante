import Image from 'next/image'
import { PRO_NOTE } from '@/content/home'
import { cr, t } from '@/content/home-i18n'
import { homeLang } from '@/lib/home-lang'
import { PRICE_LIST } from '@/content/tools'
import { Arrow } from '@/components/cream/bits'
import { Section } from './Section'

const IMG: Record<string, string> = { Studio: 'i-studio', Ads: 'i-ads', Audit: 'i-audit', Edit: 'i-edit', Sandbox: 'i-sandbox' }

/** A price cell: „10 credits“ gets the plural of the page's language, every other text its row. */
const price = (s: string) => {
  const m = /^(\d+) credits?$/.exec(s)
  return m ? cr(Number(m[1])) : local(t(s))
}
/** 1.4 → 1,4 outside English (Czech, German and Russian write a decimal comma). */
const local = (s: string) => (homeLang() === 'en' ? s : s.replace(/(\d)\.(\d)/g, '$1,$2'))

/** Every credit price like a café menu, tool by tool (content/tools.ts reads them from the code). */
export function PriceList() {
  return (
    <Section id="prices" paper="cream" torn={72} className="cm-menucard">
      <div className="cm-head">
        <h2>{t('Every price')} <em>{t('there is.')}</em></h2>
        <p>{t('If an action fails, its credits come back by themselves.')}</p>
      </div>
      <div className="cm-menus">
        {PRICE_LIST.map((g) => (
          <section key={g.tool} data-tool={g.tool}>
            <h3>
              {IMG[g.tool]
                ? <Image src={`/home/${IMG[g.tool]}.webp`} alt="" width={460} height={430} sizes="66px" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src="/home/bag-green.svg" alt="" width={62} height={59} loading="lazy" />}
              {g.path ? <a href={g.path}>{t(g.tool)}<Arrow /></a> : t(g.tool)}
            </h3>
            <ul>{g.rows.map(([what, cost, note]) => <li key={what}><p><span>{t(what)}</span><i /><b>{price(cost)}</b></p>{note && <small>{local(t(note))}</small>}</li>)}</ul>
            {g.tool === 'Subscriptions' && PRO_NOTE && <p className="cm-fine">{t(PRO_NOTE)}</p>}
          </section>
        ))}
      </div>
    </Section>
  )
}
