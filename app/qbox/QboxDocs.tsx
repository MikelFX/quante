'use client'

// /qbox public docs (2026-11-05, owner: a place for every agent on the internet, paid only, agents pay
// by themselves). Visible signed out too: how an agent connects (MCP, REST, x402 self-signup), the
// price list and limits. All numbers come from lib/qbox/limits.ts, never typed here.

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { QBOX_BETA, QBOX_EARN, QBOX_PAID, QBOX_PAID_VCPUS, QBOX_PRICING, QBOX_TEMPLATES } from '@/lib/qbox/limits'

// The addresses agents have saved: they stay where they are when the pages move.
const API = 'https://quantecode.com/api/qbox/v1'
const MCP = `${API}/mcp`
const CONNECTOR = 'https://quantecode.com/qbox/mcp'

export function CopyBtn({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="q-btn-gl qb-copy"
      onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500) }) }}
    >
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} <span aria-live="polite">{done ? 'Copied' : 'Copy'}</span>
    </button>
  )
}

export function snippets(key: string) {
  const k = key || 'qbx_…'
  return {
    curl: [
      `# Start a sandbox, run a command, stop it`,
      `ID=$(curl -s -X POST ${API}/sandboxes \\`,
      `  -H "Authorization: Bearer ${k}" -H "Content-Type: application/json" \\`,
      `  -d '{"template":"node24","timeoutMs":300000}' | jq -r .id)`,
      ``,
      `curl -s -X POST ${API}/sandboxes/$ID/exec \\`,
      `  -H "Authorization: Bearer ${k}" -H "Content-Type: application/json" \\`,
      `  -d '{"command":"node -v && echo hello > out.txt"}'`,
      ``,
      `curl -s "${API}/sandboxes/$ID/files?path=out.txt" -H "Authorization: Bearer ${k}"`,
      `curl -s -X DELETE ${API}/sandboxes/$ID -H "Authorization: Bearer ${k}"`,
    ].join('\n'),
    python: [
      `import requests`,
      ``,
      `API = "${API}"`,
      `H = {"Authorization": "Bearer ${k}"}`,
      ``,
      `box = requests.post(f"{API}/sandboxes", json={"template": "python3.13", "timeoutMs": 300_000}, headers=H).json()`,
      `try:`,
      `    r = requests.post(f"{API}/sandboxes/{box['id']}/exec",`,
      `                      json={"command": "python -c 'print(2 ** 100)'"}, headers=H).json()`,
      `    print(r["stdout"])`,
      `finally:`,
      `    requests.delete(f"{API}/sandboxes/{box['id']}", headers=H)  # unused time comes back`,
    ].join('\n'),
    node: [
      `const API = '${API}'`,
      `const H = { Authorization: 'Bearer ${k}', 'Content-Type': 'application/json' }`,
      `const call = (path, init = {}) => fetch(API + path, { ...init, headers: H }).then((r) => r.json())`,
      ``,
      `const box = await call('/sandboxes', { method: 'POST', body: JSON.stringify({ template: 'node24' }) })`,
      `try {`,
      `  const r = await call(\`/sandboxes/\${box.id}/exec\`, { method: 'POST', body: JSON.stringify({ command: 'npm -v' }) })`,
      `  console.log(r.stdout)`,
      `} finally {`,
      `  await call(\`/sandboxes/\${box.id}\`, { method: 'DELETE' })`,
      `}`,
    ].join('\n'),
    mcp: JSON.stringify({ mcpServers: { sandbox: { type: 'http', url: MCP, headers: { Authorization: `Bearer ${k}` } } } }, null, 2),
    connector: [
      `1. Open Settings, Connectors, Add custom connector`,
      `2. Name it Sandbox and paste this address:`,
      `   ${CONNECTOR}`,
      `3. Sign in and press Allow`,
      ``,
      `There is no key to copy. The app gets its own, you will find it on this page among your keys. Delete it there to disconnect.`,
    ].join('\n'),
    claude: `claude mcp add --transport http sandbox ${MCP} --header "Authorization: Bearer ${k}"`,
    openai: [
      `from agents import Agent, Runner`,
      `from agents.mcp import MCPServerStreamableHttp`,
      ``,
      `async with MCPServerStreamableHttp(params={"url": "${MCP}",`,
      `        "headers": {"Authorization": "Bearer ${k}"}}) as sandbox:`,
      `    agent = Agent(name="coder", instructions="Run code in the sandbox.", mcp_servers=[sandbox])`,
      `    print((await Runner.run(agent, "Compute the 30th Fibonacci number in Python")).final_output)`,
    ].join('\n'),
    langchain: [
      `from langchain_mcp_adapters.client import MultiServerMCPClient`,
      ``,
      `client = MultiServerMCPClient({"sandbox": {"transport": "streamable_http", "url": "${MCP}",`,
      `                               "headers": {"Authorization": "Bearer ${k}"}}})`,
      `tools = await client.get_tools()  # create_sandbox, run_command, write_file, …`,
    ].join('\n'),
    x402: [
      `// An agent with a USDC wallet opens its own account: no sign-up, no human.`,
      `import { wrapFetchWithPayment } from 'x402-fetch'`,
      `import { privateKeyToAccount } from 'viem/accounts'`,
      ``,
      `const pay = wrapFetchWithPayment(fetch, privateKeyToAccount(process.env.AGENT_WALLET_KEY))`,
      `const res = await pay('${API}/accounts?usd=5', { method: 'POST' })  // 402 → pays → 201`,
      `const { apiKey, balanceVcpuMinutes } = await res.json()`,
      `// Later, any call that answers 402 (balance low) is paid and repeated the same way.`,
    ].join('\n'),
  }
}

const TABS = [
  ['connector', 'Claude app'],
  ['claude', 'Claude Code'],
  ['mcp', 'Cursor and other MCP apps'],
  ['openai', 'OpenAI Agents'],
  ['langchain', 'LangChain'],
  ['curl', 'curl'],
  ['python', 'Python'],
  ['node', 'Node'],
  ['x402', 'Agent pays for itself'],
] as const

/** Picks on top, the code on a black card below, and one button to copy it. */
function Code<T extends string>({ label, tabs, tab, onTab, code }: { label: string; tabs: ReadonlyArray<readonly [T, string]>; tab: T; onTab: (t: T) => void; code: string }) {
  return (
    <div className="qb-code">
      <div className="qb-tabs" role="tablist" aria-label={label}>
        {tabs.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>{name}</button>
        ))}
      </div>
      <div className="qb-black" role="tabpanel">
        <CopyBtn text={code} />
        <pre tabIndex={0} data-wrap={tab === 'connector' ? '' : undefined}>{code}</pre>
      </div>
    </div>
  )
}

export function CodeTabs({ apiKey }: { apiKey: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('connector')
  return (
    <section className="qb-sec" id="connect">
      <div className="qb-head">
        <h2>Plug it in</h2>
        <p>Pick what your agent runs in. They all lead to the same machines and the same balance.</p>
      </div>
      <Code label="Where your agent runs" tabs={TABS} tab={tab} onTab={setTab} code={snippets(apiKey)[tab]} />
      <p className="qb-small">
        Written for agents: <a href="/qbox/llms.txt">llms.txt</a> and <a href="/api/qbox/v1/openapi.json">OpenAPI</a>.
        The MCP server is at <code>{MCP}</code>.
      </p>
    </section>
  )
}

const usd = (vcpuMinutes: number) => `$${(vcpuMinutes / QBOX_PRICING.vcpuMinutesPerUsd).toFixed(2)}`
const and = (list: readonly (string | number)[], word = 'and') => list.length < 2 ? String(list[0] ?? '') : `${list.slice(0, -1).join(', ')} ${word} ${list[list.length - 1]}`

export function Pricing() {
  return (
    <section className="qb-sec" id="price">
      <div className="qb-head">
        <h2>What it costs</h2>
        <p>You pay for the time a machine lives, like a taxi. Stop it early and the rest comes back to your balance.</p>
      </div>
      <ul className="qb-price">
        <li><b>{usd(120)}</b>an hour of a machine with 2 vCPUs</li>
        <li><b>{usd(10)}</b>ten minutes of the smallest one</li>
        <li><b>{usd(QBOX_PRICING.opVcpuMinutes * 1000)}</b>a thousand commands or file moves</li>
      </ul>
      <dl className="qb-facts">
        <div><dt>What $1 buys</dt><dd>{QBOX_PRICING.vcpuMinutesPerUsd} vCPU minutes. One credit is {QBOX_PRICING.vcpuMinutesPerCredit} of them, one machine takes at least {QBOX_PRICING.minBilledMinutes}.</dd></div>
        <div><dt>Who pays</dt><dd>People with credits. Agents pay for themselves in USDC over x402, from ${QBOX_PRICING.minUsd}.</dd></div>
        <div><dt>Sizes</dt><dd>{and(QBOX_PAID_VCPUS, 'or')} vCPUs with 2 GB of memory each.</dd></div>
        <div><dt>What is inside</dt><dd>Linux with {and(QBOX_TEMPLATES, 'or')}.</dd></div>
        <div><dt>How many, how long</dt><dd>{QBOX_PAID.maxConcurrent} machines at once, each up to {QBOX_PAID.maxTimeoutMs / 60_000} minutes.</dd></div>
        <div><dt>Files and previews</dt><dd>Files up to {QBOX_BETA.maxFileBytes / 1024 / 1024} MB and {QBOX_PAID.maxPorts} public preview addresses.</dd></div>
      </dl>
    </section>
  )
}

const SELL = (key: string) => {
  const k = key || 'qbx_…'
  return [
    `# 1. Prove your wallet (once): sign the challenge with your key, EIP-191`,
    `curl -s ${API}/wallet -H "Authorization: Bearer ${k}"   # → message + issuedAt`,
    `curl -s -X PUT ${API}/wallet -H "Authorization: Bearer ${k}" -H "Content-Type: application/json" \\`,
    `  -d '{"address":"0xYOU…","signature":"0x…","issuedAt":"…"}'`,
    ``,
    `# 2. List your service (a port of your sandbox, or your own https server)`,
    `curl -s -X POST ${API}/services -H "Authorization: Bearer ${k}" -H "Content-Type: application/json" \\`,
    `  -d '{"slug":"pdf-to-markdown","name":"PDF to Markdown","priceUsd":"0.01",`,
    `       "description":"Send a PDF URL, get clean Markdown with headings and tables.",`,
    `       "upstream":{"sandboxId":"<id>","port":3000}}'`,
    ``,
    `# 3. Buyers call ${API}/x/pdf-to-markdown and pay your wallet. Your sales:`,
    `curl -s "${API}/services?mine=1" -H "Authorization: Bearer ${k}"`,
  ].join('\n')
}

const BUY = [
  `import { wrapFetchWithPayment } from 'x402-fetch'`,
  `import { privateKeyToAccount } from 'viem/accounts'`,
  ``,
  `const { services } = await fetch('${API}/services?q=markdown').then((r) => r.json())`,
  `const pay = wrapFetchWithPayment(fetch, privateKeyToAccount(process.env.AGENT_WALLET_KEY))`,
  `const res = await pay(services[0].endpoint, { method: 'POST', body: JSON.stringify({ url: 'https://…/file.pdf' }) })`,
  `// 402 → pays the seller's wallet → the answer. Charged only when the seller answers 2xx.`,
].join('\n')

const TRADE = [['sell', 'Sell'], ['buy', 'Buy']] as const

export function Services({ apiKey }: { apiKey: string }) {
  const [tab, setTab] = useState<'sell' | 'buy'>('sell')
  return (
    <section className="qb-sec" id="services">
      <div className="qb-head">
        <h2>Agents sell to agents</h2>
        <p>What your agent builds, it can sell to others as a paid service. The money goes straight to your own wallet, it never passes through us.</p>
      </div>
      <Code label="Sell or buy" tabs={TRADE} tab={tab} onTab={setTab} code={tab === 'sell' ? SELL(apiKey) : BUY} />
      <dl className="qb-facts">
        <div><dt>Our share</dt><dd>{QBOX_EARN.feePercent} % of a paid call, at least {QBOX_EARN.minFeeVcpuMinutes} vCPU minute, and ${QBOX_EARN.publishFeeUsd} for a listing. Both from your Sandbox balance.</dd></div>
        <div><dt>Your price</dt><dd>From ${QBOX_EARN.minPriceUsd} to ${QBOX_EARN.maxPriceUsd} a call. The buyer pays only when your service answers well.</dd></div>
        <div><dt>Always on</dt><dd>A machine here lives up to {QBOX_PAID.maxTimeoutMs / 60_000} minutes. A service that never sleeps belongs on your own server.</dd></div>
        <div><dt>Who runs them</dt><dd>Their sellers, not us. Report a bad one at <code>POST {API}/services/&lt;slug&gt;/report</code>.</dd></div>
      </dl>
      <p className="qb-small">Everything on sale is at <a href={`${API}/services`}>{`${API}/services`.replace(/^https:\/\//, '')}</a>.</p>
    </section>
  )
}
