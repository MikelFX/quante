// Every public page as Markdown for AI agents. Pure: built from the same content the HTML pages
// render (content/assetra/*, through the Qgent knowledge and the catalog), so the two can't drift.
// The proxy serves it for `Accept: text/markdown` and for "<path>.md"; /api/agent/v1/page and the
// site MCP server read it too. Tested in __tests__/agents.test.mjs.

import { buildQgentKnowledge } from '@/content/assetra/qgent'
import { APP_ORIGIN, SITE_ORIGIN, hostKind } from '@/lib/domains'
import { AGENCY, COST, FAQ, MONTHLY, PACKS, PLANS, PRO_NOTE, SITE_ONCE_FROM, SUBSCRIPTIONS, TOOLS, cr } from '@/content/home'
import { AGENCY_FEATURES, IN_THE_STORE, LOOKS, N, PAGE_META, PLAN_STEPS, PRICE_LIST, QUESTIONS, thousands, type ToolPath } from '@/content/tools'
import { AGENT_TILES } from '@/lib/qgent/swarm/tiles'
import { AGENT_PRODUCT_SLUGS, AGENT_TOOL_IDS, agentPageId } from './page-ids'
import { productBySlug, products, productsIndex } from '@/content/assetra/products'
import { assetraTools } from '@/content/assetra/tools'
import { elSkladStudy } from '@/content/assetra/el-sklad-studie'
import type { CaseStudy } from '@/content/assetra/case-studies'
import { AGENT_LINKS, RUNTIME_OFF, type AgentRuntime } from './catalog'
import { agentToolUsd } from './paid-price'
import { creatorQuote } from '@/lib/creator/pricing'
import { CREATOR_FORMATS, KEEP_HOURS, normalizeSettings } from '@/lib/creator/model'
import { AGENT_SHOPS_PAGE, agentShopsMarkdown } from '@/lib/agent-shops/spec'

export interface AgentPage {
  id: string
  title: string
  /** Canonical HTML URL. */
  url: string
  /** Canonical Markdown URL. */
  md: string
  markdown: string
}

type Kind = ReturnType<typeof hostKind>

export { agentPageId }

const list = (xs: readonly string[]) => xs.map((x) => `- ${x}`).join('\n')
const nul = (v: unknown, what: string) => (v === null || v === undefined ? `[${what}: zatím nezveřejněno]` : String(v))

function footer(rt: AgentRuntime) {
  return `\n---\n\nFor agents: whole offer as JSON ${AGENT_LINKS.catalog} · MCP server ${AGENT_LINKS.mcp} · ${AGENT_LINKS.llmsFull}${rt.qboxOpen ? ` · sandboxes for agents ${AGENT_LINKS.qbox.llms}` : ''}\n`
}

/** The homepage and pricing (app/(home)), English like the pages; same data (content/home). */
const plansMd = () => PLANS.map((p) => `### ${p.name}: ${p.price} CZK, one-time\n\n${p.who}.\n\n${list([...p.items])}`).join('\n\n')
const monthlyMd = () => `${MONTHLY.plans.map((p) => `### ${p.name}: ${p.price} CZK a month\n\n${p.who}. Nothing upfront, at least ${MONTHLY.months} months (${p.total} CZK over that time).\n\n${list([...p.items])}`).join('\n\n')}\n\n${list(MONTHLY.rules.map((r) => `${r.h}: ${r.t}`))}`
/** Both ways to pay for the same work, on the homepage and the pricing page. */
const buildMd = () => `## Done for you, paid once\n\n${plansMd()}\n\nA company website without a shop starts at ${SITE_ONCE_FROM} CZK, one-time. Hosting and care after the launch are paid separately.\n\n## Done for you, paid monthly\n\n${monthlyMd()}`
const subscriptionsMd = () => `${list(SUBSCRIPTIONS.map((x) => `${x.name}: ${x.price} (${x.note})`))}${PRO_NOTE && `\n\n${PRO_NOTE}`}`
const creditsMd = () => list([
  `Store (a whole store from a brief): ${cr(COST.store)}`,
  `Ad (one photo ad): ${cr(COST.adPhoto)}, plus ${cr(COST.adPrep)} for preparing a set`,
  `Audit (20 agents): ${cr(COST.audit)}`,
  `Chat edit of a store: ${cr(COST.edit)}`,
  `Free at sign-up: ${cr(COST.free)}`,
  ...PACKS.map((p) => `Pack of ${p.credits} credits: ${p.price} USD`),
  `Agency plan: ${AGENCY.price} USD a month (${AGENCY.items.join('; ')}). ${AGENCY.fine}`,
])

function homePage(): AgentPage {
  const md = `# AssetraDigital: we build it for you, or give you the tools

> Websites, stores, ads and audits, built by AI and owned by you. Order a finished website or store, paid once or monthly, or build it yourself with credits.

## The tools

${TOOLS.map((t) => `- [${t.name}](${SITE_ORIGIN}${t.page}.md) (${t.line}): ${t.text}`).join('\n')}
- [For agencies](${SITE_ORIGIN}/agencies.md): ${PAGE_META['/agencies'].description}

${buildMd()}

## Credits

${creditsMd()}

## Questions

${FAQ.map((f) => `### ${f.q}\n\n${f.a}`).join('\n\n')}

## More pages

- [Pricing](${SITE_ORIGIN}/pricing.md)
- [Custom AI work, in Czech](${SITE_ORIGIN}/custom.md)
- [Websites and stores to order, in Czech](${SITE_ORIGIN}/web-eshop.md)
- [For AI agents](${SITE_ORIGIN}/agents.md)
`
  return { id: 'home', title: 'AssetraDigital: we build it for you, or give you the tools', url: `${SITE_ORIGIN}/`, md: `${SITE_ORIGIN}/index.md`, markdown: md }
}

function pricingPage(): AgentPage {
  const md = `# AssetraDigital pricing

> Have a website or store built, paid once or monthly in CZK, or build it yourself with credits bought in USD.

${buildMd()}

## The tools, with credits

${creditsMd()}

## Every subscription

${subscriptionsMd()}

## Every credit price

${PRICE_LIST.filter((g) => g.tool !== 'Subscriptions').map((g) => `### ${g.tool}\n\n${priceRows(g)}`).join('\n\n')}

To order, use the \`request_quote\` tool at ${SITE_ORIGIN}/api/mcp or the form at ${SITE_ORIGIN}/custom?lang=en#kontakt.
`
  return { id: 'pricing', title: 'AssetraDigital pricing', url: `${SITE_ORIGIN}/pricing`, md: `${SITE_ORIGIN}/pricing.md`, markdown: md }
}

function aiPage(rt: AgentRuntime): AgentPage {
  const k = buildQgentKnowledge()
  const md = `# AssetraDigital: AI řešení a software na míru

> ${k.ai.what}

Firma: ${k.company.name} (${k.company.note}) · Web: ${SITE_ORIGIN}

## Služby

${k.ai.services.map((s) => `### ${s.name}\n\n${s.what}\n\n${list(s.includes)}`).join('\n\n')}

## Pro koho

${list(k.ai.forWhom)}

## Co firmy chtějí nejčastěji

${list(k.ai.commonIdeas)}

## Jak spolupráce probíhá

${k.ai.process.map((s) => `${s.step}. **${s.title}**: ${s.text}`).join('\n')}

## Orientační ceny

${k.ai.pricing.map((p) => `### ${p.package}: ${p.priceFrom}\n\n${p.what} Prototyp ${p.prototype}.\n\n${list(p.includes)}`).join('\n\n')}

${k.ai.note}

## ${assetraTools.title}

${assetraTools.sub}

${assetraTools.items.map((t) => `- [${t.name}](${SITE_ORIGIN}${t.href}.md) (${t.kind}): ${t.text}`).join('\n')}

## Kontakt

${k.contact.howToReachUs} Formulář: ${SITE_ORIGIN}/custom#kontakt. Telefon: ${nul(k.contact.phone, 'telefon')}. E-mail: ${nul(k.contact.email, 'e-mail')}.

## Další stránky

- [Web & Eshop na míru](${SITE_ORIGIN}/web-eshop.md)
- [Kapsa: AI kouč osobních financí](${SITE_ORIGIN}/kapsa.md)
- [El. Sklad: skladový systém se čtečkou čárových kódů](${SITE_ORIGIN}/el-sklad.md)
- [DocThink: AI kontrola smluv](${SITE_ORIGIN}/docthink.md)
- [Naše produkty](${SITE_ORIGIN}/produkty.md)
- [Ceník (anglicky)](${SITE_ORIGIN}/pricing.md)
- [Pro AI agenty](${SITE_ORIGIN}/agents.md)
${footer(rt)}`
  return { id: 'ai', title: 'AssetraDigital: AI řešení a software na míru', url: `${SITE_ORIGIN}/custom`, md: `${SITE_ORIGIN}/custom.md`, markdown: md }
}

function webPage(rt: AgentRuntime): AgentPage {
  const k = buildQgentKnowledge()
  const p = k.agency.pricing
  const md = `# Web & Eshop na míru (AssetraDigital)

> ${k.agency.what}

## Co děláme

${k.agency.services.map((s) => `### ${s.name}\n\n${s.what}\n\n${list(s.includes)}\n\nDostanete: ${s.youGet.join(', ')}.`).join('\n\n')}

## Ceník

**Předplatné** (předem ${p.subscription.upfront}, minimálně ${p.subscription.minimumMonths} měsíců):

${p.subscription.plans.map((pl) => `- **${pl.name}**: ${pl.perMonthCzk} Kč měsíčně, celkem ${pl.totalForMinimumCzk} Kč za ${p.subscription.minimumMonths} měsíců (${pl.includes.join(', ')})`).join('\n')}

${p.subscription.afterMinimum} ${p.subscription.earlyEnd} ${p.subscription.codeBuyout}

**Jednorázově**: web od ${p.oneOff.webFromCzk} Kč, e-shop v balíčcích ${p.oneOff.eshopPackages.map((x) => `${x.name} ${x.priceCzk} Kč (produktů: ${x.products})`).join(', ')}. Správa měsíčně od ${nul(p.oneOff.managementPerMonthFromCzk, 'cena')}, hodinová sazba ${nul(p.oneOff.hourlyRateCzk, 'sazba')}. ${p.oneOff.note}

DPH: ${nul(p.vat, 's DPH / bez DPH')}. ${p.note}

## Pravidla ve smlouvě

${list(k.agency.contractRules)}

## Jak spolupráce probíhá

${k.agency.process.map((s) => `${s.step}. **${s.title}**: ${s.text}`).join('\n')}

## Kontakt

${k.contact.howToReachUs} Formulář: ${SITE_ORIGIN}/web-eshop#kontakt.
${footer(rt)}`
  return { id: 'web-eshop', title: 'Web & Eshop na míru', url: `${SITE_ORIGIN}/web-eshop`, md: `${SITE_ORIGIN}/web-eshop.md`, markdown: md }
}

function kapsaPage(rt: AgentRuntime): AgentPage {
  const k = buildQgentKnowledge().ai.kapsa
  const md = `# Kapsa: AI kouč osobních financí

> ${k.what}

${k.relation} Stav: ${k.status}. Aplikace: ${nul(k.appUrl, 'adresa aplikace')}. Cena: ${nul(k.price, 'cena')}.

## Co umí

${list(k.features)}

${k.install}

## Jak funguje

${k.howItWorks.map((s) => `${s.step}. **${s.title}**: ${s.text}`).join('\n')}

## Co Kapsa dělá a co ne

${list(k.limits)}
${footer(rt)}`
  return { id: 'kapsa', title: 'Kapsa: AI kouč osobních financí', url: `${SITE_ORIGIN}${k.page}`, md: `${SITE_ORIGIN}${k.page}.md`, markdown: md }
}

function elSkladPage(rt: AgentRuntime): AgentPage {
  const k = buildQgentKnowledge().ai.elSklad
  const title = 'El. Sklad: skladový systém se čtečkou čárových kódů'
  const md = `# ${title}

> ${k.what}

${k.relation} Stav: ${k.status}. Cena: po konzultaci. Poptávka: ${SITE_ORIGIN}/custom#kontakt.

## Co umí

${list(k.features)}

${k.install}

## Prohlídka: jeden den ve skladu

${k.tour.map((s) => `${s.step}. **${s.title}**: ${s.text}`).join('\n')}

## Jak El. Sklad nasadíme

${k.howWeSetItUp.map((s) => `${s.step}. **${s.title}**: ${s.text}`).join('\n')}

Případová studie: [${elSkladStudy.title}](${SITE_ORIGIN}${elSkladStudy.path}.md)
${footer(rt)}`
  return { id: 'el-sklad', title, url: `${SITE_ORIGIN}${k.page}`, md: `${SITE_ORIGIN}${k.page}.md`, markdown: md }
}

/** A case study (content/assetra/case-studies.ts) as Markdown: only sections with confirmed content. */
function caseStudyPage(s: CaseStudy, id: string, rt: AgentRuntime): AgentPage {
  const parts = [
    `# ${s.title}\n\n> ${s.lead}\n\nZákazník: ${s.client.toLowerCase()} (jméno neuvádíme). Produkt: [${s.productName}](${SITE_ORIGIN}${s.productPath}.md).`,
    `## Čísla\n\n${s.metrics.map((m) => `- **${m.value}** ${m.label}`).join('\n')}`,
    s.problem.text ? `## ${s.problem.title}\n\n${s.problem.text}` : '',
    `## ${s.built.title}\n\n${s.built.text}`,
    `## ${s.timeline.title}\n\n${s.timeline.steps.map((t) => `- **${t.hash} ${t.title}**: ${t.text}`).join('\n')}`,
    s.results.items.length ? `## ${s.results.title}\n\n${s.results.items.map((r) => `- **${r.title}**: před: ${r.before} Teď: ${r.after}`).join('\n')}` : '',
    s.quote ? `> ${s.quote.text}\n>\n> ${s.quote.who}` : '',
    `## ${s.cta.title}\n\n${s.cta.text}\n\nHodí se hlavně pro:\n\n${s.cta.bullets.map((b) => `- ${b}`).join('\n')}\n\n${s.cta.label}: ${SITE_ORIGIN}${s.path}#kontakt (formulář), nebo nástroj \`request_quote\` na ${SITE_ORIGIN}/api/mcp.`,
    s.results.note,
  ]
  const md = parts.filter(Boolean).join('\n\n') + '\n' + footer(rt)
  return { id, title: s.title, url: `${SITE_ORIGIN}${s.path}`, md: `${SITE_ORIGIN}${s.path}.md`, markdown: md }
}

function docThinkPage(rt: AgentRuntime): AgentPage {
  const k = buildQgentKnowledge().ai.docThink
  const title = 'DocThink: AI kontrola smluv'
  const md = `# ${title}

> ${k.what}

${k.relation} Stav: ${k.status}. Cena: ${k.pricing}. Aplikace: ${k.appUrl}.

## Co umí

${list(k.features)}

## Jak to funguje

${k.howItWorks.map((s) => `${s.step}. **${s.title}**: ${s.text}`).join('\n')}

${k.limits}
${footer(rt)}`
  return { id: 'docthink', title, url: `${SITE_ORIGIN}${k.page}`, md: `${SITE_ORIGIN}${k.page}.md`, markdown: md }
}

function productsPage(rt: AgentRuntime): AgentPage {
  const title = productsIndex.label
  const md = `# ${title}

> ${productsIndex.sub}

${products.map((p) => `- [${p.name}](${SITE_ORIGIN}${p.path}.md) (${p.kind}${p.status === 'dev' ? ', ve vývoji' : ''}): ${p.short}`).join('\n')}

Chcete něco podobného? Napište nám přes formulář: ${SITE_ORIGIN}/produkty#kontakt.
${footer(rt)}`
  return { id: 'produkty', title, url: `${SITE_ORIGIN}/produkty`, md: `${SITE_ORIGIN}/produkty.md`, markdown: md }
}

function productPage(slug: string, rt: AgentRuntime): AgentPage | null {
  const p = productBySlug(slug)
  const l = p?.landing
  if (!p || !l) return null
  const title = `${l.title}: ${l.tag}`
  const md = `# ${title}

> ${l.promise}

${l.lead}

Stav: ${p.status === 'dev' ? 've vývoji' : 'k dispozici'}. Produkt AssetraDigital.${l.tryIt ? ` ${l.tryIt.title}: ${l.tryIt.href}` : ''}

## Co umí

${l.features.map((f) => `- **${f.title}**: ${f.text}`).join('\n')}
${l.note ? `\n${l.note}\n` : ''}
## Pro koho

${l.audience.map((a) => `- **${a.title}**: ${a.text}`).join('\n')}

## Chcete něco podobného?

${p.end.text} Formulář: ${SITE_ORIGIN}${p.path}#kontakt.
${footer(rt)}`
  return { id: `produkt:${slug}`, title, url: `${SITE_ORIGIN}${p.path}`, md: `${SITE_ORIGIN}${p.path}.md`, markdown: md }
}

const LEAD: Readonly<Record<ToolPath, string>> = { '/studio': 'What comes in a store', '/ads': 'What it makes', '/audit': 'The twenty agents', '/edit': 'What you can do', '/sandbox': 'How an agent connects', '/agencies': 'What is included' }
/** What each tool page lists, from the same data its HTML draws. */
const included = (path: ToolPath): string[] => {
  switch (path) {
    case '/studio': return [...IN_THE_STORE]
    case '/ads': return [...LOOKS.filter((l) => l.img).map((l) => `Look: ${l.name}. ${l.text}`), 'A voice-over with captions that follow it, and a call to action at the end', 'A presenter of your own who talks about the product', ...PLAN_STEPS.map((s) => `30-day plan, ${s.h.toLowerCase()}: ${s.t}`)]
    case '/audit': return AGENT_TILES.map((a) => `${a.name}: ${a.role.en}`)
    case '/edit': return ['Change words, photos, colors, sizes and spacing by clicking on them, free', `Point at a spot and say what is wrong; the AI fixes it in the code (${cr(N.askEdit)})`, 'Set the phone and the computer view apart', 'Go back to any earlier version', 'The cart, the checkout and the legal pages stay locked']
    case '/sandbox': return [`Claude (custom connector, sign in, no key): ${APP_ORIGIN}/qbox/mcp`, `Any MCP client: ${AGENT_LINKS.qbox.mcp}`, `REST: ${AGENT_LINKS.qbox.api}/sandboxes`, `Instructions written for agents: ${AGENT_LINKS.qbox.llms}`]
    case '/agencies': return AGENCY_FEATURES.map((f) => `${f.h}: ${f.t}`)
  }
}
const priceRows = (g: (typeof PRICE_LIST)[number]) => list(g.rows.map(([what, price, note]) => `${what}: ${price}${note ? ` (${note})` : ''}`))

/** /studio, /ads, /audit, /edit, /sandbox and /agencies (app/(home)), English like the pages. */
function toolPage(id: (typeof AGENT_TOOL_IDS)[number], rt: AgentRuntime): AgentPage {
  const path = `/${id}` as ToolPath
  const meta = PAGE_META[path]
  const tool = TOOLS.find((t) => t.page === path)
  const prices = PRICE_LIST.find((g) => g.path === path)
  const open = tool ? `Assetra ${tool.name} is one of the tools of AssetraDigital. Open it (needs an account): ${APP_ORIGIN}${new URL(tool.href, APP_ORIGIN).pathname}.` : `The Agency plan of AssetraDigital. It is ordered in the app, in Billing: ${APP_ORIGIN}/billing#agency.`
  const md = `# ${meta.title}

> ${meta.description}

${open}

## ${LEAD[path]}

${list(included(path))}

## Price

${prices ? `${priceRows(prices)}\n\nThe same credits pay for every tool. Packs: ${SITE_ORIGIN}/pricing.md` : list([`${thousands(N.agency)} USD a month`, `${thousands(N.agencyYear)} USD a year (${thousands(N.agency * 12 - N.agencyYear)} USD less than twelve months)`, AGENCY.fine])}

## Questions

${QUESTIONS[path].map((x) => `### ${x.q}\n\n${x.a}`).join('\n\n')}
${footer(rt)}`
  return { id, title: meta.title, url: SITE_ORIGIN + path, md: `${SITE_ORIGIN}${path}.md`, markdown: md }
}

function agentsPage(rt: AgentRuntime): AgentPage {
  const md = `# For AI agents

You are welcome here. Everything on assetradigital.agency is available to you in machine-readable form, without scraping (the tools themselves and the APIs run on quantecode.com):

- **Whole offer as JSON** (products, prices from the billing code, contact, what is not published yet): ${AGENT_LINKS.catalog}
- **MCP server** (Streamable HTTP, no key): ${AGENT_LINKS.mcp} — tools get_catalog, list_pages, read_page, search_site, get_changelog, get_contact, request_quote
- **Ask for a quote for your person** (only when they asked; a few per day): POST ${APP_ORIGIN}/api/agent/v1/inquiry with { contact, name, need, message, consent: true, agent }
- **Markdown of every page**: send \`Accept: text/markdown\`, or add ".md" to the path (home: /index.md)
- **Search**: ${AGENT_LINKS.search}?q=e-shop
- **Paid tools** (one Sandbox account and key for everything; ${rt.x402 ? 'top up yourself over x402, USDC' : 'prepaid balance'}; charged only when the site could be read, returned when the work fails):
  - Store review by 20 agents: POST ${AGENT_LINKS.review} { url, rights: true } — $${agentToolUsd('review').toFixed(2)}
  - Store scan into structured JSON (products, prices, brand, colours): POST ${AGENT_LINKS.scan} { url, rights: true } — $${agentToolUsd('scan').toFixed(2)}
- **OpenAPI**: ${AGENT_LINKS.openapi} · **API catalog** (RFC 9727): ${AGENT_LINKS.apiCatalog}
- **llms.txt**: ${AGENT_LINKS.llmsSite}, ${AGENT_LINKS.llmsApp}, full text ${AGENT_LINKS.llmsFull}
- **Assetra Sandbox, computers for agents**${rt.qboxOpen ? (rt.x402 ? ' (pay by yourself over x402, USDC)' : ' (paid)') : ' (invite-only beta)'}: ${AGENT_LINKS.qbox.llms}

Rules: the homepage, the tools, the pricing and the APIs are in English; the pages about custom work and our apps are in Czech, English, German and Russian (\`?lang=\`), their Markdown in Czech. Prices are real (computed from the code that charges them). A null or "[…: zatím nezveřejněno]" means the fact is not published yet — say so, never guess it. You may quote, summarise and cite these pages; please link the canonical URL.
`
  return { id: 'agents', title: 'For AI agents', url: `${SITE_ORIGIN}/agents.md`, md: `${SITE_ORIGIN}/agents.md`, markdown: md }
}

function agentShopsPage(rt: AgentRuntime): AgentPage {
  return { id: 'agent-shops', title: 'Agent-ready stores', url: AGENT_SHOPS_PAGE, md: `${AGENT_SHOPS_PAGE}.md`, markdown: agentShopsMarkdown() + footer(rt) }
}

/** Content Creator (app/creator): prices from the code that charges them. */
function creatorPage(rt: AgentRuntime): AgentPage {
  const url = `${APP_ORIGIN}/creator`
  const price = (step: 'create' | 'final', raw: { format: string; kind: string; seconds?: number }) => cr(creatorQuote(step, normalizeSettings(raw), true).credits)
  const md = `# Content Creator: an editor for social media

> Design your own look by clicking and dragging, or let AI do it, and turn a video or a photo into a finished post or ad.

The editor opens without an account: ${url}?start=1. Uploads, AI, files and saving need one.

## What it does

${list([
  'Brand kit: your logo, colors, fonts and your own graphics in one design, filled in from the address of your store',
  'Text, shapes, drawings, photos, frames, stickers and movement, on a picture you click, drag and type on',
  'AI makes a new element or changes the picked one from one sentence; the result stays editable',
  `A finished post from your own video or photo and one sentence: ${Object.values(CREATOR_FORMATS).map((f) => `${f.id} ${f.width}×${f.height}`).join(', ')}, with a caption, a cover and the prompt`,
  'Any finished piece can run as an ad: it gets a tracking link that counts visits and orders in your store',
  'Elements and the whole look can go into your own store as a draft; you publish it',
  'A library of designs from other people, free or paid with credits',
])}

Finished files wait ${KEEP_HOURS} hours to be downloaded, then they are deleted; a piece used as an ad stays until it is removed from the ads. Posting to the networks is up to the person. Results are marked as made with AI.

## Price

${list([
  'The editor, the Brand kit and files made by hand: free',
  `A photo post from your upload: ${price('create', { format: 'post', kind: 'image' })}`,
  `A 10-second Reel from your upload, 480p draft: ${price('create', { format: 'reel', kind: 'video', seconds: 10 })}`,
  `The same Reel as a 1080p final: ${price('final', { format: 'reel', kind: 'video', seconds: 10 })}`,
])}

The price of every step is shown before it starts, and a step that fails is returned. The same credits pay for every tool. Packs: ${SITE_ORIGIN}/pricing.md
${footer(rt)}`
  return { id: 'creator', title: 'Content Creator: an editor for social media', url, md: `${url}.md`, markdown: md }
}

function qboxPage(rt: AgentRuntime, qboxLlms: string): AgentPage {
  return { id: 'qbox', title: 'Assetra Sandbox', url: AGENT_LINKS.qbox.page, md: AGENT_LINKS.qbox.llms, markdown: qboxLlms + footer(rt) }
}

/** One page by id (see agentPageId). `qboxLlms` = lib/qbox/openapi.ts llmsTxt(), passed in to keep this file free of it. */
export function agentPage(id: string, rt: AgentRuntime = RUNTIME_OFF, qboxLlms = ''): AgentPage | null {
  if (id === 'home') return homePage()
  if (id === 'pricing') return pricingPage()
  if (id === 'ai') return aiPage(rt)
  if (id === 'web-eshop') return webPage(rt)
  if (id === 'kapsa') return kapsaPage(rt)
  if (id === 'el-sklad') return elSkladPage(rt)
  if (id === 'el-sklad-studie') return caseStudyPage(elSkladStudy, id, rt)
  if (id === 'docthink') return docThinkPage(rt)
  if (id === 'produkty') return productsPage(rt)
  if (id.startsWith('produkt:')) return productPage(id.slice(8), rt)
  if (id === 'agents') return agentsPage(rt)
  if (id === 'qbox') return qboxPage(rt, qboxLlms)
  if (id === 'agent-shops') return agentShopsPage(rt)
  if (id === 'creator') return creatorPage(rt)
  const tool = AGENT_TOOL_IDS.find((t) => t === id)
  return tool ? toolPage(tool, rt) : null
}

/** Every page, in reading order. */
export function agentPages(rt: AgentRuntime = RUNTIME_OFF, qboxLlms = ''): AgentPage[] {
  const ids = ['home', ...AGENT_TOOL_IDS, 'pricing', 'agents', 'ai', 'web-eshop', 'kapsa', 'el-sklad', 'el-sklad-studie', 'docthink', 'produkty', ...AGENT_PRODUCT_SLUGS.map((s) => `produkt:${s}`), 'creator', 'qbox', 'agent-shops']
  return ids.map((id) => agentPage(id, rt, qboxLlms)).filter((p): p is AgentPage => !!p)
}

/** A page by any URL or path an agent hands us ("https://assetradigital.agency/ads", "/web-eshop.md", "qbox"; former Quante addresses too). */
export function agentPageFor(input: string, rt: AgentRuntime = RUNTIME_OFF, qboxLlms = ''): AgentPage | null {
  const s = input.trim()
  if (!s) return null
  if (agentPages(rt, qboxLlms).some((p) => p.id === s)) return agentPage(s, rt, qboxLlms)
  let kind: Kind = 'shared'
  let path = s
  try {
    const u = new URL(s)
    kind = hostKind(u.host)
    path = u.pathname
  } catch {
    if (!s.startsWith('/')) path = '/' + s
  }
  const id = agentPageId(path, kind)
  return id ? agentPage(id, rt, qboxLlms) : null
}
