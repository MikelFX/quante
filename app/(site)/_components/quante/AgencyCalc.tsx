'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import { approxCzk, usd, usdEn } from '@/content/assetra/quante-pricing'
import { AGENCY_FAIR_USE, AGENCY_MONTHLY_USD, HOSTING_MONTHLY_USD, PRO_PLAN } from '@/lib/config'
import { MONTH_LIMITS, MONTH_PRESETS, agencyCalc, breakEvenUnits, cleanMonth, type MonthInput } from '@/lib/agency-calc'
import { CALC_SECONDS } from '@/lib/quante-calc'
import { NUMBER_LOCALE, ruPlural } from '@/lib/site-lang'

// „Kdy se vyplatí Agency“ (owner 2026-12-14): a month of work priced with credits + hosting against
// the Agency plan, and where the two meet. Every number from lib/agency-calc.ts, which reads the
// charging code. Neutral colours: the one accent action of this screen is Agency's own order button.
type Field = 'stores' | 'edits' | 'photos' | 'videos' | 'reviews' | 'hosted'
const FIELDS: Field[] = ['stores', 'edits', 'photos', 'videos', 'reviews', 'hosted']
const STEP: Record<Field, number> = { stores: 1, edits: 10, photos: 8, videos: 1, reviews: 1, hosted: 1 }

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many)

const COPY = {
  cs: {
    proWay: 'Pro',
    proSoon: 'připravujeme',
    proIncl: (cr: string, h: number) => `V ceně ${cr} + hosting ${h} obchodů`,
    proExtra: 'Navíc',
    proWin: (d: string) => `Nejlevnější je Pro, o ${d} USD měsíčně.`,
    proNote: 'Pro zatím nejde koupit. Klik nám jen řekne, že máte zájem. Nic neplatíte.',
    proCta: 'Mám zájem o Pro',
    proThanks: 'Díky, zájem jsme si zapsali. Než Pro spustíme, kupte si klidně kredity.',
    title: 'Kdy se vyplatí Agency?',
    sub: 'Zadejte svůj měsíc a porovnejte tři cesty.',
    presets: { freelancer: 'Freelancer', studio: 'Malé studio', agency: 'Agentura' },
    presetsLabel: 'Typický měsíc',
    fields: {
      stores: ['Nové e-shopy', 'vygenerované nebo převedené'],
      edits: ['Úpravy v chatu', '1 kredit za úpravu'],
      photos: ['Reklamní fotky', 'Qads'],
      videos: ['Reklamní videa', 'Qads, každé zvlášť'],
      reviews: ['Kontroly 20 agenty', 'Qgent'],
      hosted: ['E-shopy na hostingu', ''],
    } as Record<Field, [string, string]>,
    hostingHint: (usdM: string) => `${usdM} USD / obchod / měsíc`,
    perMonth: 'za měsíc',
    seconds: 'Délka',
    quality: 'Kvalita',
    preview: 'Náhled 720p',
    final: 'Finál 1080p',
    less: (l: string) => `Méně: ${l}`,
    more: (l: string) => `Více: ${l}`,
    creditsWay: 'Kredity + hosting',
    agencyWay: 'Agency',
    credits: (n: number) => `${n.toLocaleString('cs-CZ').replace(/\s/g, ' ')} ${plural(n, 'kredit', 'kredity', 'kreditů')}`,
    hosting: (n: number) => `Hosting ${n} ${plural(n, 'obchodu', 'obchodů', 'obchodů')}`,
    packs: 'balíčky',
    yearly: 'Při ročním placení',
    perMo: '/ měs.',
    agencyIncl: 'Vše výše v ceně (fair use)',
    nothing: 'Zadejte, co za měsíc děláte.',
    creditsWin: (d: string) => `Nejlevnější jsou kredity, o ${d} USD měsíčně.`,
    agencyWin: (d: string) => `Nejlevnější je Agency, o ${d} USD měsíčně.`,
    equal: 'Obě cesty vyjdou stejně.',
    factor: (f: string) => `Agency se vyplatí při ${f}× větším objemu.`,
    factorAgency: 'Bod zvratu máte za sebou.',
    breakTitle: (usdA: string) => `Agency za ${usdA} USD měsíčně = cena za`,
    breakUnits: {
      finalVideos: (n: number) => plural(n, 'finální video 5 s', 'finální videa 5 s', 'finálních videí 5 s'),
      stores: (n: number) => plural(n, 'nový e-shop', 'nové e-shopy', 'nových e-shopů'),
      hosted: (n: number) => plural(n, 'obchod na hostingu', 'obchody na hostingu', 'obchodů na hostingu'),
    },
    or: 'nebo',
    fair: (what: string) => `Pozor: tolik ${what} přesahuje fair use Agency (${AGENCY_FAIR_USE.generationsPerDay} e-shopů, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s videa a ${AGENCY_FAIR_USE.qadsPhotosPerDay} fotek denně).`,
    fairWhat: { generations: 'e-shopů', videoSeconds: 'sekund videa', photos: 'fotek' },
    buyCredits: 'Koupit kredity',
    fine: 'Nejlevnější mix balíčků bez akce, hosting měsíčně. Ceny v USD, Kč orientačně.',
    approx: (u: number) => ` ≈ ${approxCzk(u)}`,
  },
  en: {
    proWay: 'Pro',
    proSoon: 'coming soon',
    proIncl: (cr: string, h: number) => `Includes ${cr} + hosting for ${h} stores`,
    proExtra: 'Extra',
    proWin: (d: string) => `Pro is cheapest, by ${d} USD a month.`,
    proNote: "Pro isn't for sale yet. A click only tells us you're interested. You pay nothing.",
    proCta: "I'm interested in Pro",
    proThanks: "Thanks, we've noted your interest. Until Pro launches, credits work just fine.",
    title: 'When does Agency pay off?',
    sub: 'Enter your month and compare three ways.',
    presets: { freelancer: 'Freelancer', studio: 'Small studio', agency: 'Agency' },
    presetsLabel: 'A typical month',
    fields: {
      stores: ['New stores', 'generated or moved'],
      edits: ['Chat edits', '1 credit each'],
      photos: ['Ad photos', 'Qads'],
      videos: ['Ad videos', 'Qads, one each'],
      reviews: ['Reviews by 20 agents', 'Qgent'],
      hosted: ['Stores on hosting', ''],
    } as Record<Field, [string, string]>,
    hostingHint: (usdM: string) => `${usdM} USD / store / month`,
    perMonth: 'a month',
    seconds: 'Length',
    quality: 'Quality',
    preview: 'Preview 720p',
    final: 'Final 1080p',
    less: (l: string) => `Fewer: ${l}`,
    more: (l: string) => `More: ${l}`,
    creditsWay: 'Credits + hosting',
    agencyWay: 'Agency',
    credits: (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'credit' : 'credits'}`,
    hosting: (n: number) => `Hosting for ${n} ${n === 1 ? 'store' : 'stores'}`,
    packs: 'packs',
    yearly: 'Paid yearly',
    perMo: '/ mo',
    agencyIncl: 'All of the above included (fair use)',
    nothing: 'Enter what you do in a month.',
    creditsWin: (d: string) => `Credits are cheapest, by ${d} USD a month.`,
    agencyWin: (d: string) => `Agency is cheapest, by ${d} USD a month.`,
    equal: 'Both ways cost the same.',
    factor: (f: string) => `Agency pays off at about ${f}× your volume.`,
    factorAgency: 'You are past the break-even point.',
    breakTitle: (usdA: string) => `Agency at ${usdA} USD a month = the price of`,
    breakUnits: {
      finalVideos: (n: number) => (n === 1 ? 'final 5 s video' : 'final 5 s videos'),
      stores: (n: number) => (n === 1 ? 'new store' : 'new stores'),
      hosted: (n: number) => (n === 1 ? 'hosted store' : 'hosted stores'),
    },
    or: 'or',
    fair: (what: string) => `Note: that many ${what} is over Agency's fair use (${AGENCY_FAIR_USE.generationsPerDay} stores, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s of video and ${AGENCY_FAIR_USE.qadsPhotosPerDay} photos a day).`,
    fairWhat: { generations: 'stores', videoSeconds: 'seconds of video', photos: 'photos' },
    buyCredits: 'Buy credits',
    fine: 'Cheapest mix of packs without offers, monthly hosting. Prices in USD.',
    approx: () => '',
  },
  de: {
    proWay: 'Pro',
    proSoon: 'in Vorbereitung',
    proIncl: (cr: string, h: number) => `Inkl. ${cr} + Hosting für ${h} Shops`,
    proExtra: 'Zusätzlich',
    proWin: (d: string) => `Pro ist am günstigsten, um ${d} USD im Monat.`,
    proNote: 'Pro ist noch nicht erhältlich. Ein Klick zeigt uns nur Ihr Interesse. Sie zahlen nichts.',
    proCta: 'Ich interessiere mich für Pro',
    proThanks: 'Danke, wir haben Ihr Interesse notiert. Bis Pro startet, können Sie Credits kaufen.',
    title: 'Wann lohnt sich Agency?',
    sub: 'Geben Sie Ihren Monat ein und vergleichen Sie drei Wege.',
    presets: { freelancer: 'Freelancer', studio: 'Kleines Studio', agency: 'Agentur' },
    presetsLabel: 'Ein typischer Monat',
    fields: {
      stores: ['Neue Shops', 'generiert oder umgezogen'],
      edits: ['Änderungen im Chat', '1 Credit pro Änderung'],
      photos: ['Werbefotos', 'Qads'],
      videos: ['Werbevideos', 'Qads, jedes einzeln'],
      reviews: ['Prüfungen durch 20 Agenten', 'Qgent'],
      hosted: ['Shops im Hosting', ''],
    } as Record<Field, [string, string]>,
    hostingHint: (usdM: string) => `${usdM} USD / Shop / Monat`,
    perMonth: 'pro Monat',
    seconds: 'Länge',
    quality: 'Qualität',
    preview: 'Vorschau 720p',
    final: 'Final 1080p',
    less: (l: string) => `Weniger: ${l}`,
    more: (l: string) => `Mehr: ${l}`,
    creditsWay: 'Credits + Hosting',
    agencyWay: 'Agency',
    credits: (n: number) => `${n.toLocaleString('de-DE')} ${n === 1 ? 'Credit' : 'Credits'}`,
    hosting: (n: number) => `Hosting für ${n} ${n === 1 ? 'Shop' : 'Shops'}`,
    packs: 'Pakete',
    yearly: 'Bei jährlicher Zahlung',
    perMo: '/ Monat',
    agencyIncl: 'Alles oben inklusive (Fair Use)',
    nothing: 'Geben Sie ein, was Sie im Monat machen.',
    creditsWin: (d: string) => `Credits sind am günstigsten, um ${d} USD im Monat.`,
    agencyWin: (d: string) => `Agency ist am günstigsten, um ${d} USD im Monat.`,
    equal: 'Beide Wege kosten gleich viel.',
    factor: (f: string) => `Agency lohnt sich bei etwa ${f}× Ihrem Umfang.`,
    factorAgency: 'Den Break-even haben Sie hinter sich.',
    breakTitle: (usdA: string) => `Agency für ${usdA} USD im Monat = der Preis für`,
    breakUnits: {
      finalVideos: (n: number) => (n === 1 ? 'finales 5-s-Video' : 'finale 5-s-Videos'),
      stores: (n: number) => (n === 1 ? 'neuen Shop' : 'neue Shops'),
      hosted: (n: number) => (n === 1 ? 'Shop im Hosting' : 'Shops im Hosting'),
    },
    or: 'oder',
    fair: (what: string) => `Achtung: so viele ${what} liegen über dem Fair Use von Agency (${AGENCY_FAIR_USE.generationsPerDay} Shops, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s Video und ${AGENCY_FAIR_USE.qadsPhotosPerDay} Fotos pro Tag).`,
    fairWhat: { generations: 'Shops', videoSeconds: 'Sekunden Video', photos: 'Fotos' },
    buyCredits: 'Credits kaufen',
    fine: 'Günstigste Paketkombination ohne Aktion, Hosting monatlich. Preise in USD.',
    approx: () => '',
  },
  ru: {
    proWay: 'Pro',
    proSoon: 'скоро',
    proIncl: (cr: string, h: number) => `Включено: ${cr} + хостинг ${h} магазинов`,
    proExtra: 'Дополнительно',
    proWin: (d: string) => `Дешевле всего Pro, на ${d} USD в месяц.`,
    proNote: 'Pro пока нельзя купить. Нажатие лишь покажет нам ваш интерес. Вы ничего не платите.',
    proCta: 'Мне интересен Pro',
    proThanks: 'Спасибо, мы учли ваш интерес. Пока Pro не запущен, можно купить кредиты.',
    title: 'Когда выгоден Agency?',
    sub: 'Укажите объём работы за месяц и сравните три варианта.',
    presets: { freelancer: 'Фрилансер', studio: 'Небольшая студия', agency: 'Агентство' },
    presetsLabel: 'Типичный месяц',
    fields: {
      stores: ['Новые магазины', 'созданные или перенесённые'],
      edits: ['Правки в чате', '1 кредит за правку'],
      photos: ['Рекламные фото', 'Qads'],
      videos: ['Рекламные видео', 'Qads, каждое отдельно'],
      reviews: ['Проверки 20 агентами', 'Qgent'],
      hosted: ['Магазины на хостинге', ''],
    } as Record<Field, [string, string]>,
    hostingHint: (usdM: string) => `${usdM} USD / магазин / месяц`,
    perMonth: 'в месяц',
    seconds: 'Длина',
    quality: 'Качество',
    preview: 'Превью 720p',
    final: 'Финал 1080p',
    less: (l: string) => `Меньше: ${l}`,
    more: (l: string) => `Больше: ${l}`,
    creditsWay: 'Кредиты + хостинг',
    agencyWay: 'Agency',
    credits: (n: number) => `${n.toLocaleString('ru-RU').replace(/\s/g, ' ')} ${ruPlural(n, 'кредит', 'кредита', 'кредитов')}`,
    hosting: (n: number) => `Хостинг ${n} ${ruPlural(n, 'магазина', 'магазинов', 'магазинов')}`,
    packs: 'пакеты',
    yearly: 'При оплате за год',
    perMo: '/ мес.',
    agencyIncl: 'Всё перечисленное включено (fair use)',
    nothing: 'Укажите, что вы делаете за месяц.',
    creditsWin: (d: string) => `Дешевле всего кредиты, на ${d} USD в месяц.`,
    agencyWin: (d: string) => `Дешевле всего Agency, на ${d} USD в месяц.`,
    equal: 'Оба варианта стоят одинаково.',
    factor: (f: string) => `Agency окупится при объёме примерно в ${f} раза больше.`,
    factorAgency: 'Точка окупаемости уже пройдена.',
    breakTitle: (usdA: string) => `Agency за ${usdA} USD в месяц = цена`,
    breakUnits: {
      finalVideos: (n: number) => ruPlural(n, 'финального видео 5 с', 'финальных видео 5 с', 'финальных видео 5 с'),
      stores: (n: number) => ruPlural(n, 'нового магазина', 'новых магазинов', 'новых магазинов'),
      hosted: (n: number) => ruPlural(n, 'магазина на хостинге', 'магазинов на хостинге', 'магазинов на хостинге'),
    },
    or: 'или',
    fair: (what: string) => `Внимание: столько ${what} превышает fair use Agency (${AGENCY_FAIR_USE.generationsPerDay} магазинов, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} с видео и ${AGENCY_FAIR_USE.qadsPhotosPerDay} фото в день).`,
    fairWhat: { generations: 'магазинов', videoSeconds: 'секунд видео', photos: 'фото' },
    buyCredits: 'Купить кредиты',
    fine: 'Самая дешёвая комбинация пакетов без акций, хостинг помесячно. Цены в USD.',
    approx: () => '',
  },
}

const BREAK = breakEvenUnits()

// One price breakdown: a label on the left, the amount (USD) on the right, row under row.
function Lines({ rows }: { rows: Array<false | [string, string]> }) {
  const list = rows.filter((x): x is [string, string] => !!x)
  return (
    <dl className="ac-lines">
      {list.map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  )
}
const packs = (items: Array<{ count: number; label: string }>) => items.map((m) => `${m.count}× ${m.label}`).join(' + ')

export function AgencyCalc({ locale = 'cs' }: { locale?: Locale }) {
  const c = COPY[locale]
  const id = useId()
  const [input, setInput] = useState<MonthInput>(cleanMonth(MONTH_PRESETS[1].input))
  const [preset, setPreset] = useState<string | null>(MONTH_PRESETS[1].id)
  const r = useMemo(() => agencyCalc(input), [input])
  const money = (cents: number) => (locale === 'en' ? usdEn(cents) : usd(cents))
  const whole = (cents: number) => Math.round(cents / 100).toLocaleString(NUMBER_LOCALE[locale]).replace(/\s/g, ' ')
  const set = (patch: Partial<MonthInput>) => {
    setPreset(null)
    setInput((v) => cleanMonth({ ...v, ...patch }))
  }
  const max = Math.max(r.creditsWayCents, r.pro.cents, r.agencyMonthlyCents, 1)
  // Pro interest test (owner 2026-12-17): once per page when Pro first comes out cheapest, and the click.
  const [proSent, setProSent] = useState(false)
  const viewSent = useRef(false)
  const sendInterest = (event: 'view' | 'click') =>
    fetch('/api/pricing/interest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'pro', event, locale, credits: r.credits, hosted: input.hosted }),
      keepalive: true,
    }).catch(() => {})
  useEffect(() => {
    if (r.best !== 'pro' || viewSent.current) return
    viewSent.current = true
    void sendInterest('view')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.best])
  const others = Math.min(r.creditsWayCents, r.agencyMonthlyCents)
  const empty = r.creditsWayCents === 0
  const factor = r.breakEvenFactor
  const factorText = factor == null ? '' : factor >= 10 ? String(Math.round(factor)) : factor.toFixed(1).replace('.', locale === 'en' ? '.' : ',')

  return (
    <section className="ac glass" aria-labelledby={`${id}-h`}>
      <div className="ac-head">
        <h3 id={`${id}-h`}>{c.title}</h3>
        <p>{c.sub}</p>
      </div>

      <div className="ac-in">
        <div className="ac-presets" role="group" aria-label={c.presetsLabel}>
          {MONTH_PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => { setInput(cleanMonth(p.input)); setPreset(p.id) }}>
              {c.presets[p.id]}
            </button>
          ))}
        </div>
        <div className="ac-rows">
          {FIELDS.map((f) => {
            const [label, hint0] = c.fields[f]
            const hint = f === 'hosted' ? c.hostingHint(money(Math.round(HOSTING_MONTHLY_USD * 100))) : hint0
            const v = input[f]
            return (
              <div className="ac-row" key={f}>
                <label htmlFor={`${id}-${f}`}>
                  <span>{label}</span>
                  <small>{hint}</small>
                </label>
                <div className="ac-step">
                  <button type="button" aria-label={c.less(label)} onClick={() => set({ [f]: v - STEP[f] })} disabled={v <= 0}>−</button>
                  <input
                    id={`${id}-${f}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MONTH_LIMITS[f]}
                    value={v}
                    onChange={(e) => set({ [f]: e.target.value })}
                  />
                  <button type="button" aria-label={c.more(label)} onClick={() => set({ [f]: v + STEP[f] })} disabled={v >= MONTH_LIMITS[f]}>+</button>
                </div>
                {f === 'videos' && v > 0 && (
                  <div className="ac-video">
                    <div className="ac-seg" role="group" aria-label={c.seconds}>
                      {CALC_SECONDS.map((s) => (
                        <button key={s} type="button" aria-pressed={input.videoSeconds === s} onClick={() => set({ videoSeconds: s })}>{s} s</button>
                      ))}
                    </div>
                    <div className="ac-seg" role="group" aria-label={c.quality}>
                      <button type="button" aria-pressed={input.videoQuality === 'preview'} onClick={() => set({ videoQuality: 'preview' })}>{c.preview}</button>
                      <button type="button" aria-pressed={input.videoQuality === 'final'} onClick={() => set({ videoQuality: 'final' })}>{c.final}</button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="ac-out" aria-live="polite">
        {empty ? (
          <p className="ac-verdict">{c.nothing}</p>
        ) : (
          <>
            <div className={r.best === 'credits' ? 'ac-bar ac-win' : 'ac-bar'}>
              <div className="ac-bar-h">
                <span>{c.creditsWay}</span>
                <b>{money(r.creditsWayCents)} USD<small>{c.approx(r.creditsWayCents / 100)}</small></b>
              </div>
              <div className="ac-track"><i style={{ width: `${(r.creditsWayCents / max) * 100}%` }} /></div>
              <Lines rows={[
                r.credits > 0 && [`${c.credits(r.credits)} → ${packs(r.mix.items)}`, money(r.mix.priceCents)],
                r.hostingCents > 0 && [c.hosting(input.hosted), money(r.hostingCents)],
              ]} />
            </div>
            <div className={r.best === 'pro' ? 'ac-bar ac-pro ac-win' : 'ac-bar ac-pro'}>
              <div className="ac-bar-h">
                <span>{c.proWay} <em className="ac-soon">{c.proSoon}</em></span>
                <b>{money(r.pro.cents)} USD<small>{c.approx(r.pro.cents / 100)}</small></b>
              </div>
              <div className="ac-track"><i style={{ width: `${(r.pro.cents / max) * 100}%` }} /></div>
              <Lines rows={[
                [c.proIncl(c.credits(PRO_PLAN.credits), PRO_PLAN.hostedStores), money(PRO_PLAN.monthlyUsd * 100)],
                r.pro.extraMix.priceCents > 0 && [`${c.proExtra} ${packs(r.pro.extraMix.items)}`, money(r.pro.extraMix.priceCents)],
                r.pro.extraHostingCents > 0 && [c.hosting(input.hosted - PRO_PLAN.hostedStores), money(r.pro.extraHostingCents)],
              ]} />
            </div>
            <div className={r.best === 'agency' ? 'ac-bar ac-win' : 'ac-bar'}>
              <div className="ac-bar-h">
                <span>{c.agencyWay}</span>
                <b>{money(r.agencyMonthlyCents)} USD<small>{c.approx(r.agencyMonthlyCents / 100)}</small></b>
              </div>
              <div className="ac-track"><i style={{ width: `${(r.agencyMonthlyCents / max) * 100}%` }} /></div>
              <Lines rows={[
                [c.agencyIncl, ''],
                [c.yearly, `${money(r.agencyYearlyMonthCents)} ${c.perMo}`],
              ]} />
            </div>

            {r.best === 'pro' ? (
              <div className="ac-proask">
                <p className="ac-verdict"><strong>{c.proWin(money(others - r.pro.cents))}</strong></p>
                {proSent ? (
                  <p className="ac-thanks" role="status">{c.proThanks}</p>
                ) : (
                  <button type="button" className="ac-interest" onClick={() => { setProSent(true); void sendInterest('click') }}>{c.proCta}</button>
                )}
                <p className="ac-fine">{c.proNote}</p>
              </div>
            ) : (
            <div className="ac-proask">
              <p className="ac-verdict">
                <strong>{r.cheaper === 'credits' ? c.creditsWin(money(-r.agencySavesCents)) : r.cheaper === 'agency' ? c.agencyWin(money(r.agencySavesCents)) : c.equal}</strong>
              </p>
              <p className="ac-fine">{r.cheaper === 'credits' ? c.factor(factorText) : c.factorAgency}</p>
            </div>
            )}
            {r.overFairUse.length > 0 && (
              <p className="ac-fair">{c.fair(r.overFairUse.map((k) => c.fairWhat[k]).join(', '))}</p>
            )}
            {r.best !== 'agency' && <a className="ac-go" href={quanteApp.billing}>{c.buyCredits} →</a>}
          </>
        )}
        <div className="ac-break">
          <p>{c.breakTitle(whole(AGENCY_MONTHLY_USD * 100))}</p>
          <ul>
            {BREAK.map((b) => (
              <li key={b.key}><b>{b.count.toLocaleString(NUMBER_LOCALE[locale]).replace(/\s/g, ' ')}</b><span>{c.breakUnits[b.key](b.count)}</span></li>
            ))}
          </ul>
        </div>
        <p className="ac-fine">{c.fine}</p>
      </div>
    </section>
  )
}
