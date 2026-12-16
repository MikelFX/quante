import { cta, nav } from '@/content/assetra/site'
import { kapsa, kapsaStatusLabel } from '@/content/assetra/kapsa'
import { elSklad } from '@/content/assetra/el-sklad'
import { docThink } from '@/content/assetra/docthink'
import { ASSETRA_MODULE_PAGES, productBySlug } from '@/content/assetra/products'
import { L, t } from '@/content/assetra/i18n'
import type { SiteLang } from '@/lib/site-lang'
import { SiteHeaderNav } from './SiteHeaderNav'

/** Site navigation (words in the page's language; the browser part is SiteHeaderNav): the sections,
 *  the „Produkty“ menu with every Quante product (quantecode.com) and our other products (Kapsa, El. Sklad,
 *  DocThink, Branka), the language switch (CS / EN / DE / RU). */
export function SiteHeader({ lang }: { lang: SiteLang }) {
  const branka = productBySlug('branka')!
  return (
    <SiteHeaderNav
      lang={lang}
      d={{
        nav: L(nav, lang),
        cta: L({ label: cta.label, target: cta.target }, lang),
        // Our own products outside Quante, each with its page on this website (same order as the footer).
        own: {
          label: t('Další naše produkty', lang),
          items: L([
            { name: kapsa.name, href: kapsa.path, short: kapsa.hero.tag, badge: kapsa.status === 'dev' ? kapsaStatusLabel() : undefined, dev: kapsa.status === 'dev' },
            { name: elSklad.name, href: elSklad.path, short: elSklad.hero.tag },
            { name: docThink.name, href: docThink.path, short: docThink.hero.tag },
            { name: branka.name, href: branka.path, short: branka.landing!.tag },
          ], lang),
        },
        pageFor: ASSETRA_MODULE_PAGES,
        formPaths: ['/web-eshop', '/produkty', kapsa.path, elSklad.path, docThink.path],
        label: t('Hlavní menu', lang),
        toolsLabel: t('Jazyk a zobrazení', lang),
        logoLabel: t('Assetra Digital, úvod', lang),
      }}
    />
  )
}
