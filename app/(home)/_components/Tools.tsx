import Image from 'next/image'
import { TOOLS } from '@/content/home'
import { t, tx } from '@/content/home-i18n'
import { Arrow } from '@/components/cream/bits'
import { BagLead, RibbonSheet } from '@/components/cream/Ribbon'
import { Badge, Section } from './Section'

const H = { studio: 429, ads: 429, audit: 434, edit: 460, sandbox: 409 } as const
const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export function Tools() {
  return (
    <Section id="tools" paper="cream" className="cm-tools" back={<>
        <RibbonSheet id="t1" hold="xMinYMin" points={[[291, 182, 10], [316, 220, 24], [324, 280, 24], [296, 340, 19], [220, 388, 9], [120, 436, 19], [50, 510, 24], [34, 580, 22], [70, 636, 12], [180, 690, 8], [420, 730, 9], [700, 780, 10], [1000, 880, 12], [1300, 1010, 14], [1530, 1090, 10], [1780, 1050, 12], [1950, 900, 21], [1990, 780, 22], [1930, 700, 9], [1880, 640, 9], [1930, 500, 19], [1968, 380, 21], [1930, 310, 12], [1840, 296, 9], [1700, 370, 5], [1590, 452, 1.5]]}>
        <image className="cm-hold" href="/home/bag.svg" x="0" y="54" width="328" height="313" />
      </RibbonSheet>
        <svg className="cm-doodle wide" viewBox="0 0 2000 1240" preserveAspectRatio="xMinYMin slice" aria-hidden="true" {...LINE}>
          <path d="M346 440c-2-90 46-150 98-150 34 0 34 36 10 38-22 0-24-36 6-50 26-12 56-6 88 16" strokeDasharray="13 10" />
          <path d="M526 292l24 2-6-24" />
          <g transform="translate(1590 86) rotate(6 40 48)"><path d="M44 3 52 37 84 34 58 55 70 91 42 68 15 93 25 58 2 41 34 38Z" /></g>
          <path d="M30 342h17M38 332v20M1520 244h17M1528 234v20" />
        </svg>
      </>}>
      <BagLead id="t2" />
      <div className="cm-head">
        <Badge>{t('Everything in one place')}</Badge>
        <h2 className="xl">{t('The')} <em>{t('tools')}<svg className="cm-under" viewBox="0 0 480 46" preserveAspectRatio="none" aria-hidden="true"><path d="M3 38C120 10 300 2 476 20 330 14 150 20 6 44z" /><path d="M385 32c22-6 40-7 62-9-20 5-38 9-60 12z" /></svg></em></h2>
        <p>{t('Five tools. One workspace. Build, promote, check and refine — without juggling apps.')}</p>
      </div>
      <ul className="cm-cards">
        {tx(TOOLS).map((o) => (
          <li key={o.id} className={o.id}>
            <a href={o.page}>
              <Image src={`/home/i-${o.id}.webp`} alt="" width={460} height={H[o.id]} sizes="(max-width: 680px) 42vw, 240px" />
              <h3>{o.name}</h3>
              <b>— {o.line}</b>
              <p>{o.text}</p>
              <span>{o.cta} <Arrow /></span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  )
}
