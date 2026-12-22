'use client'

import { FloatingNav, Logo, MotionToggle } from '@ad/ui'
import { usePublicPathname } from '@/components/usePublicPathname'
import type { SiteLang } from '@/lib/site-lang'
import { LangSwitch } from './LangSwitch'
import { ProductsMenu, ProductsMenuList, type OwnProduct } from './ProductsMenu'

export type SiteNavData = {
  nav: { id?: string; href?: string; label: string; num: string }[]
  cta: { label: string; target: string }
  own: { label: string; items: OwnProduct[] }
  pageFor: Partial<Record<string, string>>
  /** paths with their own contact form (#kontakt) */
  formPaths: string[]
  label: string
  toolsLabel: string
  /** the logo link's accessible name */
  logoLabel: string
}

/** The website's floating nav (browser part of SiteHeader): in-page anchors on /custom (the
 *  former homepage), /custom#section links everywhere else, the „Produkty“ menu, the language switch. The consultation button stays on the
 *  page when it has its own contact form. */
export function SiteHeaderNav({ lang, d }: { lang: SiteLang; d: SiteNavData }) {
  const path = usePublicPathname() ?? '/'
  const custom = path === '/custom'
  const to = (id: string) => (custom ? '#' : '/custom#') + id
  const ownForm = d.formPaths.includes(path) || path.startsWith('/produkty/')
  return (
    <FloatingNav
      homeHref="/"
      logo={<Logo href="/" label={d.logoLabel} />}
      label={d.label}
      links={d.nav.map((l) => ({ href: l.href ?? to(l.id ?? ''), label: l.label, num: l.num }))}
      cta={{ href: custom || ownForm ? '#' + d.cta.target : to(d.cta.target), label: d.cta.label }}
      extra={<ProductsMenu locale={lang} own={d.own} pageFor={d.pageFor} />}
      menuLead={(close) => <ProductsMenuList close={close} locale={lang} own={d.own} pageFor={d.pageFor} />}
      toolsInMenu
      lang={lang}
      toolsLabel={d.toolsLabel}
      actions={
        <>
          <LangSwitch lang={lang} />
          <MotionToggle lang={lang} />
        </>
      }
    />
  )
}
