// Qgent's knowledge base for the public website assistant, built ONLY from the website content
// (content/assetra/ai.ts, site.ts, modules.ts, quante-pricing.ts, kapsa.ts, el-sklad.ts, docthink.ts). Written to content/qgent-knowledge.json
// by `npm run qgent:knowledge`; a test fails when the JSON is out of date. Unknown facts stay null —
// the assistant must say they are clarified at the consultation, never guess.

import { aiAudience, aiBranka, aiBuilt, aiHero, aiIdeas, aiPackages, aiServices, aiSteps } from './ai'
import { company, contact, contract, legalPages, pricing, services, steps, subscriptionTotal } from './site'
import { modules, quanteFlow, quanteIntro } from './modules'
import { kapsa } from './kapsa'
import { elSklad } from './el-sklad'
import { docThink } from './docthink'
import { moduleCosts, promoFirstDayCs, promoLastDayCs, quanteOffers, quantePricing } from './quante-pricing'
import { LEAD_NEEDS } from '../../lib/assetra/lead'

/** Places the assistant may scroll to (navigate tool) — section id on a page. */
export const QGENT_SECTIONS = {
  'ai-sluzby': { page: '/custom', id: 'sluzby', title: 'AI služby: integrace, systémy kolem AI, CRM, asistenti, automatizace, software' },
  'ai-ceny': { page: '/custom', id: 'ceny', title: 'Orientační ceny AI řešení a softwaru: balíčky s cenou od a dobou prototypu' },
  'pro-koho': { page: '/custom', id: 'pro-koho', title: 'Pro koho: firmy, agentury, startupy, jednotlivci' },
  napady: { page: '/custom', id: 'napady', title: 'Co firmy chtějí nejčastěji (nápady)' },
  postaveno: { page: '/custom', id: 'postaveno', title: 'Naše vlastní AI produkty' },
  'ai-postup': { page: '/custom', id: 'postup', title: 'Jak probíhá spolupráce na AI řešení' },
  kontakt: { page: '/custom', id: 'kontakt', title: 'Kontakt a formulář poptávky' },
  sluzby: { page: '/web-eshop', id: 'sluzby', title: 'Web & Eshop: firemní web, e-shop, správa a hosting' },
  smlouva: { page: '/web-eshop', id: 'smlouva', title: 'Pravidla ve smlouvě (weby a e-shopy)' },
  cenik: { page: '/web-eshop', id: 'cenik', title: 'Ceník webů a e-shopů na míru' },
  postup: { page: '/web-eshop', id: 'postup', title: 'Jak probíhá spolupráce na webu nebo e-shopu' },
  quante: { page: '/web-eshop', id: 'quante', title: 'Quante na stránce Web & Eshop' },
  'quante-moduly': { page: '/quante', id: 'moduly', title: 'Moduly Quante krok za krokem: Qscan, Generate, Qdit, Qgent, Qads, Qails' },
  'quante-cenik': { page: '/quante', id: 'cenik', title: 'Ceník Quante: kredity, hosting, Agency, kalkulačka' },
  'quante-obchody': { page: '/quante', id: 'obchody', title: 'Obchody vygenerované v Quante: Axiom a Mamut' },
} as const
export type QgentSection = keyof typeof QGENT_SECTIONS

/** Pages the assistant may open (openPage tool). */
export const QGENT_PAGES = {
  home: { path: '/', title: 'Hlavní stránka AssetraDigital (anglicky): nástroje, obchody na klíč, kredity' },
  cenik: { path: '/pricing', title: 'Ceník (anglicky): balíčky obchodů na klíč a kredity do nástrojů' },
  'ai-reseni': { path: '/custom', title: 'AI řešení a software na míru' },
  'web-eshop': { path: '/web-eshop', title: 'Web & Eshop: weby a e-shopy na míru' },
  kapsa: { path: kapsa.path, title: `Kapsa: AI kouč osobních financí${kapsa.status === 'dev' ? ' (ve vývoji)' : ''}` },
  'el-sklad': { path: elSklad.path, title: `${elSklad.name}: skladový systém se čtečkou čárových kódů` },
  docthink: { path: docThink.path, title: `${docThink.name}: AI kontrola smluv` },
  quante: { path: '/quante', title: 'Quante: přehled modulů' },
  ...Object.fromEntries(modules.map((m) => [`quante/${m.slug}`, { path: `/quante/${m.slug}`, title: `${m.name}${m.status === 'dev' ? ' (ve vývoji)' : ''}` }])),
  ...Object.fromEntries(legalPages.map((p) => [p.slug, { path: '/' + p.slug, title: p.title }])),
} as Record<string, { path: string; title: string }>

/** Same choices as the lead form („Co potřebujete“). */
export const QGENT_NEEDS = LEAD_NEEDS

export const QGENT_QUICK_PROMPTS = ['Co umíte s AI?', 'Kolik stojí e-shop?', 'Co je Quante?'] as const

const statusCs = (s: 'live' | 'dev') => (s === 'live' ? 'k dispozici' : 've vývoji (termín se neuvádí, nic se neslibuje)')

function moduleFacts(m: (typeof modules)[number]) {
  return {
    slug: m.slug,
    name: m.name,
    status: statusCs(m.status),
    what: m.lead,
    features: m.features.map((f) => `${f.title}: ${f.text}`),
    note: m.note ?? null,
    connections: m.links.map((l) => l.text),
    costs: moduleCosts(m.slug).map((c) => `${c.label}: ${c.value}`),
    page: `/quante/${m.slug}`,
  }
}

export function buildQgentKnowledge() {
  return {
    version: 1,
    source: 'Obsah webu AssetraDigital (content/assetra/*.ts). Nic jiného není ověřené.',
    company: {
      name: company.name,
      note: 'Zatím bez založené firmy. Kontaktní osoba: Michal Svoboda.',
      ico: company.ico,
      seat: company.seat,
      registry: company.registry,
    },
    contact: {
      phone: contact.phone,
      email: contact.email,
      responseTime: contact.responseTime,
      howToReachUs: 'Formulář poptávky na hlavní stránce nebo na stránce Web & Eshop (sekce Kontakt). Konzultace je zdarma.',
    },
    ai: {
      what: aiHero.lead,
      services: aiServices.items.map((s) => ({ name: s.title, what: s.text, includes: s.features })),
      forWhom: aiAudience.items.map((a) => `${a.title}: ${a.text}`),
      commonIdeas: aiIdeas.items.map((i) => `${i.title}: ${i.what}`),
      ideasCalculator: 'U každého nápadu na hlavní stránce (sekce Nápady) je kalkulačka: návštěvník zadá hodiny týdně a počet lidí a uvidí odhad ušetřených hodin za měsíc; výsledek pošle s poptávkou.',
      ownProducts: aiBuilt.items.map((b) => `${b.title}: ${b.text}`),
      branka: {
        what: `${aiBranka.title}: ${aiBranka.kicker}. ${aiBranka.lead}`,
        features: aiBranka.features,
        website: aiBranka.href,
        note: 'Cenu a podrobnosti o Brance najde návštěvník na jejím webu.',
      },
      kapsa: {
        what: `${kapsa.name}: ${kapsa.hero.tag}. ${kapsa.hero.promise} ${kapsa.hero.lead}`,
        relation: `${kapsa.name} je produkt ${company.name}: samostatná aplikace s vlastní adresou. Není součástí Quante ani modul Quante.`,
        status: statusCs(kapsa.status),
        features: kapsa.features.items.map((f) => `${f.title}: ${f.text}`),
        howItWorks: kapsa.steps.steps.map((s, i) => ({ step: i + 1, title: s.title, text: s.text })),
        limits: kapsa.honest.items.map((f) => `${f.title}: ${f.text}`),
        install: kapsa.install,
        appUrl: kapsa.appUrl,
        price: kapsa.price,
        page: kapsa.path,
        note: 'Adresa aplikace a cena Kapsy zatím nejsou zveřejněné: asistent je neuvádí ani neodhaduje. Kapsa neradí s konkrétními finančními produkty, bankami, úvěry, akciemi ani kryptoměnami.',
      },
      elSklad: {
        what: `${elSklad.name}: ${elSklad.hero.tag}. ${elSklad.hero.promise} ${elSklad.hero.lead}`,
        relation: `${elSklad.name} je produkt ${company.name}: skladová aplikace, kterou nastavíme pro konkrétní sklad. Není součástí Quante ani modul Quante.`,
        status: `${elSklad.statusLabel.toLowerCase()} (běží ve skutečném skladu; pro další sklady ji nastavujeme na míru)`,
        features: elSklad.features.items.map((f) => `${f.title}: ${f.text}`),
        tour: elSklad.tour.steps.map((s, i) => ({ step: i + 1, title: s.title, text: s.text })),
        howWeSetItUp: elSklad.steps.steps.map((s, i) => ({ step: i + 1, title: s.title, text: s.text })),
        install: elSklad.install,
        price: null,
        page: elSklad.path,
        note: 'El. Sklad nemá veřejnou adresu ani ceník: nastavuje se pro každý sklad a cena se domluví po konzultaci. Asistent cenu ani termín neuvádí a nabídne kontaktní formulář. Pro koho byl El. Sklad původně postaven, asistent neví a neuvádí.',
      },
      docThink: {
        what: `${docThink.name}: ${docThink.hero.tag}. ${docThink.hero.promise} ${docThink.hero.lead}`,
        relation: `${docThink.name} je produkt ${company.name}: samostatná aplikace s vlastní adresou, účtem a platbami. Není součástí Quante ani modul Quante.`,
        status: `${docThink.statusLabel.toLowerCase()} (běží na ${docThink.appUrl})`,
        features: docThink.features.items.map((f) => `${f.title}: ${f.text}`),
        howItWorks: docThink.steps.steps.map((s, i) => ({ step: i + 1, title: s.title, text: s.text })),
        limits: docThink.honest,
        appUrl: docThink.appUrl,
        price: null,
        pricing: docThink.facts.price,
        page: docThink.path,
        note: 'Přesné ceny kreditů DocThinku jsou jen v aplikaci na docthink.app: asistent je neuvádí ani neodhaduje. DocThink není advokát a nenahrazuje právní poradu.',
      },
      automateAnything: aiBranka.automate.text,
      process: aiSteps.steps.map((s, i) => ({ step: i + 1, title: s.title, text: s.text })),
      pricing: aiPackages.items.map((p) => ({
        package: p.name,
        what: p.what,
        priceFrom: `od ${p.from} Kč (orientačně)`,
        prototype: p.prototype,
        includes: p.includes,
      })),
      note: `Balíčky jsou orientační: ${aiPackages.fine} Přesnou cenu a termín asistent neslibuje ani neodhaduje, ty jsou až v nabídce po konzultaci. Seznam nápadů je jen inspirace, ne hotové produkty.`,
    },
    agency: {
      page: '/web-eshop',
      what: 'Weby a e-shopy na míru bez vstupní investice. Klient platí měsíční paušál, ve kterém je hosting, správa a drobné úpravy. Klientské weby běží na Vercelu, každý e-shop má vlastní administraci.',
      services: services.items.map((s) => ({
        name: s.title,
        what: s.lead,
        includes: s.features.map((f) => `${f.b}: ${f.t}`),
        youGet: s.get,
      })),
      contractRules: contract.rules.map((r) => r.title),
      pricing: {
        subscription: {
          upfront: pricing.subscription.upfront,
          minimumMonths: pricing.subscription.minMonths,
          plans: pricing.subscription.plans.map((p) => ({ name: p.name, perMonthCzk: p.monthly, totalForMinimumCzk: subscriptionTotal(p.monthly), includes: p.includes })),
          note: 'Bez vstupní investice; hosting, správa, zálohy a drobné úpravy jsou v měsíční ceně.',
          afterMinimum: 'Po minimální době běží předplatné dál měsíc po měsíci; obě strany ho mohou vypovědět s výpovědní dobou 1 měsíc.',
          earlyEnd: 'Kdo skončí před koncem minimální doby, doplatí zbývající měsíce, nejvýš ale rozdíl mezi jednorázovou cenou díla ve smlouvě a už zaplacenými platbami (neplatí, když smlouvu poruší AssetraDigital).',
          codeBuyout: 'Po uhrazení všech plateb předá AssetraDigital do 30 dní zdrojový kód, data a přístupy; odkup kódu = doplatek podle předchozího pravidla.',
        },
        oneOff: {
          webFromCzk: pricing.oneOff.web,
          eshopFromCzk: pricing.oneOff.eshop,
          managementPerMonthFromCzk: pricing.oneOff.management,
          hourlyRateCzk: pricing.oneOff.hourly,
          note: 'Při jednorázové platbě se správa a hosting platí zvlášť měsíčně a práce navíc podle hodinové sazby. V ceně „od“ je jen návrh a stavba.',
        },
        vat: pricing.vat,
        note: 'Ceny jsou z ceníku na webu. Jiné ceny, slevy ani individuální nabídky asistent neuvádí — ty jsou až na konzultaci.',
      },
      process: steps.steps.map((s, i) => ({ step: i + 1, title: s.title, text: s.text })),
    },
    quante: {
      what: quanteIntro.sub,
      relation: 'Quante je software od AssetraDigital: e-shop si v něm uživatel udělá sám. Moduly na sebe navazují, aby se celý e-shop vyřešil na jednom místě.',
      language: 'Aplikace Quante je v angličtině.',
      // Split so the model never presents a module in development as working.
      modulesAvailable: modules.filter((m) => m.status === 'live').map(moduleFacts),
      modulesInDevelopment: modules.filter((m) => m.status === 'dev').map(moduleFacts),
      flow: quanteFlow.map((f) => {
        const m = modules.find((x) => f.text.includes(x.name))
        return `${f.title} — ${f.text}${m?.status === 'dev' ? ' (ve vývoji)' : ''}`
      }),
      pricing: {
        currency: 'USD, platba kartou přes Stripe',
        welcomeCredits: quantePricing.welcomeCredits,
        creditPacks: quantePricing.packs.map((p) => `${p.credits} kreditů za ${p.price} USD${p.bonus ? ` (${p.baseCredits} + ${p.bonus} kreditů navíc zdarma)` : ''}`),
        offer: `Vánoční akce od ${promoFirstDayCs()} do ${promoLastDayCs()} včetně: ke každému balíčku +${quanteOffers.promo.percent} % kreditů navíc, cena stejná. Agency ročně ${quanteOffers.agencyAnnualUsd} USD (${quanteOffers.agencyMonthsFree} měsíce zdarma, úspora ${quanteOffers.agencySavePct} %). Hosting ročně ušetří ${quanteOffers.hostingSavePct} % proti měsíční platbě.`,
        costs: quantePricing.costs.map((c) => `${c.label}: ${c.value}`),
        hosting: `${quantePricing.hosting.annualUsd} USD ročně, první měsíc zdarma`,
        agency: `${quantePricing.agency.monthlyUsd} USD měsíčně: ${quantePricing.agency.summary.replaceAll(' · ', ', ')}. Fair use: ${quantePricing.agency.fairUse}. Hromadný export až ${quantePricing.agency.bulkExport} obchodů naráz. Objednává se v aplikaci v Billing.`,
      },
      appUrl: '/dashboard (přihlášení), nový obchod /new, Qads /qads',
    },
    navigation: {
      sections: Object.entries(QGENT_SECTIONS).map(([key, s]) => ({ key, page: s.page, title: s.title })),
      pages: Object.entries(QGENT_PAGES).map(([key, p]) => ({ key, path: p.path, title: p.title })),
    },
    unknownUntilConsultation: [
      'IČO a právní forma (firma zatím není založená)',
      'telefon',
      'do kdy se ozveme',
      'přesná cena a termín AI řešení a softwaru na míru (na webu jsou jen orientační balíčky, nabídka po konzultaci)',
      'cena správy při jednorázové platbě a hodinová sazba',
      'jestli jsou ceny s DPH, nebo bez',
      'obchodní podmínky, ochrana osobních údajů a vzorová smlouva (texty se připravují)',
      'adresa aplikace Kapsa, její cena a termín spuštění',
      'cena El. Skladu (domlouvá se po konzultaci) a pro koho byl původně postaven',
      'přesné ceny kreditů DocThinku (jsou v aplikaci na docthink.app)',
      `termíny modulů ve vývoji (${modules.filter((m) => m.status === 'dev').map((m) => m.name).join(', ')})`,
    ],
  }
}

export type QgentKnowledge = ReturnType<typeof buildQgentKnowledge>
