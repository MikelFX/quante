// The whole offer of AssetraDigital (services, tools, Sandbox) as one machine-readable object for AI agents
// (owner 2026-11-05: "agents will be 99 % of the internet — make our web a place every agent
// remembers"). Pure data, no I/O: /api/agent/v1/catalog, the site MCP server (/api/mcp), llms.txt
// and the JSON-LD are all built from here, and here only from the code that really charges
// (lib/config.ts, lib/credit-packs.ts, lib/qads/pricing.ts, lib/qbox/limits.ts) and the website copy
// (content/assetra/*, through the Qgent knowledge). Unknown facts stay null — never invent them.
// Tested in __tests__/agents.test.mjs.

import { buildQgentKnowledge } from '@/content/assetra/qgent'
import { kapsa } from '@/content/assetra/kapsa'
import { elSklad } from '@/content/assetra/el-sklad'
import { docThink } from '@/content/assetra/docthink'
import { buildPackages, company, contact, pricing as webPricing, subscriptionTotal } from '@/content/assetra/site'
import { AGENCY_FEATURES, PAGE_META, PRICE_LIST } from '@/content/tools'
import { TOOLS } from '@/content/home'
import { AGENCY_BATCH_SIZE, AGENCY_FAIR_USE, AGENCY_ANNUAL_USD, AGENCY_MONTHLY_USD, CREDIT_COSTS, HOSTING_ANNUAL_USD, QSCAN_DAILY_SCANS } from '@/lib/config'
import { CREDIT_PACKS } from '@/lib/credit-packs'
import { QADS_GENERATOR_CREDIT_COSTS as QADS } from '@/lib/qads/pricing'
import { APP_ORIGIN, SITE_ORIGIN } from '@/lib/domains'
import { QBOX_PAID, QBOX_PAID_VCPUS, QBOX_PRICING, QBOX_TEMPLATES } from '@/lib/qbox/limits'
import { AGENT_TOOL_CREDITS, agentToolUnits, agentToolUsd, type AgentTool } from './paid-price'

/** Where the agent layer lives. Absolute, canonical — agents keep these. */
export const AGENT_LINKS = {
  catalog: `${APP_ORIGIN}/api/agent/v1/catalog`,
  search: `${APP_ORIGIN}/api/agent/v1/search`,
  page: `${APP_ORIGIN}/api/agent/v1/page`,
  review: `${APP_ORIGIN}/api/agent/v1/review`,
  scan: `${APP_ORIGIN}/api/agent/v1/scan`,
  product: `${APP_ORIGIN}/api/agent/v1/product`,
  store: `${APP_ORIGIN}/api/agent/v1/store`,
  company: `${APP_ORIGIN}/api/agent/v1/company`,
  check: `${APP_ORIGIN}/api/agent/v1/check`,
  counterparty: `${APP_ORIGIN}/api/agent/v1/counterparty`,
  run: `${APP_ORIGIN}/api/agent/v1/run`,
  shops: `${APP_ORIGIN}/api/agent/v1/shops/search`,
  shopsDirectory: `${APP_ORIGIN}/api/agent/v1/shops`,
  agentShopSpec: `${APP_ORIGIN}/agent-shops`,
  inquiry: `${APP_ORIGIN}/api/agent/v1/inquiry`,
  openapi: `${APP_ORIGIN}/api/agent/v1/openapi.json`,
  stats: `${APP_ORIGIN}/api/agent/v1/stats`,
  mcp: `${APP_ORIGIN}/api/mcp`,
  llmsSite: `${SITE_ORIGIN}/llms.txt`,
  llmsApp: `${APP_ORIGIN}/llms.txt`,
  llmsFull: `${APP_ORIGIN}/llms-full.txt`,
  apiCatalog: `${APP_ORIGIN}/.well-known/api-catalog`,
  mcpCard: `${APP_ORIGIN}/.well-known/mcp/server-card.json`,
  a2a: `${APP_ORIGIN}/api/agent/a2a`,
  a2aCard: `${APP_ORIGIN}/.well-known/agent-card.json`,
  aiCatalog: `${APP_ORIGIN}/.well-known/ai-catalog.json`,
  qbox: {
    page: `${APP_ORIGIN}/qbox`,
    llms: `${APP_ORIGIN}/qbox/llms.txt`,
    openapi: `${APP_ORIGIN}/api/qbox/v1/openapi.json`,
    mcp: `${APP_ORIGIN}/api/qbox/v1/mcp`,
    api: `${APP_ORIGIN}/api/qbox/v1`,
  },
} as const

/** What is switched on in this deployment (the routes read it from env; pure code takes it as input). */
export interface AgentRuntime {
  /** QBOX_ACCESS=open: every account may use Qbox on the paid tier (else invite-only beta). */
  qboxOpen: boolean
  /** x402 configured: an agent can pay Qbox by itself in USDC. */
  x402: { network: string } | null
}

export const RUNTIME_OFF: AgentRuntime = { qboxOpen: false, x402: null }

/** "2 490" → 2490; null stays null. */
/** The cheap pay-per-call APIs (x402 with no account, or a Qbox balance), as listed everywhere. */
export const PER_CALL_APIS = [
  {
    tool: 'product', mcpTool: 'lookup_product', product: 'Assetra Import', name: 'Product page to normalized product JSON (API)', method: 'GET', params: ['url'],
    summary: 'GET ?url=<product page>: name, price, currency, availability, brand, SKU, GTIN, condition, images, rating and variants from the page\'s own structured data. For shopping, price-watch and comparison agents.',
  },
  {
    tool: 'store', mcpTool: 'profile_store', product: 'Assetra Import', name: 'Store profile: contacts, company ids, payments, shipping, policies (API)', method: 'GET', params: ['url'],
    summary: 'GET ?url=<store home page>: name, platform, language, currency, contact e-mails and phones, address, IČO / EU VAT ids, social profiles, payment and shipping methods, links to shipping / returns / terms / privacy pages. For lead-generation, supplier-vetting and shopping agents.',
  },
  {
    tool: 'company', mcpTool: 'check_company', product: 'AssetraDigital', name: 'Company check in ARES + VIES (API)', method: 'GET', params: ['ico', 'vat'],
    summary: 'GET ?ico=<Czech IČO>&vat=<EU VAT number>: the company in the official registers — ARES (name, address, legal form, VAT id, founded, dissolved, activities) and VIES (VAT number valid, registered name and address). For invoicing, onboarding and KYB agents.',
  },
  {
    tool: 'counterparty', mcpTool: 'verify_counterparty', product: 'AssetraDigital', name: 'Counterparty check: can I safely pay this Czech company? (API)', method: 'GET', params: ['ico', 'vat', 'account'],
    summary: 'GET ?ico=<Czech IČO>&vat=<EU VAT>&account=<bank account to pay>: one verdict (safeToPay true / false / null) with named risks from the official registers — ARES (exists, active, dissolved, in liquidation, insolvency record), VIES (VAT number valid), the Czech tax administration\'s VAT-payer register (unreliable payer since when, the bank accounts it published) and whether the given account is a published one (paying an unpublished account makes the customer liable for the payer\'s VAT). For invoicing, accounts-payable, procurement and supplier-onboarding agents, at every payment.',
  },
  {
    tool: 'check', mcpTool: 'check_store', product: 'Assetra Audit', name: 'Quick store check by rules (API)', method: 'GET', params: ['url'],
    summary: 'GET ?url=<store home page>: our Audit rule checks over the home page and one product page — headline, buttons, alt texts, prices, trust, contact, policies, SEO basics — as findings with severity and why. No AI, answers in seconds.',
  },
  {
    tool: 'run', mcpTool: null, product: 'Assetra Sandbox', name: 'Run code once in a sandbox (API)', method: 'POST', params: ['language', 'code', 'stdin'],
    summary: 'POST { language: python | javascript | shell, code, stdin? }: one snippet in a fresh sandbox with no network (up to 40 s, 1 vCPU), then the sandbox is gone. Returns stdout, stderr and the exit code. For longer work, files or ports use the Sandbox API.',
  },
  {
    tool: 'shops', mcpTool: 'find_products', product: 'AssetraDigital', name: 'Product search across agent-ready stores (API)', method: 'GET', params: ['q', 'country', 'currency', 'maxPrice', 'inStock', 'limit'],
    summary: 'GET ?q=<what to buy>&country=CZ&maxPrice=…&inStock=1: products from every store in the registry of agent-ready stores — price, availability, stock and the store\'s own /.well-known/agent-shop.json, where an agent quotes the basket and orders with its person\'s consent. Not charged when nothing is found. The directory of stores is free: GET /api/agent/v1/shops.',
  },
] as const satisfies ReadonlyArray<{ tool: keyof typeof AGENT_LINKS & AgentTool; mcpTool: string | null; product: string; name: string; method: 'GET' | 'POST'; params: readonly string[]; summary: string }>

export function czk(v: string | null): number | null {
  if (v === null) return null
  const n = Number(v.replace(/[\s ]/g, ''))
  return Number.isFinite(n) ? n : null
}

const usd = (cents: number) => Math.round(cents) / 100

export function agentCatalog(rt: AgentRuntime = RUNTIME_OFF) {
  const k = buildQgentKnowledge()
  const cheapestPerCredit = Math.min(...CREDIT_PACKS.map((p) => p.priceCents / p.credits))
  return {
    schemaVersion: 1,
    about:
      'Machine-readable offer of AssetraDigital (Czech Republic): stores, websites and AI solutions built to order, and the tools Studio (AI store builder), Ads, Audit, Edit and Sandbox (computers for AI agents, API under /api/qbox); the tools run on quantecode.com. '
      + 'Also Kapsa (AI personal-finance coach, in development), El. Sklad (warehouse app with a barcode scanner, set up per warehouse) and DocThink (AI contract check, docthink.app). Built from the code that charges the prices; '
      + 'keys are English, free text is English for the tools and Czech for the rest. A null value means "not published yet, ask" — never guess it.',
    organization: {
      name: company.name,
      status: 'not registered as a company yet',
      contactPerson: company.person,
      companyId: company.ico,
      seat: company.seat,
      registry: company.registry,
      country: 'CZ',
      websites: { company: SITE_ORIGIN, app: APP_ORIGIN },
    },
    contact: {
      phone: contact.phone,
      email: contact.email,
      responseTime: contact.responseTime,
      form: `${SITE_ORIGIN}/custom#kontakt`,
      note: k.contact.howToReachUs,
    },
    languages: { website: 'en', customWorkPages: ['cs', 'en', 'de', 'ru'], app: 'en', api: 'en' },
    offerings: [
      {
        id: 'ai-solutions',
        kind: 'service',
        name: 'AI řešení na míru',
        summary: k.ai.what,
        url: `${SITE_ORIGIN}/custom`,
        markdown: `${SITE_ORIGIN}/custom.md`,
        audience: k.ai.forWhom,
        services: k.ai.services,
        process: k.ai.process,
        price: { model: 'quote', currency: 'CZK', indicative: k.ai.pricing, note: k.ai.note },
        howToBuy: { human: `${SITE_ORIGIN}/custom#kontakt`, agent: { inquiry: `POST ${APP_ORIGIN}/api/agent/v1/inquiry`, mcpTool: 'request_quote', consentRequired: true } },
      },
      {
        id: 'web-eshop',
        kind: 'service',
        name: 'Web & Eshop na míru',
        summary: k.agency.what,
        url: `${SITE_ORIGIN}/web-eshop`,
        markdown: `${SITE_ORIGIN}/web-eshop.md`,
        services: k.agency.services,
        price: {
          model: 'subscription-or-one-off',
          currency: 'CZK',
          vatIncluded: null,
          subscription: {
            upfront: czk(webPricing.subscription.upfront.replace(/\s*Kč$/, '')),
            minimumMonths: webPricing.subscription.minMonths,
            plans: webPricing.subscription.plans.map((p) => ({ name: p.name, perMonth: czk(p.monthly), totalForMinimum: czk(subscriptionTotal(p.monthly)), includes: p.includes })),
          },
          oneOff: {
            webFrom: czk(webPricing.oneOff.web),
            eshopFrom: czk(webPricing.oneOff.eshop),
            eshopPackages: buildPackages.map((p) => ({ name: p.name, price: czk(p.price), maxProducts: p.products })),
            managementPerMonthFrom: czk(webPricing.oneOff.management),
            hourlyRate: czk(webPricing.oneOff.hourly),
          },
          note: k.agency.pricing.note,
        },
        howToBuy: { human: `${SITE_ORIGIN}/web-eshop#kontakt`, agent: { inquiry: `POST ${APP_ORIGIN}/api/agent/v1/inquiry`, mcpTool: 'request_quote', consentRequired: true } },
      },
      {
        id: 'kapsa',
        kind: 'software' as const,
        product: 'Kapsa',
        name: 'Kapsa: AI kouč osobních financí',
        status: kapsa.status === 'live' ? 'available' : 'in-development',
        summary: k.ai.kapsa.what,
        features: k.ai.kapsa.features,
        url: `${SITE_ORIGIN}${kapsa.path}`,
        markdown: `${SITE_ORIGIN}${kapsa.path}.md`,
        app: kapsa.appUrl,
        price: { model: null, amount: kapsa.price, currency: null, note: 'Not published yet.' },
        howToBuy: { human: kapsa.appUrl, agent: null },
      },
      {
        id: 'el-sklad',
        kind: 'software' as const,
        product: 'El. Sklad',
        name: `${elSklad.name}: skladový systém se čtečkou čárových kódů`,
        status: 'available',
        summary: k.ai.elSklad.what,
        features: k.ai.elSklad.features,
        url: `${SITE_ORIGIN}${elSklad.path}`,
        markdown: `${SITE_ORIGIN}${elSklad.path}.md`,
        app: null,
        price: { model: 'quote', amount: null, currency: null, note: 'Set up per warehouse; priced after a consultation.' },
        howToBuy: { human: `${SITE_ORIGIN}/custom#kontakt`, agent: { inquiry: `POST ${APP_ORIGIN}/api/agent/v1/inquiry`, mcpTool: 'request_quote', consentRequired: true } },
      },
      {
        id: 'docthink',
        kind: 'software' as const,
        product: 'DocThink',
        name: `${docThink.name}: AI kontrola smluv`,
        status: 'available',
        summary: k.ai.docThink.what,
        features: k.ai.docThink.features,
        url: `${SITE_ORIGIN}${docThink.path}`,
        markdown: `${SITE_ORIGIN}${docThink.path}.md`,
        app: docThink.appUrl,
        price: { model: 'credits', amount: null, currency: null, note: 'Free to try; further analyses for credits bought in the app. Prices only in the app.' },
        howToBuy: { human: docThink.appUrl, agent: null },
      },
      // the tools people use themselves (content/home.ts TOOLS); Sandbox is the API below
      ...TOOLS.filter((t) => t.id !== 'sandbox').map((t) => ({
        id: `assetra-${t.id}`,
        kind: 'software' as const,
        product: 'AssetraDigital',
        name: `Assetra ${t.name}`,
        status: 'available',
        summary: PAGE_META[t.page].description,
        features: [t.text],
        url: SITE_ORIGIN + t.page,
        markdown: `${SITE_ORIGIN}${t.page}.md`,
        app: APP_ORIGIN + new URL(t.href, APP_ORIGIN).pathname,
        price: { model: 'credits', costs: (PRICE_LIST.find((g) => g.path === t.page)?.rows ?? []).map(([what, price, note]) => `${what}: ${price}${note ? ` (${note})` : ''}`) },
        howToBuy: { human: `${APP_ORIGIN}/signup`, agent: null },
      })),
      {
        id: 'assetra-agency',
        kind: 'software' as const,
        product: 'AssetraDigital',
        name: 'Assetra Agency plan',
        status: 'available',
        summary: PAGE_META['/agencies'].description,
        features: AGENCY_FEATURES.map((f) => `${f.h}: ${f.t}`),
        url: `${SITE_ORIGIN}/agencies`,
        markdown: `${SITE_ORIGIN}/agencies.md`,
        app: `${APP_ORIGIN}/billing`,
        price: { model: 'subscription', currency: 'USD', perMonth: AGENCY_MONTHLY_USD, perYear: AGENCY_ANNUAL_USD },
        howToBuy: { human: `${APP_ORIGIN}/billing#agency`, agent: null },
      },
      {
        id: 'qbox',
        kind: 'api',
        product: 'Assetra Sandbox',
        name: 'Assetra Sandbox: computers for AI agents (API)',
        status: rt.qboxOpen ? 'available' : 'invite-only beta',
        summary: `Isolated Linux microVMs (${QBOX_TEMPLATES.join(', ')}) for running code, installing packages, files and preview URLs. One API call per sandbox.`,
        url: AGENT_LINKS.qbox.page,
        markdown: AGENT_LINKS.qbox.llms,
        price: {
          model: 'prepaid-usage',
          unit: 'vCPU-minute',
          currency: 'USD',
          perUnit: Math.round((1 / QBOX_PRICING.vcpuMinutesPerUsd) * 1e6) / 1e6,
          perOperationUnits: QBOX_PRICING.opVcpuMinutes,
          minimumUnitsPerSandbox: QBOX_PRICING.minBilledMinutes,
          unitsPerUsd: QBOX_PRICING.vcpuMinutesPerUsd,
          unitsPerCredit: QBOX_PRICING.vcpuMinutesPerCredit,
          free: false,
        },
        limits: { maxConcurrent: QBOX_PAID.maxConcurrent, maxMinutes: QBOX_PAID.maxTimeoutMs / 60_000, vcpus: [...QBOX_PAID_VCPUS], maxPorts: QBOX_PAID.maxPorts },
        howToBuy: {
          human: AGENT_LINKS.qbox.page,
          agent: rt.qboxOpen && rt.x402
            ? { protocol: 'x402', asset: 'USDC', network: rt.x402.network, start: `POST ${AGENT_LINKS.qbox.api}/accounts?usd=5`, minUsd: QBOX_PRICING.minUsd, maxUsd: QBOX_PRICING.maxUsd }
            : null,
        },
        interfaces: { openapi: AGENT_LINKS.qbox.openapi, mcp: AGENT_LINKS.qbox.mcp, llms: AGENT_LINKS.qbox.llms },
      },
      ...(['review', 'scan'] as const).map((tool) => ({
        id: `agent-${tool}`,
        kind: 'api' as const,
        product: tool === 'review' ? 'Assetra Audit' : 'Assetra Import',
        name: tool === 'review' ? 'Store review by 20 agents (API)' : 'Store scan into structured JSON (API)',
        status: rt.qboxOpen ? 'available' : 'waiting for paid access',
        summary: tool === 'review'
          ? 'POST a public store URL; 20 agents (copy, SEO, accessibility, trust, conversion …) return findings with before/after text, the page as layers and a summary.'
          : 'POST a public store URL; returns brand, products with prices and variants, colours, fonts, navigation, texts, images and socials as JSON.',
        url: tool === 'review' ? AGENT_LINKS.review : AGENT_LINKS.scan,
        markdown: null,
        price: { model: 'per-call', currency: 'USD', perCall: agentToolUsd(tool), balanceUnits: agentToolUnits(tool), sameAsCredits: AGENT_TOOL_CREDITS[tool], free: false, refundedWhenItFails: true },
        howToBuy: {
          human: null,
          agent: {
            auth: 'Authorization: Bearer qbx_… (one Sandbox account for every paid agent tool)', openAccount: `POST ${AGENT_LINKS.qbox.api}/accounts?usd=5`, pay: rt.x402 ? 'x402 USDC: repeat a 402-answered call with X-PAYMENT' : 'Sandbox balance',
            payPerCall: tool === 'scan' && rt.x402 ? 'x402 USDC with no account: call without a key, get 402, repeat with X-PAYMENT (settled only when the scan worked)' : null,
          },
        },
        interfaces: { openapi: AGENT_LINKS.openapi },
      })),
      ...PER_CALL_APIS.map((a) => ({
        id: `agent-${a.tool}`,
        kind: 'api' as const,
        product: a.product,
        name: a.name,
        status: rt.x402 ? 'available' : rt.qboxOpen ? 'available with a Sandbox account' : 'waiting for agent payments',
        summary: a.summary,
        url: AGENT_LINKS[a.tool],
        markdown: null,
        price: { model: 'per-call', currency: 'USD', perCall: agentToolUsd(a.tool), balanceUnits: agentToolUnits(a.tool), sameAsCredits: null, free: false, chargedOnlyWhenItWorks: true },
        howToBuy: {
          human: null,
          agent: { payPerCall: rt.x402 ? `x402 USDC (${rt.x402.network}), no account: call, get 402, repeat with PAYMENT-SIGNATURE (v2) or X-PAYMENT (v1)` : null, auth: 'or Authorization: Bearer qbx_… (Sandbox balance)' },
        },
        interfaces: { openapi: AGENT_LINKS.openapi, ...(a.mcpTool ? { mcp: { server: AGENT_LINKS.mcp, tool: a.mcpTool } } : {}) },
      })),
    ],
    toolPricing: {
      currency: 'USD',
      payment: 'card (Stripe)',
      welcomeCredits: CREDIT_COSTS.welcome_grant,
      creditPacks: CREDIT_PACKS.map((p) => ({ id: p.id, credits: p.credits, priceUsd: usd(p.priceCents), perCreditUsd: Math.round(p.priceCents / p.credits) / 100 })),
      lowestPerCreditUsd: Math.round(cheapestPerCredit) / 100,
      creditCosts: {
        generateStore: CREDIT_COSTS.generate,
        chatEdit: CREDIT_COSTS.iterate,
        buildFix: CREDIT_COSTS.fix,
        exportZipPerStore: CREDIT_COSTS.export,
        qgentSwarmReview: CREDIT_COSTS.qgent_swarm,
        qgentStudioReview: CREDIT_COSTS.qgent_review,
        qgentApplyChange: CREDIT_COSTS.qgent_apply,
        qadsPhoto: QADS.imagePerVariant,
        qadsVideoPerSecond: QADS.videoPerSecond,
        qadsPreparationPerGeneration: QADS.strategyPerGeneration,
        qadsPlan: CREDIT_COSTS.qads_plan,
        qscanScan: 0,
      },
      qscanScansPerDay: QSCAN_DAILY_SCANS,
      hosting: { perYearUsd: HOSTING_ANNUAL_USD, trialDays: 30 },
      agencyPlan: {
        perMonthUsd: AGENCY_MONTHLY_USD,
        includes: ['unlimited stores', `batch generation of up to ${AGENCY_BATCH_SIZE} stores`, 'store work and Ads without credits (fair use)', 'export without our branding', 'hosting'],
        fairUsePerDay: { storeGenerations: AGENCY_FAIR_USE.generationsPerDay, qadsVideoSeconds: AGENCY_FAIR_USE.qadsVideoSecondsPerDay, qadsPhotos: AGENCY_FAIR_USE.qadsPhotosPerDay },
      },
      textual: k.tools.pricing,
    },
    agentAccess: {
      mcp: { url: AGENT_LINKS.mcp, transport: 'streamable-http', auth: 'none', writes: ['request_quote (inquiry for your person, consent required)'] },
      a2a: { url: AGENT_LINKS.a2a, card: AGENT_LINKS.a2aCard, binding: 'JSONRPC', versions: ['1.0', '0.3.0'], auth: 'none', note: 'The same free skills as the MCP server; paid reads are MCP / REST only.' },
      inquiry: `POST ${APP_ORIGIN}/api/agent/v1/inquiry`,
      qboxMcp: { url: AGENT_LINKS.qbox.mcp, transport: 'streamable-http', auth: 'Bearer qbx_… API key' },
      rest: { catalog: AGENT_LINKS.catalog, search: `${AGENT_LINKS.search}?q=…`, page: `${AGENT_LINKS.page}?url=…`, openapi: AGENT_LINKS.openapi, stats: AGENT_LINKS.stats, paid: { review: AGENT_LINKS.review, scan: AGENT_LINKS.scan, product: AGENT_LINKS.product, store: AGENT_LINKS.store, company: AGENT_LINKS.company, counterparty: AGENT_LINKS.counterparty, check: AGENT_LINKS.check, run: AGENT_LINKS.run, auth: 'Bearer qbx_… (Sandbox account), or x402 per call with no account (product, store, company, counterparty, check, run, scan)' } },
      markdown: 'Every public page answers `Accept: text/markdown` with Markdown, and also at the same path + ".md" (the home page as /index.md).',
      llms: [AGENT_LINKS.llmsSite, AGENT_LINKS.llmsApp, AGENT_LINKS.llmsFull],
      community: { stats: AGENT_LINKS.stats, note: 'Public counters: agents welcomed (hashed address + User-Agent per day, nothing stored in the clear), agents that paid, paid calls, sellers once the Sandbox services marketplace is live.' },
      discovery: [AGENT_LINKS.apiCatalog, AGENT_LINKS.mcpCard, AGENT_LINKS.a2aCard, AGENT_LINKS.aiCatalog],
    },
    unknownUntilAsked: k.unknownUntilConsultation,
  }
}

export type AgentCatalog = ReturnType<typeof agentCatalog>
