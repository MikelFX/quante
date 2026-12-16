import Link from 'next/link'
import { Button, Card, InView, Pill, SectionLabel, SectionTitle, Sub, delay } from '@ad/ui'
import { quanteApp, quanteHome, type Locale } from '@/content/assetra/modules'
import { agencyFeatures, approxCzk, quanteOffers, quantePricing, quantePricingEn } from '@/content/assetra/quante-pricing'
import { appHref, siteHref } from '@/lib/domains'
import { AgencyCalc } from './AgencyCalc'
import { uiCopy } from './ui-copy'

// „Pro agentury“ (owner 2026-12-16): the Agency plan apart from the credit pricing, so a newcomer
// on the overview is not met with the Agency price. What it includes (agencyFeatures = the app's
// lib/agency-plan.ts), monthly and yearly price (lib/config.ts, PR #61's yearly discount), who it
// is for, the „when does it pay off“ calculator (§13zt) and the same order button as before
// (Billing → Stripe). No price is typed here; the unapproved middle tier is not on the page.
const COPY = {
  cs: {
    back: '← Ceník Quante',
    tag: 'Pro agentury a studia',
    title: 'Agency: obchody pro klienty bez kreditů',
    lead: 'Jeden měsíční tarif pro ty, kdo staví a spravují e-shopy pro víc klientů. Generování, úpravy, reklamy i hosting bez počítání kreditů.',
    toPricing: 'Ceník kreditů',
    monthly: 'Měsíčně',
    perMonth: 'USD měsíčně',
    yearly: 'Ročně',
    perYear: 'USD ročně',
    monthsFree: (n: number) => `${n} měsíce zdarma`,
    save: (usd: string, pct: number) => `Ušetříte ${usd} USD (${pct} %) proti měsíčním platbám.`,
    priceNote: 'Platíte v USD kartou přes Stripe. Zrušit můžete kdykoliv v Billingu.',
    incLbl: 'Co obsahuje',
    incTitle: 'Všechno, co agentura potřebuje',
    fair: (fair: string) => `„Bez kreditů“ platí v rámci fair use: ${fair}. Podrobnosti v`,
    terms: 'obchodních podmínkách',
    whoLbl: 'Pro koho',
    whoTitle: 'Komu se Agency hodí',
    who: [
      { title: 'Agentury a studia', text: 'Stavíte e-shopy klientům a každý měsíc přibývají další. Jeden účet, hromadné generování a export bez značky Quante.' },
      { title: 'Firmy s více značkami', text: 'Každá značka má svůj obchod a své reklamy. Hosting všech obchodů je v ceně.' },
      { title: 'Hodně reklam', text: 'Každý měsíc desítky reklamních videí a fotek v Qads, bez strhávání kreditů za každou.' },
    ],
    notFor: 'Máte jeden nebo dva obchody? Kredity vám vyjdou levněji.',
    notForLink: 'Ceník kreditů',
    calcLbl: 'Kdy se vyplatí',
    calcTitle: 'Spočítejte si svůj měsíc',
    calcSub: 'Kalkulačka porovná cenu s kredity a hostingem s Agency. Ceny bere přímo z účtování.',
    endTitle: 'Objednat Agency',
    endText: 'Objednává se v aplikaci v Billingu, měsíčně nebo ročně. Bez přihlášení vás aplikace nejdřív přihlásí.',
    customTitle: 'Raději na míru?',
    customText: 'Navrhneme, postavíme a spravujeme obchody za vás.',
  },
  en: {
    back: '← Quante pricing',
    tag: 'For agencies and studios',
    title: 'Agency: client stores without credits',
    lead: 'One monthly plan for people who build and run online stores for many clients. Generation, edits, ads and hosting without counting credits.',
    toPricing: 'Credit pricing',
    monthly: 'Monthly',
    perMonth: 'USD a month',
    yearly: 'Yearly',
    perYear: 'USD a year',
    monthsFree: (n: number) => `${n} months free`,
    save: (usd: string, pct: number) => `You save ${usd} USD (${pct}%) against paying monthly.`,
    priceNote: 'Paid in USD by card through Stripe. Cancel any time in Billing.',
    incLbl: 'What’s included',
    incTitle: 'Everything an agency needs',
    fair: (fair: string) => `“Without credits” means within fair use: ${fair}. Details in the`,
    terms: 'Terms',
    whoLbl: 'Who it’s for',
    whoTitle: 'Who Agency suits',
    who: [
      { title: 'Agencies and studios', text: 'You build stores for clients and new ones come every month. One account, batch generation and export without Quante branding.' },
      { title: 'Companies with several brands', text: 'Each brand has its own store and its own ads. Hosting for every store is included.' },
      { title: 'Lots of ads', text: 'Dozens of ad videos and photos in Qads every month, without credits for each one.' },
    ],
    notFor: 'One or two stores? Credits will cost you less.',
    notForLink: 'Credit pricing',
    calcLbl: 'When it pays off',
    calcTitle: 'Work out your month',
    calcSub: 'The calculator compares credits plus hosting with Agency. The prices come straight from billing.',
    endTitle: 'Get Agency',
    endText: 'You order it in the app under Billing, monthly or yearly. If you are signed out, the app signs you in first.',
    customTitle: 'Rather have it built?',
    customText: 'We design, build and run the stores for you.',
  },
}

const thousands = (n: number, locale: Locale) => n.toLocaleString(locale === 'en' ? 'en-US' : 'cs-CZ').replace(/[\s  ]/g, ' ')

export function AgencyPage({ locale = 'cs' }: { locale?: Locale }) {
  const c = COPY[locale]
  const t = uiCopy(locale)
  const p = locale === 'en' ? quantePricingEn : quantePricing
  const o = quanteOffers
  const kc = (usd: number) => (locale === 'cs' ? <span className="agp-kc">{t.approx}&nbsp;{approxCzk(usd)}</span> : null)
  return (
    <>
      <InView className="sec mod-top agp-top" initial>
        <div className="w">
          <Link className="mod-back rv" href={quanteHome('#cenik', locale)}>{c.back}</Link>
          <div className="sh2">
            <div>
              <Pill badge="Agency">{c.tag}</Pill>
              <SectionTitle as="h1">{c.title}</SectionTitle>
              <Sub>{c.lead}</Sub>
              <div className="ctas rv" style={delay(0.2)}>
                <Button href={quanteApp.agency} variant="pri" beam arrow>{t.orderAgency}</Button>
                <Button href={quanteHome('#cenik', locale)}>{c.toPricing}</Button>
              </div>
            </div>
            <div className="agp-price glass rv" style={delay(0.25)} aria-label="Agency">
              <div className="agp-row">
                <span className="agp-k">{c.monthly}</span>
                <p><b>{thousands(p.agency.monthlyUsd, locale)}</b> <span>{c.perMonth}</span></p>
                {kc(p.agency.monthlyUsd)}
              </div>
              <div className="agp-row">
                <span className="agp-k">{c.yearly} <em className="pz-save">−{o.agencySavePct} %</em></span>
                <p><b>{thousands(o.agencyAnnualUsd, locale)}</b> <span>{c.perYear} · {c.monthsFree(o.agencyMonthsFree)}</span></p>
                {kc(o.agencyAnnualUsd)}
                <small>{c.save(thousands(o.agencySaveUsd, locale), o.agencySavePct)}</small>
              </div>
              <p className="agp-note">{c.priceNote}</p>
            </div>
          </div>
        </div>
      </InView>

      <InView className="sec" id="obsah">
        <div className="w">
          <SectionLabel num="01">{c.incLbl}</SectionLabel>
          <SectionTitle liquid={false}>{c.incTitle}</SectionTitle>
          <div className="bento">
            {agencyFeatures(locale).map((f, i, all) => (
              <Card key={f.title} className={i === all.length - 1 && all.length % 3 === 1 ? 'w4 agp-wide' : 'w4'} reveal delaySec={0.08 * ((i % 3) + 1)}>
                <div className="ch"><h3>{f.title}</h3><span>{String(i + 1).padStart(2, '0')}</span></div>
                <p className="mod-text">{f.text}</p>
              </Card>
            ))}
          </div>
          <p className="fine mod-note rv">{c.fair(p.agency.fairUse)} <a href={appHref(locale === 'en' ? '/terms?lang=en' : '/terms')}>{c.terms}</a>.</p>
        </div>
      </InView>

      <InView className="sec" id="pro-koho">
        <div className="w">
          <SectionLabel num="02">{c.whoLbl}</SectionLabel>
          <SectionTitle liquid={false}>{c.whoTitle}</SectionTitle>
          <div className="bento">
            {c.who.map((w, i) => (
              <Card key={w.title} className="w4" reveal delaySec={0.08 * (i + 1)}>
                <div className="ch"><h3>{w.title}</h3></div>
                <p className="mod-text">{w.text}</p>
              </Card>
            ))}
          </div>
          <p className="pz-agency-line agp-not">
            <b>{c.notFor}</b>{' '}
            <Link href={quanteHome('#cenik', locale)}>{c.notForLink}<span aria-hidden="true"> →</span></Link>
          </p>
        </div>
      </InView>

      <InView className="sec" id="kalkulacka">
        <div className="w">
          <SectionLabel num="03">{c.calcLbl}</SectionLabel>
          <SectionTitle liquid={false}>{c.calcTitle}</SectionTitle>
          <Sub>{c.calcSub}</Sub>
          <AgencyCalc locale={locale} />
        </div>
      </InView>

      <InView className="paths-sec mod-end">
        <div className="w paths">
          <div className="card glass spot path rv hr-edge" style={delay(0.1)}>
            <span className="lbl">Agency</span>
            <h2>{c.endTitle}</h2>
            <p>{c.endText}</p>
            <Button href={quanteApp.agency} variant="pri" arrow>{t.orderAgency}</Button>
          </div>
          <div className="card glass spot path rv" style={delay(0.2)}>
            <span className="lbl">{t.forYouLbl}</span>
            <h2>{c.customTitle}</h2>
            <p>{c.customText}</p>
            <Button href={siteHref('/web-eshop#kontakt')} variant="gl">{t.consult}</Button>
          </div>
        </div>
      </InView>
    </>
  )
}
