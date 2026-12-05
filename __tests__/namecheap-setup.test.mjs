// Buying domains through Namecheap (2026-12-05): Namecheap answers only whitelisted IPv4
// addresses and Vercel has none, so calls go through a static-IP proxy; the checkout opens
// only when the Namecheap balance can pay the registration. lib/namecheap-setup.ts is pure.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import http from 'node:http'

const NS = await import('../lib/namecheap-setup.ts')
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('proxy: explicit var wins, credentials become a Basic header, never part of the URI', () => {
  assert.equal(NS.namecheapProxy({}), null)
  const p = NS.namecheapProxy({ FIXIE_URL: 'http://fixie:s3cr%40t@criterium.usefixie.com:80' })
  assert.equal(p.uri, 'http://criterium.usefixie.com') // :80 is the default and dropped
  assert.equal(p.auth, `Basic ${Buffer.from('fixie:s3cr@t').toString('base64')}`)
  assert.equal(p.source, 'FIXIE_URL')
  const q = NS.namecheapProxy({ NAMECHEAP_PROXY_URL: 'http://10.0.0.1:3128', FIXIE_URL: 'http://a:b@x:80' })
  assert.deepEqual(q, { uri: 'http://10.0.0.1:3128', auth: null, source: 'NAMECHEAP_PROXY_URL' })
  assert.equal(NS.namecheapProxy({ QUOTAGUARDSTATIC_URL: 'http://u:p@us-east-static.quotaguard.com:9293' }).source, 'QUOTAGUARDSTATIC_URL')
  assert.throws(() => NS.namecheapProxy({ NAMECHEAP_PROXY_URL: 'socks5://x:1080' }))
  assert.throws(() => NS.namecheapProxy({ NAMECHEAP_PROXY_URL: 'not a url' }))
})

test('setup: missing vars, bad IP and a proxy-less Vercel deployment are named', () => {
  const ok = { NAMECHEAP_API_USER: 'u', NAMECHEAP_API_KEY: 'k', NAMECHEAP_CLIENT_IP: '54.1.2.3', FIXIE_URL: 'http://a:b@h:80', VERCEL: '1' }
  assert.equal(NS.namecheapSetup(ok).ready, true)
  assert.equal(NS.namecheapSetup(ok).proxy, 'FIXIE_URL')
  assert.deepEqual(NS.namecheapSetup({}).missing, ['NAMECHEAP_API_USER', 'NAMECHEAP_API_KEY', 'NAMECHEAP_CLIENT_IP'])
  const noProxy = NS.namecheapSetup({ ...ok, FIXIE_URL: undefined })
  assert.equal(noProxy.ready, false)
  assert.match(noProxy.problems[0], /proxy/i)
  // Off Vercel (a machine with its own fixed IP) a proxy is not required.
  assert.equal(NS.namecheapSetup({ ...ok, FIXIE_URL: undefined, VERCEL: undefined }).ready, true)
  assert.equal(NS.namecheapSetup({ ...ok, FIXIE_URL: undefined, NAMECHEAP_DIRECT: 'true' }).ready, true)
  assert.equal(NS.namecheapSetup({ ...ok, NAMECHEAP_CLIENT_IP: '54.1.2.3,54.1.2.4' }).ready, false)
  assert.equal(NS.namecheapSetup({ ...ok, NAMECHEAP_CLIENT_IP: '2001:db8::1' }).ready, false)
  assert.equal(NS.namecheapSetup({ ...ok, NAMECHEAP_SANDBOX: 'true' }).sandbox, true)
})

test('errors: read from the XML, with a hint for whitelist, key and balance', () => {
  assert.equal(NS.namecheapError('<ApiResponse Status="OK"></ApiResponse>'), null)
  const xml = '<?xml version="1.0"?><ApiResponse Status="ERROR" xmlns="http://api.namecheap.com/xml.response"><Errors><Error Number="1011150">Parameter RequestIP is invalid</Error></Errors></ApiResponse>'
  assert.deepEqual(NS.namecheapError(xml), { number: '1011150', message: 'Parameter RequestIP is invalid' })
  assert.match(NS.namecheapErrorHint('1011150'), /whitelist/i)
  assert.match(NS.namecheapErrorHint('1011102', 'API Key is invalid or API access has not been enabled'), /\$50/)
  assert.match(NS.namecheapErrorHint('2528166', 'Insufficient funds'), /top it up/i)
})

test('balance: parsed from getBalances; the checkout needs cost + cushion in USD', () => {
  const xml = '<ApiResponse Status="OK"><CommandResponse Type="namecheap.users.getBalances"><UserGetBalancesResult Currency="USD" AvailableBalance="31.45" AccountBalance="31.45" EarnedAmount="0.00" WithdrawableAmount="0.00" FundsRequiredForAutoRenew="0.00" /></CommandResponse></ApiResponse>'
  const b = NS.parseBalance(xml)
  assert.deepEqual(b, { available: 31.45, currency: 'USD' })
  assert.equal(NS.balanceCovers(b, 11.28), true)
  assert.equal(NS.balanceCovers({ available: 12, currency: 'USD' }, 11.28), false)
  assert.equal(NS.balanceCovers({ available: 500, currency: 'EUR' }, 11.28), false)
  assert.throws(() => NS.parseBalance('<ApiResponse Status="OK"/>'))
})

test('a Namecheap call really goes through the proxy (CONNECT to the API host, with auth)', async () => {
  const seen = []
  const proxy = http.createServer()
  proxy.on('connect', (req, socket) => {
    seen.push({ target: req.url, auth: req.headers['proxy-authorization'] })
    socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
  })
  await new Promise((r) => proxy.listen(0, '127.0.0.1', r))
  const { ProxyAgent, fetch } = await import('undici')
  const cfg = NS.namecheapProxy({ FIXIE_URL: `http://fixie:pw@127.0.0.1:${proxy.address().port}` })
  const agent = new ProxyAgent({ uri: cfg.uri, token: cfg.auth })
  await assert.rejects(fetch('https://api.namecheap.com/xml.response?Command=namecheap.users.getBalances', { dispatcher: agent }))
  proxy.close()
  await agent.close()
  assert.equal(seen.length, 1)
  assert.equal(seen[0].target, 'api.namecheap.com:443')
  assert.equal(seen[0].auth, `Basic ${Buffer.from('fixie:pw').toString('base64')}`)
})

test('wiring: every call uses the proxy, purchase checks the balance before Stripe, banner leads to the Studio', () => {
  const nc = read('lib/namecheap.ts')
  assert.match(nc, /dispatcherFor\(\)/)
  assert.match(nc, /AbortSignal\.timeout/)
  const purchase = read('app/api/domains/purchase/route.ts')
  const bal = purchase.indexOf('balanceCovers(')
  assert.ok(bal > 0 && bal < purchase.indexOf('stripe.checkout.sessions.create'))
  assert.ok(bal < purchase.indexOf(".from('pending_domain_purchases')\n    .insert("))
  assert.match(read('components/AnnouncementBanner.tsx'), /href="\/dashboard\/domains"/)
  assert.match(read('next.config.ts'), /source: '\/domains', destination: '\/dashboard\/domains'/)
  assert.match(read('app/(app)/dashboard/domains/page.tsx'), /\?tab=publish/)
})
