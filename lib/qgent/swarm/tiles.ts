// The 20 Qgent agents as tiles (owner 2026-12-10: „Dvacet agentů je zatím jen číslo … mřížka
// dvaceti dlaždic se jménem agenta a jedním skutečným nálezem“). Shown on /quante/qgent and drawn
// into its share image (/og/qgent). One tile per agent of SWARM_AGENTS, in the same order.
//
// `rule` tiles quote a finding title exactly as the free rule checks write it (checks.ts; a number
// stands where the check prints a count) — a test keeps them in step. The six agents that read the
// page only through the model (`ai`) have no fixed wording, so their line is an example of the kind
// of finding they return, and the page says so.
import { SWARM_AGENTS } from './agents.ts'

export interface AgentTile {
  id: string
  name: string
  role: { cs: string; en: string }
  finding: { cs: string; en: string }
  source: 'rule' | 'ai'
}

const ROLE_CS: Record<string, string> = {
  scout: 'Struktura stránky',
  headline: 'Hlavní sdělení',
  copy: 'Texty',
  typo: 'Pravopis',
  cta: 'Tlačítka',
  nav: 'Menu',
  cards: 'Karty produktů',
  detail: 'Stránka produktu',
  price: 'Ceny',
  trust: 'Důvěra',
  shipping: 'Doprava a vrácení',
  checkout: 'Cesta do košíku',
  seo: 'Výsledek v Googlu',
  schema: 'Strukturovaná data',
  alt: 'Popisky obrázků',
  access: 'Přístupnost',
  mobile: 'Telefony',
  speed: 'Rychlost',
  legal: 'Podmínky a soukromí',
  social: 'Sdílení',
}

const FINDING: Record<string, { cs: string; en: string; source: 'rule' | 'ai' }> = {
  scout: { source: 'rule', cs: 'Na stránce není hlavní nadpis (h1)', en: 'The page has no main heading (h1)' },
  headline: { source: 'ai', cs: 'Z nadpisu není poznat, co obchod prodává', en: 'The headline doesn’t say what the store sells' },
  copy: { source: 'ai', cs: 'Odstavec o „kvalitě a tradici“ neříká nic konkrétního', en: 'The “quality and tradition” paragraph says nothing concrete' },
  typo: { source: 'ai', cs: 'Stránka střídá „e-shop“ a „eshop“', en: 'The page mixes “e-shop” and “eshop”' },
  cta: { source: 'rule', cs: 'Na stránce není žádné výrazné tlačítko', en: 'No clear button on the page' },
  nav: { source: 'rule', cs: 'V menu je 18 odkazů', en: 'The menu has 18 links' },
  cards: { source: 'ai', cs: 'Dvě karty produktů nemají fotku', en: 'Two product cards have no photo' },
  detail: { source: 'ai', cs: 'U hrnku chybí objem a jestli patří do myčky', en: 'The mug’s page gives no volume and says nothing about the dishwasher' },
  price: { source: 'rule', cs: 'U produktů na úvodní stránce nejsou ceny', en: 'Products on the home page show no prices' },
  trust: { source: 'rule', cs: 'Není vidět, jak vás kontaktovat', en: 'No visible way to contact you' },
  shipping: { source: 'rule', cs: 'Chybí informace o dopravě', en: 'No delivery information' },
  checkout: { source: 'ai', cs: 'Tlačítko „Do košíku“ je až pod dlouhým popisem', en: 'The “Add to cart” button sits below a long description' },
  seo: { source: 'rule', cs: 'Chybí meta popis', en: 'No meta description' },
  schema: { source: 'rule', cs: 'Produkt nemá strukturovaná data', en: 'The product has no structured data' },
  alt: { source: 'rule', cs: 'Obrázky bez alt textu (7)', en: 'Images without alt text (7)' },
  access: { source: 'rule', cs: 'Odkazy bez textu (3)', en: 'Links without text (3)' },
  mobile: { source: 'rule', cs: 'Stránka není nastavená pro mobily', en: 'The page isn’t set up for phones' },
  speed: { source: 'rule', cs: 'Obrázky se načítají všechny najednou', en: 'All images load at once' },
  legal: { source: 'rule', cs: 'Nenašli jsme obchodní podmínky', en: 'No terms and conditions found' },
  social: { source: 'rule', cs: 'Sdílený odkaz nemá obrázek ani titulek', en: 'Shared links have no image or title' },
}

export const AGENT_TILES: readonly AgentTile[] = SWARM_AGENTS.map((a) => {
  const f = FINDING[a.id]
  return {
    id: a.id,
    name: a.name,
    role: { cs: ROLE_CS[a.id] ?? a.role, en: a.role },
    finding: { cs: f?.cs ?? '', en: f?.en ?? '' },
    source: f?.source ?? 'ai',
  }
})

/** The tile's colour: the same hue turn the /qgent stage gives this agent's cursor (agentHue). */
export { agentHue, agentIndex } from './agents.ts'
