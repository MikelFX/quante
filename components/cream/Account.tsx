'use client'

// The account in the bar of every public page: a face and the balance, and under them who it is,
// buying credits, the dashboard, settings and signing out. It is always in the HTML and shown only on
// <html data-account> (lib/account-hint.ts), where it takes the place of „Log in“ and „Start for free“.
import { useEffect, useRef } from 'react'
import { forgetPiece } from '@/lib/client/piece-draft'
import { clerkReady } from '@/lib/client/session'
import { appHref } from '@/lib/domains'
import { NUMBER_LOCALE, type SiteLang } from '@/lib/site-lang'
import { forgetAccount, useAccount } from './account-store'
import { ACCOUNT } from './account-words'
import './account.css'

async function signOut() {
  const clerk = await clerkReady()
  if (!clerk) { window.location.assign(appHref('/dashboard')); return }
  forgetAccount()
  // The next person at this computer finds neither a half-written brief with its photos nor what was
  // open: they come to the same page as a visitor.
  forgetPiece()
  await clerk.signOut({ redirectUrl: window.location.pathname })
}

/** `credits`: the tool is paid in credits on every plan, so Agency sees its number here, too. */
export function Account({ lang, credits }: { lang: SiteLang; credits?: boolean }) {
  const w = ACCOUNT[lang]
  const me = useAccount()
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const shut = (e: Event) => {
      const b = box.current
      if (!b?.open) return
      if (!(e instanceof KeyboardEvent)) { if (!b.contains(e.target as Node)) b.open = false; return }
      if (e.key === 'Escape') { b.open = false; b.querySelector('summary')?.focus() }
    }
    document.addEventListener('pointerdown', shut)
    document.addEventListener('keydown', shut)
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut) }
  }, [])
  const plan = !!me?.agency && !credits
  const number = me?.balance.toLocaleString(NUMBER_LOCALE[lang]) ?? ''
  const balance = me ? w.credits(me.balance).replace(String(me.balance), number) : ''
  return (
    <details className="cm-acct" ref={box}>
      <summary aria-label={me ? `${w.account}: ${me.name || me.email}, ${plan ? 'Agency' : balance}` : w.account}>
        <span className="cm-face" aria-hidden="true">{me?.image ? <img src={me.image} alt="" referrerPolicy="no-referrer" /> : [...(me?.name || me?.email || '')][0]?.toUpperCase()}</span>
        <span className="cm-coins" data-low={me && !plan && me.balance <= 0 ? '' : undefined} aria-hidden="true">{plan ? 'Agency' : <><i />{number}</>}</span>
      </summary>
      <div>
        <p className="cm-who"><b>{me?.name || w.account}</b>{me?.email && <small title={me.email}>{me.email}</small>}</p>
        {me && <p className="cm-have"><b>{balance}</b>{me.verify && <small>{w.verify}</small>}{me.agency && <small>{w.agency}</small>}</p>}
        <a className="buy" href={appHref('/billing')}>{w.buy}</a>
        <a href={appHref('/dashboard')}>{w.dashboard}</a>
        <a href={appHref('/settings')}>{w.settings}</a>
        <button type="button" onClick={signOut}>{w.out}</button>
      </div>
    </details>
  )
}
