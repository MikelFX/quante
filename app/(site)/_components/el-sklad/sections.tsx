import Image from 'next/image'
import { Button, Card, CheckList, InView, Pill, SectionLabel, SectionTitle, Sub, Timeline, delay } from '@ad/ui'
import { cta, company } from '@/content/assetra/site'
import { elSklad, elSkladScreen } from '@/content/assetra/el-sklad'
import { Phone } from '../ai/sections'
import { ElSkladTour } from './ElSkladTour'

// /el-sklad: El. Sklad, our warehouse app with a barcode scanner (content/assetra/el-sklad.ts). A product
// of AssetraDigital outside Quante, so this page lives on the website like /kapsa. Same building blocks
// as the Kapsa page; only the phone tour (ElSkladTour, .et-* in site.css) is new. No app link and no price:
// it is set up for each warehouse, so every CTA leads to the contact form.

const contactHref = '/#' + cta.target

export function ElSkladHero() {
  return (
    <InView className="sec mod-top" initial>
      <div className="w">
        <div className="sh2">
          <div>
            <Pill badge={elSklad.statusLabel}>{elSklad.hero.tag}</Pill>
            <SectionTitle as="h1">{elSklad.name}</SectionTitle>
            <Sub>{elSklad.hero.promise}</Sub>
            <p className="lead rv" style={delay(0.15)}>{elSklad.hero.lead}</p>
            <div className="ctas rv" style={delay(0.2)}>
              <Button href={contactHref} variant="pri" beam arrow>{elSklad.hero.cta}</Button>
              <Button href={'#' + elSklad.hero.secondaryCta.target}>{elSklad.hero.secondaryCta.label}</Button>
            </div>
            <CheckList className="rv" delaySec={0.25} items={elSklad.hero.checks} />
          </div>
          {/* the app itself stands on the pane: the three screens of the homepage showcase */}
          <div className="br-stage mod-stage rv" style={delay(0.15)}>
            {elSklad.showcase.stage.map((id, i) => {
              const p = elSkladScreen(id)
              return <Phone key={id} src={p.src} dark={p.dark} alt={`El. Sklad: ${p.title}. ${p.text}`} className={['l', 'c', 'r'][i]} />
            })}
          </div>
        </div>
      </div>
    </InView>
  )
}

export function ElSkladTourSection() {
  const t = elSklad.tour
  return (
    <InView className="sec" id={elSklad.hero.secondaryCta.target}>
      <div className="w">
        <SectionLabel num="01">{t.label}</SectionLabel>
        <SectionTitle>{t.title}</SectionTitle>
        <Sub>{t.sub}</Sub>
        <div className="rv" style={delay(0.1)}><ElSkladTour /></div>
        <p className="fine mod-note rv">{t.auto} {elSklad.install}</p>
      </div>
    </InView>
  )
}

export function ElSkladFeatures() {
  return (
    <InView className="sec" id="co-umi">
      <div className="w">
        <SectionLabel num="02">{elSklad.features.label}</SectionLabel>
        <SectionTitle>{elSklad.features.title}</SectionTitle>
        <div className="bento">
          {elSklad.features.items.map((f, i) => (
            <Card key={f.title} className="w4" reveal delaySec={0.08 * ((i % 3) + 1)}>
              <div className="ch"><h3>{f.title}</h3><span>{String(i + 1).padStart(2, '0')}</span></div>
              <p className="mod-text">{f.text}</p>
            </Card>
          ))}
        </div>
      </div>
    </InView>
  )
}

export function ElSkladOffice() {
  const o = elSklad.office
  return (
    <InView className="sec" id="kancelar">
      <div className="w">
        <SectionLabel num="03">{o.label}</SectionLabel>
        <SectionTitle>{o.title}</SectionTitle>
        <Sub>{o.text}</Sub>
        <div className="et-pc rv" style={delay(0.12)}>
          <div className="glow" aria-hidden="true" />
          <div className="pr-br glass">
            <div className="pr-bar" aria-hidden="true"><i /><i /><i /><span>El. Sklad · Sklad 3D</span></div>
            <div className="pr-body et-pc-body">
              <Image className="br-dk" src={o.shot.dark} alt={o.shot.alt} width={1440} height={900} sizes="(max-width: 900px) 92vw, 1100px" />
              <Image className="br-lt" src={o.shot.src} alt="" width={1440} height={900} sizes="(max-width: 900px) 92vw, 1100px" />
            </div>
          </div>
        </div>
      </div>
    </InView>
  )
}

export function ElSkladSteps() {
  return (
    <InView className="sec" id="jak-funguje">
      <div className="w">
        <SectionLabel num="04">{elSklad.steps.label}</SectionLabel>
        <SectionTitle>{elSklad.steps.title}</SectionTitle>
        <Timeline steps={elSklad.steps.steps} />
      </div>
    </InView>
  )
}

export function ElSkladFacts() {
  return (
    <InView className="sec" id="stav">
      <div className="w">
        <SectionLabel num="05">{elSklad.facts.label}</SectionLabel>
        <SectionTitle>{elSklad.facts.title}</SectionTitle>
        <ul className="plist">
          <li><span className="n">Stav</span><i /><b>{elSklad.statusLabel}</b></li>
          <li><span className="n">Zařízení</span><i /><b>Mobil, tablet, počítač</b></li>
          <li><span className="n">Cena</span><i /><b>Po konzultaci</b></li>
        </ul>
        <p className="fine">{elSklad.facts.note} {elSklad.name} je produkt {company.name}.</p>
      </div>
    </InView>
  )
}

export function ElSkladEnd() {
  const { similar, more } = elSklad.end
  return (
    <InView className="paths-sec mod-end">
      <div className="w paths">
        <Card reveal delaySec={0.1} className="path">
          <span className="lbl">{similar.label}</span>
          <h2>{similar.title}</h2>
          <p>{similar.text}</p>
          <Button href={contactHref} variant="pri" arrow>{similar.cta}</Button>
        </Card>
        <Card reveal delaySec={0.2} className="path">
          <span className="lbl">{more.label}</span>
          <h2>{more.title}</h2>
          <p>{more.text}</p>
          <Button href="/#postaveno">{more.cta}</Button>
        </Card>
      </div>
    </InView>
  )
}
