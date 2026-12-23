'use client'
import Image from 'next/image'
import { useState } from 'react'
import { COST, LINKS } from '@/content/home'
import { useHomeT } from '@/content/home-i18n/client'
import { ruPlural, type SiteLang } from '@/lib/site-lang'
import { CREDIT_PROMO } from '@/lib/credit-packs'
import { CALC_GOALS, DEFAULT_GOALS, goalCalc, type CalcGoalId, type GoalPart } from '@/lib/quante-calc'
import { Pill } from '@/components/cream/bits'
import { usePromo } from './Packs'
import { Section } from './Section'

const GOAL: Record<CalcGoalId, { name: string; img: string }> = {
  store: { name: 'A new store', img: 'i-studio' },
  move: { name: 'My old shop, made new', img: 'cube' },
  edits: { name: '10 changes in the chat', img: 'i-edit' },
  review: { name: 'An audit by 20 agents', img: 'i-audit' },
  photos: { name: '8 photo ads', img: 'i-ads' },
  preview: { name: 'A 5-second video, draft', img: 'i-ads' },
  final: { name: 'A 5-second video, 1080p', img: 'i-ads' },
}
/** „1 photo“, „8 photos“ in the page's language (Czech and Russian have three forms). */
const WORDS: Record<'photo' | 'edit', Record<SiteLang, readonly [one: string, few: string, many: string]>> = {
  photo: { en: ['photo', 'photos', 'photos'], cs: ['fotka', 'fotky', 'fotek'], de: ['Foto', 'Fotos', 'Fotos'], ru: ['фото', 'фото', 'фото'] },
  edit: { en: ['edit', 'edits', 'edits'], cs: ['úprava', 'úpravy', 'úprav'], de: ['Änderung', 'Änderungen', 'Änderungen'], ru: ['правка', 'правки', 'правок'] },
}
const counted = (n: number, w: readonly [string, string, string], lang: SiteLang) =>
  `${n} ${lang === 'ru' ? ruPlural(n, ...w) : n === 1 ? w[0] : lang === 'cs' && n >= 2 && n <= 4 ? w[1] : w[2]}`

/** Pick what you want to do, read the bill: lib/quante-calc.ts sums it from the code that charges. */
export function Receipt() {
  const { t, cr: credits, lang, href } = useHomeT()
  /** One row of a goal's sum, „5 s × 6“ or „Preparation of the set“: the same numbers the price list prints. */
  const partName = (x: GoalPart) => x.kind === 'prep' ? t('Preparation of the set')
    : `${x.unit === 'seconds' ? `${x.count} s` : counted(x.count, WORDS[x.unit][lang], lang)} × ${credits(x.each)}`
  const [picked, setPicked] = useState<readonly CalcGoalId[]>(DEFAULT_GOALS)
  const promo = usePromo()
  const r = goalCalc(picked, { promoPercent: promo ? CREDIT_PROMO.percent : 0 })
  const flip = (id: CalcGoalId) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  return (
    <Section id="cost" paper="yellow" torn={71} className="cm-cost">
      <div className="cm-text">
        <h2>{t('What will')} <em>{t('it cost?')}</em></h2>
        <p>{t('Tick what you want to do. The till adds it up.')}</p>
        <ul className="cm-goals">
          {CALC_GOALS.map((g) => (
            <li key={g.id}>
              <button type="button" aria-pressed={picked.includes(g.id)} onClick={() => flip(g.id)}>
                <Image src={`/home/${GOAL[g.id].img}.webp`} alt="" width={460} height={430} sizes="60px" />
                {t(GOAL[g.id].name)}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="cm-till">
        <div className="cm-bill" aria-live="polite">
          <p className="shop">assetradigital</p>
          {r.lines.length ? (
            <>
              <ul>
                {r.lines.map((l) => (
                  <li key={l.id} className={l.parts.length ? 'has-parts' : undefined}>
                    <span>{t(GOAL[l.id].name)}</span><b>{l.credits}</b>
                    {l.parts.length > 0 && (
                      <ul className="parts">{l.parts.map((x, i) => <li key={i}><span>{partName(x)}</span><b>{x.credits}</b></li>)}</ul>
                    )}
                  </li>
                ))}
              </ul>
              <p className="sum"><span>{t('Together')}</span><b>{credits(r.total)}</b></p>
              <p><span>{t('Free to start with')}</span><b>−{r.free}</b></p>
              <p className="pay">
                <span>{r.pack ? t('You buy') : t('You pay')}</span>
                <b>{r.pack ? `${r.pack.count > 1 ? `${r.pack.count} × ` : ''}${(r.pack.priceCents / r.pack.count / 100).toFixed(2)} USD` : t('nothing')}</b>
              </p>
              <p className="note">{r.pack
                ? t(promo ? '{credits} with the December extra, {left} left for next time.' : '{credits}, {left} left for next time.').replace('{credits}', credits(r.pack.credits)).replace('{left}', String(r.pack.credits - r.need))
                : t('{credits} left for next time.').replace('{credits}', credits(COST.free - r.free))}</p>
            </>
          ) : <p className="none">{t('Nothing in the basket yet.')}</p>}
          <i className="bars" aria-hidden="true" />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="bag" src="/home/bag-orange.svg" alt="" width={190} height={181} loading="lazy" />
      </div>
      <div className="go"><Pill href={href(LINKS.start)}>{t('Start for free')}</Pill></div>
    </Section>
  )
}
