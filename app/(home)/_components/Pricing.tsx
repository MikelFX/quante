import Image from 'next/image'
import { AGENCY as AGENCY_EN, COST, MONTHLY, NEXT as NEXT_EN, PLANS, SITE_ONCE_FROM } from '@/content/home'
import { links, t, tx } from '@/content/home-i18n'
import { Pill, Tick } from '@/components/cream/bits'
import { BuildPlans } from './BuildPlans'
import { CreditRows, creditsFine } from './Credits'
import { BagLead, Ribbon, RibbonInk } from '@/components/cream/Ribbon'
import { Packs } from './Packs'
import { Badge } from './Section'

const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/** The top of /pricing: the two paths, one next to the other (owner's mockup, 2026-12-22). */
export function Pricing() {
  const LINKS = links()
  const AGENCY = tx(AGENCY_EN)
  const NEXT = tx(NEXT_EN)
  return (
    <section className="cm-price" id="pricing">
      <svg className="cm-rib wide" viewBox="0 0 2000 700" aria-hidden="true">
        <RibbonInk id="ri" h={700} />
        <g transform="translate(-62 4)">
          <image href="/home/bag.svg" x="352" y="34" width="248" height="237" />
          <Ribbon id="r1" ink="ri" delay={0.2} dur={1.1} fade={{ a: [276, 392], b: [360, 300] }} points={[[573, 131, 8], [598, 164, 18], [594, 206, 22], [552, 240, 10], [470, 262, 9], [380, 292, 20], [312, 342, 24], [276, 400, 14]]} />
        </g>
        <Ribbon id="r2" ink="ri" delay={0.8} dur={1.3} fade={{ a: [1440, 190], b: [1530, 250] }} points={[[1450, 214, 2], [1512, 238, 6], [1556, 296, 11], [1562, 350, 13], [1530, 424, 10], [1480, 480, 7], [1420, 528, 1.5]]} />
      </svg>
      <svg className="cm-doodle wide" viewBox="0 0 2000 700" aria-hidden="true" {...LINE}>
        <path d="M483 78l7-26M500 82l20-18M510 96l22-8" />
        <path d="M154 216h17M162 206v20M109 412h17M117 402v20M1790 190h17M1798 180v20" />
        <g transform="translate(1648 384) rotate(8 30 34) scale(.7)"><path strokeWidth="3.4" d="M44 3 52 37 84 34 58 55 70 91 42 68 15 93 25 58 2 41 34 38Z" /></g>
      </svg>
      <div className="cm-in">
        <BagLead id="r3" />
        <div className="cm-head">
          <Badge>{t('Pricing, no surprises')}</Badge>
          <h1>{t('Simple pricing')}<i>.</i> <em>{t('Pick')} <span>{t('your path')}<svg viewBox="0 0 480 34" preserveAspectRatio="none" aria-hidden="true"><path d="M3 31C130 8 310 0 477 16 330 11 150 17 5 34z" /></svg></span><i>.</i></em></h1>
          <p>{t('We build it for you, or give you the tools to build it yourself.')} <small>{t('Pay once or month by month. In the end it’s all yours.')}</small></p>
        </div>
        <div className="cm-paths">
          <div className="cm-path done" id="done-for-you">
            <b className="tag">{t('Done for you')}</b>
            <h2>{t('We build it')} <em>{t('for you.')}</em></h2>
            <p>{t('Tell us what you need. Our AI builds it, we polish it, you launch it. Pay once, or month by month with nothing upfront.')}</p>
            <BuildPlans plans={tx(PLANS)} monthly={tx(MONTHLY)} contact={LINKS.contact} siteFrom={SITE_ONCE_FROM} />
            <p className="cm-fine">{t('Need something other than a website or a store?')} <a className="cm-link" href={LINKS.custom}>{t('Custom AI work')}</a></p>
            <ul className="cm-next">{NEXT.map((n) => <li key={n.h}><b>{n.h}</b>{n.t}</li>)}</ul>
          </div>
          <div className="cm-path self" id="tools">
            <Badge>{t('Self-serve')}</Badge>
            <h2>{t('Or use the')} <em>{t('tools.')}</em></h2>
            <p>{t('Build it yourself in minutes. Pay only for what you use, with credits.')}</p>
            <div className="cm-credit">
              <h3>{t('Credits, pay as you go')}</h3>
              <CreditRows />
              <Packs />
            </div>
            <div className="cm-free">
              <Image src="/home/coin.webp" alt="" width={640} height={704} sizes="130px" />
              <p><b>{t(`${COST.free} free credits`)} <em>{t('to get started')}</em></b></p>
              <Pill href={LINKS.start} small>{t('Start for free')}</Pill>
            </div>
            <div className="cm-agency" id="agency">
              <div>
                <b className="tag ink">{t('For agencies')}</b>
                <h3>{t('Agency')}</h3>
                <p>{t('For studios that build stores for clients.')}</p>
              </div>
              <div className="r">
                <p className="n"><b>{AGENCY.price}</b> USD<small>{t('/ month')}</small></p>
                <Pill href={LINKS.agency} kind="plain" small>{t('Go Agency')}</Pill>
              </div>
              <ul>{AGENCY.items.map((x) => <li key={x}><Tick />{x}</li>)}</ul>
            </div>
          </div>
        </div>
        <p className="cm-fine foot">{t('Own everything you build. Prices in CZK and USD as shown.')} {creditsFine()} {AGENCY.fine}</p>
      </div>
    </section>
  )
}
