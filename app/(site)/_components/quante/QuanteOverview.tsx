import Link from 'next/link'
import { Button, CharHeading, CheckList, InView, SectionLabel, SectionTitle, Sub, delay } from '@ad/ui'
import { moduleBySlug, moduleHref, modulesStatusLine, quanteApp, quanteFlowFor, quanteStartFor, type Locale } from '@/content/assetra/modules'
import { siteHref } from '@/lib/domains'
import { quanteFree, quantePricing } from '@/content/assetra/quante-pricing'
import { QuantePricing } from './QuantePricing'
import { QuanteJourney, type JourneyStep } from './QuanteJourney'
import { ModuleVisual } from '../ModuleVisual'
import { CREDIT_COSTS, MAX_AUTO_FIX_ATTEMPTS } from '@/lib/config'
import { BuildRepair } from './BuildRepair'
import { freeNote, type FreeGoal } from '@/lib/free-credits'
import { HeroPrompt } from './HeroPrompt'
import { LiveStores } from './LiveStores'
import { QuanteNews } from './QuanteNews'
import { uiCopy } from './ui-copy'

// The Quante overview: quantecode.com/ (Czech) and quantecode.com/en. The hero (a switch for those
// starting out and those with a store), one walk through the six modules on the sample store HLÍNA
// (QuanteJourney: the demo sticks, the steps scroll), pricing and the stores built in Quante.
// Owner's reviews 2026-12-09 (sign-up is the page's goal, chrome metal on the main headline only,
// the agents strip lives on /qbox) and 2026-12-10 (one walk instead of cards + steps + goals, a far
// shorter page; the audit panel stays a pill).
const COPY = {
  cs: {
    label: 'Quante od AssetraDigital',
    newBadge: 'Nové',
    newText: 'Qgent: 20 agentů projde váš e-shop',
    title: 'Celý e-shop na jednom místě',
    lead: 'Vygenerovat, upravit, propagovat a spravovat. Moduly Quante na sebe navazují, takže e-shop vyřešíte v jedné aplikaci a nemusíte nikam jinam.',
    browse: 'Prohlédnout produkty',
    checks: (n: number) => [`${n} kreditů zdarma`, 'Opravy buildu zdarma', 'Kód si stáhnete'],
    walkLbl: 'Jak to funguje',
    walkTitle: 'Jeden obchod, šest kroků',
    walkSub: (status: string) => `Ukázkový obchod HLÍNA projde všemi moduly od převodu po e-maily zákazníků. ${status}`,
    dots: 'Moduly Quante po pořadí',
    dev: 've vývoji',
    detail: 'Detail modulu',
    soon: 'Zatím nejde vyzkoušet, termín neuvádíme.',
    qdit: 'Ruční úpravy jsou zdarma, AI na prvku stojí 1 kredit.',
    storesLbl: 'Obchody',
    storesTitle: 'Obchody postavené v Quante',
    storesSub: 'Šest obchodů, šest různých světů: od hraček přes parfémy po whisky. Vzhled, písmo i rozvržení volí Quante podle zadání, ne podle šablony.',
    diyLbl: 'Udělejte si to sami',
    diyTitle: 'Začněte v Quante',
    diyText: (n: number) => `Po registraci máte ${n} kreditů zdarma. Na první e-shop stačí.`,
    diyCta: 'Začít v Quante',
    customTitle: 'Web nebo e-shop na míru',
    customText: 'Navrhneme, postavíme a spravujeme. Bez vstupní investice, za měsíční paušál.',
  },
  en: {
    label: 'Quante by AssetraDigital',
    newBadge: 'New',
    newText: 'Qgent: 20 agents go through your store',
    title: 'Your whole store in one place',
    lead: 'Generate, edit, promote and run it. The Quante modules build on each other, so your online store lives in one app and you don’t need anything else.',
    browse: 'See the products',
    checks: (n: number) => [`${n} free credits`, 'Build fixes for free', 'Download your code'],
    walkLbl: 'How it works',
    walkTitle: 'One store, six steps',
    walkSub: (status: string) => `The sample store HLÍNA goes through every module, from moving over to your customers’ e-mail. ${status}`,
    dots: 'The Quante modules in order',
    dev: 'in development',
    detail: 'Module details',
    soon: 'Not available yet, no date promised.',
    qdit: 'Editing by hand is free, AI on an element costs 1 credit.',
    storesLbl: 'Stores',
    storesTitle: 'Stores built in Quante',
    storesSub: 'Six stores, six different worlds: from toys to perfume to whisky. Quante picks the look, type and layout from the brief, not from a template.',
    diyLbl: 'Do it yourself',
    diyTitle: 'Start in Quante',
    diyText: (n: number) => `You get ${n} free credits when you sign up. Enough for your first store.`,
    diyCta: 'Start in Quante',
    customTitle: 'A custom website or store',
    customText: 'We design, build and run it. No upfront cost, one monthly fee.',
  },
}

export async function QuanteOverview({ locale = 'cs' }: { locale?: Locale }) {
  const c = COPY[locale]
  const t = uiCopy(locale)
  return (
    <>
      <InView className="hero q-hero" initial>
        <div className="hgrid" aria-hidden="true" />
        <div className="glow g1" aria-hidden="true" />
        <div className="glow g2" aria-hidden="true" />
        <div className="w hin">
          <div className="q-hero-l">
            <span className="lbl rv"><b>Q</b>{c.label}</span>
            <Link className="q-new rv" href={moduleHref({ slug: 'qgent' }, locale)}>
              <b>{c.newBadge}</b>{c.newText}<span aria-hidden="true">→</span>
            </Link>
            <CharHeading text={c.title} />
            <p className="lead rv" style={delay(0.55)}>{c.lead}</p>
            <div className="ctas rv" style={delay(0.65)}>
              <Button href={quanteApp.start} variant="gl" arrow>{t.startFree}</Button>
              <Button href="#moduly">{c.browse}</Button>
            </div>
            <CheckList className="rv" delaySec={0.75} items={c.checks(quantePricing.welcomeCredits)} />
          </div>
          <HeroPrompt locale={locale} freeCredits={quantePricing.welcomeCredits} storeCost={quanteFree.store.cost} reviewCost={CREDIT_COSTS.qgent_swarm} />
        </div>
      </InView>

      <BuildRepair locale={locale} fixes={MAX_AUTO_FIX_ATTEMPTS} />

      <InView className="sec qov qj-sec" id="moduly">
        <div className="w">
          <SectionLabel num="01">{c.walkLbl}</SectionLabel>
          <SectionTitle liquid={false}>{c.walkTitle}</SectionTitle>
          <Sub>{c.walkSub(modulesStatusLine(locale))}</Sub>
          <QuanteJourney steps={journeySteps(locale)} railLabel={c.dots} />
        </div>
      </InView>

      <InView className="sec qov" id="cenik">
        <div className="w">
          <QuantePricing locale={locale} num="02" />
        </div>
      </InView>

      <InView className="sec qov" id="obchody">
        <div className="w">
          <SectionLabel num="03">{c.storesLbl}</SectionLabel>
          <SectionTitle liquid={false}>{c.storesTitle}</SectionTitle>
          <Sub>{c.storesSub}</Sub>
          <LiveStores locale={locale} />
        </div>
      </InView>

      <QuanteNews locale={locale} num="04" />

      <InView className="paths-sec mod-end">
        <div className="w paths">
          <div className="card glass spot path rv hr-edge" style={delay(0.1)}>
            <span className="lbl">{c.diyLbl}</span>
            <h2>{c.diyTitle}</h2>
            <p>{c.diyText(quantePricing.welcomeCredits)}</p>
            <Button href={quanteApp.start} variant="pri" arrow>{c.diyCta}</Button>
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

/** Which goal of the start cards (and of the free-credit notes) a step opens. */
const STEP_GOAL: Partial<Record<string, FreeGoal>> = { qscan: 'scan', generate: 'new', qgent: 'qgent', qads: 'ads' }

/** The six steps of the walk: Qscan → Generate → Qdit → Qgent → Qads → Qails (quanteFlow order). */
function journeySteps(locale: Locale): JourneyStep[] {
  const c = COPY[locale]
  const t = uiCopy(locale)
  const goals = quanteStartFor(locale).goals
  return quanteFlowFor(locale).map((f, i) => {
    const m = moduleBySlug(f.slug, locale)!
    const goal = STEP_GOAL[f.slug]
    const start = goal ? goals.find((g) => g.goal === goal) : undefined
    const go = start ? { href: start.href, label: start.title } : m.app ? { href: m.app.href, label: m.app.label } : null
    const note = goal ? freeNote(goal, locale) : m.slug === 'qdit' ? c.qdit : m.status === 'dev' ? c.soon : ''
    const num = String(i + 1).padStart(2, '0')
    return {
      slug: m.slug,
      num,
      name: m.name,
      title: f.title,
      visual: <ModuleVisual slug={m.slug} locale={locale} story />,
      body: (
        <>
          <span className="qj-k"><b>{num}</b>{f.title}{m.status === 'dev' && <em>{c.dev}</em>}</span>
          <h3>{m.name}</h3>
          <p className="qj-t">{m.short}</p>
          <p className="qj-x">{f.text}</p>
          {note && <p className="qj-free">{note}</p>}
          <div className="qj-acts">
            {go && <Button href={go.href} variant="pri" arrow magnetic={false}>{go.label}</Button>}
            <Link className="qj-more" href={moduleHref(m, locale)} aria-label={`${m.name}: ${t.moduleDetailAria}`}>{c.detail} ↗</Link>
          </div>
        </>
      ),
    }
  })
}
