// schema.org JSON-LD for the website: the English pages (home, pricing, tools) and the pages about
// custom work, built from the agent catalog — so
// search engines and AI crawlers read the same facts and prices the agents get. No visual change.
import { SITE_ORIGIN } from '@/lib/domains'
import { AGENT_LINKS, agentCatalog } from './catalog'

const ORG_ID = `${SITE_ORIGIN}/#organization`
const TOOLS_ID = `${SITE_ORIGIN}/#tools`
const SANDBOX_ID = `${SITE_ORIGIN}/sandbox#sandbox`

function organization() {
  const c = agentCatalog()
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: c.organization.name,
    alternateName: ['Assetra Digital', 'AssetraDigital'],
    url: `${SITE_ORIGIN}/`,
    // Raster logo (scripts/brand-icons.py): Google wants ≥ 112 px in a format Google Images reads.
    logo: { '@type': 'ImageObject', '@id': `${SITE_ORIGIN}/#logo`, url: `${SITE_ORIGIN}/logo.png`, contentUrl: `${SITE_ORIGIN}/logo.png`, width: 512, height: 512, caption: 'AssetraDigital' },
    image: { '@id': `${SITE_ORIGIN}/#logo` },
    areaServed: 'CZ',
    knowsLanguage: ['cs', 'en', 'de', 'ru'],
    ...(c.organization.companyId ? { identifier: c.organization.companyId } : {}),
    ...(c.contact.email ? { email: c.contact.email } : {}),
    ...(c.contact.phone ? { telephone: c.contact.phone } : {}),
    ...(c.organization.seat ? { address: { '@type': 'PostalAddress', streetAddress: c.organization.seat, addressCountry: 'CZ' } } : {}),
    owns: [{ '@id': TOOLS_ID }, { '@id': SANDBOX_ID }],
  }
}

const website = () => ({ '@type': 'WebSite', '@id': `${SITE_ORIGIN}/#website`, url: `${SITE_ORIGIN}/`, name: 'AssetraDigital', alternateName: ['Assetra Digital', 'assetradigital.agency'], inLanguage: ['en', 'cs', 'de', 'ru'], publisher: { '@id': ORG_ID } })

/** The pages about custom work: organization, website, its AI and web services. */
export function siteJsonLd() {
  const c = agentCatalog()
  const services = c.offerings.filter((o) => o.kind === 'service')
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization(),
      website(),
      ...services.map((s) => ({ '@type': 'Service', name: s.name, description: s.summary, url: s.url, provider: { '@id': ORG_ID }, areaServed: 'CZ' })),
    ],
  }
}

/** The English pages: the tools as one application with its credit packs, Sandbox as a web API. */
export function toolsJsonLd() {
  const c = agentCatalog()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization(),
      website(),
      {
        '@type': 'SoftwareApplication',
        '@id': TOOLS_ID,
        name: 'AssetraDigital: Studio, Ads, Audit and Edit',
        url: `${SITE_ORIGIN}/`,
        image: `${SITE_ORIGIN}/logo.png`,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: 'A whole online store from a few lines of text, photo and video ads from one product photo, a check by 20 AI agents and editing by clicking.',
        publisher: { '@id': ORG_ID },
        offers: c.toolPricing.creditPacks.map((p) => ({ '@type': 'Offer', name: `${p.credits} credits`, price: p.priceUsd.toFixed(2), priceCurrency: 'USD', url: `${SITE_ORIGIN}/pricing` })),
      },
      {
        '@type': 'WebAPI',
        '@id': SANDBOX_ID,
        name: 'Assetra Sandbox',
        description: 'Sandboxes for AI agents: isolated Linux microVMs over a REST API and MCP.',
        url: `${SITE_ORIGIN}/sandbox`,
        documentation: AGENT_LINKS.qbox.openapi,
        provider: { '@id': ORG_ID },
      },
    ],
  }
}

/** Safe inside <script>: no "</script>" can close it early. */
export const jsonLdString = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c')
