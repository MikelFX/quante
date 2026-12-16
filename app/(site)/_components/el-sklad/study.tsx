import { Button, InView, Pill, SectionLabel, SectionTitle, Sub, Timeline, delay } from '@ad/ui'
import { elSklad as EL_SKLAD, elSkladScreen } from '@/content/assetra/el-sklad'
import { elSkladStudy } from '@/content/assetra/el-sklad-studie'
import { L, t } from '@/content/assetra/i18n'
import { StudyMetrics } from './study-parts'
import { Phone } from '../ai/sections'
import { ProductClose } from '../products/sections'
import { SimilarCta } from '../products/SimilarCta'
import { productBySlug } from '@/content/assetra/products'
import type { ReactElement } from 'react'


// /el-sklad/pripadova-studie: El. Sklad in a real warehouse (content/assetra/el-sklad-studie.ts). Sections
// without confirmed content (problem, results, quote) are not rendered, never a placeholder. Styles .cs-*
// at the end of packages/ui/styles/hrana.css. The customer is never named.

const n = (k: number) => String(k).padStart(2, '0')

function StudyHero() {
  const s = L(elSkladStudy)
  const elSklad = L(EL_SKLAD)
  const similar = productBySlug('el-sklad')!
  return (
    <InView className="sec mod-top" initial>
      <div className="w">
        <div className="sh2">
          <div>
            <Pill badge={t(elSklad.statusLabel)}>{s.label} · {s.client}</Pill>
            <SectionTitle as="h1">{s.title}</SectionTitle>
            <Sub>{s.lead}</Sub>
            <div className="ctas rv" style={delay(0.2)}>
              <SimilarCta need={similar.need} message={t(similar.similar)} label={elSklad.hero.cta} beam />
              <Button href={elSklad.path}>{t('Více o El. Skladu')}</Button>
            </div>
          </div>
          <div className="br-stage mod-stage rv" style={delay(0.15)}>
            {s.built.screens.map((id, i) => {
              const p = L(elSkladScreen(id))
              return <Phone key={id} src={p.src} dark={p.dark} alt={`El. Sklad: ${p.title}. ${p.text}`} className={['l', 'c', 'r'][i]} />
            })}
          </div>
        </div>
        <StudyMetrics />
      </div>
    </InView>
  )
}

export function ElSkladStudyPage() {
  const s = L(elSkladStudy)
  const sections: { id: string; el: (num: string) => ReactElement }[] = []
  if (s.problem.text) {
    sections.push({ id: 'vychozi-stav', el: (num) => (
      <InView className="sec" id="vychozi-stav" key="p">
        <div className="w cs-prose">
          <SectionLabel num={num}>{s.problem.label}</SectionLabel>
          <SectionTitle>{s.problem.title}</SectionTitle>
          <Sub>{s.problem.text}</Sub>
        </div>
      </InView>
    ) })
  }
  sections.push({ id: 'reseni', el: (num) => (
    <InView className="sec" id="reseni" key="b">
      <div className="w cs-prose">
        <SectionLabel num={num}>{s.built.label}</SectionLabel>
        <SectionTitle>{s.built.title}</SectionTitle>
        <Sub>{s.built.text}</Sub>
      </div>
    </InView>
  ) })
  sections.push({ id: 'vyvoj', el: (num) => (
    <InView className="sec" id="vyvoj" key="t">
      <div className="w">
        <SectionLabel num={num}>{s.timeline.label}</SectionLabel>
        <SectionTitle>{s.timeline.title}</SectionTitle>
        <Timeline steps={s.timeline.steps} />
      </div>
    </InView>
  ) })
  if (s.results.items.length || s.quote) {
    sections.push({ id: 'vysledky', el: (num) => (
      <InView className="sec" id="vysledky" key="r">
        <div className="w">
          <SectionLabel num={num}>{s.results.label}</SectionLabel>
          <SectionTitle>{s.results.title}</SectionTitle>
          {s.results.items.length > 0 && (
            <ul className="cs-ba">
              {s.results.items.map((r, i) => (
                <li key={r.title} className="glass rv" style={delay(0.06 * i)}>
                  <b>{r.title}</b>
                  <span className="cs-b"><i>{t('Před')}</i>{r.before}</span>
                  <span className="cs-a"><i>{t('Teď')}</i>{r.after}</span>
                </li>
              ))}
            </ul>
          )}
          {s.quote && (
            <figure className="cs-q glass rv">
              <blockquote>{s.quote.text}</blockquote>
              <figcaption>{s.quote.who}</figcaption>
            </figure>
          )}
        </div>
      </InView>
    ) })
  }
  return (
    <>
      <StudyHero />
      {sections.map((x, i) => x.el(n(i + 1)))}
      <InView className="sec cs-src">
        <div className="w"><p className="fine">{s.results.note} {t('Obrazovky ukazují aplikaci s ukázkovými daty, ne data zákazníka.')}</p></div>
      </InView>
      <ProductClose slug="el-sklad" num={n(sections.length + 1)} />
    </>
  )
}
