import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { landingProducts } from '@/content/assetra/products'
import { APP_ORIGIN, SITE_ORIGIN, hostKind } from '@/lib/domains'
import { SITE_LANGS, langUrl } from '@/lib/site-lang'

// Sitemap per host (lib/domains.ts): assetradigital.agency lists the whole public web (the English home,
// pricing, tools and For agencies; the rest cs/en/de/ru via ?lang=), quantecode.com only what stayed
// there: the public tool pages of the app (Ads, Content Creator, Import, Audit, Sandbox), changelog, legal. Its former
// product pages answer 301 (OLD_ADDRESSES) and are never listed.
// Previews and localhost list both, on their own origin. The AssetraDigital document pages stay out
// until they have real text (they are noindex placeholders).
//
// robots.ts disallows /api/*, the app and the store previews, so this sitemap only enumerates URLs
// Google is allowed to crawl.

type Entry = { path: string; priority: number; changeFrequency: 'yearly' | 'monthly' | 'weekly'; english?: true }

const SITE: Entry[] = [
  { path: '/',          priority: 1.0, changeFrequency: 'monthly', english: true },
  { path: '/pricing',   priority: 0.9, changeFrequency: 'monthly', english: true },
  { path: '/studio',    priority: 0.9, changeFrequency: 'monthly', english: true },
  { path: '/ads',       priority: 0.9, changeFrequency: 'monthly', english: true },
  { path: '/audit',     priority: 0.9, changeFrequency: 'monthly', english: true },
  { path: '/edit',      priority: 0.8, changeFrequency: 'monthly', english: true },
  { path: '/sandbox',   priority: 0.8, changeFrequency: 'monthly', english: true },
  { path: '/agencies',  priority: 0.8, changeFrequency: 'monthly', english: true },
  { path: '/custom',    priority: 0.8, changeFrequency: 'monthly' },
  { path: '/web-eshop', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/kapsa',     priority: 0.6, changeFrequency: 'monthly' },
  { path: '/el-sklad',  priority: 0.6, changeFrequency: 'monthly' },
  { path: '/el-sklad/pripadova-studie', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/docthink',  priority: 0.6, changeFrequency: 'monthly' },
  { path: '/produkty',  priority: 0.7, changeFrequency: 'monthly' },
  ...landingProducts().map((p) => ({ path: p.path, priority: p.status === 'live' ? 0.6 : 0.4, changeFrequency: 'monthly' as const })),
  { path: '/agents',    priority: 0.5, changeFrequency: 'monthly' },
]

const APP: Entry[] = [
  { path: '/qgent',     priority: 0.7, changeFrequency: 'monthly' },
  { path: '/qads',      priority: 0.7, changeFrequency: 'monthly' },
  { path: '/creator',   priority: 0.7, changeFrequency: 'monthly' },
  { path: '/qscan',     priority: 0.7, changeFrequency: 'monthly' },
  { path: '/qbox',      priority: 0.7, changeFrequency: 'monthly' },
  { path: '/agent-shops', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/founders',  priority: 0.5, changeFrequency: 'weekly'  },
  { path: '/changelog', priority: 0.4, changeFrequency: 'weekly'  },
  { path: '/terms',     priority: 0.2, changeFrequency: 'yearly'  },
  { path: '/privacy',   priority: 0.2, changeFrequency: 'yearly'  },
  { path: '/refund',    priority: 0.2, changeFrequency: 'yearly'  },
  { path: '/cookies',   priority: 0.2, changeFrequency: 'yearly'  },
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  const kind = hostKind(host)
  const shared = `${h.get('x-forwarded-proto') ?? 'https'}://${host ?? 'localhost'}`
  const entries: Array<[string, Entry]> =
    kind === 'site' ? SITE.map((e) => [SITE_ORIGIN, e])
      : kind === 'app' ? APP.map((e) => [APP_ORIGIN, e])
        : [...SITE, ...APP].map((e) => [shared, e])

  // No lastModified: "now" on every request is a date Google learns to ignore; a wrong one is worse
  // than none.
  // The website's pages of app/(site) follow the visitor's language (owner 2026-12-16: one address,
  // ?lang= for each language so Google finds all four): every language is its own entry with the
  // hreflang set. The app's own tools (/qads, /qgent, …) are not translated yet, and the pages of
  // app/(home) are English only (lib/domains.ts ENGLISH_SITE_PATHS).
  const ownLang = new Set(APP.map((e) => e.path))
  return entries.flatMap(([origin, { path, priority, changeFrequency, english }]) => {
    const follows = !english && !ownLang.has(path)
    if (!follows) return [{ url: new URL(path, origin).toString(), changeFrequency, priority }]
    const languages = Object.fromEntries(SITE_LANGS.map((l) => [l, new URL(langUrl(path, l), origin).toString()]))
    return SITE_LANGS.map((l) => ({
      url: languages[l],
      changeFrequency,
      priority: l === 'cs' ? priority : Math.round(priority * 0.9 * 10) / 10,
      alternates: { languages: { ...languages, 'x-default': languages.cs } },
    }))
  })
}
