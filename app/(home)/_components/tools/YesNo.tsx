'use client'
import { useState } from 'react'
import { Arrow } from '@/components/cream/bits'

export interface Finding { id: string; agent: string; what: string; fix: string }

/** Accept or reject the findings of a sample audit; what is accepted lands on the to-do list. */
export function YesNo({ list, price, href }: { list: readonly Finding[]; price: string; href: string }) {
  const [at, setAt] = useState(0)
  const [yes, setYes] = useState<readonly string[]>([])
  const card = list[at]
  const answer = (ok: boolean) => {
    if (ok) setYes([...yes, card.id])
    setAt(at + 1)
  }
  return (
    <div className="cm-yn">
      <div className="pile" data-left={list.length - at}>
        {card ? (
          <article key={card.id}>
            <header><b>{card.agent}</b><span>{at + 1} of {list.length}</span></header>
            <h3>{card.what}</h3>
            <p>{card.fix}</p>
            <div className="ask">
              <button type="button" className="cm-pill plain sm" onClick={() => answer(false)}><span>No, leave it</span></button>
              <button type="button" className="cm-pill go sm" onClick={() => answer(true)}><span>Yes, fix it</span></button>
            </div>
          </article>
        ) : (
          <article>
            <header><b>Done</b></header>
            <h3>{yes.length ? 'That’s your list.' : 'You’re a tough one.'}</h3>
            <p>{yes.length ? `Copy it, or have a new store built from it for ${price}.` : 'You rejected everything. The store stays as it is.'}</p>
            <div className="ask">
              <button type="button" className="cm-pill plain sm" onClick={() => { setAt(0); setYes([]) }}><span>Again</span></button>
              <a className="cm-pill go sm" href={href}><span>Audit my store</span><Arrow /></a>
            </div>
          </article>
        )}
      </div>
      <div className="note" aria-live="polite">
        <h3>To do</h3>
        {yes.length === 0 && <p>Nothing yet. Say yes to something.</p>}
        <ul>{yes.map((id) => <li key={id}>{list.find((f) => f.id === id)?.what}</li>)}</ul>
      </div>
    </div>
  )
}
