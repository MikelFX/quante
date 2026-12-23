import { AGENT_TILES } from '@/lib/qgent/swarm/tiles'
import { COST, LINKS, REPORT, cr } from '@/content/home'
import { Pill } from '@/components/cream/bits'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from './Section'

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']

/** Blue sheet: the 20 agents and an example report. The verdict is counted from the rows, so the
 *  two can never disagree. The free check of any website (`#audit`) starts in the hero since
 *  2026-12-23 (HeroCheck) and answers right under it. */
export function Audit() {
  const issues = AGENT_TILES.filter((a) => REPORT[a.id])
  const passed = AGENT_TILES.length - issues.length
  const n = issues.length
  return (
    <Section id="audits" paper="blue" torn={27} className="cm-audit"
      back={<RibbonSheet id="d1" points={[[2060, 110, 22], [1900, 90, 18], [1700, 160, 9], [1400, 330, 20], [1080, 520, 23], [900, 700, 10], [820, 830, 9], [560, 880, 20], [240, 850, 23], [90, 960, 11], [-40, 1040, 18]]} />}>
      <div className="cm-text">
        <h2>Twenty agents. <em>One verdict.</em></h2>
        <p>Each agent looks at one thing only: speed, trust, delivery, wording, the way to the checkout. You get a short list of what to fix, most important first.</p>
        <Pill href={LINKS.audit}>Run an audit</Pill>
        <p className="cm-fine">{cr(COST.audit)} per store. If the audit fails, the credits come back.</p>
      </div>
      <div className="cm-report">
        <header>
          <span>Example report</span>
          <h3>{WORDS[n]} {n === 1 ? 'thing' : 'things'} to fix.</h3>
          <p><b>{passed}</b> passed <i /> <b>{n}</b> {n === 1 ? 'issue' : 'issues'}</p>
        </header>
        <ul className="todo">
          {issues.map((a) => <li key={a.id}><b>{a.name}</b><span>{REPORT[a.id]}</span><u>Issue</u></li>)}
        </ul>
        <ul className="rest">
          {AGENT_TILES.filter((a) => !REPORT[a.id]).map((a) => <li key={a.id} title={a.role.en}>{a.name}<u>Passed</u></li>)}
        </ul>
      </div>
    </Section>
  )
}
