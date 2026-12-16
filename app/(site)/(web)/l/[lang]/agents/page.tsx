import type { Metadata } from 'next'
import { agentsPage } from '@/content/assetra/agents'
import { t } from '@/content/assetra/i18n'
import { pageLang } from '@/lib/web-lang'
import { siteShare } from '../../../../_components/seo'
import { AgentsDoors, AgentsEnd, AgentsHero, AgentsNumbersSection, AgentsPolicy, AgentsSkills } from '../../../../_components/agents/sections'

// assetradigital.agency/agents for people. Agents that ask for Markdown get /agents.md
// (lib/agents/pages.ts) through proxy.ts — same address, their format.
type P = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const lang = await pageLang(params)
  const title = t(agentsPage.title, lang)
  const description = t(agentsPage.description, lang)
  return { title, description, ...siteShare({ path: agentsPage.path, title, description, lang }) }
}

export default async function AgentsPage({ params }: P) {
  await pageLang(params)
  return (
    <>
      <AgentsHero />
      <AgentsSkills />
      <AgentsDoors />
      <AgentsPolicy />
      <AgentsNumbersSection />
      <AgentsEnd />
    </>
  )
}
