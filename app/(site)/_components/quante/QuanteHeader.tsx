'use client'

import { usePathname } from 'next/navigation'
import { HranaMark, FloatingNav, MotionToggle, SmartLink } from '@ad/ui'
import { agencyHref, otherLocalePath, quanteApp, quanteHome, type Locale } from '@/content/assetra/modules'
import { isQuantePath, quanteHref } from '@/lib/domains'
import { langCookieString } from '@/lib/quante-lang'
import { ProductsMenu, ProductsMenuList } from '../ProductsMenu'
import { uiCopy } from './ui-copy'

/** The Quante pages' nav (quantecode.com, English at /en): Quante logo, the products menu, the
 *  overview's sections, the other language and the way into the app. Nothing of the AssetraDigital
 *  website's own menu. Since 2026-12-10 (owner: „jedna hlavička“) the app's tool pages (/qads,
 *  /qscan, /qgent) wear it too (components/public/QuanteTopNav.tsx); there the CS/EN switch stays
 *  on the page and only changes the remembered language (lib/quante-lang.ts). */
export function QuanteHeader({ locale = 'cs' }: { locale?: Locale }) {
  const path = usePathname()
  const t = uiCopy(locale)
  // quantecode.com/ is the overview (rewritten to /quante); previews and localhost serve it at /quante
  const overview = locale === 'en' ? path === '/en' : path === '/' || path === '/quante'
  const to = (id: string) => (overview ? '#' + id : quanteHome('#' + id, locale))
  const quantePage = isQuantePath(path) || path === '/'
  const other = quantePage ? quanteHref(otherLocalePath(path, locale)) : path
  const switchHere = (e: React.MouseEvent) => {
    if (quantePage) return
    e.preventDefault()
    try { document.cookie = langCookieString(t.langSwitch.lang as 'cs' | 'en', location.protocol === 'https:') } catch {}
    location.reload()
  }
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
      toolsLabel={locale === 'en' ? 'Language and display' : 'Jazyk a zobrazení'}
      actions={
        <>
          {/* A full page load: the other language has its own <html lang> (lib/lang-script.ts). */}
          <a className="ib q-lang" href={other} onClick={switchHere} hrefLang={t.langSwitch.lang} lang={t.langSwitch.lang} aria-label={t.langSwitch.label} title={t.langSwitch.label}>
            {t.langSwitch.short}
          </a>
          <MotionToggle lang={locale} />
        </>
      }
    />
  )
}
