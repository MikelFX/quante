'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { UserButton } from '@clerk/nextjs'
import { LayoutGrid, Plus, CreditCard, Settings, Store, Megaphone, ScanSearch, Bot, Boxes } from 'lucide-react'
import { CreditPill } from '@/components/shell/CreditPill'
import { AdMark, MotionToggle, ParticleMode, ThemeToggle } from '@ad/ui'
import { HranaLight } from '../(site)/_components/HranaLight'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/hrana.css'
import '@ad/ui/styles/hrana-app.css'
import './app.css'
import { quanteHref } from '@/lib/domains'

const NAV = [
  { href: '/dashboard',    icon: LayoutGrid, label: 'Projects'    },
  { href: '/new',          icon: Plus,       label: 'New'         },
  { href: '/marketplace',  icon: Store,      label: 'Marketplace' },
  { href: '/billing',      icon: CreditCard, label: 'Billing'     },
  { href: '/settings',     icon: Settings,   label: 'Settings'    },
]

// The Quante products that have their own page in the app (owner 2026-11-04: every product must be
// easy to find). "All products" is the Quante overview (quantecode.com/).
const PRODUCTS = [
  { href: '/qads',  icon: Megaphone,  label: 'Qads'  },
  { href: '/qscan', icon: ScanSearch, label: 'Qscan' },
  { href: '/qgent', icon: Bot,        label: 'Qgent', badge: '20 agents' },
]
const ALL_PRODUCTS = quanteHref('/quante')

/** The app chrome (header, sidebar, Studio frame). Client side; the layout wraps it in Clerk. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isStudio = pathname.startsWith('/project/')

  return (
    // .ad gives the app the AssetraDigital surface (page background, focus ring, design classes);
    // .ad-app keeps it calm: no grain, cursor or bands, particles only in empty / loading states.
    // .hr = „Hrana“ glass, the look of the Quante pages (owner 2026-12-14, CLAUDE.md §13zu): the studio of
    // light behind, graphite glass, silver type, green only where one clicks; `.ad-q.hq` (display:
    // contents) carries Quante green and the --q-* tokens in Hrana values (hrana-app.css). Not in the
    // Studio: its panels are opaque and its preview is the merchant's own store.
    <div className={isStudio ? 'ad ad-app' : 'ad ad-app hr'} style={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
    <div className={isStudio ? undefined : 'ad-q hq'} style={{ display: 'contents' }}>
      <ParticleMode mode="app" />
      {!isStudio && <HranaLight />}

      {/* ── Global header ──────────────────────────────────────────────── */}
      <header className="ad-app-head">
        <Link href="/dashboard" className="ad-app-logo" aria-label="Quante, projects">
          <AdMark />
          <span>Quante</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!isStudio && <CreditPill compact />}
          <MotionToggle lang="en" />
          <ThemeToggle lang="en" />
          <UserButton appearance={{ elements: { avatarBox: { width: 28, height: 28 } } }} />
        </div>
      </header>

      {isStudio ? (
        /* ── Studio: fills below header, provides its own chrome ───── */
        <div style={{ flex: 1, overflow: 'hidden' }}>{children}</div>

      ) : (
        /* ── App shell routes ──────────────────────────────────────── */
        <>
          <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>

            {/* Desktop sidebar — hidden on mobile via Tailwind */}
            <aside
              className="ad-app-side hidden lg:flex flex-col"
              style={{ width: 220, flexShrink: 0, position: 'relative', zIndex: 1 }}
            >
              {/* Nav */}
              <nav style={{ flex: 1, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <p className="ad-app-label">workspace</p>
                {NAV.map(({ href, icon: Icon, label }) => {
                  const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
                  return (
                    <SidebarLink key={href} href={href} icon={Icon} label={label} active={active} />
                  )
                })}
                <p className="ad-app-label" style={{ marginTop: 14 }}>products</p>
                {PRODUCTS.map(({ href, icon: Icon, label, badge }) => (
                  <SidebarLink key={href} href={href} icon={Icon} label={label} badge={badge} active={pathname.startsWith(href)} />
                ))}
                <SidebarLink href={ALL_PRODUCTS} icon={Boxes} label="All products" active={false} />
              </nav>

              {/* Bottom: credits + user */}
              <div style={{
                padding: '12px 14px 16px',
                borderTop: '1px solid var(--q-line)',
                display: 'flex', flexDirection: 'column', gap: 10,
              }}>
                <CreditPill />
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <UserButton appearance={{ elements: { avatarBox: { width: 26, height: 26 } } }} />
                  <span style={{
                    fontSize: 12, color: 'var(--q-fg3)',
                    fontFamily: 'var(--q-mono)',
                  }}>
                    account
                  </span>
                </div>
              </div>
            </aside>

            {/* Main content — scrolls independently */}
            <main
              className="ad-app-main flex-1 overflow-y-auto pb-[4.5rem] lg:pb-0"
              style={{ minWidth: 0, position: 'relative', zIndex: 1 }}
            >
              {children}
            </main>
          </div>

          {/* ── Mobile bottom nav — hidden on desktop ──────────────────── */}
          <nav className="ad-app-tabs lg:hidden flex items-stretch">
            {NAV.map(({ href, icon: Icon, label }) => {
              const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
              return (
                <BottomNavItem key={href} href={href} icon={Icon} label={label} active={active} />
              )
            })}
            <BottomNavItem href={ALL_PRODUCTS} icon={Boxes} label="Products" active={false} />
          </nav>
        </>
      )}
    </div>
    </div>
  )
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function SidebarLink({
  href, icon: Icon, label, active, badge,
}: {
  href: string
  icon: React.ElementType
  label: string
  active: boolean
  badge?: string
}) {
  // Styles in app.css (.ad-app-link): the current page is a neutral plate, never green.
  return (
    <Link href={href} className="ad-app-link" aria-current={active ? 'page' : undefined}>
      <Icon size={15} strokeWidth={active ? 2.2 : 1.7} />
      {label}
      {badge && <span className="ad-app-badge">{badge}</span>}
    </Link>
  )
}

function BottomNavItem({
  href, icon: Icon, label, active,
}: {
  href: string
  icon: React.ElementType
  label: string
  active: boolean
}) {
  return (
    <Link href={href} className="ad-app-tab" aria-current={active ? 'page' : undefined}>
      <Icon size={19} strokeWidth={active ? 2.2 : 1.6} />
      <span>{label}</span>
    </Link>
  )
}
