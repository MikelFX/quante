// Knowledge base of the website assistant, built ONLY from the website content (content/assetra/ai.ts,
// site.ts, tools.ts, tool-pricing.ts, kapsa.ts, el-sklad.ts, docthink.ts, content/tools.ts, content/home.ts). Written to content/qgent-knowledge.json
// by `npm run qgent:knowledge`; a test fails when the JSON is out of date. Unknown facts stay null —
// the assistant must say they are clarified at the consultation, never guess.

import { aiAudience, aiBranka, aiHero, aiIdeas, aiPackages, aiServices, aiSteps } from './ai'
import { buildPackages, company, contact, contract, legalPages, pricing, services, steps, subscriptionTotal } from './site'
import { assetraTools } from './tools'
import { kapsa } from './kapsa'
import { elSklad } from './el-sklad'
import { docThink } from './docthink'
import { promoFirstDayCs, promoLastDayCs, toolOffers, toolPriceTable, toolPricing } from './tool-pricing'
import { PLANS } from '../home'
import { PAGE_META, QUESTIONS } from '../tools'
import { HOSTING_ANNUAL_USD, HOSTING_MONTHLY_USD } from '../../lib/config'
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
  nastroje: { page: '/custom', id: 'nastroje', title: 'Nástroje, ve kterých si to uděláte sami: Studio, Ads, Audit, Edit, Sandbox' },
  baliky: { page: '/pricing', id: 'pricing', title: 'Obchod na klíč: balíčky Starter, Growth a Scale (anglicky)' },
  kredity: { page: '/pricing', id: 'credits', title: 'Kredity do nástrojů a Agency (anglicky)' },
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
  ...Object.fromEntries(assetraTools.items.map((t) => [t.id, { path: t.href, title: `${t.name}: ${t.kind} (stránka je anglicky)` }])),
  agencies: { path: '/agencies', title: 'Agency: měsíční tarif pro agentury (anglicky)' },
  ...Object.fromEntries(legalPages.map((p) => [p.slug, { path: '/' + p.slug, title: p.title }])),
} as Record<string, { path: string; title: string }>

/** Same choices as the lead form („Co potřebujete“). */
export const QGENT_NEEDS = LEAD_NEEDS

export const QGENT_QUICK_PROMPTS = ['Co umíte s AI?', 'Kolik stojí e-shop?', 'Co zvládnu sám v nástrojích?'] as const

const statusCs = (s: 'live' | 'dev') => (s === 'live' ? 'k dispozici' : 've vývoji (termín se neuvádí, nic se neslibuje)')

export function buildQgentKnowledge() {
  return {
    version: 1,
    source: 'Obsah webu AssetraDigital (content/assetra/*.ts). Nic jiného není ověřené.',
    company: {
      name: company.name,
      note: 'Zatím bez založené firmy.',
      ico: company.ico,
      seat: company.seat,
      registry: company.registry,
    },
    contact: {
      phone: contact.phone,
      email: contact.email,
      responseTime: contact.responseTime,
      howToReachUs: 'Formulář poptávky na stránkách /custom a Web & Eshop (sekce Kontakt). Konzultace je zdarma.',
    },
    ai: {
      what: aiHero.lead,
      services: aiServices.items.map((s) => ({ name: s.title, what: s.text, includes: s.features })),
      forWhom: aiAudience.items.map((a) => `${a.title}: ${a.text}`),
      commonIdeas: aiIdeas.items.map((i) => `${i.title}: ${i.what}`),
      ideasCalculator: 'U každého nápadu na stránce /custom (sekce Nápady) je kalkulačka: návštěvník zadá hodiny týdně a počet lidí a uvidí odhad ušetřených hodin za měsíc; výsledek pošle s poptávkou.',
      branka: {
        what: `${aiBranka.title}: ${aiBranka.kicker}. ${aiBranka.lead}`,
        features: aiBranka.features,
        website: aiBranka.href,
        note: 'Cenu a podrobnosti o Brance najde návštěvník na jejím webu.',
      },
      kapsa: {
        what: `${kapsa.name}: ${kapsa.hero.tag}. ${kapsa.hero.promise} ${kapsa.hero.lead}`,
        relation: `${kapsa.name} je produkt ${company.name}: samostatná aplikace s vlastní adresou. Nepatří mezi nástroje placené kredity.`,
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
        relation: `${elSklad.name} je produkt ${company.name}: skladová aplikace, kterou nastavíme pro konkrétní sklad. Nepatří mezi nástroje placené kredity.`,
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
        relation: `${docThink.name} je produkt ${company.name}: samostatná aplikace s vlastní adresou, účtem a platbami. Nepatří mezi nástroje placené kredity.`,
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
      what: 'Weby a e-shopy na míru bez vstupní investice. Klient platí měsíční paušál, ve kterém je hosting, správa a drobné úpravy, nebo zaplatí za stavbu jednorázově. Klientské weby běží na Vercelu, každý e-shop má vlastní administraci.',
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
          eshopPackages: buildPackages.map((p) => ({ name: p.name, priceCzk: p.price, products: p.products ?? 'bez omezení' })),
          managementPerMonthFromCzk: pricing.oneOff.management,
          hourlyRateCzk: pricing.oneOff.hourly,
          note: 'Při jednorázové platbě se správa a hosting platí zvlášť měsíčně a práce navíc podle hodinové sazby. V ceně „od“ je jen návrh a stavba.',
        },
        vat: pricing.vat,
        note: 'Ceny jsou z ceníku na webu. Jiné ceny, slevy ani individuální nabídky asistent neuvádí — ty jsou až na konzultaci.',
      },
      process: steps.steps.map((s, i) => ({ step: i + 1, title: s.title, text: s.text })),
    },
    storePackages: {
      what: 'Obchod na klíč: postavíme ho za jednorázovou cenu. Balíčky jsou na stránce /pricing.',
      packages: PLANS.map((p) => ({ name: p.name, priceCzk: p.price, includes: p.items })),
      note: 'Rozsah a termín se domluví před začátkem práce. Kdo chce platit měsíčně bez vstupní investice, najde měsíční paušál v témže ceníku na /pricing i na stránce Web & Eshop.',
    },
    tools: {
      what: `${assetraTools.title} ${assetraTools.sub}`,
      relation: 'Nástroje jsou software od AssetraDigital: zákazník v nich pracuje sám. Všechny sdílejí jeden účet a jedny kredity.',
      language: 'Nástroje i jejich stránky jsou v angličtině.',
      items: assetraTools.items.map((t) => ({
        name: t.name,
        what: `${t.kind}. ${t.text}`,
        summary: PAGE_META[t.href].description,
        questions: QUESTIONS[t.href].map((q) => `${q.q} ${q.a}`),
        page: t.href,
      })),
      pricing: {
        currency: 'USD, platba kartou přes Stripe',
        welcomeCredits: toolPricing.welcomeCredits,
        creditPacks: toolPricing.packs.map((p) => `${p.credits} kreditů za ${p.price} USD${p.bonus ? ` (${p.baseCredits} + ${p.bonus} bonusových kreditů v ceně balíčku)` : ''}`),
        offer: `Vánoční akce od ${promoFirstDayCs()} do ${promoLastDayCs()} včetně: ke každému balíčku navíc ${toolOffers.promo.percent} % jeho základních kreditů, cena stejná. Agency ročně ${toolOffers.agencyAnnualUsd} USD (${toolOffers.agencyMonthsFree} měsíce zdarma, úspora ${toolOffers.agencySavePct} %). Hosting ročně ušetří ${toolOffers.hostingSavePct} % proti měsíční platbě.`,
        costs: toolPriceTable('cs').flatMap((g) => g.rows.map((r) => `${g.name}: ${r.label}: ${r.value}`)),
        hosting: `${HOSTING_MONTHLY_USD} USD měsíčně nebo ${HOSTING_ANNUAL_USD} USD ročně za obchod, první měsíc zdarma`,
        agency: `${toolPricing.agency.monthlyUsd} USD měsíčně: ${toolPricing.agency.summary.replaceAll(' · ', ', ')}. Fair use: ${toolPricing.agency.fairUse}. Hromadný export až ${toolPricing.agency.bulkExport} obchodů naráz. Objednává se po přihlášení v Billing.`,
      },
    },
    navigation: {
      sections: Object.entries(QGENT_SECTIONS).map(([key, s]) => ({ key, page: s.page, title: s.title })),
      pages: Object.entries(QGENT_PAGES).map(([key, p]) => ({ key, path: p.path, title: p.title })),
    },
    unknownUntilConsultation: [
      'IČO a právní forma (firma zatím není založená)',
      'přesná cena a termín AI řešení a softwaru na míru (na webu jsou jen orientační balíčky, nabídka po konzultaci)',
      'cena správy při jednorázové platbě a hodinová sazba',
      'jestli jsou ceny s DPH, nebo bez',
      'obchodní podmínky, ochrana osobních údajů a vzorová smlouva (texty se připravují)',
      'adresa aplikace Kapsa, její cena a termín spuštění',
      'cena El. Skladu (domlouvá se po konzultaci) a pro koho byl původně postaven',
      'přesné ceny kreditů DocThinku (jsou v aplikaci na docthink.app)',
    ],
  }
}

export type QgentKnowledge = ReturnType<typeof buildQgentKnowledge>
