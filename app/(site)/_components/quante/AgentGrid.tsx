import { SectionLabel, SectionTitle, Sub } from '@ad/ui'
import type { Locale } from '@/content/assetra/modules'
import { AGENT_TILES, agentHue } from '@/lib/qgent/swarm/tiles'

// /quante/qgent: the 20 agents as a grid — name, what each one watches and one finding of the kind
// it returns (lib/qgent/swarm/tiles.ts). The same tiles are the page's share image (/og/qgent).
const COPY = {
  cs: {
    lbl: 'agentů',
    title: 'Dvacet agentů, každý hlídá jedno',
    sub: 'Projdou obchod najednou, každý svou vrstvu. Na dlaždici je, co agent hlídá, a nález, se kterým se vrací.',
    rule: 'kontrola',
    ai: 'AI',
    fine: 'Nálezy se štítkem kontrola jsou přesné texty pravidel, která Qgent pouští zdarma. Šest agentů se štítkem AI čte stránku přes model; jejich věta je příklad typického nálezu.',
  },
  en: {
    lbl: 'agents',
    title: 'Twenty agents, each with one job',
    sub: 'They go through a store at the same time, each on its own layer. Each tile shows what the agent watches and a finding it comes back with.',
    rule: 'check',
    ai: 'AI',
    fine: 'Findings labelled check are the exact words of the rules Qgent runs for free. The six agents labelled AI read the page through the model; their line is an example of a typical finding.',
  },
} as const

export function AgentGrid({ locale = 'cs' }: { locale?: Locale }) {
  const c = COPY[locale]
  return (
    <>
      <SectionLabel num="20">{c.lbl}</SectionLabel>
      <SectionTitle liquid={false}>{c.title}</SectionTitle>
      <Sub>{c.sub}</Sub>
      <ol className="qa20">
        {AGENT_TILES.map((t, i) => (
          <li key={t.id} className="qa20-t glass" style={{ ['--qa-h' as string]: `${agentHue(i)}deg` }}>
            <div className="qa20-top">
              <span className="qa20-dot" aria-hidden="true" />
              <b>{t.name}</b>
              <span className="qa20-n">{String(i + 1).padStart(2, '0')}</span>
            </div>
            <span className="qa20-role">{t.role[locale]}</span>
            <p>{t.finding[locale]}</p>
            <span className={`qa20-src ${t.source}`}>{t.source === 'rule' ? c.rule : c.ai}</span>
          </li>
        ))}
      </ol>
      <p className="fine">{c.fine}</p>
    </>
  )
}
