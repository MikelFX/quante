// Qgent swarm: the 20 agents that go through a store together (/qgent). Pure data — the review
// route, the checks, the model prompt and the stage on the client all read this one list, so an
// agent's name, bag and job are the same everywhere. No imports (tests load this file directly).

export interface SwarmAgent {
  /** stable id, used in findings and in the model's JSON schema */
  id: string
  /** short name on the cursor tag */
  name: string
  /** one line in the UI: what this agent looks at */
  role: string
  /** what the model is asked to look for on this agent's behalf */
  focus: string
}

export const SWARM_AGENTS: readonly SwarmAgent[] = [
  { id: 'scout', name: 'Scout', role: 'Page structure', focus: 'the page structure: one clear h1, a logical heading order, sections that tell a story from hero to proof to call to action' },
  { id: 'headline', name: 'Headline', role: 'The first message', focus: 'the hero headline and subheadline: is it instantly clear what the store sells and why to buy here' },
  { id: 'copy', name: 'Copy', role: 'Texts', focus: 'body copy that is vague, long-winded or generic; rewrite it tighter and more concrete, keeping the facts' },
  { id: 'typo', name: 'Proof', role: 'Spelling & grammar', focus: 'typos, grammar mistakes, mixed languages, inconsistent capitalisation' },
  { id: 'cta', name: 'CTA', role: 'Buttons', focus: 'buttons and calls to action: vague labels ("Click here", "More"), missing CTA in the hero, too many competing CTAs' },
  { id: 'nav', name: 'Menu', role: 'Navigation', focus: 'the main menu: unclear or too many items, missing key pages (shop, about, contact)' },
  { id: 'cards', name: 'Cards', role: 'Product cards', focus: 'product cards and listings: names, missing prices, missing photos, weak titles' },
  { id: 'detail', name: 'Detail', role: 'Product page', focus: 'the product page: thin or missing description, missing benefits, missing size / material / care facts the shopper needs' },
  { id: 'price', name: 'Price', role: 'Prices', focus: 'price clarity: currency, VAT, discounts shown honestly, prices that are hard to find' },
  { id: 'trust', name: 'Trust', role: 'Trust', focus: 'trust: who runs the store, contact details, guarantees, real reviews (never invent any)' },
  { id: 'shipping', name: 'Ship', role: 'Delivery & returns', focus: 'delivery times and prices, free-shipping threshold, returns — visible before checkout' },
  { id: 'checkout', name: 'Cart', role: 'Way to the cart', focus: 'friction on the way to the cart: hidden add-to-cart, distractions, unclear next step' },
  { id: 'seo', name: 'SEO', role: 'Google result', focus: 'the page title and meta description as they appear in Google: length, keywords, brand' },
  { id: 'schema', name: 'Schema', role: 'Structured data', focus: 'structured data (JSON-LD Product, Organization, BreadcrumbList) for rich results' },
  { id: 'alt', name: 'Alt', role: 'Photo descriptions', focus: 'images without alt text or with useless alt text such as file names' },
  { id: 'access', name: 'Access', role: 'Accessibility', focus: 'accessibility: page language, links and buttons without text, form fields without labels, contrast problems you can infer' },
  { id: 'mobile', name: 'Mobile', role: 'Phones', focus: 'phone readiness: viewport meta, long unbroken text, too many menu items for a small screen' },
  { id: 'speed', name: 'Speed', role: 'Speed', focus: 'page weight: many scripts, heavy HTML, images without lazy loading, third-party widgets' },
  { id: 'legal', name: 'Legal', role: 'Terms & privacy', focus: 'legal basics for an EU e-shop: terms, privacy policy, cookie consent, company identification' },
  { id: 'social', name: 'Social', role: 'Sharing', focus: 'how the store looks when shared: Open Graph title and image, social profiles, newsletter sign-up' },
] as const

export const SWARM_AGENT_IDS: readonly string[] = SWARM_AGENTS.map((a) => a.id)

const INDEX = new Map(SWARM_AGENTS.map((a, i) => [a.id, i]))

/** The agent's position in the list (its colour on the stage), -1 for an unknown id. */
export function agentIndex(id: string): number {
  return INDEX.get(id) ?? -1
}

/** The agent's bag: the six colours of our shopping bag in turn, the same on every page. */
export const AGENT_COLORS = ['orange', 'blue', 'pink', 'yellow', 'lilac', 'green'] as const
export type AgentColor = (typeof AGENT_COLORS)[number]
export function agentColor(i: number): AgentColor {
  return AGENT_COLORS[(i < 0 ? 0 : i) % AGENT_COLORS.length]
}
