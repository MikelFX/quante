'use client'
import { useId, useState } from 'react'
import { Button } from '@ad/ui'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import { appHref } from '@/lib/domains'
import { LIMITS } from '@/lib/onboarding/model'
import { ruCredits } from '@/lib/site-lang'

// The overview's hero, right half. Two kinds of visitor, both served at the top (owner 2026-12-10:
// „Hero mluví jen k těm, kdo e-shop nemají“): a switch „Začínám / Mám e-shop“ over one field.
//  - Začínám: the first question of Quante Generate, live. The answer goes to the onboarding wizard
//    as /start?goal=new&brief=… (opens on the brief, already filled).
//  - Mám e-shop: the store's address, then two ways on — „Převést do Quante“ (/start?goal=scan&url=…,
//    the wizard opens on the address; Qscan still asks that the store is theirs) or „Zkontrolovat“
//    (/qgent?url=…, the 20 agents; the review is paid there, its price shown first).
// Nothing is built and no credit is spent here. Plain GET forms, so it works without JavaScript too.
type Mode = 'new' | 'have'

const COPY = {
  cs: {
    modes: { new: 'Začínám', have: 'Mám e-shop' },
    modesLabel: 'Kde začínáte?',
    app: { new: 'Quante Generate', have: 'Qscan · Qgent' },
    step: { new: 'Zadání', have: 'Adresa' },
    question: { new: 'Co budete prodávat a komu?', have: 'Jakou adresu má váš e-shop?' },
    placeholder: 'Např. ručně točenou keramiku pro lidi, kteří mají rádi klidný domov.',
    urlPh: 'vas-eshop.cz',
    tryLbl: 'Zkuste třeba:',
    examples: [
      { chip: 'Keramika', text: 'Ručně točenou keramiku z naší dílny na Vysočině. Pro lidi, kteří mají rádi klidný domov a věci na roky.' },
      { chip: 'Herní periferie', text: 'Herní klávesnice a myši pro hráče, kteří řeší každou milisekundu. Technický, tmavý obchod se specifikacemi.' },
      { chip: 'Parfémy', text: 'Ručně míchané parfémy z malé dílny v Provence, šest vůní a dárková sada. Pro lidi, kteří chtějí vůni, ne značku.' },
    ],
    submit: 'Vytvořit e-shop',
    convert: 'Převést do Quante',
    review: 'Zkontrolovat 20 agenty',
    platforms: 'Shopify, WooCommerce, Shoptet i obyčejný web',
    note: (free: number, cost: number) => `Zdarma: po registraci máte ${free} kreditů, e-shop stojí ${cost}.`,
    noteHave: (scan: string, review: number) => `Převod: sken je zdarma, ${scan}. Kontrola 20 agenty stojí ${review} kredity, cenu uvidíte předem.`,
  },
  en: {
    modes: { new: 'Starting out', have: 'I have a store' },
    modesLabel: 'Where are you starting?',
    app: { new: 'Quante Generate', have: 'Qscan · Qgent' },
    step: { new: 'Brief', have: 'Address' },
    question: { new: 'What will you sell, and to whom?', have: 'What is your store’s address?' },
    placeholder: 'E.g. hand-thrown ceramics for people who like a calm home.',
    urlPh: 'yourstore.com',
    tryLbl: 'Try for example:',
    examples: [
      { chip: 'Ceramics', text: 'Hand-thrown ceramics from our own workshop. For people who like a calm home and things that last.' },
      { chip: 'Gaming gear', text: 'Gaming keyboards and mice for players who count every millisecond. A dark, technical store with specs.' },
      { chip: 'Perfume', text: 'Hand-blended perfumes from a small atelier in Provence, six scents and a discovery set. For people who want a scent, not a brand.' },
    ],
    submit: 'Build my store',
    convert: 'Move it to Quante',
    review: 'Check it with 20 agents',
    platforms: 'Shopify, WooCommerce, Shoptet or any website',
    note: (free: number, cost: number) => `Free: you get ${free} credits when you sign up, a store costs ${cost}.`,
    noteHave: (scan: string, review: number) => `Moving: the scan is free, ${scan}. A review by 20 agents costs ${review} credits, shown before you pay.`,
  },
  de: {
    modes: { new: 'Ich fange an', have: 'Ich habe einen Shop' },
    modesLabel: 'Wo starten Sie?',
    app: { new: 'Quante Generate', have: 'Qscan · Qgent' },
    step: { new: 'Briefing', have: 'Adresse' },
    question: { new: 'Was verkaufen Sie, und an wen?', have: 'Wie lautet die Adresse Ihres Shops?' },
    placeholder: 'Z. B. handgedrehte Keramik für Menschen, die ein ruhiges Zuhause lieben.',
    urlPh: 'ihr-shop.de',
    tryLbl: 'Probieren Sie zum Beispiel:',
    examples: [
      { chip: 'Keramik', text: 'Handgedrehte Keramik aus unserer eigenen Werkstatt. Für Menschen, die ein ruhiges Zuhause und Dinge für viele Jahre lieben.' },
      { chip: 'Gaming-Zubehör', text: 'Gaming-Tastaturen und -Mäuse für Spieler, die um jede Millisekunde kämpfen. Ein dunkler, technischer Shop mit Datenblättern.' },
      { chip: 'Parfum', text: 'Von Hand gemischte Parfums aus einem kleinen Atelier in der Provence, sechs Düfte und ein Probierset. Für Menschen, die einen Duft wollen, keine Marke.' },
    ],
    submit: 'Shop erstellen',
    convert: 'Zu Quante umziehen',
    review: 'Mit 20 Agenten prüfen',
    platforms: 'Shopify, WooCommerce, Shoptet oder jede Website',
    note: (free: number, cost: number) => `Gratis: Nach der Registrierung haben Sie ${free} Credits, ein Shop kostet ${cost}.`,
    noteHave: (scan: string, review: number) => `Umzug: Der Scan ist kostenlos, ${scan}. Eine Prüfung durch 20 Agenten kostet ${review} Credits, der Preis wird vorher angezeigt.`,
  },
  ru: {
    modes: { new: 'Только начинаю', have: 'У меня есть магазин' },
    modesLabel: 'С чего вы начинаете?',
    app: { new: 'Quante Generate', have: 'Qscan · Qgent' },
    step: { new: 'Задание', have: 'Адрес' },
    question: { new: 'Что вы будете продавать и кому?', have: 'Какой адрес у вашего магазина?' },
    placeholder: 'Например, керамику ручной работы для тех, кто любит спокойный дом.',
    urlPh: 'vash-magazin.ru',
    tryLbl: 'Попробуйте, например:',
    examples: [
      { chip: 'Керамика', text: 'Керамика ручной работы из нашей мастерской. Для тех, кто любит спокойный дом и вещи на годы.' },
      { chip: 'Игровая периферия', text: 'Игровые клавиатуры и мыши для тех, кто борется за каждую миллисекунду. Тёмный технический магазин с характеристиками.' },
      { chip: 'Парфюмерия', text: 'Духи ручного смешивания из маленькой мастерской в Провансе, шесть ароматов и пробный набор. Для тех, кому нужен аромат, а не бренд.' },
    ],
    submit: 'Создать магазин',
    convert: 'Перенести в Quante',
    review: 'Проверить 20 агентами',
    platforms: 'Shopify, WooCommerce, Shoptet или любой сайт',
    note: (free: number, cost: number) => `Бесплатно: после регистрации у вас ${ruCredits(free)}, магазин стоит ${cost}.`,
    noteHave: (scan: string, review: number) => `Переезд: скан бесплатный, ${scan}. Проверка 20 агентами стоит ${ruCredits(review)}, цену вы увидите заранее.`,
  },
}

/** Longest brief sent in the address (the wizard's own field takes LIMITS.brief). */
const MAX = Math.min(600, LIMITS.brief)

export function HeroPrompt({ locale = 'cs', freeCredits, storeCost, reviewCost }: { locale?: Locale; freeCredits: number; storeCost: number; reviewCost: number }) {
  const c = COPY[locale]
  const id = useId()
  const [mode, setMode] = useState<Mode>('new')
  const [text, setText] = useState('')
  const [url, setUrl] = useState('')
  const buildNote = {
    cs: `postavení obchodu ${storeCost} kreditů`,
    en: `building the new store takes ${storeCost} credits`,
    de: `der Aufbau des neuen Shops kostet ${storeCost} Credits`,
    ru: `построение нового магазина стоит ${ruCredits(storeCost)}`,
  }[locale]
  return (
    <div className="q-hp glass rv" data-mode={mode}>
      <div className="q-hp-modes" role="tablist" aria-label={c.modesLabel}>
        {(['new', 'have'] as const).map((m) => (
          <button key={m} type="button" role="tab" id={`${id}-t-${m}`} aria-selected={mode === m} aria-controls={`${id}-p`} onClick={() => setMode(m)}>
            {c.modes[m]}
          </button>
        ))}
      </div>
      <form
        id={`${id}-p`}
        role="tabpanel"
        aria-labelledby={`${id}-t-${mode}`}
        className="q-hp-form"
        method="get"
        action={quanteApp.start}
        key={mode}
      >
        <input type="hidden" name="goal" value={mode === 'new' ? 'new' : 'scan'} />
        <div className="q-hp-bar" aria-hidden="true">
          <b>{c.app[mode]}</b>
          <span><i>01</i>{c.step[mode]}</span>
        </div>
        <p className="q-hp-msg">
          <small aria-hidden="true">Quante</small>
          <label htmlFor={`${id}-in`}>{c.question[mode]}</label>
        </p>
        {mode === 'new' ? (
          <>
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
          </>
        ) : (
          <>
            <div className="q-hp-url">
              <span aria-hidden="true">https://</span>
              <input
                id={`${id}-in`}
                className="q-hp-in"
                name="url"
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="off"
                spellCheck={false}
                required
                maxLength={LIMITS.url}
                placeholder={c.urlPh}
                value={url}
                onChange={(e) => setUrl(e.currentTarget.value.replace(/^\s*https?:\/\//i, ''))}
              />
            </div>
            <p className="q-hp-hint">{c.platforms}</p>
            <div className="q-hp-go">
              <Button type="submit" variant="pri" arrow magnetic={false}>{c.convert}</Button>
              {/* the same address, to the 20 agents instead (/qgent reads ?url=) */}
              <button type="submit" className="btn gl q-hp-alt" formAction={appHref('/qgent')}>{c.review}</button>
              <p>{c.noteHave(buildNote, reviewCost)}</p>
            </div>
          </>
        )}
      </form>
    </div>
  )
}
