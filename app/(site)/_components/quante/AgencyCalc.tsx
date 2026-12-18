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
    proIncl: (cr: string, h: number) => `${cr} a hosting ${h} obchodů měsíčně v ceně`,
    proExtra: 'navíc',
    proWin: (d: string) => `Nejvýhodnější by pro vás byl Pro: ušetříte ${d} USD měsíčně proti další nejlevnější možnosti.`,
    proNote: 'Pro zatím nejde koupit. Kliknutím nám jen dáte vědět, že by se vám hodil. Nic neplatíte a nic nevyplňujete.',
    proCta: 'Mám zájem o Pro',
    proThanks: 'Díky, zájem jsme si zapsali. Než Pro spustíme, kupte si klidně kredity.',
    title: 'Kdy se vyplatí Agency?',
    sub: 'Zadejte, kolik toho za měsíc uděláte. Spočítáme cenu s kredity a hostingem a porovnáme ji s Agency.',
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
    hostingHint: (usdM: string) => `${usdM} USD měsíčně za obchod`,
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
    hosting: (n: number) => `hosting ${n} ${plural(n, 'obchodu', 'obchodů', 'obchodů')}`,
    packs: 'balíčky',
    yearly: (p: string) => `ročně vychází na ${p} USD měsíčně`,
    agencyIncl: 'vše výše v ceně, fair use',
    nothing: 'Zadejte, co za měsíc děláte.',
    creditsWin: (d: string) => `Teď vám vyjdou levněji kredity, o ${d} USD měsíčně.`,
    agencyWin: (d: string) => `Agency vám ušetří ${d} USD měsíčně.`,
    equal: 'Obě cesty vyjdou stejně.',
    factor: (f: string) => `Agency se vám vyplatí, až budete dělat zhruba ${f}× víc než teď.`,
    factorAgency: 'Bod zvratu máte za sebou.',
    breakTitle: (usdA: string) => `Agency za ${usdA} USD odpovídá měsíčně třeba`,
    breakUnits: {
      finalVideos: (n: number) => `${n} finálním 5s videím`,
      stores: (n: number) => `${n} novým e-shopům`,
      hosted: (n: number) => `${n} obchodům na hostingu`,
    },
    or: 'nebo',
    fair: (what: string) => `Pozor: tolik ${what} přesahuje fair use Agency (${AGENCY_FAIR_USE.generationsPerDay} e-shopů, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s videa a ${AGENCY_FAIR_USE.qadsPhotosPerDay} fotek denně).`,
    fairWhat: { generations: 'e-shopů', videoSeconds: 'sekund videa', photos: 'fotek' },
    buyCredits: 'Koupit kredity',
    fine: 'Kredity počítáme nejlevnější kombinací balíčků bez časově omezené akce, hosting měsíční. Ceny v USD, Kč orientačně.',
    approx: (u: number) => ` ≈ ${approxCzk(u)}`,
  },
  en: {
    proWay: 'Pro',
    proSoon: 'coming soon',
    proIncl: (cr: string, h: number) => `${cr} and hosting for ${h} stores a month included`,
    proExtra: 'extra',
    proWin: (d: string) => `Pro would suit you best: it saves ${d} USD a month against the next cheapest way.`,
    proNote: "Pro isn't for sale yet. Clicking only tells us you'd use it. You pay nothing and fill in nothing.",
    proCta: "I'm interested in Pro",
    proThanks: "Thanks, we've noted your interest. Until Pro launches, credits work just fine.",
    title: 'When does Agency pay off?',
    sub: 'Enter how much you do in a month. We price it with credits and hosting and compare it with Agency.',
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
    hostingHint: (usdM: string) => `${usdM} USD a month per store`,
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
    hosting: (n: number) => `hosting for ${n} ${n === 1 ? 'store' : 'stores'}`,
    packs: 'packs',
    yearly: (p: string) => `paid yearly: ${p} USD a month`,
    agencyIncl: 'all of the above included, fair use',
    nothing: 'Enter what you do in a month.',
    creditsWin: (d: string) => `Credits are cheaper for you now, by ${d} USD a month.`,
    agencyWin: (d: string) => `Agency saves you ${d} USD a month.`,
    equal: 'Both ways cost the same.',
    factor: (f: string) => `Agency pays off once you do about ${f}× more than now.`,
    factorAgency: 'You are past the break-even point.',
    breakTitle: (usdA: string) => `Agency at ${usdA} USD equals, per month, e.g.`,
    breakUnits: {
      finalVideos: (n: number) => `${n} final 5 s videos`,
      stores: (n: number) => `${n} new stores`,
      hosted: (n: number) => `${n} stores on hosting`,
    },
    or: 'or',
    fair: (what: string) => `Note: that many ${what} is over Agency's fair use (${AGENCY_FAIR_USE.generationsPerDay} stores, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s of video and ${AGENCY_FAIR_USE.qadsPhotosPerDay} photos a day).`,
    fairWhat: { generations: 'stores', videoSeconds: 'seconds of video', photos: 'photos' },
    buyCredits: 'Buy credits',
    fine: 'Credits are priced as the cheapest mix of packs without the time-limited offer; hosting monthly. Prices in USD.',
    approx: () => '',
  },
  de: {
    proWay: 'Pro',
    proSoon: 'in Vorbereitung',
    proIncl: (cr: string, h: number) => `${cr} und Hosting für ${h} Shops pro Monat inklusive`,
    proExtra: 'zusätzlich',
    proWin: (d: string) => `Am günstigsten wäre für Sie Pro: ${d} USD pro Monat weniger als der nächstgünstige Weg.`,
    proNote: 'Pro ist noch nicht erhältlich. Mit dem Klick sagen Sie uns nur, dass Sie es nutzen würden. Sie zahlen nichts und füllen nichts aus.',
    proCta: 'Ich interessiere mich für Pro',
    proThanks: 'Danke, wir haben Ihr Interesse notiert. Bis Pro startet, können Sie Credits kaufen.',
    title: 'Wann lohnt sich Agency?',
    sub: 'Geben Sie ein, wie viel Sie im Monat machen. Wir rechnen es mit Credits und Hosting und vergleichen es mit Agency.',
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
    hostingHint: (usdM: string) => `${usdM} USD pro Monat und Shop`,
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
    yearly: (p: string) => `bei jährlicher Zahlung ${p} USD pro Monat`,
    agencyIncl: 'alles oben inklusive, Fair Use',
    nothing: 'Geben Sie ein, was Sie im Monat machen.',
    creditsWin: (d: string) => `Credits sind für Sie jetzt günstiger, um ${d} USD im Monat.`,
    agencyWin: (d: string) => `Agency spart Ihnen ${d} USD im Monat.`,
    equal: 'Beide Wege kosten gleich viel.',
    factor: (f: string) => `Agency lohnt sich, sobald Sie etwa ${f}× mehr machen als jetzt.`,
    factorAgency: 'Den Break-even haben Sie hinter sich.',
    breakTitle: (usdA: string) => `Agency für ${usdA} USD entspricht im Monat zum Beispiel`,
    breakUnits: {
      finalVideos: (n: number) => `${n} finalen 5-s-Videos`,
      stores: (n: number) => `${n} neuen Shops`,
      hosted: (n: number) => `${n} Shops im Hosting`,
    },
    or: 'oder',
    fair: (what: string) => `Achtung: so viele ${what} liegen über dem Fair Use von Agency (${AGENCY_FAIR_USE.generationsPerDay} Shops, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s Video und ${AGENCY_FAIR_USE.qadsPhotosPerDay} Fotos pro Tag).`,
    fairWhat: { generations: 'Shops', videoSeconds: 'Sekunden Video', photos: 'Fotos' },
    buyCredits: 'Credits kaufen',
    fine: 'Credits rechnen wir als günstigste Kombination von Paketen ohne zeitlich begrenzte Aktion, Hosting monatlich. Preise in USD.',
    approx: () => '',
  },
  ru: {
    proWay: 'Pro',
    proSoon: 'скоро',
    proIncl: (cr: string, h: number) => `${cr} и хостинг ${h} магазинов в месяц включены`,
    proExtra: 'дополнительно',
    proWin: (d: string) => `Вам больше всего подошёл бы Pro: на ${d} USD в месяц дешевле следующего варианта.`,
    proNote: 'Pro пока нельзя купить. Нажав кнопку, вы просто сообщите нам, что он вам нужен. Вы ничего не платите и ничего не заполняете.',
    proCta: 'Мне интересен Pro',
    proThanks: 'Спасибо, мы учли ваш интерес. Пока Pro не запущен, можно купить кредиты.',
    title: 'Когда выгоден Agency?',
    sub: 'Укажите, сколько работы у вас в месяц. Мы посчитаем цену с кредитами и хостингом и сравним её с Agency.',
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
    hostingHint: (usdM: string) => `${usdM} USD в месяц за магазин`,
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
    hosting: (n: number) => `хостинг ${n} ${ruPlural(n, 'магазина', 'магазинов', 'магазинов')}`,
    packs: 'пакеты',
    yearly: (p: string) => `при оплате за год ${p} USD в месяц`,
    agencyIncl: 'всё перечисленное включено, fair use',
    nothing: 'Укажите, что вы делаете за месяц.',
    creditsWin: (d: string) => `Сейчас вам выгоднее кредиты, на ${d} USD в месяц.`,
    agencyWin: (d: string) => `Agency сэкономит вам ${d} USD в месяц.`,
    equal: 'Оба варианта стоят одинаково.',
    factor: (f: string) => `Agency окупится, когда объём работы вырастет примерно в ${f} раза.`,
    factorAgency: 'Точка окупаемости уже пройдена.',
    breakTitle: (usdA: string) => `Agency за ${usdA} USD в месяц соответствует, например,`,
    breakUnits: {
      finalVideos: (n: number) => `${n} финальным видео по 5 с`,
      stores: (n: number) => `${n} новым магазинам`,
      hosted: (n: number) => `${n} магазинам на хостинге`,
    },
    or: 'или',
    fair: (what: string) => `Внимание: столько ${what} превышает fair use Agency (${AGENCY_FAIR_USE.generationsPerDay} магазинов, ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} с видео и ${AGENCY_FAIR_USE.qadsPhotosPerDay} фото в день).`,
    fairWhat: { generations: 'магазинов', videoSeconds: 'секунд видео', photos: 'фото' },
    buyCredits: 'Купить кредиты',
    fine: 'Кредиты считаем самой дешёвой комбинацией пакетов без ограниченной по времени акции, хостинг помесячно. Цены в USD.',
    approx: () => '',
  },
}

const BREAK = breakEvenUnits()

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
              <p className="ac-detail">
                {r.credits > 0 && <>{c.credits(r.credits)} → {c.packs} {r.mix.items.map((m) => `${m.count}× ${m.label}`).join(' + ')} ({money(r.mix.priceCents)} USD)</>}
                {r.credits > 0 && r.hostingCents > 0 && ' + '}
                {r.hostingCents > 0 && <>{c.hosting(input.hosted)} ({money(r.hostingCents)} USD)</>}
              </p>
            </div>
            <div className={r.best === 'pro' ? 'ac-bar ac-pro ac-win' : 'ac-bar ac-pro'}>
              <div className="ac-bar-h">
                <span>{c.proWay} <em className="ac-soon">{c.proSoon}</em></span>
                <b>{money(r.pro.cents)} USD<small>{c.approx(r.pro.cents / 100)}</small></b>
              </div>
              <div className="ac-track"><i style={{ width: `${(r.pro.cents / max) * 100}%` }} /></div>
              <p className="ac-detail">
                {money(PRO_PLAN.monthlyUsd * 100)} USD · {c.proIncl(c.credits(PRO_PLAN.credits), PRO_PLAN.hostedStores)}
                {r.pro.extraMix.priceCents > 0 && <> + {c.proExtra} {r.pro.extraMix.items.map((m) => `${m.count}× ${m.label}`).join(' + ')} ({money(r.pro.extraMix.priceCents)} USD)</>}
                {r.pro.extraHostingCents > 0 && <> + {c.hosting(input.hosted - PRO_PLAN.hostedStores)} ({money(r.pro.extraHostingCents)} USD)</>}
              </p>
            </div>
            <div className={r.best === 'agency' ? 'ac-bar ac-win' : 'ac-bar'}>
              <div className="ac-bar-h">
                <span>{c.agencyWay}</span>
                <b>{money(r.agencyMonthlyCents)} USD<small>{c.approx(r.agencyMonthlyCents / 100)}</small></b>
              </div>
              <div className="ac-track"><i style={{ width: `${(r.agencyMonthlyCents / max) * 100}%` }} /></div>
              <p className="ac-detail">{c.agencyIncl} · {c.yearly(money(r.agencyYearlyMonthCents))}</p>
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
            <p className="ac-verdict">
              <strong>
                {r.cheaper === 'credits' ? c.creditsWin(money(-r.agencySavesCents)) : r.cheaper === 'agency' ? c.agencyWin(money(r.agencySavesCents)) : c.equal}
              </strong>{' '}
              {r.cheaper === 'credits' ? c.factor(factorText) : c.factorAgency}
            </p>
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
            {BREAK.map((b, i) => (
              <li key={b.key}>{i > 0 && <em>{c.or} </em>}{c.breakUnits[b.key](b.count)}</li>
            ))}
          </ul>
        </div>
        <p className="ac-fine">{c.fine}</p>
      </div>
    </section>
  )
}
