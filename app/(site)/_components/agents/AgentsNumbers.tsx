'use client'
import { useEffect, useState } from 'react'
import { useWebT } from '@/content/assetra/i18n/client'
import { NUMBER_LOCALE } from '@/lib/site-lang'

// /agents: the public agent counters, read live from GET /api/agent/v1/stats (lib/agents/stats.ts).
// Nothing is typed; a figure the API does not have shows "—".
interface Stats {
  agentsWelcomed: number | null
  agentsToday: number | null
  agentsPaid: number | null
  aiReferrals30d: number | null
  topAgents: { agent: string; agents: number }[] | null
  aiReferralSources: { source: string; visits: number }[] | null
}

export function AgentsNumbers({ statsUrl }: { statsUrl: string }) {
  const { lang, t, tf } = useWebT()
  const fmt = (n: number | null | undefined) => (typeof n === 'number' ? n.toLocaleString(NUMBER_LOCALE[lang]) : '—')
  const [s, setS] = useState<Stats | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    fetch('/api/agent/v1/stats', { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && typeof j === 'object') setS(j as Stats) })
      .catch(() => {})
    return () => ctl.abort()
  }, [])
  const items = [
    { n: fmt(s?.agentsWelcomed), l: s?.agentsToday ? tf('agentů a robotů celkem ({today} dnes)', { today: fmt(s.agentsToday) }) : t('agentů a robotů celkem') },
    { n: fmt(s?.aiReferrals30d), l: t('návštěv z AI asistentů za 30 dní') },
    { n: fmt(s?.agentsPaid), l: t('agentů zaplatilo za nástroj') },
  ]
  const top = s?.topAgents?.filter((t) => t.agent !== 'browser').slice(0, 5) ?? []
  const refs = s?.aiReferralSources?.slice(0, 5) ?? []
  return (
    <div className="bento" aria-live="polite">
      {items.map((it) => (
        <div key={it.l} className="card glass w4">
          <div className="ch"><h3>{it.n}</h3></div>
          <p className="mod-text">{it.l}</p>
        </div>
      ))}
      <p className="fine mod-note" style={{ gridColumn: '1 / -1' }}>
        {top.length > 0 && <>{t('Nejčastěji tu byli:')} {top.map((a) => a.agent).join(', ')}. </>}
        {refs.length > 0 && <>{t('Lidé z AI asistentů přišli z:')} {refs.map((r) => `${r.source} (${fmt(r.visits)})`).join(', ')}. </>}
        {t('Čísla jsou veřejná:')} <a href={statsUrl}>{statsUrl.replace(/^https?:\/\//, '')}</a>.
      </p>
    </div>
  )
}
