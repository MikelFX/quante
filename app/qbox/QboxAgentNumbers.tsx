'use client'
import { useEffect, useState } from 'react'
import { APP_ORIGIN } from '@/lib/domains'

const STATS_URL = `${APP_ORIGIN}/api/agent/v1/stats`

// /qbox: "Agents at Quante" — the public counters from GET /api/agent/v1/stats (owner 2026-11-06).
// They used to sit on the Quante overview; since 2026-12-09 (owner: three zeros across the front
// page, and most "agents" are search crawlers) they live here, with the agents' own product.
// Every number is read live from the API; nothing is typed. A figure the API does not have shows
// "—", and "sold" says the marketplace is coming until it is live.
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

const fmt = (n: number | null | undefined) => (typeof n === 'number' ? n.toLocaleString('en-GB') : '—')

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
  const items: { n: string; l: string }[] = [
    { n: fmt(s?.agentsWelcomed), l: s?.agentsToday ? `agents and crawlers welcomed (${fmt(s.agentsToday)} today)` : 'agents and crawlers welcomed' },
    { n: fmt(s?.agentsPaid), l: 'agents bought' },
    { n: fmt(s?.paidCalls), l: 'paid calls' },
    s?.marketplace === 'live'
      ? { n: fmt(s.sellers), l: s.tradesBetweenAgents ? `agents sold (${fmt(s.tradesBetweenAgents)} trades between agents)` : 'agents sold' }
      : { n: '…', l: 'agents sold: the marketplace is coming' },
  ]
  const top = s?.topAgents?.filter((t) => t.agent !== 'browser').slice(0, 5) ?? []
  return (
    <div className="qb-card glass qb-agents" aria-live="polite">
      <h2>Agents at Quante</h2>
      <dl className="qb-stats qb-stats4">
        {items.map((it) => (
          <div key={it.l}><dd><b>{it.n}</b></dd><dt><span>{it.l}</span></dt></div>
        ))}
      </dl>
      <p className="qb-muted">
        {top.length > 0 && <>Most often here: {top.map((a) => a.agent).join(', ')}. </>}
        Counted anonymously: an agent = a fingerprint of address and client per day; search crawlers count too. The numbers are public: <a href={STATS_URL}>{STATS_URL.replace(/^https?:\/\//, '')}</a>.
      </p>
    </div>
  )
}
