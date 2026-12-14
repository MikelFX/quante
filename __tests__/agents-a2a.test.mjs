// The site A2A agent (lib/agents/a2a.ts, owner 2026-12-14: directories such as agenttru.st must
// see what the agent can do): the card is a complete A2A 1.0 card that also carries the 0.3
// fields, every skill is a FREE site MCP tool, nothing paid or code-running is a skill, both
// protocol versions answer, a quote never comes from free text, and discovery points at it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

const ROOT = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = specifier.slice(2)
      return nextResolve(new URL(base.endsWith('.ts') ? base : `${base}.ts`, ROOT).href, context)
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const A = await import('../lib/agents/a2a.ts')
const M = await import('../lib/agents/mcp.ts')
const C = await import('../lib/agents/catalog.ts')
const D = await import('../lib/agents/discovery.ts')
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

const calls = []
const deps = {
  rt: { qboxOpen: true, x402: { network: 'base' } },
  qboxLlms: '# Qbox',
  changelog: async (n) => [{ date: '2026-12-12', title: 'Qads v Hraně', description: 'x', url: null }].slice(0, n),
  shops: async () => ({ shops: [], total: 0 }),
  inquiry: async (a) => { calls.push(['inquiry', a]); return { ok: true, id: 'lead-1' } },
  paidTool: async (n) => { calls.push(['paid', n]); return { isError: true, content: [{ type: 'text', text: 'paid' }] } },
}
const rpc = (method, message, id = 1) => A.handleA2aRpc({ jsonrpc: '2.0', id, method, params: { message } }, deps)

test('the card is a complete A2A 1.0 card and carries the 0.3 fields', () => {
  const c = A.agentCard()
  for (const k of ['name', 'description', 'supportedInterfaces', 'version', 'capabilities', 'defaultInputModes', 'defaultOutputModes', 'skills']) assert.ok(c[k] !== undefined && c[k] !== '', k)
  assert.deepEqual(c.supportedInterfaces.map((i) => [i.protocolBinding, i.protocolVersion]), [['JSONRPC', '1.0'], ['JSONRPC', '0.3.0']])
  assert.ok(c.supportedInterfaces.every((i) => i.url === 'https://quantecode.com/api/agent/a2a'))
  assert.equal(c.url, 'https://quantecode.com/api/agent/a2a')
  assert.equal(c.preferredTransport, 'JSONRPC')
  assert.equal(c.provider.organization, C.agentCatalog().organization.name)
  assert.ok(!/s\.r\.o\.|IČO|DIČ/.test(JSON.stringify(c)), 'no company forms or ids until the business is registered')
  assert.ok(c.skills.length >= 5)
  for (const s of c.skills) {
    assert.match(s.id, /^[a-z0-9-]+$/)
    assert.ok(s.name && s.description && s.tags.length && s.examples.length, s.id)
  }
  assert.equal(new Set(c.skills.map((s) => s.id)).size, c.skills.length)
})

test('every skill is a free site MCP tool — nothing paid, nothing that runs code', () => {
  const free = new Set(M.SITE_MCP_TOOLS.map((t) => t.name).filter((n) => !(n in M.PAID_MCP_TOOLS)))
  for (const s of A.agentCard().skills) assert.ok(free.has(A.A2A_SKILL_TOOLS[s.id]), s.id)
  assert.deepEqual(Object.keys(A.A2A_SKILL_TOOLS).sort(), A.agentCard().skills.map((s) => s.id).sort())
  // prices in skill text come from nowhere: none typed
  assert.ok(!/\$\d|\d\s?Kč|USD \d/.test(JSON.stringify(A.agentCard().skills)))
})

test('free text is routed to one skill', () => {
  assert.equal(A.routeText('Kolik stojí e-shop?'), 'catalog-and-prices')
  assert.equal(A.routeText('How much does a credit pack cost?'), 'catalog-and-prices')
  assert.equal(A.routeText('How do I contact you?'), 'contact')
  assert.equal(A.routeText("What's new in Quante?"), 'changelog')
  assert.equal(A.routeText('Which agent-ready stores are there?'), 'agent-ready-stores')
  assert.equal(A.routeText('https://quantecode.com/quante/qads'), 'read-page')
  assert.equal(A.routeText('jak funguje Qgent'), 'search-site')
})

test('A2A 1.0 SendMessage answers a Message with text + data parts', async () => {
  const r = await rpc('SendMessage', { messageId: 'm1', role: 'ROLE_USER', parts: [{ text: 'Kolik stojí kredity?' }] })
  const m = r.result.message
  assert.equal(m.role, 'ROLE_AGENT')
  assert.ok(m.messageId && m.contextId)
  assert.equal(typeof m.parts[0].text, 'string')
  assert.ok(m.parts[1].data.quante, 'pricing section from the catalog')
  assert.equal(m.metadata.skill, 'catalog-and-prices')
})

test('A2A 0.3 message/send answers with kind fields and keeps the contextId', async () => {
  const r = await rpc('message/send', { kind: 'message', messageId: 'm2', role: 'user', contextId: 'ctx-7', parts: [{ kind: 'text', text: 'jak funguje qgent' }] })
  assert.equal(r.result.kind, 'message')
  assert.equal(r.result.role, 'agent')
  assert.equal(r.result.contextId, 'ctx-7')
  assert.equal(r.result.parts[0].kind, 'text')
  assert.ok(r.result.parts[0].text.length > 20)
})

test('a quote is sent only from an explicit data part, never from text', async () => {
  calls.length = 0
  await rpc('SendMessage', { messageId: 'm3', role: 'ROLE_USER', parts: [{ text: 'I want a quote, my e-mail is a@b.cz' }] })
  assert.equal(calls.filter((c) => c[0] === 'inquiry').length, 0)
  const r = await rpc('SendMessage', { messageId: 'm4', role: 'ROLE_USER', parts: [{ data: { skill: 'request-quote', input: { contact: 'a@b.cz', consent: true } } }] })
  assert.equal(calls.filter((c) => c[0] === 'inquiry').length, 1)
  assert.equal(r.result.message.metadata.skill, 'request-quote')
})

test('paid tools are not reachable over A2A; unknown skills and empty messages fail cleanly', async () => {
  calls.length = 0
  const bad = await rpc('SendMessage', { messageId: 'm5', role: 'ROLE_USER', parts: [{ data: { skill: 'verify_counterparty', input: { ico: '27082440' } } }] })
  assert.equal(bad.error.code, -32602)
  assert.equal(calls.length, 0)
  assert.equal((await rpc('SendMessage', { messageId: 'm6', role: 'ROLE_USER', parts: [] })).error.code, -32602)
  assert.equal((await A.handleA2aRpc({ jsonrpc: '2.0', id: 9, method: 'GetTask', params: { id: 'x' } }, deps)).error.code, A.A2A_ERRORS.taskNotFound)
  assert.equal((await A.handleA2aRpc({ jsonrpc: '2.0', id: 9, method: 'message/stream', params: {} }, deps)).error.code, A.A2A_ERRORS.unsupported)
  assert.equal((await A.handleA2aRpc({ jsonrpc: '2.0', id: 9, method: 'nope' }, deps)).error.code, -32601)
})

test('discovery points at the A2A card and the ARD catalog', () => {
  const cat = A.aiCatalog()
  assert.equal(cat.specVersion, '1.0')
  assert.deepEqual(cat.entries.map((e) => e.type).sort(), ['application/a2a-agent-card+json', 'application/mcp-server-card+json', 'application/vnd.oai.openapi+json', 'application/vnd.oai.openapi+json'].sort())
  assert.ok(cat.entries.every((e) => e.url.startsWith('https://quantecode.com/')))
  assert.ok(D.apiCatalog().linkset.some((l) => l.anchor === C.AGENT_LINKS.a2a))
  assert.ok(D.llmsTxt('app', deps.rt).includes(C.AGENT_LINKS.a2aCard))
  assert.ok(C.agentCatalog().agentAccess.discovery.includes(C.AGENT_LINKS.a2aCard))
  const wk = read('app/api/agent/well-known/[...file]/route.ts')
  for (const f of ["'agent-card.json'", "'agent.json'", "'ai-catalog.json'"]) assert.ok(wk.includes(f), f)
  // the endpoint lives under /api/agent/: allowed in robots.txt and exempt from the cookie CSRF check
  assert.match(read('proxy.ts'), /'\/api\/agent\/\(\.\*\)'/)
  assert.match(D.robotsTxt('https://quantecode.com', 'app'), /Allow: \/api\/agent\//)
})
