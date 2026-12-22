'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { UserButton } from '@clerk/nextjs'
import { LayoutGrid, Plus, CreditCard, Settings, Store, Megaphone, ScanSearch, ClipboardCheck, Boxes } from 'lucide-react'
import { CreditPill } from '@/components/shell/CreditPill'
import { Brand } from '@/components/shell/Brand'
import { MotionToggle } from '@ad/ui'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import './app.css'
import { siteHref } from '@/lib/domains'

const NAV = [
  { href: '/dashboard',    icon: LayoutGrid, label: 'Projects'    },
  { href: '/new',          icon: Plus,       label: 'New'         },
  { href: '/marketplace',  icon: Store,      label: 'Marketplace' },
  { href: '/billing',      icon: CreditCard, label: 'Billing'     },
  { href: '/settings',     icon: Settings,   label: 'Settings'    },
]

// The tools with a page of their own in the app. "All tools" is the public overview.
const PRODUCTS = [
  { href: '/qads',  icon: Megaphone,  label: 'Ads' },
  { href: '/qgent', icon: ClipboardCheck, label: 'Audit', badge: '20 agents' },
  { href: '/qscan', icon: ScanSearch, label: 'Import a store' },
]
const ALL_PRODUCTS = siteHref('/')

/** The app chrome (header, sidebar, Studio frame). Client side; the layout wraps it in Clerk. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isStudio = pathname.startsWith('/project/')

  return (
    // `.ad.hr` is the cream paper (packages/ui/styles/paper.css), `.hq` the app's shared pieces
    // (paper-app.css). The Studio keeps plain `.ad.ad-app`: dense panels around the merchant's own store.
    <div className={isStudio ? 'ad ad-app' : 'ad ad-app hr'} style={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
    <div className={isStudio ? undefined : 'hq'} style={{ display: 'contents' }}>

      {/* ── Global header ──────────────────────────────────────────────── */}
      <header className="ad-app-head">
        <Link href="/dashboard" className="ad-app-logo" aria-label="AssetraDigital, projects">
          <Brand size={20} />
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!isStudio && <CreditPill compact />}
          <MotionToggle lang="en" />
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
                <p className="ad-app-label">Workspace</p>
                {NAV.map(({ href, icon: Icon, label }) => {
                  const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
                  return (
                    <SidebarLink key={href} href={href} icon={Icon} label={label} active={active} />
                  )
                })}
                <p className="ad-app-label" style={{ marginTop: 14 }}>Tools</p>
                {PRODUCTS.map(({ href, icon: Icon, label, badge }) => (
                  <SidebarLink key={href} href={href} icon={Icon} label={label} badge={badge} active={pathname.startsWith(href)} />
                ))}
                <SidebarLink href={ALL_PRODUCTS} icon={Boxes} label="All tools" active={false} />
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
                    fontSize: 14, color: 'var(--q-fg3)',
                  }}>
                    Account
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
            <BottomNavItem href={ALL_PRODUCTS} icon={Boxes} label="Tools" active={false} />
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
  // Styles in app.css (.ad-app-link): the current page is a yellow plate.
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
