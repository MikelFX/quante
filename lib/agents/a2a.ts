// The site's A2A agent (Agent2Agent protocol, JSON-RPC binding): the same free knowledge as the
// site MCP server (lib/agents/mcp.ts), behind an agent card that names its skills, so directories
// that read /.well-known/agent-card.json (agenttru.st and others) see what it can do.
//
// Honest by construction: every skill is one free MCP tool run by the same code (callSiteTool), no
// model answers here — a text message is routed by keywords to one skill and answered with that
// skill's own output, plus the raw result as a data part. Paid reads stay on the MCP server (x402).
// Both protocol versions are answered: 1.0 (`SendMessage`, a2a.proto) and 0.3 (`message/send`).
// Pure: the route injects the MCP deps. Tested in __tests__/agents-a2a.test.mjs.

import { APP_ORIGIN, SITE_ORIGIN } from '@/lib/domains'
import { AGENT_LINKS, agentCatalog } from './catalog'
import { callSiteTool, type McpDeps } from './mcp'
import { tokens } from './discovery'

export const A2A_ENDPOINT = AGENT_LINKS.a2a
export const A2A_CARD_URL = AGENT_LINKS.a2aCard
export const AI_CATALOG_URL = AGENT_LINKS.aiCatalog

/** Skill id → the free MCP tool that does it. Nothing paid, nothing that runs code. */
export const A2A_SKILL_TOOLS = {
  'catalog-and-prices': 'get_catalog',
  'search-site': 'search_site',
  'read-page': 'read_page',
  contact: 'get_contact',
  changelog: 'get_changelog',
  'agent-ready-stores': 'list_agent_shops',
  'request-quote': 'request_quote',
} as const
export type A2aSkillId = keyof typeof A2A_SKILL_TOOLS

const SKILLS: { id: A2aSkillId; name: string; description: string; tags: string[]; examples: string[]; inputModes?: string[] }[] = [
  {
    id: 'catalog-and-prices',
    name: 'Products, services and prices',
    description: 'Every product and service of AssetraDigital (AI solutions, custom software, websites and e-shops) and of its products Quante (AI e-shop builder) and Qbox (sandboxes for AI agents), with status and exact prices computed from the billing code. Unknown facts are null, never guessed.',
    tags: ['catalog', 'pricing', 'ai-solutions', 'e-commerce', 'website', 'czech-republic'],
    examples: ['What does AssetraDigital offer?', 'How much does a Quante credit pack cost?', 'Kolik stojí e-shop na míru?'],
  },
  {
    id: 'search-site',
    name: 'Search the websites',
    description: 'Keyword search over every public page of assetradigital.agency and quantecode.com (Czech or English words, diacritics ignored). Answers with matching sections, excerpts and their URLs.',
    tags: ['search', 'documentation', 'czech', 'english'],
    examples: ['How does Qgent review a store?', 'Jak funguje Qads?', 'agent-ready stores'],
  },
  {
    id: 'read-page',
    name: 'Read a page as Markdown',
    description: 'One public page as clean Markdown, by URL or path (for example /web-eshop or https://quantecode.com/quante/qads).',
    tags: ['markdown', 'content'],
    examples: ['Read https://quantecode.com/quante/qads', 'Read /web-eshop'],
  },
  {
    id: 'contact',
    name: 'How to reach AssetraDigital',
    description: 'Contact form, e-mail and phone (null when not published), and where a person starts with Quante.',
    tags: ['contact', 'sales'],
    examples: ['How do I contact AssetraDigital?', 'Where do I sign up for Quante?'],
  },
  {
    id: 'changelog',
    name: 'What is new in Quante',
    description: 'The latest published product changes of Quante, newest first.',
    tags: ['changelog', 'release-notes'],
    examples: ["What's new in Quante?"],
  },
  {
    id: 'agent-ready-stores',
    name: 'Directory of agent-ready stores',
    description: 'Online stores that describe themselves for agents at /.well-known/agent-shop.json and take quotes and orders through their own API or MCP server. Free directory; paid product search across them is on the MCP server.',
    tags: ['e-commerce', 'shopping', 'directory'],
    examples: ['Which stores can I order from as an agent?', 'Agent-ready stores in CZ'],
  },
  {
    id: 'request-quote',
    name: 'Ask AssetraDigital for an offer',
    description: 'Send an inquiry for your person (AI solution, custom software, website, e-shop, management). Only when the person asked for it: send a data part {"skill":"request-quote","input":{"contact":"…","consent":true,"need":"…","message":"…"}}. A few per day.',
    tags: ['quote', 'lead', 'consent-required'],
    examples: ['{"skill":"request-quote","input":{"contact":"jana@example.cz","name":"Jana, Pekárna u Mostu","need":"E-shop","message":"E-shop pro 40 druhů pečiva","consent":true}}'],
    inputModes: ['application/json'],
  },
]

const DESCRIPTION =
  'Answers questions about AssetraDigital (Czech Republic: AI solutions, custom software, websites and e-shops) and its products Quante (AI e-shop builder, quantecode.com) and Qbox (sandboxes for AI agents) from their public websites and the code that charges the prices. '
  + 'No account, no key, free. It cannot order, pay or run anything; it can send an inquiry only with the person\'s consent. '
  + `Paid reads (product page, store profile, Czech company and counterparty checks, store check, product search across agent-ready stores; x402 per call) are on the MCP server ${AGENT_LINKS.mcp}.`

/** The agent card (A2A 1.0 fields + the 0.3 ones, so readers of either version find what they need). */
export function agentCard() {
  return {
    name: 'AssetraDigital + Quante — site knowledge',
    description: DESCRIPTION,
    version: '1.0.0',
    supportedInterfaces: [
      { url: A2A_ENDPOINT, protocolBinding: 'JSONRPC', protocolVersion: '1.0' },
      { url: A2A_ENDPOINT, protocolBinding: 'JSONRPC', protocolVersion: '0.3.0' },
    ],
    // 0.3 readers
    protocolVersion: '0.3.0',
    url: A2A_ENDPOINT,
    preferredTransport: 'JSONRPC',
    provider: { organization: agentCatalog().organization.name, url: SITE_ORIGIN },
    documentationUrl: `${SITE_ORIGIN}/agents.md`,
    iconUrl: `${SITE_ORIGIN}/icon-512.png`,
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false, extendedAgentCard: false },
    defaultInputModes: ['text/plain', 'application/json'],
    defaultOutputModes: ['text/plain', 'application/json'],
    skills: SKILLS.map((s) => ({ ...s, outputModes: ['text/plain', 'application/json'] })),
  }
}

/** Agentic Resource Discovery catalog (/.well-known/ai-catalog.json): every agent surface of this origin. */
export function aiCatalog() {
  const host = new URL(APP_ORIGIN).host
  return {
    specVersion: '1.0',
    host: { displayName: 'AssetraDigital + Quante', identifier: `urn:air:${host}:host:assetradigital` },
    entries: [
      {
        identifier: `urn:air:${host}:agent:site`,
        displayName: 'AssetraDigital + Quante — site knowledge (A2A)',
        type: 'application/a2a-agent-card+json',
        url: A2A_CARD_URL,
        representativeQueries: ['what does AssetraDigital offer', 'Quante credit pack prices', 'how to contact AssetraDigital'],
      },
      {
        identifier: `urn:air:${host}:server:site`,
        displayName: 'AssetraDigital + Quante — site knowledge and paid reads (MCP)',
        type: 'application/mcp-server-card+json',
        url: AGENT_LINKS.mcpCard,
        representativeQueries: ['verify a Czech company before paying an invoice', 'read a product page as JSON', 'search products in agent-ready stores'],
      },
      {
        identifier: `urn:air:${host}:api:agent`,
        displayName: 'AssetraDigital + Quante agent API (OpenAPI)',
        type: 'application/vnd.oai.openapi+json',
        url: AGENT_LINKS.openapi,
        representativeQueries: ['AssetraDigital catalog JSON', 'send an inquiry for my person'],
      },
      {
        identifier: `urn:air:${host}:api:qbox`,
        displayName: 'Qbox — sandboxes for AI agents (OpenAPI)',
        type: 'application/vnd.oai.openapi+json',
        url: AGENT_LINKS.qbox.openapi,
        representativeQueries: ['run code in a sandbox and pay with x402'],
      },
    ],
  }
}

// ── routing a message to a skill ─────────────────────────────────────────────

const ROUTES: { skill: A2aSkillId; words: string[] }[] = [
  { skill: 'contact', words: ['kontakt', 'contact', 'email', 'mail', 'telefon', 'phone', 'call', 'reach', 'zavolat', 'napsat'] },
  { skill: 'catalog-and-prices', words: ['cena', 'ceny', 'cenik', 'price', 'prices', 'pricing', 'cost', 'costs', 'kolik', 'stoji', 'much', 'credits', 'kredity', 'catalog', 'katalog', 'offer', 'nabidka', 'products', 'produkty', 'services', 'sluzby'] },
  { skill: 'agent-ready-stores', words: ['registry', 'registr'] },
  { skill: 'changelog', words: ['changelog', 'novinky', 'novinka', 'release', 'updates', 'zmeny'] },
]

/** The skill a free-text question goes to (search when no keyword decides). */
export function routeText(text: string): A2aSkillId {
  const t = text.trim()
  if (/^https?:\/\/(?:www\.)?(?:quantecode\.com|assetradigital\.agency)(?:\/\S*)?$/i.test(t) || /^\/[a-z0-9/-]*$/i.test(t)) return 'read-page'
  const w = new Set(tokens(t))
  if (/agent[- ]?ready|agent-shop/i.test(t)) return 'agent-ready-stores'
  if (/what'?s new|co je nov/i.test(t)) return 'changelog'
  for (const r of ROUTES) if (r.words.some((x) => w.has(x))) return r.skill
  return 'search-site'
}

// ── JSON-RPC ─────────────────────────────────────────────────────────────────

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }
type InPart = { kind?: string; text?: unknown; data?: unknown }

export const A2A_ERRORS = { taskNotFound: -32001, unsupported: -32004, contentType: -32005 } as const
const ok = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result })
const fail = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

const V1 = { send: 'SendMessage', other: ['SendStreamingMessage', 'GetTask', 'ListTasks', 'CancelTask', 'SubscribeToTask', 'CreateTaskPushNotificationConfig', 'GetTaskPushNotificationConfig', 'ListTaskPushNotificationConfigs', 'DeleteTaskPushNotificationConfig', 'GetExtendedAgentCard'] }
const V03 = { send: 'message/send', other: ['message/stream', 'tasks/get', 'tasks/cancel', 'tasks/resubscribe', 'tasks/pushNotificationConfig/set', 'tasks/pushNotificationConfig/get', 'tasks/pushNotificationConfig/list', 'tasks/pushNotificationConfig/delete', 'agent/getAuthenticatedExtendedCard'] }

/** What one message asks for: an explicit skill (data part) or the routed text. */
export function readRequest(message: unknown): { skill: A2aSkillId; input: Record<string, unknown>; text: string } | { error: string } {
  const parts = (message && typeof message === 'object' && Array.isArray((message as { parts?: unknown }).parts) ? (message as { parts: InPart[] }).parts : []) as InPart[]
  if (!parts.length) return { error: 'message.parts is required' }
  const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).filter(Boolean).join('\n').slice(0, 2000)
  const data = parts.map((p) => p?.data).find((d) => d && typeof d === 'object' && !Array.isArray(d)) as Record<string, unknown> | undefined
  if (data) {
    const asked = typeof data.skill === 'string' ? data.skill : typeof data.tool === 'string' ? data.tool : ''
    const skill = (Object.keys(A2A_SKILL_TOOLS) as A2aSkillId[]).find((s) => s === asked || A2A_SKILL_TOOLS[s] === asked)
    if (!skill) return { error: `Unknown skill "${asked}". Skills: ${Object.keys(A2A_SKILL_TOOLS).join(', ')}` }
    const input = (data.input ?? data.arguments ?? {}) as Record<string, unknown>
    return { skill, input: input && typeof input === 'object' && !Array.isArray(input) ? input : {}, text }
  }
  if (!text.trim()) return { error: 'Send a text part with your question, or a data part {"skill": "…", "input": {…}}.' }
  const skill = routeText(text)
  // request_quote changes something (a lead): only from an explicit data part with consent, never from routed text
  const input: Record<string, unknown> = skill === 'search-site' ? { query: text, limit: 5 } : skill === 'read-page' ? { page: text.trim() } : skill === 'catalog-and-prices' ? { section: /\b(cen|price|pricing|cost|kolik|stoj|credit|kredit)/i.test(text) ? 'pricing' : 'all' } : {}
  return { skill, input, text }
}

type ToolResult = { isError?: boolean; content?: { type: string; text: string }[]; structuredContent?: unknown } | null

/** A readable answer for one skill's result (the raw result goes along as a data part). */
export function answerText(skill: A2aSkillId, r: ToolResult): string {
  if (!r) return 'This skill is not available.'
  const raw = r.content?.map((c) => c.text).join('\n') ?? ''
  if (r.isError) return raw || 'The skill failed.'
  const s = r.structuredContent as Record<string, unknown> | undefined
  if (skill === 'search-site' && s && Array.isArray(s.hits)) {
    const hits = s.hits as { title: string; section: string | null; url: string; excerpt: string }[]
    if (!hits.length) return `Nothing matched. Try other words (Czech or English), or ask for "prices" or "contact". Everything is also listed at ${AGENT_LINKS.llmsApp}.`
    return hits.map((h) => `• ${h.title}${h.section ? ` — ${h.section}` : ''} (${h.url})\n  ${h.excerpt}`).join('\n')
  }
  if (skill === 'read-page' && s && typeof s.markdown === 'string') return raw
  if (skill === 'catalog-and-prices' && s) {
    if (Array.isArray((s as { offerings?: unknown }).offerings)) {
      const offers = (s as { offerings: { name: string; status?: string; summary?: string; url?: string }[] }).offerings
      return offers.map((o) => `• ${o.name}${o.status ? ` [${o.status}]` : ''}${o.url ? ` — ${o.url}` : ''}${o.summary ? `\n  ${String(o.summary).slice(0, 240)}` : ''}`).join('\n')
        + '\n\nExact prices are in the data part (and in the "pricing" section).'
    }
    return `Prices, computed from the code that charges them (null = not published yet, ask):\n${raw}`
  }
  return raw
}

/** Wraps the answer as an A2A Message in the caller's protocol version. */
function agentMessage(v1: boolean, text: string, data: unknown, contextId: string, skill: A2aSkillId | null) {
  const messageId = `msg-${crypto.randomUUID()}`
  const metadata = skill ? { skill } : undefined
  if (v1) {
    const parts: Record<string, unknown>[] = [{ text, mediaType: 'text/plain' }]
    if (data !== undefined) parts.push({ data, mediaType: 'application/json' })
    return { message: { messageId, contextId, role: 'ROLE_AGENT', parts, ...(metadata ? { metadata } : {}) } }
  }
  const parts: Record<string, unknown>[] = [{ kind: 'text', text }]
  if (data !== undefined) parts.push({ kind: 'data', data })
  return { kind: 'message', messageId, contextId, role: 'agent', parts, ...(metadata ? { metadata } : {}) }
}

/** One JSON-RPC request → its answer (null for notifications). */
export async function handleA2aRpc(m: Rpc, deps: McpDeps): Promise<unknown | null> {
  if (!m || typeof m !== 'object' || typeof m.method !== 'string') return fail(m?.id, -32600, 'Invalid request')
  const v1 = m.method === V1.send
  if (m.method === V1.send || m.method === V03.send) {
    const msg = m.params?.message as { contextId?: unknown } | undefined
    const contextId = typeof msg?.contextId === 'string' && msg.contextId.length <= 200 ? msg.contextId : `ctx-${crypto.randomUUID()}`
    const req = readRequest(msg)
    if ('error' in req) return fail(m.id, -32602, req.error)
    const tool = A2A_SKILL_TOOLS[req.skill]
    const r = (await callSiteTool(tool, req.input, deps)) as ToolResult
    return ok(m.id, agentMessage(v1, answerText(req.skill, r), r?.structuredContent, contextId, req.skill))
  }
  if (m.method === 'GetTask' || m.method === 'tasks/get' || m.method === 'CancelTask' || m.method === 'tasks/cancel') {
    return fail(m.id, A2A_ERRORS.taskNotFound, 'This agent answers every message directly and keeps no tasks.')
  }
  if (V1.other.includes(m.method) || V03.other.includes(m.method)) return fail(m.id, A2A_ERRORS.unsupported, `${m.method} is not supported: no streaming, tasks or push notifications.`)
  if (m.id === undefined || m.id === null) return null
  return fail(m.id, -32601, `Method not found: ${m.method}`)
}
