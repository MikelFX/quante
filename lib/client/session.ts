// Requests to our own API that outlive the session token. The token in the cookie lives about a minute;
// Clerk's script on the page keeps renewing it, but not while a phone has the tab asleep, and the server
// can renew it only when a page is opened (a data request gets 401). So a 401 asks Clerk for a fresh
// token and the request goes once more. That is safe for every method: our routes check the account
// before they do anything.
import { appHref } from '@/lib/domains'

interface ClerkInPage {
  loaded?: boolean
  session?: { getToken(o?: { skipCache?: boolean }): Promise<string | null> } | null
  signOut(o?: { redirectUrl?: string }): Promise<void>
}

/** Clerk's script once it is ready; null when this page has none or it does not come in time. */
export async function clerkReady(ms = 5000): Promise<ClerkInPage | null> {
  for (const end = Date.now() + ms; ; await new Promise((r) => setTimeout(r, 120))) {
    const c = (window as unknown as { Clerk?: ClerkInPage }).Clerk
    if (c?.loaded) return c
    if (Date.now() > end) return null
  }
}

let asking: Promise<boolean> | null = null
/** A new session token in the cookie. false = really signed out (or Clerk cannot be reached). */
export function freshSession(): Promise<boolean> {
  asking ??= clerkReady()
    .then((c) => c?.session?.getToken({ skipCache: true }))
    .then((token) => !!token, () => false)
    .finally(() => { asking = null })
  return asking
}

export async function signedFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init)
  return res.status === 401 && (await freshSession()) ? fetch(url, init) : res
}

/** Signing in and coming back to this very page. Only in the browser. */
export const loginHere = () => appHref(`/login?redirect_url=${encodeURIComponent(location.pathname + location.search)}`)

/** Sent to the window when credits were charged or returned: the bar reads the balance again. */
export const CREDITS_CHANGED = 'credits:changed'
export const creditsChanged = () => { window.dispatchEvent(new Event(CREDITS_CHANGED)) }
