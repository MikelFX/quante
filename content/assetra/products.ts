// Our own products besides the five tools (./tools.ts), each with its own page on the website (owner,
// 2026-12-14: „Dej každému produktu vlastní landing s CTA ‚chci podobné‘ a předvyplněným
// formulářem“). Kapsa, El. Sklad and DocThink keep their own pages (/kapsa, /el-sklad, /docthink,
// their data in kapsa.ts, el-sklad.ts, docthink.ts); Branka gets a landing at /produkty/branka,
// rendered from `landing` below. The former landings of the tools redirect to /studio, /ads and
// /audit (lib/domains.ts). The names under the hero of /custom and its showcase link here.
//
// Facts only from the data the rest of the site already states (ai.ts): never invent a
// customer, a number or a reference. Where a product is still in development, say so.
// `need` must be one of LEAD_NEEDS: „Chci podobné“ picks it in the contact form.

import { aiBranka } from './ai'
import { kapsa } from './kapsa'
import { elSklad } from './el-sklad'
import { docThink } from './docthink'

export type ProductSlug = 'kapsa' | 'el-sklad' | 'docthink' | 'branka'
type Need = 'AI řešení' | 'Software na míru'

/** The landing of a product without a page of its own (rendered by app/(site)/(web)/produkty/[slug]). */
export interface ProductLanding {
  /** small label over the name */
  tag: string
  /** the name as the page heading */
  title: string
  promise: string
  lead: string
  checks: string[]
  features: { title: string; text: string }[]
  /** a short practical note under the features */
  note?: string
  audience: { title: string; text: string }[]
  /** where the product itself can be tried (null = nowhere yet) */
  tryIt: { label: string; title: string; text: string; href: string } | null
}

export interface OurProduct {
  slug: ProductSlug
  name: string
  /** two or three words: what it is */
  kind: string
  /** one line on the /produkty overview */
  short: string
  /** its page on this website */
  path: string
  status: 'live' | 'dev'
  need: Need
  /** the first line of the message „Chci podobné“ writes into the contact form */
  similar: string
  /** the „Chci podobné“ card at the end of the page */
  end: { title: string; text: string }
  landing?: ProductLanding
}

const similarLine = (name: string, kind: string) =>
  `Chci něco podobného jako ${name} (${kind}). Pro naši firmu bychom potřebovali: `

export const products: OurProduct[] = [
  {
    slug: 'kapsa',
    name: kapsa.name,
    kind: 'Osobní finance',
    short: kapsa.hero.promise,
    path: kapsa.path,
    status: kapsa.status,
    need: 'Software na míru',
    similar: similarLine(kapsa.name, 'AI aplikace na osobní finance'),
    end: { title: kapsa.end.similar.title, text: kapsa.end.similar.text },
  },
  {
    slug: 'el-sklad',
    name: elSklad.name,
    kind: 'Sklad v mobilu',
    short: elSklad.hero.promise,
    path: elSklad.path,
    status: 'live',
    need: 'Software na míru',
    similar: similarLine(elSklad.name, 'skladová aplikace v mobilu'),
    end: { title: elSklad.end.similar.title, text: elSklad.end.similar.text },
  },
  {
    slug: 'docthink',
    name: docThink.name,
    kind: 'Kontrola smluv',
    short: docThink.hero.promise,
    path: docThink.path,
    status: 'live',
    need: 'AI řešení',
    similar: similarLine(docThink.name, 'AI kontrola smluv'),
    end: { title: docThink.end.similar.title, text: docThink.end.similar.text },
  },
  {
    slug: 'branka',
    name: 'Branka',
    kind: 'Fitka a kurty',
    short: 'Rezervace, vstup telefonem a platby pro fitka, kurty a lekce.',
    path: '/produkty/branka',
    status: 'live',
    need: 'Software na míru',
    similar: similarLine('Branka', 'software pro fitka, kurty a lekce'),
    end: { title: 'Chcete podobnou aplikaci?', text: aiBranka.automate.text },
    landing: {
      tag: aiBranka.kicker,
      title: aiBranka.title,
      promise: 'Rezervace, vstup a platby v jedné aplikaci. Provoz bez recepce.',
      lead: aiBranka.lead,
      checks: ['iOS i Android', 'Administrace na webu', 'Dveře z telefonu'],
      features: [
        { title: 'Rezervace', text: 'Kurty, lekce i trenéři. Člen vidí volné časy a rezervuje si v telefonu.' },
        { title: 'Vstup telefonem', text: 'Dveře se otevírají telefonem nebo QR kódem. Bez čipů, karet a klíčů.' },
        { title: 'Platby', text: 'Kartou, Apple Pay a Google Pay rovnou na účet fitka.' },
        { title: 'Přehled v reálném čase', text: 'Kdo je uvnitř, tržby a rezervace. Majitel vidí celé fitko na jedné obrazovce.' },
        { title: 'Aplikace i web', text: 'Aplikace pro iOS i Android pro členy, administrace na webu pro majitele.' },
        { title: 'Převod členů', text: 'Členy převedeme ze starého systému, z tabulky i ze sešitu.' },
      ],
      audience: [
        { title: 'Fitka a posilovny', text: 'Členové si rezervují a vstupují sami, i když na recepci nikdo není.' },
        { title: 'Kurty a sportoviště', text: 'Volné časy kurtů vidí hráči v aplikaci, rezervace po telefonu odpadají.' },
        { title: 'Studia s lekcemi', text: 'Rozvrh lekcí, trenéři a permanentky v jedné aplikaci místo sešitu.' },
      ],
      tryIt: {
        label: 'Web Branky',
        title: 'Branka má vlastní web',
        text: 'Ceník a podrobnosti najdete na webu Branky.',
        href: aiBranka.href,
      },
    },
  },
]

export const productBySlug = (slug: string) => products.find((p) => p.slug === slug)
/** The products that get a landing at /produkty/<slug>. */
export const landingProducts = () => products.filter((p): p is OurProduct & { landing: ProductLanding } => !!p.landing)
/** The status word the site uses for every product in development. */
export const productStatusLabel = (p: Pick<OurProduct, 'status'>) => (p.status === 'dev' ? 'Ve vývoji' : 'K dispozici')

/**
 * Two groups wherever our products are listed together (owner 2026-12-18: „Produkty rozdělit na
 * ‚Hotové‘ a ‚Ve vývoji‘ … je jasné, co si klient může vyzkoušet hned“). The group comes only from
 * `status`: a live product is ready to try even when its screens show sample data (El. Sklad,
 * DocThink keep that note); a product moves to „Hotové“ by itself once its status is 'live'.
 */
export const productGroups = {
  live: { title: 'Hotové', note: 'Vyzkoušíte hned' },
  dev: {
    title: 'Ve vývoji',
    note: 'Na těchto produktech pracujeme. Ukážeme, jak vypadají, a něco podobného můžete chtít už teď.',
  },
}
export type ProductGroup = keyof typeof productGroups
export const productGroup = (p: Pick<OurProduct, 'status'>): ProductGroup => (p.status === 'live' ? 'live' : 'dev')
/** Live first, then in development; the order inside a group stays. */
export const groupProducts = <T extends Pick<OurProduct, 'status'>>(list: T[]) =>
  (['live', 'dev'] as const).map((g) => ({ group: g, items: list.filter((p) => productGroup(p) === g) })).filter((g) => g.items.length > 0)

/** /produkty: every product, one line each. */
export const productsIndex = {
  label: 'Naše produkty',
  title: 'Co jsme postavili',
  sub: 'Vlastní aplikace a AI nástroje, které sami vyvíjíme a provozujeme. Ke každému můžete chtít něco podobného pro svou firmu.',
}
