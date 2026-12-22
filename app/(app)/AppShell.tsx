'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { UserButton } from '@clerk/nextjs'
import { LayoutGrid, Plus, CreditCard, Settings, Store, Megaphone, ScanSearch, ClipboardCheck, Boxes, Palette } from 'lucide-react'
import { CreditPill } from '@/components/shell/CreditPill'
import { Brand } from '@/components/shell/Brand'
import { MotionToggle } from '@ad/ui'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import './app.css'
import { siteHref } from '@/lib/domains'

const NAV: Array<{ href: string; icon: React.ElementType; label: string; short?: string }> = [
  { href: '/dashboard',    icon: LayoutGrid, label: 'Dashboard', short: 'Home' },
  { href: '/new',          icon: Plus,       label: 'New store', short: 'New'  },
  { href: '/marketplace',  icon: Store,      label: 'Marketplace', short: 'Market' },
  { href: '/billing',      icon: CreditCard, label: 'Credits and billing', short: 'Credits' },
  { href: '/settings',     icon: Settings,   label: 'Settings'    },
]

// The tools with a page of their own in the app. "All tools" is the public overview.
const PRODUCTS = [
  { href: '/qads',  icon: Megaphone,  label: 'Ads' },
  { href: '/creator', icon: Palette, label: 'Creator' },
  { href: '/qgent', icon: ClipboardCheck, label: 'Audit', badge: '20 agents' },
  { href: '/qscan', icon: ScanSearch, label: 'Import a store' },
]
const ALL_PRODUCTS = siteHref('/')

/** The app chrome (header, sidebar, Studio frame). Client side; the layout wraps it in Clerk. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isStudio = pathname.startsWith('/project/')

  return (
    // `.ad.hr` is the cream paper (packages/ui/styles/paper.css), `.hq` the app's shared pieces (paper-app.css).
    <div className={isStudio ? 'ad ad-app hr ad-app-studio' : 'ad ad-app hr'} style={{ display: 'flex', flexDirection: 'column', height: 'calc(100dvh - var(--banner-h, 0px))' }}>
    <div className="hq" style={{ display: 'contents' }}>

      {/* the Studio has a bar of its own (StudioClient.tsx) */}
      {!isStudio && <header className="ad-app-head">
        <Link href="/dashboard" className="ad-app-logo" aria-label="AssetraDigital, your dashboard">
          <Brand size={20} />
        </Link>
        <div className="ad-app-tools">
          <CreditPill />
          <MotionToggle lang="en" />
          <UserButton appearance={{ elements: { avatarBox: { width: 34, height: 34 } } }} />
        </div>
      </header>}

      {isStudio ? (
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>{children}</div>
      ) : (
        <>
          <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
            <aside className="ad-app-side hidden lg:flex flex-col">
              <nav className="ad-app-nav" aria-label="App">
                <p className="ad-app-label">Workspace</p>
                {NAV.map(({ href, icon, label }) => (
                  <SidebarLink key={href} href={href} icon={icon} label={label} active={isActive(pathname, href)} />
                ))}
                <p className="ad-app-label">Tools</p>
                {PRODUCTS.map(({ href, icon, label, badge }) => (
                  <SidebarLink key={href} href={href} icon={icon} label={label} badge={badge} active={pathname.startsWith(href)} />
                ))}
                <SidebarLink href={ALL_PRODUCTS} icon={Boxes} label="All tools" active={false} />
              </nav>
              <div className="ad-app-me">
                <CreditPill words />
                <p>
                  <UserButton appearance={{ elements: { avatarBox: { width: 32, height: 32 } } }} />
                  Your account
                </p>
              </div>
            </aside>

            {/* the page scrolls on its own */}
            <main className="ad-app-main flex-1 overflow-y-auto pb-[4.75rem] lg:pb-0" style={{ minWidth: 0, position: 'relative', zIndex: 1 }}>
              {children}
            </main>
          </div>

          <nav className="ad-app-tabs lg:hidden flex items-stretch" aria-label="App">
            {NAV.map(({ href, icon, label, short }) => (
              <BottomNavItem key={href} href={href} icon={icon} label={short ?? label} active={isActive(pathname, href)} />
            ))}
            <BottomNavItem href={ALL_PRODUCTS} icon={Boxes} label="Tools" active={false} />
          </nav>
        </>
      )}
    </div>
    </div>
  )
}

const isActive = (pathname: string, href: string) => pathname === href || (href !== '/dashboard' && pathname.startsWith(href))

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
  return (
    <Link href={href} className="ad-app-link" aria-current={active ? 'page' : undefined}>
      <Icon strokeWidth={active ? 2.2 : 1.8} />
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
      <i><Icon size={20} strokeWidth={active ? 2.2 : 1.8} /></i>
      <span>{label}</span>
    </Link>
  )
}
