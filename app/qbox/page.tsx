import { cookies, headers } from 'next/headers'
import { QboxClient } from './QboxClient'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import { buildMetadata } from '@/lib/seo'
import { isOpenAccess } from '@/lib/qbox/model'

export const metadata = buildMetadata({
  title: 'Sandbox, a computer for your AI agent',
  description:
    'A small Linux computer your AI agent starts with one call or over MCP: it runs code, installs packages and works with files there. You pay by the minute.',
  path: '/qbox',
  // The tool itself. Search shows its page on the website, assetradigital.agency/sandbox (two pages
  // with one title on two domains split the ranking, SEO audit 2026-12-22).
  robots: 'noindex-follow',
})

export default async function QboxPage() {
  const [jar, head] = await Promise.all([cookies(), headers()])
  const locale = pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  return <QboxClient open={isOpenAccess(process.env)} locale={locale} />
}
