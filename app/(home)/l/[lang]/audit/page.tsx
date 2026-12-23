import { cr, links, t, tx } from '@/content/home-i18n'
import { homePageLang } from '@/lib/home-lang'
import type { SiteLang } from '@/lib/site-lang'
import { FINDINGS, N, PAGE_META } from '@/content/tools'
import { appHref } from '@/lib/domains'
import { AGENT_TILES } from '@/lib/qgent/swarm/tiles'
import { Arrow } from '@/components/cream/bits'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from '../../../_components/Section'
import { SiteCheck } from '../../../_components/SiteCheck'
import { Badges } from '../../../_components/tools/Badges'
import { ToolName, ToolPage } from '../../../_components/tools/Shared'
import { WalkIn } from '../../../_components/tools/WalkIn'
import { YesNo } from '../../../_components/tools/YesNo'
import { homeMetadata } from '../../../metadata'

export const generateMetadata = homeMetadata({ path: '/audit', ...PAGE_META['/audit'] })

const badges = (lang: SiteLang) => AGENT_TILES.map((a) => ({ id: a.id, name: a.name, role: a.role[lang], finding: a.finding[lang], source: a.source }))

export default async function AuditPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await homePageLang(params)
  const LINKS = links()
  return (
    <ToolPage lang={lang} path="/audit" here="/audit" faq="yellow" bag="blue">
      <Section id="top" paper="green" torn={52} className="cm-top cm-au" back={<WalkIn />}>
        <div className="cm-text">
          <ToolName id="audit" name="Audit" />
          <h1>{t('Twenty agents walk')}{' '}<em>{t('into a store.')}</em></h1>
          <p>{t('They look around, notice what stops people from buying and tell you how to fix it.')}</p>
          <form className="cm-line" action={appHref('/qgent')} method="get">
            <label className="cm-vh" htmlFor="cm-shop">{t('Address of your store')}</label>
            <input id="cm-shop" name="url" type="text" inputMode="url" autoComplete="url" autoCapitalize="off" spellCheck={false} placeholder={t('yourshop.com')} required maxLength={2048} />
            <input type="hidden" name="lang" value={lang} />
            <button className="cm-pill" type="submit"><span>{t('Send them in')}</span><Arrow /></button>
          </form>
          <p className="cm-fine">{cr(N.audit)} {t('per store. If the audit fails, the credits come back.')}</p>
        </div>
      </Section>

      <Section id="agents" paper="cream" torn={6} className="cm-au2">
        <div className="cm-head side">
          <h2>{t('Each one minds')}{' '}<em>{t('one thing.')}</em></h2>
          <p>{t('Press a badge to see what that agent could tell you. Most of them follow plain rules, the rest is an AI reading your page.')}</p>
        </div>
        <Badges list={badges(lang)} />
      </Section>

      <Section id="findings" paper="pink" torn={26} className="cm-au3">
        <div className="cm-head">
          <h2>{t('You say')}{' '}<em>{t('yes or no.')}</em></h2>
          <p>{t('Nothing changes until you accept it. Try it on a sample store.')}</p>
        </div>
        <YesNo list={tx(FINDINGS)} price={cr(N.store)} href={LINKS.audit} />
      </Section>

      <Section id="free" paper="blue" torn={35} className="cm-au4"
        back={<RibbonSheet id="u1" points={[[2050, 90, 20], [1820, 60, 23], [1560, 170, 11], [1360, 380, 9], [1130, 470, 20], [860, 420, 23], [560, 560, 11], [240, 900, 9], [-40, 1000, 20]]} />}>
        <div className="cm-head side">
          <h2>{t('The quick look is')}{' '}<em>{t('free.')}</em></h2>
          <p>{t('How fast a site loads on a phone and what Google finds on it. With an account you also see how fast it was for')}{' '}<a className="cm-link" href={LINKS.phoneSpeed}>{t('real visitors')}</a>.</p>
        </div>
        <SiteCheck />
      </Section>

      <Section id="code" paper="black" torn={48} className="cm-au5">
        <div className="cm-text">
          <h2>{t('Made in Studio?')}{' '}<em>{t('They hold the pen.')}</em></h2>
          <p>{t('In a store made here the agents also propose the exact change in the code. You see the old line and the new one, you apply it, and one press takes it back.')}</p>
          <p className="cm-own"><b>{cr(N.codeAudit)}</b> {t('to look through the code.')}<br /><b>{cr(N.codeChange)}</b> {t('for each change you apply. Taking it back is free.')}</p>
        </div>
        <figure className="cm-diff">
          <figcaption>{t('Product page')}{' '}<span>{t('example')}</span></figcaption>
          <p className="was"><span>{t('before')}</span>{t('Add')}</p>
          <p className="now"><span>{t('after')}</span>{t('Add to cart · €28')}</p>
          <p className="why">{t('Checkout agent: people should know what the button does and what it costs.')}</p>
        </figure>
      </Section>
    </ToolPage>
  )
}
