// Which agent page (lib/agents/pages.ts) a request path means. Kept tiny and free of content
// imports because proxy.ts runs it on every request.
import { OLD_ADDRESSES, type hostKind } from '@/lib/domains'

type Kind = ReturnType<typeof hostKind>

/** The tool pages of the website (content/tools.ts ToolPath; a test keeps them equal): id = path without the slash. */
export const AGENT_TOOL_IDS = ['studio', 'ads', 'audit', 'edit', 'sandbox', 'agencies'] as const
const TOOL_IDS: readonly string[] = AGENT_TOOL_IDS
/** Our products with a landing at /produkty/<slug> on the website (content/assetra/products.ts; a test keeps them equal). */
export const AGENT_PRODUCT_SLUGS = ['branka'] as const
const PRODUCT_SLUGS: readonly string[] = AGENT_PRODUCT_SLUGS
/** The tools themselves, still on the app host: the page that describes each of them. */
const APP_TOOLS: Record<string, string> = { '/qads': 'ads', '/qscan': 'studio', '/qgent': 'audit' }

/**
 * Which page a request path means, given the host. null = no Markdown version (the HTML page, a
 * redirect or a 404 answers as usual). "/x.md" and "/index.md" are accepted too.
 */
export function agentPageId(pathname: string, kind: Kind): string | null {
  let p = pathname.replace(/\/+$/, '') || '/'
  if (p.endsWith('.md')) p = p.slice(0, -3) || '/'
  if (p === '/index') p = '/'
  // A retired address an agent still remembers: the page that tells the same thing now.
  const moved = OLD_ADDRESSES[p]
  if (moved) p = moved.replace(/#.*$/, '') || '/'
  const site = kind !== 'app' || !!moved
  const app = kind !== 'site'
  if (p === '/') return 'home'
  if (site && TOOL_IDS.includes(p.slice(1))) return p.slice(1)
  if (site && p === '/pricing') return 'pricing'
  if (site && p === '/custom') return 'ai'
  if (site && p === '/web-eshop') return 'web-eshop'
  if (site && p === '/kapsa') return 'kapsa'
  if (site && p === '/el-sklad') return 'el-sklad'
  if (site && p === '/el-sklad/pripadova-studie') return 'el-sklad-studie'
  if (site && p === '/docthink') return 'docthink'
  if (site && p === '/produkty') return 'produkty'
  const prod = /^\/produkty\/([a-z-]+)$/.exec(p)
  if (site && prod && PRODUCT_SLUGS.includes(prod[1])) return `produkt:${prod[1]}`
  if (app && APP_TOOLS[p]) return APP_TOOLS[p]
  if (app && p === '/creator') return 'creator'
  if (app && p === '/qbox') return 'qbox'
  if (app && p === '/agent-shops') return 'agent-shops'
  if (p === '/agents') return 'agents'
  return null
}

