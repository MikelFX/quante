'use client'
import { useHomeT } from '@/content/home-i18n/client'
import { useState } from 'react'

export interface AgentBadge { id: string; name: string; role: string; finding: string; source: 'rule' | 'ai' }

/** The twenty agents as conference badges; pressing one turns it over to what it could say. */
export function Badges({ list }: { list: readonly AgentBadge[] }) {
  const { t } = useHomeT()
  const [open, setOpen] = useState<string>('cta')
  return (
    <ul className="cm-hello">
      {list.map((a) => (
        <li key={a.id}>
          <button type="button" aria-pressed={open === a.id} onClick={() => setOpen(open === a.id ? '' : a.id)}>
            <span className="front"><i>{t('Hello, I’m')}</i><b>{a.name}</b><span>{a.role}</span></span>
            <span className="back"><i>{t(a.source === 'rule' ? 'Checked by a rule' : 'Read by the AI')}</i><q>{a.finding}</q></span>
          </button>
        </li>
      ))}
    </ul>
  )
}
