import Image from 'next/image'
import { COST } from '@/content/home'
import { crWord, links, t } from '@/content/home-i18n'
import { Pill } from '@/components/cream/bits'
import { BagLead, RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from './Section'

const ROWS = [
  { name: 'Store', what: 'a whole store from your brief', n: COST.store, img: 'i-studio', h: 429 },
  { name: 'Ad', what: 'one ready photo ad', n: COST.adPhoto, img: 'i-ads', h: 429 },
  { name: 'Audit', what: '20 agents go through your store', n: COST.audit, img: 'i-audit', h: 434 },
] as const

/** The credit prices, read from the code that charges them. */
export function CreditRows() {
  return (
    <ul className="cm-rows">
      {ROWS.map((r) => (
        <li key={r.name}>
          <Image src={`/home/${r.img}.webp`} alt="" width={460} height={r.h} sizes="84px" />
          <span><b>{t(r.name)}</b>{t(r.what)}</span>
          <strong><b>{r.n}</b> {crWord(r.n)}</strong>
        </li>
      ))}
    </ul>
  )
}

const creditsFineEn = `A set of ads adds ${COST.adPrep} credits for preparation, a chat edit of a store costs ${COST.edit}. If an action fails, its credits come back.`
export const creditsFine = () => t(creditsFineEn)

export function Credits() {
  const LINKS = links()
  return (
    <Section id="credits" paper="cream" torn={33} className="cm-credits"
      back={<RibbonSheet id="c1" points={[[-40, 1090, 20], [240, 1130, 23], [560, 1060, 10], [860, 1010, 9], [1200, 1080, 20], [1560, 1130, 23], [1840, 1030, 11], [1950, 820, 9], [1910, 600, 19], [1840, 380, 22], [1890, 200, 10], [2060, 130, 18]]} />}>
      <div className="cm-text">
        <h2>{t('Simple')} <em>{t('credits.')}</em></h2>
        <p>{t('One balance for every tool. You buy credits when you need them, and they stay yours while your account exists.')}</p>
        <div className="cm-free">
          <Image src="/home/coin.webp" alt="" width={640} height={704} sizes="220px" />
          <p><b>{t(`Start with ${COST.free} free credits.`)}</b> {t('Enough for a first store and two edits.')}</p>
        </div>
        <Pill href={LINKS.start}>{t('Start for free')}</Pill>
      </div>
      <div className="cm-card">
        <CreditRows />
        <p className="cm-fine">{creditsFine()} <a className="cm-link" href="/pricing">{t('See all pricing')}</a></p>
      </div>
      <BagLead id="c2" color="lilac" />
    </Section>
  )
}
