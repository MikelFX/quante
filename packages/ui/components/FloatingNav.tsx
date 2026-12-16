'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Logo, SmartLink } from './primitives'
import { ThemeToggle } from './toggles'

export interface NavLink {
  href: string
  label: string
  /** Section number shown in the full-screen mobile menu. */
  num?: string
}

/**
 * Floating glass navigation pill with a scroll-progress line (CSS scroll timeline), theme
 * switch, and a full-screen menu below 1080 px. Escape closes the menu and returns focus.
 */
export function FloatingNav({ links, cta, homeHref = '/', actions, logo, extra, menuLead, label = 'Hlavní menu', toolsInMenu = false, toolsLabel = 'Nastavení', lang = 'cs' }: {
  links: NavLink[]
  /** `variant: 'gl'` keeps the bar's call to action clear glass (the Quante pages: one accent per screen). */
  cta: { href: string; label: string; variant?: 'pri' | 'gl' }
  homeHref?: string
  actions?: ReactNode
  /** Replaces the AssetraDigital logo (e.g. the Quante pages). */
  logo?: ReactNode
  /** Rendered after the desktop links (e.g. a products menu). */
  extra?: ReactNode
  /** Rendered first in the full-screen mobile menu; gets a close callback. */
  menuLead?: (close: () => void) => ReactNode
  label?: string
  /** On phones the language / motion / theme switches move from the bar into the menu (`.nav-tm`),
   *  so the bar keeps the logo with its wordmark (the Quante pages, owner 2026-12-11). */
  toolsInMenu?: boolean
  toolsLabel?: string
  /** The language of the theme switch's label. */
  lang?: 'cs' | 'en' | 'de' | 'ru'
}) {
  const [open, setOpen] = useState(false)
  const burger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('a')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        burger.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const close = () => setOpen(false)

  return (
    <div data-menu={open ? 'open' : 'closed'} style={{ display: 'contents' }}>
      <header className={toolsInMenu ? 'nav glass nav-tm' : 'nav glass'}>
        {logo ?? <Logo href={homeHref} />}
        <nav className="links" aria-label={label}>
          {links.map((l) => <SmartLink key={l.href} href={l.href}>{l.label}</SmartLink>)}
          {extra}
        </nav>
        <Button href={cta.href} variant={cta.variant ?? 'pri'} beam={(cta.variant ?? 'pri') === 'pri'}>{cta.label}</Button>
        {actions}
        <ThemeToggle lang={lang} />
        <button ref={burger} className="ib mb" type="button" aria-label="Menu" aria-expanded={open} aria-controls="ad-menu" onClick={() => setOpen((o) => !o)}>
          <span />
        </button>
        <i className="prog" aria-hidden="true" />
      </header>
      <div className="menu" id="ad-menu" ref={menu} hidden={!open}>
        {menuLead?.(close)}
        {links.map((l, i) => (
          <SmartLink key={l.href} className="mi" href={l.href} onClick={close} style={i ? { animationDelay: i * 0.05 + 's' } : undefined}>
            {l.label}
            {l.num && <small>{l.num}</small>}
          </SmartLink>
        ))}
        <Button href={cta.href} variant="pri" arrow onClick={close}>{cta.label}</Button>
        {toolsInMenu && (
          <div className="menu-tools" role="group" aria-label={toolsLabel}>
            {actions}
            <ThemeToggle lang={lang} />
          </div>
        )}
      </div>
    </div>
  )
}
