'use client'
import { useEffect, useId, useMemo, useState } from 'react'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import { approxCzk, usd, usdEn } from '@/content/assetra/quante-pricing'
import { ruCredits } from '@/lib/site-lang'
import { CALC_GOALS, DEFAULT_GOALS, goalCalc, type CalcGoalId } from '@/lib/quante-calc'

// „Co chci udělat“ (owner 2026-12-11): pick what you want to do, get one answer — the credits added
// up, the free ones taken off and the pack that is enough, which is also lit up among the packs
// (`[data-pack]` → `data-picked`). Every number from lib/quante-calc.ts, which reads the charging
// code; the holiday bonus (promoPercent) comes from the server's clock.
const COPY = {
  cs: {
    title: 'Co chcete udělat?',
    goals: {
      store: 'Nový e-shop', move: 'Převést starý e-shop', edits: '10 úprav v chatu', review: 'Kontrola 20 agenty',
      photos: '8 reklamních fotek', preview: 'Náhled videa 5 s', final: 'Finální video 5 s, 1080p',
    } as Record<CalcGoalId, string>,
    short: {
      store: 'e-shop', move: 'převod', edits: '10 úprav', review: 'kontrola', photos: '8 fotek', preview: 'náhled videa', final: 'finální 5s video',
    } as Record<CalcGoalId, string>,
    credits: (n: number) => (n === 1 ? '1 kredit' : n >= 2 && n <= 4 ? `${n} kredity` : `${n} kreditů`),
    free: (n: number) => `${n} máte po registraci zdarma`,
    freeCovers: 'To pokryjí kredity zdarma, nic nekupujete.',
    nothing: 'Vyberte, co chcete udělat.',
    suits: 'Stačí balíček',
    times: (n: number) => `${n} × `,
    cta: 'Koupit kredity',
    picked: 'Stačí vám',
  },
  en: {
    title: 'What do you want to do?',
    goals: {
      store: 'A new store', move: 'Move my old store', edits: '10 chat edits', review: 'Review by 20 agents',
      photos: '8 ad photos', preview: 'A 5 s video preview', final: 'A final 5 s video, 1080p',
    } as Record<CalcGoalId, string>,
    short: {
      store: 'store', move: 'move', edits: '10 edits', review: 'review', photos: '8 photos', preview: 'video preview', final: 'final 5 s video',
    } as Record<CalcGoalId, string>,
    credits: (n: number) => (n === 1 ? '1 credit' : `${n} credits`),
    free: (n: number) => `${n} free when you sign up`,
    freeCovers: 'Your free credits cover it, nothing to buy.',
    nothing: 'Pick what you want to do.',
    suits: 'Enough:',
    times: (n: number) => `${n} × `,
    cta: 'Buy credits',
    picked: 'Enough for you',
  },
  de: {
    title: 'Was möchten Sie tun?',
    goals: {
      store: 'Ein neuer Shop', move: 'Alten Shop umziehen', edits: '10 Änderungen im Chat', review: 'Prüfung durch 20 Agenten',
      photos: '8 Werbefotos', preview: 'Videovorschau 5 s', final: 'Finales 5-s-Video, 1080p',
    } as Record<CalcGoalId, string>,
    short: {
      store: 'Shop', move: 'Umzug', edits: '10 Änderungen', review: 'Prüfung', photos: '8 Fotos', preview: 'Videovorschau', final: 'finales 5-s-Video',
    } as Record<CalcGoalId, string>,
    credits: (n: number) => (n === 1 ? '1 Credit' : `${n} Credits`),
    free: (n: number) => `${n} gratis bei der Registrierung`,
    freeCovers: 'Das decken Ihre Gratis-Credits, Sie kaufen nichts.',
    nothing: 'Wählen Sie, was Sie tun möchten.',
    suits: 'Es reicht:',
    times: (n: number) => `${n} × `,
    cta: 'Credits kaufen',
    picked: 'Reicht Ihnen',
  },
  ru: {
    title: 'Что вы хотите сделать?',
    goals: {
      store: 'Новый интернет-магазин', move: 'Перенести старый магазин', edits: '10 правок в чате', review: 'Проверка 20 агентами',
      photos: '8 рекламных фото', preview: 'Превью видео 5 с', final: 'Финальное видео 5 с, 1080p',
    } as Record<CalcGoalId, string>,
    short: {
      store: 'магазин', move: 'перенос', edits: '10 правок', review: 'проверка', photos: '8 фото', preview: 'превью видео', final: 'финальное видео 5 с',
    } as Record<CalcGoalId, string>,
    credits: (n: number) => ruCredits(n),
    free: (n: number) => `${n} бесплатно после регистрации`,
    freeCovers: 'Это покроют бесплатные кредиты, ничего покупать не нужно.',
    nothing: 'Выберите, что вы хотите сделать.',
    suits: 'Хватит пакета',
    times: (n: number) => `${n} × `,
    cta: 'Купить кредиты',
    picked: 'Вам хватит',
  },
}

export function PriceCalc({ locale = 'cs', promoPercent = 0 }: { locale?: Locale; promoPercent?: number }) {
  const c = COPY[locale]
  const id = useId()
  const [goals, setGoals] = useState<CalcGoalId[]>(DEFAULT_GOALS)
  const r = useMemo(() => goalCalc(goals, { promoPercent }), [goals, promoPercent])
  const toggle = (g: CalcGoalId) => setGoals((list) => (list.includes(g) ? list.filter((x) => x !== g) : [...list, g]))
  const price = (cents: number) => (locale === 'en' ? `${usdEn(cents)} USD` : `${usd(cents)} USD`)

  // Light up the pack that is enough among the pack cards.
  const packId = r.pack?.id ?? null
  useEffect(() => {
    const cards = document.querySelectorAll<HTMLElement>('[data-pack]')
    // The label goes on the pack's own tag („Balíček“ / „Nejčastější“), inside the card: an outline
    // or a label above the card collided with the offer ribbon (owner 2026-12-11).
    cards.forEach((el) => {
      const tag = el.querySelector<HTMLElement>('[data-pack-tag]')
      if (el.dataset.pack === packId) {
        el.dataset.picked = ''
        if (tag) tag.dataset.pickedLabel = c.picked
      } else {
        delete el.dataset.picked
        if (tag) delete tag.dataset.pickedLabel
      }
    })
  }, [packId, c.picked])

  return (
    <section className="pc glass" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{c.title}</h3>
      <div className="pc-goals" role="group" aria-labelledby={`${id}-h`}>
        {CALC_GOALS.map((g) => (
          <button key={g.id} type="button" aria-pressed={goals.includes(g.id)} onClick={() => toggle(g.id)}>
            <span>{c.goals[g.id]}</span>
            <small>{c.credits(g.credits())}</small>
          </button>
        ))}
      </div>
      <div className="pc-out" aria-live="polite">
        {r.total === 0 ? (
          <p className="pc-res">{c.nothing}</p>
        ) : (
          <>
            <p className="pc-sum">
              {r.lines.map((l, i) => (
                <span key={l.id}>{i ? ' + ' : ''}{c.short[l.id]} <b>{l.credits}</b></span>
              ))}
              <span> = <b>{c.credits(r.total)}</b></span>
            </p>
            <p className="pc-free">− {c.free(r.free)}</p>
            {r.pack ? (
              <p className="pc-res">
                <span>{c.suits} <strong>{r.pack.count > 1 ? c.times(r.pack.count) : ''}{c.credits(r.pack.credits)}</strong></span>
                <span className="pc-price">{price(r.pack.priceCents)}{locale === 'cs' ? ` ≈ ${approxCzk(r.pack.priceCents / 100)}` : ''}</span>
                <a className="pc-go" href={quanteApp.billing}>{c.cta} →</a>
              </p>
            ) : (
              <p className="pc-res pc-ok">{c.freeCovers}</p>
            )}
          </>
        )}
      </div>
    </section>
  )
}
