import type { Metadata } from 'next'
import { agentsPage } from '@/content/assetra/agents'
import { siteShare } from '../../_components/seo'
import { AgentsDoors, AgentsEnd, AgentsHero, AgentsNumbersSection, AgentsPolicy, AgentsSkills } from '../../_components/agents/sections'

// assetradigital.agency/agents for people. Agents that ask for Markdown get /agents.md
// (lib/agents/pages.ts) through proxy.ts — same address, their format.
export const metadata: Metadata = {
  title: agentsPage.title,
  description: agentsPage.description,
  ...siteShare({ path: agentsPage.path, title: agentsPage.title, description: agentsPage.description }),
}

export default function AgentsPage() {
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
