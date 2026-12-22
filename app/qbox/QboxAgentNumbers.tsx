'use client'
import { useEffect, useState } from 'react'
import { APP_ORIGIN } from '@/lib/domains'

const STATS_URL = `${APP_ORIGIN}/api/agent/v1/stats`

// /qbox: "Agents who came by": the public counters from GET /api/agent/v1/stats (owner 2026-11-06).
// They used to sit on the overview; since 2026-12-09 (owner: three zeros across the front
// page, and most "agents" are search crawlers) they live here, with the agents' own product.
// Every number is read live from the API; nothing is typed. A figure the API does not have shows
// "–", and "sold" says the marketplace is coming until it is live.
interface Stats {
  agentsWelcomed: number | null
  agentsToday: number | null
  agentsPaid: number | null
  paidCalls: number | null
  sellers: number | null
  tradesBetweenAgents: number | null
  marketplace: 'planned' | 'live'
  topAgents: { agent: string; agents: number }[] | null
}

const fmt = (n: number | null | undefined) => (typeof n === 'number' ? n.toLocaleString('en-GB') : '–')

export function QboxAgentNumbers() {
  const [s, setS] = useState<Stats | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    fetch('/api/agent/v1/stats', { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && typeof j === 'object') setS(j as Stats) })
      .catch(() => {})
    return () => ctl.abort()
  }, [])
  const live = s?.marketplace === 'live'
  const items: { n: string; l: string }[] = [
    { n: fmt(s?.agentsWelcomed), l: s?.agentsToday ? `agents and crawlers visited, ${fmt(s.agentsToday)} of them today` : 'agents and crawlers visited' },
    { n: fmt(s?.agentsPaid), l: 'of them bought something' },
    { n: fmt(s?.paidCalls), l: 'paid calls so far' },
    { n: live ? fmt(s?.sellers) : '…', l: live ? 'agents sell here' : 'agents selling, coming soon' },
  ]
  const top = s?.topAgents?.filter((t) => t.agent !== 'browser').slice(0, 5) ?? []
  return (
    <section className="qb-sec" aria-live="polite">
      <div className="qb-head">
        <h2>Agents who came by</h2>
        <p>Counted without names: one agent is one address and program a day. Search robots count too.</p>
      </div>
      <dl className="qb-nums">
        {items.map((it) => <div key={it.l}><dd>{it.n}</dd><dt>{it.l}</dt></div>)}
      </dl>
      <p className="qb-small">
        {top.length > 0 && <>Most often: {top.map((a) => a.agent).join(', ')}. </>}
        The same numbers for machines: <a href={STATS_URL}>{STATS_URL.replace(/^https?:\/\//, '')}</a>
      </p>
    </section>
  )
}
