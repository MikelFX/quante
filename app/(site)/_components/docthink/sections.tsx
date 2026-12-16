import { Button, Card, CheckList, InView, Pill, SectionLabel, SectionTitle, Sub, Timeline, delay } from '@ad/ui'
import { company } from '@/content/assetra/site'
import { docThink as DOCTHINK_RAW, docThinkScreen } from '@/content/assetra/docthink'
import { Phone } from '../ai/sections'
import { ProductClose } from '../products/sections'
import { L, t, tf } from '@/content/assetra/i18n'

// /docthink: DocThink, our AI contract check (content/assetra/docthink.ts). A product of AssetraDigital
// outside Quante, so this page lives on the website like /kapsa and /el-sklad, with the same building
// blocks. The app itself runs on docthink.app (own sign-in and payments): the main CTA leads there; the
// "similar for your company" card leads to the contact form. Screens are the real app, dark theme only
// (that is how the app looks by default), so they stay dark in the website's light theme too.

const appHost = DOCTHINK_RAW.appUrl.replace(/^https?:\/\//, '')

export function DocThinkHero() {
  const docThink = L(DOCTHINK_RAW)
  return (
    <InView className="sec mod-top" initial>
      <div className="w">
        <div className="sh2">
          <div>
            <Pill badge={t(docThink.statusLabel)}>{docThink.hero.tag}</Pill>
            <SectionTitle as="h1">{docThink.name}</SectionTitle>
            <Sub>{docThink.hero.promise}</Sub>
            <p className="lead rv" style={delay(0.15)}>{docThink.hero.lead}</p>
            <div className="ctas rv" style={delay(0.2)}>
              <Button href={docThink.appUrl} variant="pri" beam arrow>{docThink.hero.cta}</Button>
              <Button href={'#' + docThink.hero.secondaryCta.target}>{docThink.hero.secondaryCta.label}</Button>
            </div>
            <CheckList className="rv" delaySec={0.25} items={docThink.hero.checks} />
          </div>
          {/* the app itself stands on the pane: the three screens of the homepage showcase */}
          <div className="br-stage mod-stage rv" style={delay(0.15)}>
            {docThink.showcase.stage.map((id, i) => {
              const p = L(docThinkScreen(id))
              return <Phone key={id} src={p.src} alt={`DocThink: ${p.title}. ${p.text}`} className={['l', 'c', 'r'][i]} />
            })}
          </div>
        </div>
      </div>
    </InView>
  )
}

export function DocThinkSteps() {
  const docThink = L(DOCTHINK_RAW)
  return (
    <InView className="sec" id={docThink.hero.secondaryCta.target}>
      <div className="w">
        <SectionLabel num="01">{docThink.steps.label}</SectionLabel>
        <SectionTitle>{docThink.steps.title}</SectionTitle>
        <Timeline steps={docThink.steps.steps} />
        <ul className="br-shots dt-shots">
          {docThink.screens.map((s, i) => (
            <li key={s.id} className="rv" style={delay(0.06 * i)}>
              <Phone src={s.src} alt={`DocThink: ${s.title}. ${s.text}`} />
              <b>{s.title}</b>
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
        <p className="fine mod-note rv">{docThink.showcase.example}, {t('skutečné obrazovky aplikace.')}</p>
      </div>
    </InView>
  )
}

export function DocThinkFeatures() {
  const docThink = L(DOCTHINK_RAW)
  return (
    <InView className="sec" id="co-umi">
      <div className="w">
        <SectionLabel num="02">{docThink.features.label}</SectionLabel>
        <SectionTitle>{docThink.features.title}</SectionTitle>
        <div className="bento">
          {docThink.features.items.map((f, i) => (
            <Card key={f.title} className="w4" reveal delaySec={0.08 * ((i % 3) + 1)}>
              <div className="ch"><h3>{f.title}</h3><span>{String(i + 1).padStart(2, '0')}</span></div>
              <p className="mod-text">{f.text}</p>
            </Card>
          ))}
        </div>
        <p className="fine mod-note rv">{docThink.honest}</p>
      </div>
    </InView>
  )
}

export function DocThinkFacts() {
  const docThink = L(DOCTHINK_RAW)
  return (
    <InView className="sec" id="stav">
      <div className="w">
        <SectionLabel num="04">{docThink.facts.label}</SectionLabel>
        <SectionTitle>{docThink.facts.title}</SectionTitle>
        <ul className="plist">
          <li><span className="n">{t('Stav')}</span><i /><b>{t(docThink.statusLabel)}</b></li>
          <li><span className="n">{t('Aplikace')}</span><i /><b><a href={docThink.appUrl}>{appHost}</a></b></li>
          <li><span className="n">{t('Zařízení')}</span><i /><b>{t('Mobil, tablet, počítač')}</b></li>
          <li><span className="n">{t('Cena')}</span><i /><b>{docThink.facts.price}</b></li>
        </ul>
        <p className="fine">{docThink.facts.note} {tf('{name} je produkt {company}', { name: docThink.name, company: company.name })}.</p>
      </div>
    </InView>
  )
}

/** „Chci podobné“ (fills the contact form below), our other products, and the form itself. */
export function DocThinkEnd() {
  return <ProductClose slug="docthink" num="05" />
}

