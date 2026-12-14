import { cookies, headers } from 'next/headers'
import { QboxClient } from './QboxClient'
import { LANG_COOKIE, pickLang } from '@/lib/quante-lang'
import { buildMetadata } from '@/lib/seo'
import { isOpenAccess } from '@/lib/qbox/model'

export const metadata = buildMetadata({
  title: 'Qbox — a computer for your AI agent',
  description:
    'Isolated sandboxes for AI agents over one API call or MCP: run code, install packages, use files and preview URLs. Pay per use; agents can pay by themselves (x402).',
  path: '/qbox',
})

export default async function QboxPage() {
  const [jar, head] = await Promise.all([cookies(), headers()])
  const locale = pickLang({ cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  return <QboxClient open={isOpenAccess(process.env)} locale={locale} />
}
