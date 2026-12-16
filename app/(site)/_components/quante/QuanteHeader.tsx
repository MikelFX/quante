'use client'

import { usePublicPathname } from '@/components/usePublicPathname'
import { HranaMark, FloatingNav, MotionToggle, SmartLink } from '@ad/ui'
import { agencyHref, quanteApp, quanteHome, type Locale } from '@/content/assetra/modules'
import { LangSwitch } from '../LangSwitch'
import { ProductsMenu, ProductsMenuList } from '../ProductsMenu'
import { uiCopy } from './ui-copy'

/** The Quante pages' nav (quantecode.com, one address for every language): Quante logo, the products
 *  menu, the overview's sections, the language switch (EN / CS / DE / RU, LangSwitch) and the way
 *  into the app. Nothing of the AssetraDigital website's own menu. Since 2026-12-10 (owner: „jedna
 *  hlavička“) the app's tool pages (/qads, /qscan, /qgent) wear it too
 *  (components/public/QuanteTopNav.tsx). */
const TOOLS: Record<Locale, string> = { cs: 'Jazyk a zobrazení', en: 'Language and display', de: 'Sprache und Anzeige', ru: 'Язык и отображение' }

export function QuanteHeader({ locale = 'cs' }: { locale?: Locale }) {
  const path = usePublicPathname()
  const t = uiCopy(locale)
  // quantecode.com/ is the overview (rewritten to /quante); previews and localhost serve it at /quante
  const overview = path === '/' || path === '/quante'
  const to = (id: string) => (overview ? '#' + id : quanteHome('#' + id, locale))
  return (
    <FloatingNav
      label={t.navLabel}
      logo={
        <SmartLink className="logo" href={overview ? '#top' : quanteHome('', locale)} aria-label={t.logoLabel}>
          <HranaMark />
          <span className="wm">Quante</span>
        </SmartLink>
      }
      links={[
        { href: to('moduly'), label: t.navFlow, num: '01' },
        { href: to('cenik'), label: t.navPricing, num: '02' },
        { href: to('obchody'), label: t.navStores, num: '03' },
        { href: agencyHref(locale), label: t.navAgency, num: '04' },
      ]}
      extra={<ProductsMenu locale={locale} />}
      menuLead={(close) => <ProductsMenuList close={close} locale={locale} />}
      cta={{ href: quanteApp.dashboard, label: t.openQuante, variant: 'gl' }}
      toolsInMenu
      lang={locale}
      toolsLabel={TOOLS[locale]}
      actions={
        <>
          <LangSwitch lang={locale} />
          <MotionToggle lang={locale} />
        </>
      }
    />
  )
}
