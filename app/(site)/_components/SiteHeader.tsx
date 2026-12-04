'use client'

import { usePathname } from 'next/navigation'
import { FloatingNav, MotionToggle } from '@ad/ui'
import { cta, nav } from '@/content/assetra/site'
import { kapsa, kapsaStatusLabel } from '@/content/assetra/kapsa'
import { elSklad } from '@/content/assetra/el-sklad'
import { docThink } from '@/content/assetra/docthink'
import { ProductsMenu, ProductsMenuList } from './ProductsMenu'

// Our own products outside Quante, each with its page on this website (same order as the footer).
const own = {
  label: 'Další naše produkty',
  items: [
    { name: kapsa.name, href: kapsa.path, short: kapsa.hero.tag, badge: kapsa.status === 'dev' ? kapsaStatusLabel() : undefined, dev: kapsa.status === 'dev' },
    { name: elSklad.name, href: elSklad.path, short: elSklad.hero.tag },
    { name: docThink.name, href: docThink.path, short: docThink.hero.tag },
  ],
}

/** Site navigation: in-page anchors on the homepage, /#section links everywhere else, and the
 *  „Produkty“ menu with every Quante product (quantecode.com) and our other products (Kapsa, El. Sklad, DocThink). The consultation button stays on the
 *  page when it has its own contact form (home, Web & Eshop). */
export function SiteHeader() {
  const path = usePathname()
  const home = path === '/'
  const to = (id: string) => (home ? '#' : '/#') + id
  return (
    <FloatingNav
      homeHref={home ? '#top' : '/'}
      links={nav.map((l) => ({ href: l.href ?? to(l.id ?? ''), label: l.label, num: l.num }))}
      cta={{ href: home || path === '/web-eshop' ? '#' + cta.target : to(cta.target), label: cta.label }}
      extra={<ProductsMenu own={own} />}
      menuLead={(close) => <ProductsMenuList close={close} own={own} />}
      actions={<MotionToggle />}
    />
  )
}
