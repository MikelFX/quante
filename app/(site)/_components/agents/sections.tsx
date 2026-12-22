import { Button, Card, CheckList, InView, Pill, SectionLabel, SectionTitle } from '@ad/ui'
import { agentsPage as C_RAW } from '@/content/assetra/agents'
import { agentCard } from '@/lib/agents/a2a'
import { AGENT_LINKS } from '@/lib/agents/catalog'
import { contentSignals } from '@/lib/agents/signals'
import { APP_ORIGIN, SITE_ORIGIN } from '@/lib/domains'
import { AgentsNumbers } from './AgentsNumbers'
import { L, t } from '@/content/assetra/i18n'

// assetradigital.agency/agents: the agent layer explained for people (content/assetra/agents.ts).
// Skills come from the A2A card, doors from AGENT_LINKS, the AI policy from robots.txt's
// Content-Signal, numbers from /api/agent/v1/stats — nothing is typed twice.

const short = (u: string) => u.replace(/^https?:\/\//, '')

/** The standard doors, in the order an AI tool usually tries them. */
export const AGENT_DOORS = [
  { name: 'llms.txt', what: 'Mapa webu pro jazykové modely', url: `${SITE_ORIGIN}/llms.txt` },
  { name: 'Vizitka agenta (A2A)', what: 'Kdo jsme a co agent umí, se schopnostmi', url: AGENT_LINKS.a2aCard },
  { name: 'MCP server', what: 'Nástroje pro Claude, ChatGPT a další, bez klíče', url: AGENT_LINKS.mcp },
  { name: 'Katalog JSON', what: 'Celá nabídka a ceny v jednom objektu', url: AGENT_LINKS.catalog },
  { name: 'OpenAPI', what: 'Popis API pro vývojáře a nástroje', url: AGENT_LINKS.openapi },
  { name: 'AI katalog', what: 'Seznam všech vchodů pro agenty (ARD)', url: AGENT_LINKS.aiCatalog },
  { name: 'Robots.txt', what: 'Pravidla pro roboty a AI', url: `${SITE_ORIGIN}/robots.txt` },
  { name: 'Stránka jako text', what: 'Tahle stránka v Markdownu', url: `${SITE_ORIGIN}/agents.md` },
] as const

export function AgentsHero() {
  const c = L(C_RAW)
  return (
    <InView className="sec mod-top" initial>
      <div className="w">
        <div className="sh2">
          <div>
            <Pill badge="A2A · MCP">{c.hero.tag}</Pill>
            <SectionTitle as="h1">{c.hero.title}</SectionTitle>
            <p className="lead rv">{c.hero.lead}</p>
            <div className="ctas rv">
              <Button href="#vchody" variant="pri" arrow>{c.doors.title}</Button>
              <Button href="/custom#kontakt">{c.end.cta}</Button>
            </div>
            <CheckList className="rv" items={[...c.hero.checks]} />
          </div>
          <CardPreview />
        </div>
      </div>
    </InView>
  )
}

/** What an agent actually reads at our door: the live A2A card, shortened (from agentCard()). */
function CardPreview() {
  const card = agentCard()
  const lines = [
    `GET ${short(AGENT_LINKS.a2aCard)}`,
    '',
    '{',
    `  "name": "${card.name}",`,
    `  "url": "${short(card.url)}",`,
    '  "skills": [',
    ...card.skills.map((s, i) => `    "${s.id}"${i < card.skills.length - 1 ? ',' : ''}`),
    '  ]',
    '}',
  ]
  return (
    <div style={{ minWidth: 0, alignSelf: 'center' }}>
    <Card className="rv" as="div">
      <pre aria-label={t('Ukázka vizitky agenta')} style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono, ui-monospace, monospace)', fontSize: 13, lineHeight: 1.6, color: 'var(--fg2)' }}>
        {lines.join('\n')}
      </pre>
    </Card>
    </div>
  )
}

export function AgentsSkills() {
  const c = L(C_RAW)
  const skills = agentCard().skills
  return (
    <InView className="sec" id="co-umi">
      <div className="w">
        <SectionLabel num="01">{c.skills.label}</SectionLabel>
        <SectionTitle>{c.skills.title}</SectionTitle>
        <div className="bento">
          {skills.map((s, i) => {
            const it = c.skills.items[s.id]
            return (
              <Card key={s.id} className="w4" reveal delaySec={0.06 * ((i % 3) + 1)}>
                <div className="ch"><h3>{it.title}</h3><span>{String(i + 1).padStart(2, '0')}</span></div>
                <p className="mod-text">{it.text}</p>
              </Card>
            )
          })}
        </div>
        <p className="fine mod-note rv">{c.skills.note}</p>
      </div>
    </InView>
  )
}

export function AgentsDoors() {
  const c = L(C_RAW)
  return (
    <InView className="sec" id="vchody">
      <div className="w">
        <SectionLabel num="02">{c.doors.label}</SectionLabel>
        <SectionTitle>{c.doors.title}</SectionTitle>
        <p className="lead rv">{c.doors.lead}</p>
        <div className="bento">
          {L(AGENT_DOORS).map((d, i) => (
            <Card key={d.url} className="w4" reveal delaySec={0.05 * ((i % 3) + 1)}>
              <div className="ch"><h3>{d.name}</h3></div>
              <p className="mod-text">{d.what}</p>
              <p className="mod-text"><a href={d.url}><code>{short(d.url)}</code></a></p>
            </Card>
          ))}
        </div>
      </div>
    </InView>
  )
}

export function AgentsPolicy() {
  const c = L(C_RAW)
  const sig = contentSignals()
  return (
    <InView className="sec" id="pravidla">
      <div className="w">
        <SectionLabel num="03">{c.policy.label}</SectionLabel>
        <SectionTitle>{c.policy.title}</SectionTitle>
        <p className="lead rv">{c.policy.lead}</p>
        <div className="bento">
          {c.policy.items.map((p, i) => {
            const v = sig[p.signal]
            return (
              <Card key={p.signal} className="w4" reveal delaySec={0.06 * (i + 1)}>
                <div className="ch"><h3>{p.k}</h3><span>{t(v === true ? 'Ano' : v === false ? 'Ne' : 'Neuvedeno')}</span></div>
                <p className="mod-text">{p.t}</p>
              </Card>
            )
          })}
        </div>
        <p className="fine mod-note rv">{c.policy.privateNote}</p>
      </div>
    </InView>
  )
}

export function AgentsNumbersSection() {
  const c = L(C_RAW)
  return (
    <InView className="sec" id="cisla">
      <div className="w">
        <SectionLabel num="04">{c.numbers.label}</SectionLabel>
        <SectionTitle>{c.numbers.title}</SectionTitle>
        <AgentsNumbers statsUrl={`${APP_ORIGIN}/api/agent/v1/stats`} />
        <p className="fine mod-note rv">{c.numbers.note}</p>
      </div>
    </InView>
  )
}

export function AgentsEnd() {
  const c = L(C_RAW)
  return (
    <InView className="sec">
      <div className="w">
        <Card span={12} reveal>
          <SectionTitle>{c.end.title}</SectionTitle>
          <p className="mod-text">{c.end.lead}</p>
          <div className="ctas"><Button href="/custom#kontakt" variant="pri" arrow>{c.end.cta}</Button></div>
        </Card>
      </div>
    </InView>
  )
}
