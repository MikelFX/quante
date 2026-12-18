// „Nový web místo zastaralého“ (owner 2026-12-18): the offer for businesses with an outdated website —
// a card on the homepage (`webRenewal`) and a personal page /pro/<firma> for every business we write
// to (`proPages`): its old website next to our proposal on a before / after slider, a short personal
// note and the contact form, pre-filled. Personal pages are noindex and linked from no menu: the link
// goes out in our message to that business only.
//
// Rules: prices come only from site.ts `pricing` (the /web-eshop price list) — never type one here.
// About someone else's website only facts that can be seen on it (no judgement, nothing rude). A page
// whose business has not been confirmed is `sample: true` with a made-up business, and says so on the
// page. One page = one entry in `proPages`; its pictures live in public/pro/<slug>/ (pred = the old
// site, po = our proposal, 1600 × 1000 + -800). Every Czech text needs a row in
// content/assetra/i18n/content.ts (ROWS_PRO) — __tests__/web-langs.test.mjs checks it.

import { pricing } from './site'

/** The homepage card. Prices are read from `pricing` by the component, never written here. */
export const webRenewal = {
  kicker: 'Web & e-shop',
  title: 'Nový web místo zastaralého',
  text: 'Máte web, který vypadá jako před deseti lety, špatně se čte v mobilu a nikdo ho neaktualizuje? Postavíme nový na míru a dál se o něj staráme.',
  checks: ['Návrh nového webu ke schválení dřív, než cokoliv zaplatíte', 'Převezmeme texty, fotky a doménu ze starého webu', 'Hosting, správa a drobné úpravy v měsíční ceně'],
  cta: 'Chci nový web',
  message: 'Máme zastaralý web a chtěli bychom nový. Současná adresa: ',
  more: 'Ceník webů',
  moreHref: '/web-eshop#cenik',
  sampleNote: 'Ilustrační ukázka · vymyšlená firma',
}

/** The slider's own words (shared by the card and every personal page). */
export const beforeAfter = {
  before: 'Dnes',
  after: 'Náš návrh',
  hint: 'Posuňte předěl a porovnejte',
  range: 'Předěl mezi současným webem a návrhem',
}

export type ProChange = { title: string; before: string; after: string }

export type ProPage = {
  slug: string
  /** A made-up business: the page says so. */
  sample: boolean
  /** The business's name as it presents itself. */
  company: string
  /** Its current website's address (null for a sample). Shown as text, never as a link of ours to follow. */
  oldUrl: string | null
  /** When the old site's screenshot was taken, e.g. „18. 12. 2026“. */
  shotDate: string
  intro: string
  /** Pictures in public/pro/<slug>/: pred(.webp|-800.webp), po(…). */
  shots: { before: string; after: string; beforeAlt: string; afterAlt: string }
  /** What the proposal changes: facts visible on the old site → what the new one does. */
  changes: ProChange[]
  /** The plan the offer points at (a name in `pricing.subscription.plans`). */
  plan: 'Web' | 'E-shop'
  /** First line of the contact form's message. */
  message: string
}

export const proPages: ProPage[] = [
  {
    slug: 'brusirna',
    sample: true,
    company: 'Brusírna Ostří',
    oldUrl: null,
    shotDate: '18. 12. 2026',
    intro: 'Takhle vypadá stránka, kterou posíláme firmě se starším webem. Vlevo je web, jak ho dnes vidí zákazník, vpravo náš návrh nového. Návrh je zdarma a k ničemu nezavazuje.',
    shots: {
      before: '/pro/brusirna/pred',
      after: '/pro/brusirna/po',
      beforeAlt: 'Současný web vymyšlené brusírny: zelené záhlaví, menu z tlačítek vlevo, počítadlo návštěv a ceník broušení „dle dohody“',
      afterAlt: 'Návrh nového webu téže brusírny: tmavá stránka s nadpisem Broušení nástrojů pro dřevo a kov, tlačítko Objednat broušení a pilový kotouč na fotce',
    },
    changes: [
      { title: 'Mobil', before: 'Pevná šířka 960 px, v telefonu se musí přibližovat', after: 'Stránka se přizpůsobí telefonu i velkému monitoru' },
      { title: 'Objednávka', before: 'Objednávky jen e-mailem nebo telefonem', after: 'Objednávka podle druhu nástroje, počtu kusů a předání: provozovna, rozvoz, nebo pošta' },
      { title: 'Rozvoz', before: 'Trasu a den rozvozu se zákazník dozví jen po telefonu', after: 'Rozvoz jednou týdně a termín vyzvednutí hned na úvodu' },
      { title: 'Aktuálnost', before: 'Poslední aktualita z roku 2014', after: 'Drobné úpravy děláme v rámci správy, stačí napsat' },
    ],
    plan: 'Web',
    message: 'Dobrý den, prohlédl jsem si návrh nového webu. ',
  },
  {
    slug: 'ukazka',
    sample: true,
    company: 'Dub. truhlářství',
    oldUrl: null,
    shotDate: '18. 12. 2026',
    intro: 'Takhle vypadá stránka, kterou posíláme firmě se starším webem. Vlevo je web, jak ho dnes vidí zákazník, vpravo náš návrh nového. Návrh je zdarma a k ničemu nezavazuje.',
    shots: {
      before: '/pro/ukazka/pred',
      after: '/pro/ukazka/po',
      beforeAlt: 'Současný web vymyšleného truhlářství: úzký sloupec, menu z tlačítek, počítadlo návštěv a tabulka s cenami „dle dohody“',
      afterAlt: 'Návrh nového webu téhož truhlářství: velká fotka stolu, nadpis Nábytek na míru z masivu, tlačítko Domluvit zaměření a reference',
    },
    changes: [
      { title: 'Mobil', before: 'Pevná šířka 960 px, v telefonu se musí přibližovat', after: 'Stránka se přizpůsobí telefonu i velkému monitoru' },
      { title: 'Poptávka', before: 'Telefon v záhlaví, jinak jen e-mail', after: 'Tlačítko Domluvit zaměření a krátký formulář na každé stránce' },
      { title: 'Fotky', before: 'Jedna malá fotka na úvodu', after: 'Velké fotky výrobků a realizací' },
      { title: 'Aktuálnost', before: 'Poslední aktualizace v roce 2011', after: 'Drobné úpravy děláme v rámci správy, stačí napsat' },
    ],
    plan: 'Web',
    message: 'Dobrý den, prohlédl jsem si návrh nového webu. ',
  },
]

export function proPage(slug: string): ProPage | undefined {
  return proPages.find((p) => p.slug === slug)
}

/** The plan's monthly price and the one-off price, from the /web-eshop price list. */
export function renewalPrices(plan: ProPage['plan'] = 'Web') {
  const p = pricing.subscription.plans.find((x) => x.name === plan) ?? pricing.subscription.plans[0]
  return {
    upfront: pricing.subscription.upfront,
    monthly: p.monthly,
    months: pricing.subscription.minMonths,
    oneOff: plan === 'Web' ? pricing.oneOff.web : pricing.oneOff.eshop,
  }
}
