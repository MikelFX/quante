// After PR #95 (owner 2026-12-14): the human page /agents (words from content/assetra/agents.ts,
// skills from the A2A card, AI policy from robots.txt's Content-Signal), browsers get it while every
// other client keeps the Markdown, and visits from AI assistants are counted without any identifier.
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

const R = await import('../lib/agents/referrals.ts')
const N = await import('../lib/agents/negotiate.ts')
const S = await import('../lib/agents/signals.ts')
const A = await import('../lib/agents/a2a.ts')
const D = await import('../lib/agents/discovery.ts')
const { agentsPage } = await import('../content/assetra/agents.ts')
const { SITE_PATHS, pageLang } = await import('../lib/domains.ts')
const IDS = await import('../lib/agents/page-ids.ts')
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

test('AI assistants are recognised by referrer or utm_source, nothing else is', () => {
  assert.equal(R.aiReferralSource('https://chatgpt.com/', null), 'ChatGPT')
  assert.equal(R.aiReferralSource('https://www.perplexity.ai/search?q=x', null), 'Perplexity')
  assert.equal(R.aiReferralSource('https://claude.ai/chat/1', null), 'Claude')
  assert.equal(R.aiReferralSource('https://gemini.google.com/app', null), 'Gemini')
  assert.equal(R.aiReferralSource('', 'chatgpt.com'), 'ChatGPT')
  assert.equal(R.aiReferralSource(null, 'Perplexity'), 'Perplexity')
  assert.equal(R.aiReferralSource('https://www.google.com/', null), null)
  assert.equal(R.aiReferralSource('https://evilchatgpt.com/', null), null)
  assert.equal(R.aiReferralSource('https://chatgpt.com.evil.cz/', null), null)
  assert.equal(R.aiReferralSource('not a url', 'newsletter'), null)
})

test('only a clean path is counted', () => {
  assert.equal(R.referralPath('/web-eshop?utm_source=chatgpt.com'), '/web-eshop')
  assert.equal(R.referralPath('/'), '/')
  assert.equal(R.referralPath('/Quante/QADS/'), '/quante/qads')
  assert.equal(R.referralPath('https://x.cz/'), null)
  assert.equal(R.referralPath('/a/../b'), null)
  assert.equal(R.referralPath('/' + 'a'.repeat(200)), null)
  assert.equal(R.referralPath(42), null)
})

test('the counter stores no address, cookie or identifier', () => {
  const sql = read('supabase/migration-agent-referrals.sql')
  assert.ok(!/\b(ip|agent_hash|user_agent|cookie)\b/i.test(sql.replace(/--.*$/gm, '')))
  assert.match(sql, /enable row level security/)
  const client = read('app/(site)/_components/AiReferral.tsx')
  assert.ok(!/localStorage|sessionStorage|document\.cookie/.test(client))
  assert.match(read('app/(site)/layout.tsx'), /<AiReferral \/>/)
  const route = read('app/api/agent/v1/referral/route.ts')
  assert.match(route, /aiReferralSource/)
  assert.match(route, /referralPath/)
})

test('/agents: a browser gets the page, every other client the Markdown', () => {
  assert.equal(N.prefersHtml('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'), true)
  assert.equal(N.prefersHtml('*/*'), false)
  assert.equal(N.prefersHtml(null), false)
  assert.equal(N.prefersHtml('text/markdown, text/html;q=0.5'), false)
  assert.match(read('proxy.ts'), /path === '\/agents' && !prefersHtml/)
  assert.ok(SITE_PATHS.includes('/agents'))
  assert.equal(pageLang('/agents'), 'cs')
  assert.equal(IDS.agentPageId('/agents', 'site'), 'agents')
  assert.match(read('app/sitemap.ts'), /'\/agents'/)
})

test('the page takes skills from the A2A card and the AI policy from robots.txt', () => {
  for (const s of A.agentCard().skills) assert.ok(agentsPage.skills.items[s.id]?.title, s.id)
  assert.deepEqual(Object.keys(agentsPage.skills.items).sort(), A.agentCard().skills.map((s) => s.id).sort())
  const sig = S.contentSignals()
  assert.deepEqual(Object.keys(sig).sort(), ['ai-input', 'ai-train', 'search'])
  assert.equal(sig['ai-train'], D.CONTENT_SIGNAL.includes('ai-train=yes'))
  assert.deepEqual(S.contentSignals('search=yes, ai-input=yes, ai-train=no'), { search: true, 'ai-input': true, 'ai-train': false })
  for (const p of agentsPage.policy.items) assert.ok(p.signal in sig)
  const sections = read('app/(site)/_components/agents/sections.tsx')
  assert.match(sections, /contentSignals\(\)/)
  assert.match(sections, /agentCard\(\)\.skills/)
  // no prices, no company forms
  const text = JSON.stringify(agentsPage)
  assert.ok(!/\$\d|\d\s?Kč|s\.r\.o\.|IČO/.test(text))
})

test('listing notes never name a company that does not exist', () => {
  assert.ok(!/s\.r\.o\./.test(read('docs/agents/listing.md')))
})
