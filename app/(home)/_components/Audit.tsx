import { AGENT_TILES } from '@/lib/qgent/swarm/tiles'
import { COST, REPORT } from '@/content/home'
import { links, t } from '@/content/home-i18n'
import { homeLang } from '@/lib/home-lang'
import { Pill } from '@/components/cream/bits'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from './Section'

const HEAD = ['Nothing to fix.', 'One thing to fix.', 'Two things to fix.', 'Three things to fix.', 'Four things to fix.', 'Five things to fix.', 'Six things to fix.']

/** Blue sheet: the 20 agents and an example report. The verdict is counted from the rows, so the
 *  two can never disagree. The free check of any website (`#audit`) starts in the hero since
 *  2026-12-23 (HeroCheck) and answers right under it. */
export function Audit() {
  const LINKS = links()
  const lang = homeLang()
  const issues = AGENT_TILES.filter((a) => REPORT[a.id])
  const passed = AGENT_TILES.length - issues.length
  const n = issues.length
  return (
    <Section id="audits" paper="blue" torn={27} className="cm-audit"
      back={<RibbonSheet id="d1" points={[[2060, 110, 22], [1900, 90, 18], [1700, 160, 9], [1400, 330, 20], [1080, 520, 23], [900, 700, 10], [820, 830, 9], [560, 880, 20], [240, 850, 23], [90, 960, 11], [-40, 1040, 18]]} />}>
      <div className="cm-text">
        <h2>{t('Twenty agents.')} <em>{t('One verdict.')}</em></h2>
        <p>{t('Each agent looks at one thing only: speed, trust, delivery, wording, the way to the checkout. You get a short list of what to fix, most important first.')}</p>
        <Pill href={LINKS.audit}>{t('Run an audit')}</Pill>
        <p className="cm-fine">{t(`${COST.audit} credits per store. If the audit fails, the credits come back.`)}</p>
      </div>
      <div className="cm-report">
        <header>
          <span>{t('Example report')}</span>
          <h3>{t(HEAD[n] ?? `${n} things to fix.`)}</h3>
          <p><b>{passed}</b> {t('passed')} <i /> <b>{n}</b> {t(n === 1 ? 'issue' : 'issues')}</p>
        </header>
        <ul className="todo">
          {issues.map((a) => <li key={a.id}><b>{a.name}</b><span>{t(REPORT[a.id])}</span><u>{t('Issue')}</u></li>)}
        </ul>
        <ul className="rest">
          {AGENT_TILES.filter((a) => !REPORT[a.id]).map((a) => <li key={a.id} title={a.role[lang]}>{a.name}<u>{t('Passed')}</u></li>)}
        </ul>
      </div>
    </Section>
  )
}
