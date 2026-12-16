import { Button, Card, CheckList, InView, Pill, SectionLabel, SectionTitle, Sub, Timeline, Todo, delay } from '@ad/ui'
import { company } from '@/content/assetra/site'
import { kapsa as KAPSA_RAW, kapsaStatusLabel } from '@/content/assetra/kapsa'
import { Phone } from '../ai/sections'
import { ProductClose } from '../products/sections'
import { L, t, tf } from '@/content/assetra/i18n'

// /kapsa: Kapsa, our AI personal-finance app (content/assetra/kapsa.ts). A product of
// AssetraDigital with its own app, so this page lives on the website, not among the Quante modules.
// Same building blocks as the Quante module pages (ModulePage.tsx): no new styles. Unknown facts
// (the app's address, the price) render as visible [placeholders].

/** Hero CTA: the Kapsa app once its address is known, a visible placeholder until then. */
function AppCta() {
  const kapsa = L(KAPSA_RAW)
  if (kapsa.appUrl) return <Button href={kapsa.appUrl} variant="pri" beam arrow>{kapsa.hero.cta}</Button>
  return (
    <>
      <Button variant="pri" disabled>{kapsa.hero.cta}</Button>
      <Todo>[{t('adresa aplikace Kapsa')}]</Todo>
    </>
  )
}

export function KapsaHero() {
  const kapsa = L(KAPSA_RAW)
  return (
    <InView className="sec mod-top" initial>
      <div className="w">
        <div className="sh2">
          <div>
            <Pill badge={t(kapsaStatusLabel())}>{kapsa.hero.tag}</Pill>
            <SectionTitle as="h1">{kapsa.name}</SectionTitle>
            <Sub>{kapsa.hero.promise}</Sub>
            <p className="lead rv" style={delay(0.15)}>{kapsa.hero.lead}</p>
            <div className="ctas rv" style={delay(0.2)}>
              <AppCta />
              <Button href={'#' + kapsa.hero.secondaryCta.target}>{kapsa.hero.secondaryCta.label}</Button>
            </div>
            <CheckList className="rv" delaySec={0.25} items={kapsa.hero.checks} />
          </div>
          {/* the app itself stands on the pane: the three screens of the homepage showcase */}
          <div className="br-stage mod-stage rv" style={delay(0.15)}>
            {kapsa.showcase.stage.map((p, i) => (
              <Phone key={p.src} src={p.src} dark={'dark' in p ? p.dark : undefined} alt={p.alt} className={['l', 'c', 'r'][i]} />
            ))}
          </div>
        </div>
      </div>
    </InView>
  )
}

export function KapsaFeatures() {
  const kapsa = L(KAPSA_RAW)
  return (
    <InView className="sec" id={kapsa.hero.secondaryCta.target}>
      <div className="w">
        <SectionLabel num="01">{kapsa.features.label}</SectionLabel>
        <SectionTitle>{kapsa.features.title}</SectionTitle>
        <div className="bento">
          {kapsa.features.items.map((f, i) => (
            <Card key={f.title} className="w4" reveal delaySec={0.08 * ((i % 3) + 1)}>
              <div className="ch"><h3>{f.title}</h3><span>{String(i + 1).padStart(2, '0')}</span></div>
              <p className="mod-text">{f.text}</p>
            </Card>
          ))}
        </div>
        <p className="fine mod-note rv">{kapsa.install}</p>
      </div>
    </InView>
  )
}

export function KapsaSteps() {
  const kapsa = L(KAPSA_RAW)
  return (
    <InView className="sec" id="jak-funguje">
      <div className="w">
        <SectionLabel num="02">{kapsa.steps.label}</SectionLabel>
        <SectionTitle>{kapsa.steps.title}</SectionTitle>
        <Timeline steps={kapsa.steps.steps} />
      </div>
    </InView>
  )
}

export function KapsaHonest() {
  const kapsa = L(KAPSA_RAW)
  return (
    <InView className="sec" id="na-rovinu">
      <div className="w">
        <SectionLabel num="03">{kapsa.honest.label}</SectionLabel>
        <SectionTitle>{kapsa.honest.title}</SectionTitle>
        <div className="bento">
          {kapsa.honest.items.map((f, i) => (
            <Card key={f.title} className="w4" reveal delaySec={0.08 * (i + 1)}>
              <div className="ch"><h3>{f.title}</h3></div>
              <p className="mod-text">{f.text}</p>
            </Card>
          ))}
        </div>
      </div>
    </InView>
  )
}

export function KapsaFacts() {
  const kapsa = L(KAPSA_RAW)
  return (
    <InView className="sec" id="stav">
      <div className="w">
        <SectionLabel num="05">{kapsa.facts.label}</SectionLabel>
        <SectionTitle>{kapsa.facts.title}</SectionTitle>
        <ul className="plist">
          <li><span className="n">{t('Stav')}</span><i /><b>{t(kapsaStatusLabel())}</b></li>
          <li>
            <span className="n">{t('Aplikace')}</span><i />
            <b>{kapsa.appUrl ? <a href={kapsa.appUrl}>{kapsa.appUrl.replace(/^https?:\/\//, '')}</a> : <Todo>[{t('adresa aplikace')}]</Todo>}</b>
          </li>
          {/* the price line waits for a price (owner 2026-12-16: no [placeholder] left on the website) */}
          {kapsa.price && <li><span className="n">{t('Cena')}</span><i /><b>{kapsa.price}</b></li>}
        </ul>
        <p className="fine">{kapsa.status === 'dev' ? kapsa.facts.note + ' ' : ''}{tf('{name} je produkt {company}', { name: kapsa.name, company: company.name })}</p>
      </div>
    </InView>
  )
}

/** „Chci podobné“ (fills the contact form below), our other products, and the form itself. */
export function KapsaEnd() {
  return <ProductClose slug="kapsa" num="06" />
}
