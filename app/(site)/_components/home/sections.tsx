import { Fragment } from 'react'
import {
  BinaryStrip, Button, Card, CharHeading, CheckList, InView, ParticleZone, Pill, SectionLabel, SectionTitle,
  StackCards, Sub, Tapes, Timeline, Todo, delay,
} from '@ad/ui'
import * as SITE from '@/content/assetra/site'
import { modulesFor, quanteIntroFor } from '@/content/assetra/modules'
import { L, t, tf } from '@/content/assetra/i18n'
import { webLang } from '@/lib/web-lang'
import { ModuleCard } from '../quante/ModuleCard'
import { HeroStage } from './HeroStage'
import { LeadForm } from './LeadForm'
import { Pricing } from './Pricing'

// Homepage sections, markup 1:1 with design/assetradigital-design-v2.dc.html. Words in the page's
// language (content/assetra/i18n).

const c = () => L({ ...SITE })

export function Hero() {
  const { hero, cta } = c()
  return (
    <InView className="hero" id="uvod" initial>
      <div className="hgrid" aria-hidden="true" />
      <div className="glow g1" aria-hidden="true" />
      <div className="glow g2" aria-hidden="true" />
      <div className="w hin">
        <div>
          <Pill badge={hero.pill.badge}>{hero.pill.text}</Pill>
          <CharHeading text={hero.title} />
          <p className="lead rv" style={delay(0.55)}>{hero.lead}</p>
          <div className="ctas rv" style={delay(0.65)}>
            <Button href={'#' + cta.target} variant="pri" beam arrow>{cta.label}</Button>
            <Button href={'#' + hero.secondaryCta.target}>{hero.secondaryCta.label}</Button>
          </div>
          <CheckList className="rv" delaySec={0.75} items={hero.checks} />
        </div>
        <ParticleZone className="orb rv" style={delay(0.2)} shapes={['@logo', '@sphere', '@torus', '@cube']} />
      </div>
      <HeroStage />
      <BinaryStrip text={t('ASSETRA DIGITAL/WEB/E-SHOP/0 KC PREDEM/')} />
      <Tapes
        label={tf('Napojení: {list}', { list: hero.integrations.map((i) => i.n).join(', ') })}
        words={hero.tapeWords}
        items={hero.integrations}
      />
    </InView>
  )
}

/** The two ways in, side by side (not in the design file; built from its own components). */
export function Paths() {
  const { paths } = c()
  return (
    <InView className="paths-sec" aria-label={t('Dvě cesty')}>
      <div className="w paths">
        {paths.map((p, i) => (
          <Card key={p.kicker} reveal delaySec={0.1 * (i + 1)} className="path">
            <span className="lbl">{p.kicker}</span>
            <h2>{p.title}</h2>
            <p>{p.text}</p>
            <Button href={p.cta.href} variant={i === 0 ? 'pri' : 'gl'} arrow={i === 0}>{p.cta.label}</Button>
          </Card>
        ))}
      </div>
    </InView>
  )
}

const BARS = Array.from({ length: 30 }, (_, i) => i)

/** A Blender still of ours (public/web-eshop): 800 px for phones, 1600 px for wide screens. */
function Still({ img }: { img: { src: string; alt: string; w: number; h: number } }) {
  return (
    <figure className="svx-ph">
      <img
        src={img.src + '.webp'}
        srcSet={`${img.src}-800.webp 800w, ${img.src}.webp 1600w`}
        sizes="(max-width: 900px) 100vw, 640px"
        width={img.w}
        height={img.h}
        alt={img.alt}
        loading="lazy"
        decoding="async"
      />
      <figcaption>{t('Ilustrační ukázka · vymyšlená firma')}</figcaption>
    </figure>
  )
}

function ShopFlow({ flow }: { flow: { k: string; v: string; log: string }[] }) {
  return (
    <div className="svx-flow" aria-hidden="true">
      <div className="pipe">
        {flow.map((f, i) => (
          <Fragment key={f.k}>
            {i > 0 && <i className={'pl p' + i} />}
            <div className="pn" style={i ? delay(1.2 * i) : undefined}><small>{f.k}</small>{f.v}</div>
          </Fragment>
        ))}
      </div>
      <div className="log">
        {flow.map((f, i) => (
          <span key={f.k} className={i ? 'tl ok' : 'tl'} style={i ? delay(1.2 * i) : undefined}>{i ? '✓ ' : '→ '}{f.log}</span>
        ))}
      </div>
    </div>
  )
}

/** Sample overview of a site we look after: every number here is an illustration, said so on the panel. */
function CareBoard() {
  return (
    <div className="svx-care">
      <div className="svx-care-h">
        <small>{t('Ukázka přehledu správy')}</small>
        <div className="live"><i />{t('Web je online')}</div>
      </div>
      <div className="svx-care-up">
        <small>{t('Dostupnost, posledních 30 dní')}</small>
        <div className="bars" aria-hidden="true">{BARS.map((i) => <i key={i} style={{ animationDelay: i * 30 + 'ms' }} />)}</div>
      </div>
      <ul className="svx-care-k">
        <li><small>{t('Záloha')}</small><b>{t('dnes 03:00')}</b></li>
        <li><small>{t('Certifikát SSL')}</small><b>{t('platný')}</b></li>
        <li><small>{t('Aktualizace')}</small><b>{t('aktuální')}</b></li>
      </ul>
      <div className="svx-care-r">
        <small>{t('Vaše požadavky')}</small>
        <ul className="chk">
          <li>{t('Nová fotka na úvodní stránce')}<b>{t('✓ hotovo')}</b></li>
          <li>{t('Úprava otevírací doby')}<b>{t('✓ hotovo')}</b></li>
          <li>{t('Nový produkt v katalogu')}<b>{t('v práci')}</b></li>
        </ul>
      </div>
    </div>
  )
}

export function Services() {
  const { services } = c()
  const [web, shop, care] = services.items
  const visual = {
    [web.id]: <Still img={web.img!} />,
    [shop.id]: <><Still img={shop.img!} /><ShopFlow flow={shop.flow!} /></>,
    [care.id]: <CareBoard />,
  }
  return (
    <InView className="sec" id="sluzby">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel num="01">{services.label}</SectionLabel>
            <SectionTitle>{services.title}</SectionTitle>
            <Sub>{services.sub}</Sub>
          </div>
        </div>
        <div className="svx">
          {services.items.map((s, i) => (
            <article key={s.id} id={'sluzba-' + s.id} className={'svx-i glass rv' + (i % 2 ? ' rev' : '')} style={delay(0.08)}>
              <div className="svx-t">
                <div className="svx-h"><span className="svx-n">{String(i + 1).padStart(2, '0')}</span><h3>{s.title}</h3></div>
                <p className="svx-l">{s.lead}</p>
                <ul className="svx-f">
                  {s.features.map((f) => <li key={f.b}><b>{f.b}</b><span>{f.t}</span></li>)}
                </ul>
                <div className="svx-g">
                  <small>{t('Co dostanete')}</small>
                  <ul>{s.get.map((g) => <li key={g}>{g}</li>)}</ul>
                </div>
              </div>
              <div className="svx-v">{visual[s.id]}</div>
            </article>
          ))}
        </div>
      </div>
    </InView>
  )
}

export function Contract() {
  const { contract } = c()
  return (
    <InView className="sec" id="smlouva">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel num="02">{contract.label}</SectionLabel>
            <SectionTitle>{contract.title}</SectionTitle>
            <Sub>{contract.sub}</Sub>
          </div>
          <ParticleZone shapes={['§']} />
        </div>
        <StackCards items={contract.rules} />
      </div>
    </InView>
  )
}

export function PricingSection() {
  return (
    <InView className="sec" id="cenik">
      <div className="w">
        <Pricing pricing={L(SITE.pricing)} />
      </div>
    </InView>
  )
}

export function Process() {
  const { steps } = c()
  return (
    <InView className="sec" id="postup">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel num="04">{steps.label}</SectionLabel>
            <SectionTitle>{steps.title}</SectionTitle>
          </div>
          <ParticleZone shapes={['01', '02', '03', '04']} />
        </div>
        <Timeline steps={steps.steps} />
      </div>
    </InView>
  )
}

export function Quante() {
  const lang = webLang()
  const quanteIntro = quanteIntroFor(lang)
  return (
    <InView className="sec" id="quante">
      <div className="w">
        <div className="sh2">
          <div>
            <SectionLabel num="05">{quanteIntro.label}</SectionLabel>
            <SectionTitle>{quanteIntro.title}</SectionTitle>
            <Sub>{quanteIntro.sub}</Sub>
          </div>
          <ParticleZone shapes={['Q', 'ADS', 'AGENT']} />
        </div>
        <div className="prods">
          {modulesFor(lang).map((m, i) => <ModuleCard key={m.slug} m={m} i={i} locale={lang} />)}
        </div>
      </div>
    </InView>
  )
}

export function Contact({ num = '06' }: { num?: string }) {
  const { contact, contactSection } = c()
  return (
    <InView className="sec" id="kontakt">
      <div className="w ct">
        <div>
          <SectionLabel num={num}>{contactSection.label}</SectionLabel>
          <h2 className="big ttl">{contactSection.title[0]} <em>{contactSection.title[1]}</em></h2>
          <p className="sub rv" style={delay(0.15)}>
            {t('Konzultace je zdarma. Ozveme se do')} {contact.responseTime ?? <Todo>[doba]</Todo>}.
          </p>
          <dl className="cl rv" style={delay(0.25)}>
            <div className="glass"><dt>{t('Telefon')}</dt><dd>{contact.phone ? <a href={'tel:' + contact.phone.replace(/\s+/g, '')}>{contact.phone}</a> : <Todo>[telefon]</Todo>}</dd></div>
            <div className="glass"><dt>E-mail</dt><dd>{contact.email ? <a href={'mailto:' + contact.email}>{contact.email}</a> : <Todo>[e-mail]</Todo>}</dd></div>
          </dl>
          <ParticleZone className="pz-l" shapes={['@', 'AHOJ']} />
        </div>
        <LeadForm needs={SITE.contactSection.needs.map((v) => ({ value: v, label: t(v) }))} />
      </div>
    </InView>
  )
}
