// Case study: El. Sklad in a real warehouse (owner 2026-12-16: „El. Sklad jako první případová studie“).
// The customer is NEVER named — not here, not in a picture, a file name or metadata (owner 2026-12-03:
// the public name is only „El. Sklad“). Every fact below is either in the app's own release history or
// was given by the owner; a figure nobody has confirmed stays null and is simply not rendered. Never
// type a number here that is not one of those. Screens are the demo-data screens of /el-sklad.
// Rendered on /el-sklad/pripadova-studie, as a strip in the El. Sklad showcase on the homepage, and as
// a Markdown page for agents (lib/agents/pages.ts).

// The shape (and how to add a study for another product) is content/assetra/case-studies.ts.

import { elSklad, elSkladScreen } from './el-sklad'
import type { CaseStudy } from './case-studies'

export type { StudyMetric } from './case-studies'

const shot = (id: string) => {
  const p = elSkladScreen(id)
  return { src: p.src, dark: p.dark, title: p.title, text: p.text }
}

export const elSkladStudy = {
  product: 'el-sklad',
  productName: elSklad.name,
  productPath: elSklad.path,
  status: elSklad.statusLabel,
  path: '/el-sklad/pripadova-studie',
  label: 'Případová studie',
  title: 'El. Sklad ve skutečném skladu',
  /** Meta description (≤155 characters). */
  description: 'Případová studie: jak jsme pro distributora potravin postavili skladovou aplikaci se čtečkou a jak rostla podle provozu.',
  lead: 'Skladovou aplikaci jsme postavili pro jednoho zákazníka a ladili ji přímo podle provozu jeho skladu. Od první verze 30. 10. 2026 každá další přidala to, co sklad v ten týden potřeboval.',
  /** Who the customer is, without a name (owner decides how specific this may be). */
  client: 'Distributor potravin',

  /** Big figures. Only facts: release history or numbers the owner gave. */
  metrics: [
    { value: '5 týdnů', label: 'od první verze k dnešní podobě (verze 0.18)', source: 'release' },
    { value: String(elSklad.features.items.length), label: 'hlavních funkcí, většina přibyla až za provozu', source: 'release' },
  ],

  shots: [shot('vychystani'), shot('prijem'), shot('pripraveno')],

  problem: {
    label: 'Výchozí stav',
    title: 'S čím sklad začínal',
    /** Filled from the owner's answer; null = section not rendered. */
    text: null as string | null,
  },

  built: {
    label: 'Co jsme postavili',
    title: 'Jedna aplikace pro sklad i kancelář',
    text: 'Kancelář zadává objednávky a příjmy na počítači, skladníci je vyřizují v telefonu skenem čárových kódů. Aplikace hlídá trvanlivost a šarže, po vychystání sama připraví štítek, dodací list i fakturu a ve 3D modelu skladu ukáže, kde stojí která paleta.',
  },

  /** How the app grew with the warehouse — the app's own release history (dates + versions). */
  timeline: {
    label: 'Jak aplikace rostla',
    title: 'Každý týden to, co sklad potřeboval',
    steps: [
      { hash: '30. 10.', title: 'První verze', text: 'Produkty, příjem a výdej skenem kamerou, objednávky z kanceláře a vychystání v mobilu.' },
      { hash: '31. 10.', title: 'Dva sklady a faktura', text: 'Každý sklad má vlastní stavy a řadu dokladů, přesun mezi sklady a faktura k objednávce.' },
      { hash: 'v0.6', title: 'Etikety GS1 a čtečka', text: 'Z etiket na kartonech a paletách se sama doplní trvanlivost, šarže a váha. Funguje i externí čtečka.' },
      { hash: 'v0.8–0.11', title: 'Doklady, příjem palet a škody', text: 'QR platba na faktuře, dodací list, slepý příjem palet a zápis škod s fotkou přímo z mobilu.' },
      { hash: 'v0.12', title: 'Sklad 3D', text: 'Hotové objednávky stojí jako palety na svých místech ve 3D modelu skladu, kancelář je vidí z počítače.' },
      { hash: 'v0.13–0.18', title: 'Role, vzorky a mapa regálů', text: 'Nový vzhled s většími tlačítky, role Sklad, Kancelář a Admin, zásilky vzorků, adresář firem a mapa regálů.' },
    ],
  },

  results: {
    label: 'Výsledky',
    title: 'Co se změnilo',
    /** Before → after pairs from the owner; empty = section shows the release facts only. */
    items: [] as { title: string; before: string; after: string }[],
    note: 'Údaje z historie vydání aplikace (30. 10. až 2. 12. 2026).',
  },

  /** A sentence from the customer, signed without a name. Only if the owner sends one. */
  quote: null as { text: string; who: string } | null,

  /** For warehouses like this one: fills the contact form with the El. Sklad need and this first line. */
  cta: {
    label: 'Chci podobný sklad',
    title: 'Máte sklad, kde se pořád něco hledá a přepisuje?',
    text: 'Projdeme s vámi, jak dnes přijímáte, vychystáváte a vydáváte zboží, a ukážeme vám El. Sklad v telefonu. Co chybí, doprogramujeme.',
    message: 'Chci podobný sklad jako El. Sklad. Náš sklad (kolik lidí, jaké zboží, co nás dnes zdržuje): ',
    more: 'Více o El. Skladu',
    bullets: [
      'Sklady potravin a zboží s trvanlivostí a šaržemi',
      'Distribuce a velkoobchod s objednávkami z kanceláře',
      'Příjem palet, kartony s etiketami GS1, více skladů',
    ],
  },

  /** Homepage strip inside the El. Sklad showcase. */
  teaser: {
    kicker: 'Případová studie',
    title: 'Jak El. Sklad běží ve skutečném skladu',
    cta: 'Přečíst případovou studii',
  },
} satisfies CaseStudy
