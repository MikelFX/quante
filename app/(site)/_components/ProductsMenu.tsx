'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { productLinks, quanteApp, quanteHome, type Locale } from '@/content/assetra/modules'
import { uiCopy } from './quante/ui-copy'

/**
 * „Produkty“ in the floating nav (website and Quante pages): every Quante product with its page,
 * one line and its highlight (Qgent's 20 agents), plus the overview and the way into the app.
 * Desktop: a disclosure panel under the nav pill (click, Escape and a click outside close it).
 * Phone: ProductsMenuList at the top of the full-screen menu.
 */
/** Our products outside Quante with a page on the website (Kapsa, El. Sklad, DocThink): only the website
 *  header passes them; quantecode.com stays Quante only (owner, 2026-11-04). */
export type OwnProduct = { name: string; href: string; short: string; badge?: string; dev?: boolean }

/** On the website, Quante modules with a landing of their own here (content/assetra/products.ts) link to it. */
type PageFor = Partial<Record<string, string>>
const linksFor = (locale: Locale, pageFor?: PageFor) => productLinks(locale).map((p) => ({ ...p, href: pageFor?.[p.slug] ?? p.href }))

export function ProductsMenu({ locale = 'cs', own, pageFor }: { locale?: Locale; own?: { label: string; items: OwnProduct[] }; pageFor?: PageFor }) {
  const t = uiCopy(locale)
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  const close = () => setOpen(false)

  return (
    <div className="pm" ref={root} data-open={open ? '' : undefined}>
      <button ref={button} type="button" className="pm-b" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {t.products}
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div className="pm-p glass" id={id} hidden={!open}>
        <p className="pm-k">{t.productsOfQuante}</p>
        <ul className="pm-g">
          {linksFor(locale, pageFor).map((p) => (
            <li key={p.slug}>
              <Link className={'pm-i' + (p.dev ? ' pm-dev' : '')} href={p.href} onClick={close}>
                <span className="pm-n">
                  {p.name}
                  {p.badge && <span className={'pm-t' + (p.slug === 'qgent' ? ' pm-hot' : '')}>{p.badge}</span>}
                </span>
                <span className="pm-s">{p.short}</span>
              </Link>
            </li>
          ))}
        </ul>
        {own && (
          <>
            <p className="pm-k pm-k2">{own.label}</p>
            <ul className="pm-g">
              {own.items.map((p) => (
                <li key={p.href}>
                  <Link className={'pm-i' + (p.dev ? ' pm-dev' : '')} href={p.href} onClick={close}>
                    <span className="pm-n">
                      {p.name}
                      {p.badge && <span className="pm-t">{p.badge}</span>}
                    </span>
                    <span className="pm-s">{p.short}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="pm-f">
          <Link href={quanteHome('', locale)} onClick={close}>{t.menuOverview}</Link>
          <a href={quanteApp.start} onClick={close}>{t.startFree} →</a>
        </div>
      </div>
    </div>
  )
}

/** The products at the top of the phone menu: compact, two columns, Qgent's highlight included. */
export function ProductsMenuList({ close, locale = 'cs', own, pageFor }: { close: () => void; locale?: Locale; own?: { label: string; items: OwnProduct[] }; pageFor?: PageFor }) {
  const t = uiCopy(locale)
  return (
    <nav className="pm-m" aria-label={t.products}>
      <p className="pm-k">{t.products}</p>
      <ul>
        <li>
          <Link href={quanteHome('', locale)} onClick={close}><b>Quante</b><span className="pm-t">{t.allLabel}</span></Link>
        </li>
        {linksFor(locale, pageFor).map((p) => (
          <li key={p.slug}>
            <Link href={p.href} onClick={close} className={p.dev ? 'pm-dev' : undefined}>
              <b>{p.name}</b>
              {p.badge && <span className={'pm-t' + (p.slug === 'qgent' ? ' pm-hot' : '')}>{p.badge}</span>}
            </Link>
          </li>
        ))}
      </ul>
      {own && (
        <>
          <p className="pm-k pm-k2">{own.label}</p>
          <ul>
            {own.items.map((p) => (
              <li key={p.href}>
                <Link href={p.href} onClick={close} className={p.dev ? 'pm-dev' : undefined}>
                  <b>{p.name}</b>
                  {p.badge && <span className="pm-t">{p.badge}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </nav>
  )
}
