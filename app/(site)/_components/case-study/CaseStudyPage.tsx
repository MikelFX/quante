import { Button, CheckList, InView, Pill, SectionLabel, SectionTitle, Sub, Timeline, delay } from '@ad/ui'
import { studySections, type CaseStudy } from '@/content/assetra/case-studies'
import { productBySlug } from '@/content/assetra/products'
import { L, t } from '@/content/assetra/i18n'
import { StudyMetrics } from './parts'
import { Phone } from '../ai/sections'
import { Contact } from '../home/sections'
import { SimilarCta } from '../products/SimilarCta'
import type { ReactElement } from 'react'

// One page for every case study (content/assetra/case-studies.ts). Sections without confirmed content
// (problem, results, quote) are not rendered, never a placeholder. „Pro vás“ invites businesses like the
// customer: its button fills the contact form at the end with the product's need + the study's message.
// Styles .cs-* at the end of packages/ui/styles/hrana.css. The customer is never named.

const n = (k: number) => String(k).padStart(2, '0')

export function CaseStudyPage({ study }: { study: CaseStudy }) {
  const s = L(study)
  const product = productBySlug(study.product)!
  const need = product.need
  const ids = studySections(study)
  const el: Record<(typeof ids)[number], (num: string) => ReactElement> = {
    'vychozi-stav': (num) => (
      <InView className="sec" id="vychozi-stav" key="p">
        <div className="w cs-prose">
          <SectionLabel num={num}>{s.problem.label}</SectionLabel>
          <SectionTitle>{s.problem.title}</SectionTitle>
          <Sub>{s.problem.text}</Sub>
        </div>
      </InView>
    ),
    reseni: (num) => (
      <InView className="sec" id="reseni" key="b">
        <div className="w cs-prose">
          <SectionLabel num={num}>{s.built.label}</SectionLabel>
          <SectionTitle>{s.built.title}</SectionTitle>
          <Sub>{s.built.text}</Sub>
        </div>
      </InView>
    ),
    vyvoj: (num) => (
      <InView className="sec" id="vyvoj" key="t">
        <div className="w">
          <SectionLabel num={num}>{s.timeline.label}</SectionLabel>
          <SectionTitle>{s.timeline.title}</SectionTitle>
          <Timeline steps={s.timeline.steps} />
        </div>
      </InView>
    ),
    vysledky: (num) => (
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
    ),
    'pro-vas': (num) => (
      <InView className="sec" id="pro-vas" key="c">
        <div className="w">
          <div className="cs-cta glass rv">
            <div>
              <SectionLabel num={num}>{t('Pro vás')}</SectionLabel>
              <SectionTitle>{s.cta.title}</SectionTitle>
              <Sub>{s.cta.text}</Sub>
              <div className="ctas">
                <SimilarCta need={need} message={s.cta.message} label={s.cta.label} />
                <Button href={s.productPath}>{s.cta.more}</Button>
              </div>
            </div>
            <div>
              <p className="cs-for">{t('Hodí se hlavně pro')}</p>
              <CheckList items={s.cta.bullets} className="cs-checks" />
            </div>
          </div>
        </div>
      </InView>
    ),
  }
  return (
    <>
      <InView className="sec mod-top" initial>
        <div className="w">
          <div className="sh2">
            <div>
              <Pill badge={s.status}>{s.label} · {s.client}</Pill>
              <SectionTitle as="h1">{s.title}</SectionTitle>
              <Sub>{s.lead}</Sub>
              <div className="ctas rv" style={delay(0.2)}>
                <SimilarCta need={need} message={s.cta.message} label={s.cta.label} beam />
                <Button href={s.productPath}>{s.cta.more}</Button>
              </div>
            </div>
            <div className="br-stage mod-stage rv" style={delay(0.15)}>
              {s.shots.map((p, i) => <Phone key={p.src} src={p.src} dark={p.dark} alt={`${s.productName}: ${p.title}. ${p.text}`} className={['l', 'c', 'r'][i]} />)}
            </div>
          </div>
          <StudyMetrics items={s.metrics} />
        </div>
      </InView>
      {ids.map((id, i) => el[id](n(i + 1)))}
      <InView className="sec cs-src">
        <div className="w"><p className="fine">{s.results.note} {t('Obrazovky ukazují aplikaci s ukázkovými daty, ne data zákazníka.')}</p></div>
      </InView>
      <Contact num={n(ids.length + 1)} />
    </>
  )
}
