import Link from 'next/link'
import { Button, Card, CheckList, InView, Pill, SectionLabel, SectionTitle, Sub, cx, delay } from '@ad/ui'
import { aiBranka } from '@/content/assetra/ai'
import { groupProducts, productBySlug, productGroups, productStatusLabel, products, productsIndex, type OurProduct, type ProductLanding, type ProductSlug } from '@/content/assetra/products'
import { ModuleVisual } from '../ModuleVisual'
import { BrankaShots, Phone, QadsStage, QgentStage, QuanteStage, QuanteSteps } from '../ai/sections'
import { Contact } from '../home/sections'
import { SimilarCta } from './SimilarCta'
import { L, t, tf } from '@/content/assetra/i18n'
import { webLang } from '@/lib/web-lang'

// /produkty/<slug>: the landing of one of our products (content/assetra/products.ts). The same
// building blocks as /kapsa and the Quante module pages (no new styles): hero with the product's
// demo on the pane, what it does, a real sample, who it is for, „Chci podobné“ + where to try it,
// and the contact form that „Chci podobné“ fills in.

type Landed = OurProduct & { landing: ProductLanding }

/** Quante's products wear Quante green (.ad-q), the rest the website's accent. */
const green = (p: OurProduct) => p.slug === 'quantecode' || p.slug === 'qgent' || p.slug === 'qads' || p.slug === 'qails'

function Demo({ p }: { p: Landed }) {
  const { demo } = p.landing
  if (demo === 'branka') {
    return (
      <div className="br-stage mod-stage rv" style={delay(0.15)}>
        {L(aiBranka.stage).map((s, i) => (
          <Phone key={s.src} src={s.src} alt={s.alt} className={['l', 'c', 'r'][i]} />
        ))}
      </div>
    )
  }
  return (
    <div className="prod glass mod-demo rv" style={delay(0.25)}>
      <ModuleVisual slug={demo} locale={webLang()} />
    </div>
  )
}

function Hero({ p }: { p: Landed }) {
  const l = p.landing
  return (
    <InView className="sec mod-top" initial>
      <div className="w">
        <Link className="mod-back rv" href="/produkty">{t('← Všechny naše produkty')}</Link>
        <div className="sh2">
          <div>
            <Pill badge={t(productStatusLabel(p))}>{l.tag}</Pill>
            <SectionTitle as="h1">{l.title}</SectionTitle>
            <Sub>{l.promise}</Sub>
            <p className="lead rv" style={delay(0.15)}>{l.lead}</p>
            <div className="ctas rv" style={delay(0.2)}>
              <SimilarCta need={p.need} message={p.similar} beam />
              {l.tryIt ? <Button href={l.tryIt.href}>{l.tryIt.label}</Button> : <Button href="#co-umi">{t('Co umí')}</Button>}
            </div>
            <CheckList className="rv" delaySec={0.25} items={l.checks} />
          </div>
          <Demo p={p} />
        </div>
      </div>
    </InView>
  )
}

function Features({ p, num }: { p: Landed; num: string }) {
  const l = p.landing
  return (
    <InView className="sec" id="co-umi">
      <div className="w">
        <SectionLabel num={num}>{t('Co umí')}</SectionLabel>
        <SectionTitle>{tf('Co {name} umí', { name: l.title })}</SectionTitle>
        <div className="bento">
          {l.features.map((f, i) => (
            <Card key={f.title} className="w4" reveal delaySec={0.08 * ((i % 3) + 1)}>
              <div className="ch"><h3>{f.title}</h3><span>{String(i + 1).padStart(2, '0')}</span></div>
              <p className="mod-text">{f.text}</p>
            </Card>
          ))}
        </div>
        {l.note && <p className="fine mod-note rv">{l.note}</p>}
      </div>
    </InView>
  )
}

/** A real sample of the product: the same screens as its showcase on the homepage. Qails has none yet. */
function hasSample(p: OurProduct) {
  return p.slug === 'quantecode' || p.slug === 'qgent' || p.slug === 'qads' || p.slug === 'branka'
}

function Sample({ p, num }: { p: Landed; num: string }) {
  const caption: Record<string, string> = L({
    quantecode: 'Záznam ze Studia Quante: zadání v chatu, sestavení a hotový obchod. Pod ním tři kroky, kterými prochází každý e-shop.',
    qgent: 'Qgent na tomhle webu odpovídá návštěvníkům. Ve Studiu u obchodu z Quante navrhuje úpravy, které potvrdíte, nebo vrátíte.',
    qads: 'Zadání v Qads a reklamy, které v něm vznikly: svislá videa a čtvercová fotka.',
    branka: 'Obrazovky aplikace Branka: vstup, profil trenéra, statistiky člena a otevřené dveře.',
  })
  return (
    <InView className="sec pr" id="ukazka">
      <div className="w">
        <SectionLabel num={num}>{t('Ukázka')}</SectionLabel>
        <SectionTitle>{t('Takhle to vypadá')}</SectionTitle>
        <Sub>{caption[p.slug]}</Sub>
        {p.slug === 'branka' ? (
          <BrankaShots />
        ) : (
          <>
            <div className="pd-sample rv">
              {p.slug === 'quantecode' ? <QuanteStage /> : p.slug === 'qgent' ? <QgentStage /> : <QadsStage />}
            </div>
            {p.slug === 'quantecode' && <QuanteSteps />}
          </>
        )}
      </div>
    </InView>
  )
}

function Audience({ p, num }: { p: Landed; num: string }) {
  const { audience } = p.landing
  const span = audience.length === 2 ? 'w6' : 'w4'
  return (
    <InView className="sec" id="pro-koho">
      <div className="w">
        <SectionLabel num={num}>{t('Pro koho')}</SectionLabel>
        <SectionTitle>{tf('Komu {name} pomůže', { name: p.landing.title })}</SectionTitle>
        <div className="bento">
          {audience.map((a, i) => (
            <Card key={a.title} className={span} reveal delaySec={0.08 * (i + 1)}>
              <div className="ch"><h3>{a.title}</h3></div>
              <p className="mod-text">{a.text}</p>
            </Card>
          ))}
        </div>
      </div>
    </InView>
  )
}

/** The two paths at the end of every product page: „Chci podobné“ (fills the form below) and where to go next. */
export function ProductEnd({ p: p0, next }: { p: OurProduct; next?: { label: string; title: string; text: string; href: string; cta: string } }) {
  const p = L(p0)
  const more = next ?? L({ label: 'AssetraDigital', title: 'Další naše produkty', text: 'Všechno, co jsme postavili, na jedné stránce.', href: '/produkty', cta: 'Naše produkty' })
  return (
    <InView className="paths-sec mod-end">
      <div className="w paths">
        <Card reveal delaySec={0.1} className="path">
          <span className="lbl">{t('Na míru')}</span>
          <h2>{p.end.title}</h2>
          <p>{p.end.text}</p>
          <SimilarCta need={p.need} message={p.similar} />
        </Card>
        <Card reveal delaySec={0.2} className="path">
          <span className="lbl">{more.label}</span>
          <h2>{more.title}</h2>
          <p>{more.text}</p>
          <Button href={more.href}>{more.cta}</Button>
        </Card>
      </div>
    </InView>
  )
}

/** The end of a product page with a page of its own (/kapsa, /el-sklad, /docthink): the two paths and the form. */
export function ProductClose({ slug, num }: { slug: ProductSlug; num: string }) {
  const p = productBySlug(slug)!
  return (
    <>
      <ProductEnd p={p} />
      <Contact num={num} />
    </>
  )
}

export function ProductLandingPage({ p: p0 }: { p: Landed }) {
  const p = L(p0)
  const sample = hasSample(p)
  const n = (k: number) => String(k).padStart(2, '0')
  const tryIt = p.landing.tryIt
  return (
    <div className={green(p) ? 'ad-q' : undefined}>
      <Hero p={p} />
      <Features p={p} num={n(1)} />
      {sample && <Sample p={p} num={n(2)} />}
      <Audience p={p} num={n(sample ? 3 : 2)} />
      <ProductEnd p={p} next={tryIt ? { ...tryIt, cta: tryIt.label } : undefined} />
      <Contact num={n(sample ? 4 : 3)} />
    </div>
  )
}

/** /produkty: every product we have built, each card to its own page. */
export function ProductsIndex() {
  return (
    <>
      <InView className="sec mod-top" initial>
        <div className="w">
          <SectionLabel num="01">{t(productsIndex.label)}</SectionLabel>
          <SectionTitle as="h1">{t(productsIndex.title)}</SectionTitle>
          <Sub>{t(productsIndex.sub)}</Sub>
          {groupProducts(L(products)).map(({ group, items }) => (
            <section key={group} className={cx('pd-group', group === 'dev' && 'pd-group-dev')} aria-labelledby={'pd-' + group}>
              <h2 className="pr-grp-h rv" id={'pd-' + group}>
                <b>{t(productGroups[group].title)}</b>
                <span>{t(productGroups[group].note)}</span>
              </h2>
              <div className="bento pd-grid">
                {items.map((p, i) => (
                  <Card key={p.slug} className={cx('w4 pd-card', green(p) && 'ad-q', group === 'dev' && 'pd-dev')} reveal delaySec={0.06 * ((i % 3) + 1)}>
                    <h3>{p.name}</h3>
                    <p className="pd-kind">{p.kind} · <span className={cx('pd-st', p.status === 'dev' && 'dev')}>{t(productStatusLabel(p))}</span></p>
                    <p className="mod-text">{p.short}</p>
                    <Button href={p.path} variant="gl" arrow>{t('Detail')}</Button>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      </InView>
      <Contact num="02" />
    </>
  )
}
