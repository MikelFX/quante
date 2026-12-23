import { links, t, tx } from '@/content/home-i18n'
import { homePageLang } from '@/lib/home-lang'
import { AGENCY_FEATURES, N, thousands, PAGE_META } from '@/content/tools'
import { Pill, Star } from '@/components/cream/bits'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from '../../../_components/Section'
import { BatchStreet } from '../../../_components/tools/BatchStreet'
import { MonthCalc } from '../../../_components/tools/MonthCalc'
import { ToolPage } from '../../../_components/tools/Shared'
import { homeMetadata } from '../../../metadata'

export const generateMetadata = homeMetadata({ path: '/agencies', ...PAGE_META['/agencies'] })

export default async function AgenciesPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await homePageLang(params)
  const LINKS = links()
  const saved = N.agency * 12 - N.agencyYear
  return (
    <ToolPage lang={lang} path="/agencies" faq="lilac" bag="pink">
      <Section id="top" paper="orange" torn={71} className="cm-top cm-ag">
        <div className="cm-head side">
          <h1>{t('One list in.')}{' '}<em>{t('Twenty stores out.')}</em></h1>
          <div>
            <p>{t(`Paste the briefs of your clients, close the laptop and go to lunch. Agency builds ${N.atOnce} stores at a time until the street is full.`)}</p>
            <div className="cm-act"><Pill href="#plan" kind="plain">{t('See the plan')}</Pill><a className="cm-link" href="#pays">{t('Does it pay off for me?')}</a></div>
          </div>
        </div>
        <BatchStreet />
        <p className="cm-fine">{t('A sample run, sped up. A real store takes minutes, not seconds.')}</p>
      </Section>

      <Section id="plan" paper="cream" torn={28} className="cm-ag2"
        back={<RibbonSheet id="g1" points={[[-40, 170, 20], [180, 100, 23], [440, 150, 11], [640, 420, 9], [760, 780, 20], [900, 1090, 23], [1260, 1150, 11], [1660, 1080, 9], [2060, 1140, 20]]} />}>
        <div className="cm-pass">
          <Star />
          <h2>{t('Agency')}{' '}<em>{t('pass')}</em></h2>
          <p className="big"><b>{N.agency}</b> {t('USD a month')}</p>
          <p className="or">{t(`or ${thousands(N.agencyYear)} USD a year, ${thousands(saved)} less`)}</p>
          <Pill href={LINKS.agency}>{t('Get the pass')}</Pill>
          <p className="cm-fine">{t('For any number of clients. Cancel any time, it runs to the end of the period you paid for.')}</p>
        </div>
        <ul className="cm-incl">
          {tx(AGENCY_FEATURES).map((f) => <li key={f.h}><h3>{f.h}</h3><p>{f.t}</p></li>)}
        </ul>
      </Section>

      <Section id="pays" paper="yellow" torn={39} className="cm-ag3">
        <div className="cm-head side">
          <h2>{t('Do the math')}{' '}<em>{t('before you pay.')}</em></h2>
          <p>{t('Put in an ordinary month. If credits are cheaper for you, it says so.')}</p>
        </div>
        <MonthCalc />
      </Section>
    </ToolPage>
  )
}
