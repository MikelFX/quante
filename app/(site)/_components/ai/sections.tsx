import Image from 'next/image'
import { Fragment, type ReactNode } from 'react'
import {
  Button, Card, CharHeading, CheckList, InView, Pill, SectionLabel, SectionTitle, SlotNumber, Sub, Timeline, cx, delay,
} from '@ad/ui'
import { cta as CTA } from '@/content/assetra/site'
import * as AI from '@/content/assetra/ai'
import { kapsa as KAPSA, kapsaStatusLabel } from '@/content/assetra/kapsa'
import { elSklad as EL_SKLAD, elSkladScreen } from '@/content/assetra/el-sklad'
import { docThink as DOCTHINK, docThinkScreen } from '@/content/assetra/docthink'
import { L, t, tf } from '@/content/assetra/i18n'
import { StudyTeaser } from '../case-study/parts'
import { elSkladStudy } from '@/content/assetra/el-sklad-studie'
import { Object3D } from './Object3D'
import { IdeasCalc } from './IdeasCalc'
import { PackageCta } from './PackageCta'
import { SimilarCta } from '../products/SimilarCta'
import { groupProducts, productBySlug, productGroups, type ProductSlug } from '@/content/assetra/products'
import { RenewalCard } from '../pro/sections'
import { WebAudit } from '../pro/WebAudit'
import { renewalPrices } from '@/content/assetra/pro'

/** The homepage's content in the language being rendered (content/assetra/i18n). */
const c = () => L({ cta: CTA, ...AI, kapsa: KAPSA, elSklad: EL_SKLAD, docThink: DOCTHINK })

// Homepage (AI solutions, 2026-10-26). Same building blocks as the web & e-shop page
// (../home/sections.tsx); every service has its own glossy 3D object.

export function AiHero() {
  const { aiHero, cta } = c()
  return (
    <InView className="hero" id="uvod" initial>
      <div className="w hin">
        <div>
          <Pill badge={aiHero.pill.badge}>{aiHero.pill.text}</Pill>
          <CharHeading text={aiHero.title} highlight={t('umělou inteligencí').split(' ')} />
          <p className="lead rv" style={delay(0.55)}>{aiHero.lead}</p>
          <div className="ctas rv" style={delay(0.65)}>
            <Button href={'#' + cta.target} variant="pri" beam arrow>{cta.label}</Button>
            <Button href={'#' + aiHero.secondaryCta.target}>{aiHero.secondaryCta.label}</Button>
          </div>
          <HeroWebPrice />
          <CheckList className="rv" delaySec={0.75} items={aiHero.checks} />
        </div>
        <div className="ai-stage rv" style={delay(0.2)}>
          <Object3D kind="core" size="lg" />
          <Object3D kind="chat" size="sm" sway className="ai-fl f1" />
          <Object3D kind="spark" size="sm" sway className="ai-fl f2" />
          <Object3D kind="grid" size="sm" sway className="ai-fl f3" />
        </div>
      </div>
    </InView>
  )
}

/** Under the hero's checks: our cheapest offer, from the /web-eshop price list (owner 2026-12-21:
 *  „Ceny webu nahoru“). Leads to the „Nový web místo zastaralého“ card right under the products. */
function HeroWebPrice() {
  const p = renewalPrices('Web')
  return (
    <a className="ai-web rv" href="#novy-web" style={delay(0.7)} data-hero-web-price>
      <span>{t('Firemní web')}</span>
      <b>{tf('od {price} Kč měsíčně', { price: p.monthly })}</b>
      <span>{tf('{upfront} předem', { upfront: t(p.upfront) })}</span>
      <i aria-hidden="true">→</i>
    </a>
  )
}

/** „Nový web místo zastaralého“ + the free website check, right under the product names (owner
 *  2026-12-21: the cheapest offer was the fifth section; businesses with an outdated site stay for it). */
export function AiWebOffer() {
  return (
    <InView className="sec rw-sec" id="web-zdarma-navrh">
      <RenewalCard />
      <WebAudit />
    </InView>
  )
}

export function AiServices() {
  const { aiServices } = c()
  return (
    <InView className="sec" id="sluzby">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel>{aiServices.label}</SectionLabel>
            <SectionTitle>{aiServices.title}</SectionTitle>
            <Sub>{aiServices.sub}</Sub>
          </div>
        </div>
      </div>
      <div className="w ai-list">
        {aiServices.items.map((s, i) => (
          <InView as="article" key={s.title} className={cx('ai-row', i % 2 === 1 && 'rev')}>
            <div className="ai-txt rv">
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <ul className="feat">{s.features.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
            <div className="ai-vis rv" style={delay(0.15)}>
              <Object3D kind={s.kind} />
            </div>
          </InView>
        ))}
      </div>
    </InView>
  )
}

/** Indicative packages (owner 2026-12-11): price „od“ + time to a prototype, then the contact form. */
export function AiPackages() {
  const p = c().aiPackages
  return (
    <InView className="sec ai-pk" id="ceny">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel>{p.label}</SectionLabel>
            <SectionTitle>{p.title}</SectionTitle>
            <Sub>{p.sub}</Sub>
          </div>
        </div>
        <div className="plans">
          {p.items.map((it, i) => (
            <article className={cx('plan glass spot rv', it.hot && 'beam')} style={delay(0.08 * i)} key={it.id} data-package={it.id}>
              <div className="plh"><h3>{it.name}</h3><span className={it.hot ? 'hot' : undefined}>{it.tag}</span></div>
              <p className="pk-what">{it.what}</p>
              <div className="price"><span>{t('od')}</span><b><SlotNumber value={it.from} base={0.1 * (i + 1)} /></b><span>{t('Kč')}</span></div>
              <p className="pk-proto"><span>{t('Prototyp')}</span><b>{it.prototype}</b></p>
              <ul className="inc">{it.includes.map((x) => <li key={x}>{x}</li>)}</ul>
              <PackageCta
                label={p.cta}
                need={it.need}
                hot={it.hot}
                message={tf('Zajímá mě balíček „{name}“ (orientačně od {from} Kč). ', { name: it.name, from: it.from })}
              />
            </article>
          ))}
        </div>
        <p className="fine">{p.fine}</p>
        <p className="pk-ws rv">{p.webShop.text} <Button href={p.webShop.href} variant="plain">{p.webShop.label}</Button></p>
      </div>
    </InView>
  )
}

export function AiAudience() {
  const { aiAudience } = c()
  return (
    <InView className="sec" id="pro-koho">
      <div className="w">
        <SectionLabel>{aiAudience.label}</SectionLabel>
        <SectionTitle>{aiAudience.title}</SectionTitle>
        <div className="ai-who">
          {aiAudience.items.map((a, i) => (
            <Card key={a.title} reveal delaySec={0.08 * (i + 1)} className="ai-card">
              <Object3D kind={a.kind} size="sm" />
              <h3>{a.title}</h3>
              <p>{a.text}</p>
            </Card>
          ))}
        </div>
      </div>
    </InView>
  )
}

export function AiIdeas() {
  const { aiIdeas } = c()
  return (
    <InView className="sec" id="napady">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel>{aiIdeas.label}</SectionLabel>
            <SectionTitle>{aiIdeas.title}</SectionTitle>
            <Sub>{aiIdeas.sub}</Sub>
          </div>
        </div>
        <IdeasCalc aiIdeas={aiIdeas} ctaTarget={CTA.target} />
      </div>
    </InView>
  )
}

/** Our own products: a short header, then one showcase section per product (Branka-style).
 *  Split in two groups (owner 2026-12-18): „Hotové“ (live, ready to try) first, then „Ve vývoji“ under
 *  its own small heading. The group of each product comes from its `status` (products.ts), never typed
 *  here: Kapsa moves up by itself once kapsa.status is 'live'. */
export function AiBuilt() {
  const { aiBuilt, kapsa, elSklad, docThink, aiBranka } = c()
  const groups = L(productGroups)
  const showcase: { id: string; slug: ProductSlug; title: string; node: ReactNode }[] = [
    { id: 'kapsa', slug: 'kapsa', title: kapsa.name, node: <AiKapsa key="kapsa" /> },
    { id: 'el-sklad', slug: 'el-sklad', title: elSklad.name, node: <AiElSklad key="el-sklad" /> },
    { id: 'docthink', slug: 'docthink', title: docThink.name, node: <AiDocThink key="docthink" /> },
    { id: 'branka', slug: 'branka', title: aiBranka.title, node: <AiBranka key="branka" /> },
  ]
  const grouped = groupProducts(showcase.map((s) => ({ ...s, status: productBySlug(s.slug)!.status })))
  return (
    <>
      <InView className="sec pr-head" id="postaveno">
        <div className="w">
          <SectionLabel>{aiBuilt.label}</SectionLabel>
          <SectionTitle>{aiBuilt.title}</SectionTitle>
          <Sub>{aiBuilt.sub}</Sub>
          <div className="pr-groups rv">
            {grouped.map(({ group, items }) => (
              <div key={group} className={cx('pr-grp', group === 'dev' && 'pr-grp-dev')}>
                <p className="pr-grp-h"><b>{groups[group].title}</b>{group === 'live' && <span>{groups.live.note}</span>}</p>
                <nav className={cx('pr-jump', group === 'dev' && 'pr-jump-dev')} aria-label={groups[group].title}>
                  {items.map((p) => <a key={p.id} href={'#' + p.id}>{p.title}</a>)}
                </nav>
              </div>
            ))}
          </div>
        </div>
      </InView>
      {grouped.map(({ group, items }) => (
        <Fragment key={group}>
          {group === 'dev' && (
            <InView className="sec pr-head pr-dev-head" id="ve-vyvoji">
              <div className="w">
                <p className="pr-grp-h rv"><b>{groups.dev.title}</b></p>
                <p className="pr-dev-note rv">{groups.dev.note}</p>
              </div>
            </InView>
          )}
          {items.map((p) => p.node)}
        </Fragment>
      ))}
    </>
  )
}

/** Kapsa (content/assetra/kapsa.ts): three phones like Branka with screenshots of the app, four smaller
 *  screens below. Its status badge comes from the data („Ve vývoji“ until it is live). */
function AiKapsa() {
  const { kapsa } = c()
  const sc = kapsa.showcase
  return (
    <InView className="sec pr" id="kapsa">
      <div className="w">
        <div className="br-grid rev">
          <div className="br-txt">
            <p className="br-kick rv">{kapsa.hero.tag}</p>
            <div className="rv" style={delay(0.08)}><h2 className="br-h">{kapsa.name}</h2></div>
            <p className="br-lead rv" style={delay(0.14)}>{kapsa.hero.lead}</p>
            <ul className="feat rv" style={delay(0.2)}>{sc.features.map((f) => <li key={f}>{f}</li>)}</ul>
            <div className="ctas rv" style={delay(0.26)}>
              <Button href={kapsa.path} variant="pri" arrow>{sc.more}</Button>
              {kapsa.appUrl && <Button href={kapsa.appUrl}>{kapsa.hero.cta}</Button>}
            </div>
          </div>
          <div className="br-stage rv" style={delay(0.15)}>
            {sc.stage.map((p, i) => (
              <Phone key={p.src} src={p.src} alt={p.alt} className={['l', 'c', 'r'][i]} />
            ))}
            <span className="pr-badge glass" aria-hidden="true"><i />{t(kapsaStatusLabel())}</span>
          </div>
        </div>
        <ul className="br-shots">
          {sc.screens.map((shot, i) => (
            <li key={shot.src} className="rv" style={delay(0.06 * i)}>
              <Phone src={shot.src} alt={`Kapsa: ${shot.caption}`} />
              <b>{shot.caption}</b>
              <span>{shot.text}</span>
            </li>
          ))}
        </ul>
        <p className="fine br-note rv">{sc.example}. {kapsa.install}</p>
      </div>
    </InView>
  )
}

/** El. Sklad (content/assetra/el-sklad.ts): three phones like Kapsa with screens of the app, four smaller screens below; „Více o El. Skladu“ leads to /el-sklad. */
function AiElSklad() {
  const { elSklad } = c()
  const sc = elSklad.showcase
  return (
    <InView className="sec pr" id="el-sklad">
      <div className="w">
        <div className="br-grid">
          <div className="br-txt">
            <p className="br-kick rv">{elSklad.hero.tag}</p>
            <div className="rv" style={delay(0.08)}><h2 className="br-h">{elSklad.name}</h2></div>
            <p className="br-lead rv" style={delay(0.14)}>{elSklad.hero.lead}</p>
            <ul className="feat rv" style={delay(0.2)}>{sc.features.map((f) => <li key={f}>{f}</li>)}</ul>
            <div className="ctas rv" style={delay(0.26)}>
              <Button href={elSklad.path} variant="pri" arrow>{sc.more}</Button>
              <Button href={elSklad.path + '#' + elSklad.hero.secondaryCta.target}>{elSklad.hero.secondaryCta.label}</Button>
            </div>
          </div>
          <div className="br-stage rv" style={delay(0.15)}>
            {sc.stage.map((id, i) => {
              const p = L(elSkladScreen(id))
              return <Phone key={id} src={p.src} alt={`El. Sklad: ${p.title}. ${p.text}`} className={['l', 'c', 'r'][i]} />
            })}
            <span className="pr-badge glass" aria-hidden="true"><i />{elSklad.statusLabel}</span>
          </div>
        </div>
        <ul className="br-shots">
          {sc.screens.map((id, i) => {
            const shot = L(elSkladScreen(id))
            return (
              <li key={id} className="rv" style={delay(0.06 * i)}>
                <Phone src={shot.src} alt={`El. Sklad: ${shot.title}`} />
                <b>{shot.title}</b>
                <span>{shot.text}</span>
              </li>
            )
          })}
        </ul>
        <p className="fine br-note rv">{sc.example}. {elSklad.install}</p>
        <StudyTeaser study={elSkladStudy} />
      </div>
    </InView>
  )
}

/** DocThink (content/assetra/docthink.ts): three phones like Kapsa with the real app (dark theme, a sample
 *  lease). „Více o DocThinku“ leads to /docthink, the second button straight into the app on docthink.app. */
function AiDocThink() {
  const { docThink } = c()
  const sc = docThink.showcase
  return (
    <InView className="sec pr" id="docthink">
      <div className="w">
        <div className="br-grid">
          <div className="br-txt">
            <p className="br-kick rv">{docThink.hero.tag}</p>
            <div className="rv" style={delay(0.08)}><h2 className="br-h">{docThink.name}</h2></div>
            <p className="br-lead rv" style={delay(0.14)}>{docThink.hero.promise} {docThink.hero.lead}</p>
            <ul className="feat rv" style={delay(0.2)}>{sc.features.map((f) => <li key={f}>{f}</li>)}</ul>
            <div className="ctas rv" style={delay(0.26)}>
              <Button href={docThink.path} variant="pri" arrow>{sc.more}</Button>
              <Button href={docThink.appUrl}>{docThink.hero.cta}</Button>
            </div>
          </div>
          <div className="br-stage rv" style={delay(0.15)}>
            {sc.stage.map((id, i) => {
              const p = L(docThinkScreen(id))
              return <Phone key={id} src={p.src} alt={`DocThink: ${p.title}. ${p.text}`} className={['l', 'c', 'r'][i]} />
            })}
            <span className="pr-badge glass" aria-hidden="true"><i />{docThink.statusLabel}</span>
          </div>
        </div>
        <p className="fine br-note rv">{sc.example}. {docThink.honest}</p>
      </div>
    </InView>
  )
}

/** A phone with a screenshot of our own product (Branka, Kapsa). */
export function Phone({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <span className={cx('br-ph', className)}>
      <Image src={src} alt={alt} width={780} height={1688} sizes="(max-width: 900px) 46vw, 240px" />
    </span>
  )
}

/** Four more Branka screens under the stage (homepage showcase and /produkty/branka). */
export function BrankaShots() {
  const { aiBranka } = c()
  return (
    <ul className="br-shots">
      {aiBranka.screens.map((sc, i) => (
        <li key={sc.src} className="rv" style={delay(0.06 * i)}>
          <Phone src={sc.src} alt={`Branka: ${sc.caption}`} />
          <b>{sc.caption}</b>
          <span>{sc.text}</span>
        </li>
      ))}
    </ul>
  )
}

const brankaRaw = productBySlug('branka')!

/** Branka is one of the products (owner 2026-12-16): no section number of its own, it closes the
 *  products block like Kapsa, El. Sklad and DocThink. */
function AiBranka() {
  const { aiBranka, cta } = c()
  const branka = L(brankaRaw)
  return (
    <InView className="sec pr" id="branka">
      <div className="w">
        <div className="br-grid">
          <div className="br-txt">
            <p className="br-kick rv">{aiBranka.kicker}</p>
            <div className="rv" style={delay(0.08)}><h2 className="br-h">{aiBranka.title}</h2></div>
            <p className="br-lead rv" style={delay(0.14)}>{aiBranka.lead}</p>
            <ul className="feat rv" style={delay(0.2)}>{aiBranka.features.map((f) => <li key={f}>{f}</li>)}</ul>
            <div className="ctas rv" style={delay(0.26)}>
              <Button href={branka.path} variant="pri" arrow>{t('Více o Brance')}</Button>
              <SimilarCta need={branka.need} message={branka.similar} label={t('Chci něco podobného')} variant="gl" arrow={false} />
            </div>
          </div>
          <div className="br-stage rv" style={delay(0.15)}>
            {aiBranka.stage.map((p, i) => (
              <Phone key={p.src} src={p.src} alt={p.alt} className={['l', 'c', 'r'][i]} />
            ))}
          </div>
        </div>
        <BrankaShots />
        <Card reveal className="br-auto">
          <div>
            <h3>{aiBranka.automate.title}</h3>
            <p>{aiBranka.automate.text}</p>
          </div>
          <Button href={'#' + cta.target} variant="pri" beam arrow>{aiBranka.automate.cta}</Button>
        </Card>
      </div>
    </InView>
  )
}

export function AiWebShop() {
  const { aiWebShop } = c()
  return (
    <InView className="sec" id="web-eshop">
      <div className="w">
        <Card reveal className="ai-ws">
          <div>
            <SectionLabel reveal={false}>{aiWebShop.label}</SectionLabel>
            <h2>{aiWebShop.title}</h2>
            <p>{aiWebShop.text}</p>
            <Button href={aiWebShop.href} variant="pri" arrow>{aiWebShop.cta}</Button>
          </div>
          <Object3D kind="shop" />
        </Card>
      </div>
    </InView>
  )
}

export function AiProcess() {
  const { aiSteps } = c()
  return (
    <InView className="sec" id="postup">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel>{aiSteps.label}</SectionLabel>
            <SectionTitle>{aiSteps.title}</SectionTitle>
          </div>
        </div>
        <Timeline steps={aiSteps.steps} />
      </div>
    </InView>
  )
}
