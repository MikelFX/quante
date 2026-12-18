// Every product we have built, each with its own page on the AssetraDigital website (owner,
// 2026-12-14: „Dej každému produktu vlastní landing s CTA ‚chci podobné‘ a předvyplněným
// formulářem“). Kapsa, El. Sklad and DocThink keep their own pages (/kapsa, /el-sklad, /docthink,
// their data in kapsa.ts, el-sklad.ts, docthink.ts); the Quante products and Branka get a landing at
// /produkty/<slug>, rendered from `landing` below. The product strip under the homepage hero, the
// showcase cards, the „Produkty“ menu and the footer all link here.
//
// Facts only from the data the rest of the site already states (modules.ts, ai.ts): never invent a
// customer, a number or a reference. Where a product is still in development, say so.
// `need` must be one of LEAD_NEEDS: „Chci podobné“ picks it in the contact form.

import { aiBranka, aiBuilt } from './ai'
import { kapsa } from './kapsa'
import { elSklad } from './el-sklad'
import { docThink } from './docthink'
import { moduleBySlug, moduleHref, quanteHome, type ModuleSlug } from './modules'

export type ProductSlug = 'quantecode' | 'qgent' | 'qads' | 'qails' | 'kapsa' | 'el-sklad' | 'docthink' | 'branka'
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
  /** which Quante module draws the demo beside the words (ModuleVisual); Branka shows its phones */
  demo: ModuleSlug | 'branka'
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

const mod = (slug: ModuleSlug) => {
  const m = moduleBySlug(slug)
  if (!m) throw new Error(`products: no module ${slug}`)
  return m
}
const built = (id: 'quante' | 'qgent' | 'qads') => aiBuilt.items.find((p) => p.id === id)!

const similarLine = (name: string, kind: string) =>
  `Chci něco podobného jako ${name} (${kind}). Pro naši firmu bychom potřebovali: `

const generate = mod('generate')
const qgent = mod('qgent')
const qads = mod('qads')
const qails = mod('qails')

export const products: OurProduct[] = [
  {
    slug: 'quantecode',
    name: 'QuanteCode',
    kind: 'AI e-shopy',
    short: 'AI, která podle zadání postaví celý e-shop, nasadí ho a sama opraví build.',
    path: '/produkty/quantecode',
    status: 'live',
    need: 'AI řešení',
    similar: similarLine('Quante', 'AI, která staví e-shopy'),
    end: { title: 'Chcete podobný AI nástroj?', text: 'Quante jsme postavili sami: AI, která píše kód, nasazuje ho a opravuje se. Stejně tak postavíme AI nástroj pro vaši firmu.' },
    landing: {
      tag: built('quante').kicker,
      title: 'Quante',
      promise: 'Popíšete obchod a AI ho postaví, nasadí a ohlídá.',
      lead: built('quante').lead,
      checks: ['Zadání v chatu', 'Kód si stáhnete', 'Opravy buildu zdarma'],
      demo: 'generate',
      features: generate.features,
      note: generate.note,
      audience: [
        { title: 'Malé obchody a výrobci', text: 'Prodáváte vlastní výrobky a chcete e-shop bez programátora, s pokladnou, dopravou a administrací.' },
        { title: 'Značky a tvůrci', text: 'Chcete obchod s vlastním vzhledem. Quante píše stránky pro každý e-shop zvlášť, ne do jedné šablony.' },
        { title: 'Agentury', text: 'Stavíte obchody pro klienty. Kód každého obchodu si stáhnete a můžete ho předat.' },
      ],
      tryIt: {
        label: 'Vyzkoušet',
        title: 'Quante běží na quantecode.com',
        text: 'Celý e-shop si můžete nechat postavit hned. Na quantecode.com najdete i ceník a ostatní moduly.',
        href: quanteHome(),
      },
    },
  },
  {
    slug: 'qgent',
    name: 'Qgent',
    kind: '20 AI agentů',
    short: 'Dvacet AI agentů najednou projde e-shop a navrhne úpravy.',
    path: '/produkty/qgent',
    status: 'live',
    need: 'AI řešení',
    similar: similarLine('Qgent', 'tým AI agentů, který kontroluje e-shopy'),
    end: { title: 'Chcete vlastní tým AI agentů?', text: 'Qgent jsme postavili sami: dvacet agentů, kteří pracují naráz a každý hlídá něco jiného. Stejně tak postavíme agenty, kteří zkontrolují nebo zpracují vaši práci.' },
    landing: {
      tag: built('qgent').kicker,
      title: 'Qgent',
      promise: qgent.lead,
      lead: built('qgent').lead,
      checks: ['Stačí adresa', 'Každý návrh potvrdíte', 'Na vašem webu nic nemění'],
      demo: 'qgent',
      features: qgent.features,
      note: qgent.note,
      audience: [
        { title: 'Majitelé e-shopů', text: 'Chcete vědět, co na úvodní stránce a u produktu chybí nebo brzdí nákup, a co s tím udělat.' },
        { title: 'Obchody na jiné platformě', text: 'Agenti z adresy vašeho e-shopu postaví nový obchod v Quante i s návrhy, které jste přijali.' },
        { title: 'Agentury a správci webů', text: 'První kontrola e-shopu klienta: nadpisy, texty, ceny, doprava, SEO, mobil i právní minimum.' },
      ],
      tryIt: {
        label: 'Vyzkoušet',
        title: 'Pošlete agenty na svůj e-shop',
        text: 'Qgent běží na quantecode.com. Zadáte adresu a díváte se, jak agenti procházejí stránku.',
        href: moduleHref({ slug: 'qgent' }),
      },
    },
  },
  {
    slug: 'qads',
    name: 'Qads',
    kind: 'AI reklamy',
    short: 'Reklamní fotky a videa z fotky produktu, připravené ke stažení.',
    path: '/produkty/qads',
    status: 'live',
    need: 'AI řešení',
    similar: similarLine('Qads', 'AI, která dělá reklamní fotky a videa'),
    end: { title: 'Chcete podobný AI nástroj?', text: 'Qads jsme postavili sami: z fotky produktu udělá reklamní fotky, videa a texty. Stejně tak postavíme AI, která vytváří obsah pro vaši firmu.' },
    landing: {
      tag: built('qads').kicker,
      title: 'Qads',
      promise: qads.lead,
      lead: built('qads').lead,
      checks: ['Fotky i videa', 'Formáty pro sítě', 'Ke stažení'],
      demo: 'qads',
      features: qads.features,
      note: qads.note,
      audience: [
        { title: 'E-shopy', text: 'Reklamní fotky a krátká videa k produktům, i když nemáte fotografa ani studio.' },
        { title: 'Tvůrci a značky', text: 'AI postava, která o produktu namluví svislé video pro TikTok, Reels nebo Shorts.' },
        { title: 'Marketéři a agentury', text: 'Několik variant a formátů od jedné reklamy, abyste mohli zkoušet, co funguje.' },
      ],
      tryIt: {
        label: 'Vyzkoušet',
        title: 'Qads běží na quantecode.com',
        text: 'Nahrajete fotku produktu a vyberete formát a styl. Hotové soubory si stáhnete.',
        href: moduleHref({ slug: 'qads' }),
      },
    },
  },
  {
    slug: 'qails',
    name: 'Qails',
    kind: 'E-maily obchodů',
    short: 'E-maily všech obchodů v jedné schránce.',
    path: '/produkty/qails',
    status: 'dev',
    need: 'AI řešení',
    similar: similarLine('Qails', 'jedna schránka pro e-maily všech obchodů'),
    end: { title: 'Potřebujete mít e-maily pohromadě?', text: 'Napište nám, kolik schránek a obchodů máte a co vás na e-mailech zdržuje. Spojení schránek nebo AI, která třídí zprávy, postavíme i pro vás.' },
    landing: {
      tag: 'Jedna schránka pro všechny obchody',
      title: 'Qails',
      promise: qails.lead,
      lead: 'Kdo prodává ve více obchodech, má i víc schránek. Qails je spojí do jedné: objednávky, dotazy i reklamace ze všech obchodů na jednom místě, u každé zprávy je vidět, ke kterému obchodu patří.',
      checks: ['Ve vývoji', 'Pro obchody z Quante'],
      demo: 'qails',
      features: qails.features,
      note: qails.note,
      audience: [
        { title: 'Kdo má víc obchodů', text: 'Nemusíte přepínat mezi schránkami. Všechny zprávy jsou v jedné a poznáte, odkud přišly.' },
        { title: 'Zákaznická podpora', text: 'Jedno hledání projde e-maily všech obchodů, takže dohledáte objednávku i starší dotaz.' },
      ],
      tryIt: null,
    },
  },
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
      demo: 'branka',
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
  sub: 'Vlastní aplikace a AI nástroje, které sami vyvíjíme a provozujeme. Ke každému produktu můžete chtít něco podobného pro svou firmu.',
}

/** The Quante group of the „Produkty“ menu on this website: modules with a landing here link to it. */
export const ASSETRA_MODULE_PAGES: Partial<Record<ModuleSlug, string>> = {
  generate: '/produkty/quantecode',
  qgent: '/produkty/qgent',
  qads: '/produkty/qads',
  qails: '/produkty/qails',
}
