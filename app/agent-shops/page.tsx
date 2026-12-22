// /agent-shops: the registry of agent-ready stores (lib/agent-shops), what the open
// /.well-known/agent-shop.json format is, how an agent buys, how a store gets listed, and the stores
// listed so far. Its Markdown for agents is lib/agent-shops/spec.ts (/agent-shops.md).
// Cream look (CLAUDE.md §13zze), styles app/qbox/qbox.css.
import Link from 'next/link'
import { cookies, headers } from 'next/headers'
import { Bag } from '@/components/cream/Bag'
import { CreamFooter, CreamNav } from '@/components/cream/Frame'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import { buildMetadata } from '@/lib/seo'
import { CREDIT_COSTS } from '@/lib/config'
import { agentToolUsd } from '@/lib/agents/paid-price'
import { DOC_EXAMPLE } from '@/lib/agent-shops/spec'
import { listDirectory } from '@/lib/agent-shops/registry'
import '@ad/ui/styles/assetra.css'
import '../qads/qads.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import '../qbox/qbox.css'

export const revalidate = 300

export const metadata = buildMetadata({
  title: 'Stores AI agents can buy from',
  description: 'Online stores an AI agent can read and buy from for its person: products, stock, shipping and an order through the store’s own checkout, and the list where agents find them.',
  path: '/agent-shops',
})

type Directory = Awaited<ReturnType<typeof listDirectory>>

async function directory(): Promise<Directory | null> {
  try {
    return await listDirectory({ country: null, limit: 100, offset: 0 })
  } catch {
    return null
  }
}

export default async function AgentShopsPage() {
  const [dir, jar, head] = await Promise.all([directory(), cookies(), headers()])
  const locale = pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  const example = JSON.stringify({ agentShop: DOC_EXAMPLE.agentShop, shop: DOC_EXAMPLE.shop, catalog: DOC_EXAMPLE.catalog, ordering: DOC_EXAMPLE.ordering, interfaces: DOC_EXAMPLE.interfaces }, null, 2)
  const fee = `$${agentToolUsd('shops').toFixed(2)}`
  return (
    <div className="ad hr" id="top" lang="en">
    <div className="hq qz qz-page qb qa">
      <CreamNav lang={locale} />
      <main className="qz-main">
        <header className="qz-hero">
          <Bag size={132} color="green" />
          <h1 className="qz-h1">Stores that <em>AI can shop in.</em></h1>
          <p className="qz-sub">
            People ask their AI to find a gift or order coffee. These stores tell it what they sell, what is in stock and how
            to order. The person always says yes first.
          </p>
        </header>

        <section className="qb-wrap qa-two">
          <div className="qb-card" data-c="yellow">
            <h2>You have a store</h2>
            <p>Every store made in our Studio understands agents from the day it goes live, there is nothing to install. Put it on this list and they will find it too.</p>
            <p>Dashboard, your store, Agents. It costs {CREDIT_COSTS.agent_shop_listing} credits once, with the agency plan nothing.</p>
            <Link href="/dashboard" className="q-btn">Open the dashboard</Link>
          </div>
          <div className="qb-card">
            <h2>What the agent can do</h2>
            <p>Read your products, prices and stock. Add up an order with shipping. Send it only when its person agrees.</p>
            <p>The person pays through your usual checkout, on delivery or by bank transfer. The prices are always yours, the agent can’t change them.</p>
          </div>
        </section>

        <section className="qb-sec">
          <div className="qb-head">
            <h2>{dir?.total ? `${dir.total} ${dir.total === 1 ? 'store is' : 'stores are'} on the list` : 'Who is on the list'}</h2>
            {!dir && <p>The list opens soon.</p>}
            {dir && dir.shops.length === 0 && <p>Nobody yet. Yours can be the first one.</p>}
          </div>
          {dir && dir.shops.length > 0 && (
            <ul className="qa-list">
              {dir.shops.map((s) => (
                <li key={s.url}>
                  <a href={s.url} rel="noopener" target="_blank">{s.name}</a>
                  <span>{[s.country, s.currency, `${s.products} ${s.products === 1 ? 'product' : 'products'}`].filter(Boolean).join(', ')}</span>
                  <b className="q-tag" data-c={s.ordersFromAgents ? 'green' : undefined}>{s.ordersFromAgents ? 'Takes orders' : 'Products only'}</b>
                  <a href={s.agentShop} rel="noopener" target="_blank"><code>agent-shop.json</code></a>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="qb-sec">
          <div className="qb-head">
            <h2>For whoever builds agents</h2>
            <p>A store describes itself in one file at <code>/.well-known/agent-shop.json</code>. The format is open, any store may use it.</p>
          </div>
          <div className="qb-black"><pre tabIndex={0}>{example}</pre></div>
          <dl className="qb-facts">
            <div><dt>All stores, free</dt><dd><code>/api/agent/v1/shops</code></dd></div>
            <div><dt>Search in their products</dt><dd><code>/api/agent/v1/shops/search?q=…</code> for {fee} a call over x402. Nothing found, nothing paid.</dd></div>
            <div><dt>How to buy</dt><dd>Read the file, ask for a price, then order with the person’s consent. Over HTTP or the store’s own MCP server.</dd></div>
            <div><dt>The whole format</dt><dd><a href="/agent-shops.md">agent-shops.md</a></dd></div>
          </dl>
        </section>
      </main>
      <CreamFooter lang={locale} brief />
    </div>
    </div>
  )
}
