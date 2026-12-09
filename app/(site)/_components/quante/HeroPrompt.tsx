'use client'
import { useId, useState } from 'react'
import { Button } from '@ad/ui'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import { LIMITS } from '@/lib/onboarding/model'

// The overview's hero, right half (owner 2026-12-09: „do hero produkt místo oblaku částic“): the
// first question of Quante Generate, live. The answer goes to the onboarding wizard as
// /start?goal=new&brief=… (app/start reads it and opens on the brief, already filled); nothing is
// built and no credit is spent before the visitor confirms there. A plain GET form, so it works
// without JavaScript too.
const COPY = {
  cs: {
    app: 'Quante Generate',
    step: 'Zadání',
    question: 'Co budete prodávat a komu?',
    placeholder: 'Např. ručně točenou keramiku pro lidi, kteří mají rádi klidný domov.',
    tryLbl: 'Zkuste třeba:',
    examples: [
      { chip: 'Keramika', text: 'Ručně točenou keramiku z naší dílny na Vysočině. Pro lidi, kteří mají rádi klidný domov a věci na roky.' },
      { chip: 'Výběrová káva', text: 'Čerstvě praženou výběrovou kávu, i jako předplatné. Pro domácí baristy a malé kanceláře.' },
      { chip: 'Přírodní kosmetika', text: 'Přírodní kosmetiku bez parfemace, asi 20 produktů. Pro lidi s citlivou pletí.' },
    ],
    submit: 'Vytvořit e-shop',
    note: (free: number, cost: number) => `Zdarma: po registraci máte ${free} kreditů, e-shop stojí ${cost}.`,
  },
  en: {
    app: 'Quante Generate',
    step: 'Brief',
    question: 'What will you sell, and to whom?',
    placeholder: 'E.g. hand-thrown ceramics for people who like a calm home.',
    tryLbl: 'Try for example:',
    examples: [
      { chip: 'Ceramics', text: 'Hand-thrown ceramics from our own workshop. For people who like a calm home and things that last.' },
      { chip: 'Specialty coffee', text: 'Freshly roasted specialty coffee, also as a subscription. For home baristas and small offices.' },
      { chip: 'Natural cosmetics', text: 'Fragrance-free natural cosmetics, about 20 products. For people with sensitive skin.' },
    ],
    submit: 'Build my store',
    note: (free: number, cost: number) => `Free: you get ${free} credits when you sign up, a store costs ${cost}.`,
  },
}

/** Longest brief sent in the address (the wizard's own field takes LIMITS.brief). */
const MAX = Math.min(600, LIMITS.brief)

export function HeroPrompt({ locale = 'cs', freeCredits, storeCost }: { locale?: Locale; freeCredits: number; storeCost: number }) {
  const c = COPY[locale]
  const id = useId()
  const [text, setText] = useState('')
  return (
    <form className="q-hp glass rv" method="get" action={quanteApp.start} aria-labelledby={`${id}-q`}>
      <input type="hidden" name="goal" value="new" />
      <div className="q-hp-bar" aria-hidden="true">
        <b>{c.app}</b>
        <span><i>01</i>{c.step}</span>
      </div>
      <p className="q-hp-msg"><small aria-hidden="true">Quante</small><label id={`${id}-q`} htmlFor={`${id}-in`}>{c.question}</label></p>
      <textarea
        id={`${id}-in`}
        className="q-hp-in"
        name="brief"
        rows={3}
        maxLength={MAX}
        placeholder={c.placeholder}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit() }}
      />
      <div className="q-hp-try">
        <span>{c.tryLbl}</span>
        {c.examples.map((ex) => (
          <button key={ex.chip} type="button" aria-pressed={text === ex.text} onClick={() => setText(ex.text)}>{ex.chip}</button>
        ))}
      </div>
      <div className="q-hp-go">
        <Button type="submit" variant="pri" arrow magnetic={false}>{c.submit}</Button>
        <p>{c.note(freeCredits, storeCost)}</p>
      </div>
    </form>
  )
}
