'use client'

// Who is signed in, for the bar and for anything on the page that needs the balance. One copy for the
// page, read from /api/account when something first shows it, again after credits were charged or
// returned (creditsChanged) and when the visitor comes back to the tab. Kept for the tab, so the next
// page has the name and the number at once.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { signedInAt } from '@/lib/account-hint'
import { CREDITS_CHANGED, creditsChanged, signedFetch } from '@/lib/client/session'

export interface Account { name: string; email: string; image: string | null; agency: boolean; balance: number; verify: boolean }
const KEEP = 'account:v1'
const REST_MS = 30_000

let who: Account | null = null
/** The sign-in `who` belongs to: another account in the same tab never shows the one before. */
let of: string | null = null
let asked = 0
let timer: ReturnType<typeof setTimeout> | undefined
const readers = new Set<() => void>()

function set(next: Account | null, at: string | null) {
  who = next; of = at
  if (at) document.documentElement.setAttribute('data-account', 'in')
  else document.documentElement.removeAttribute('data-account')
  try { if (next) sessionStorage.setItem(KEEP, JSON.stringify({ at, who: next })); else sessionStorage.removeItem(KEEP) } catch {}
  readers.forEach((f) => f())
}

export const forgetAccount = () => set(null, null)

async function load() {
  const at = signedInAt(document.cookie)
  if (!at) { if (who || of || document.documentElement.hasAttribute('data-account')) forgetAccount(); return }
  if (at !== of) set(null, at)
  asked = Date.now()
  const res = await signedFetch(`/api/account${who ? '?credits=1' : ''}`, { cache: 'no-store' }).catch(() => null)
  if (at !== of) return
  if (res?.status === 401) { forgetAccount(); return }
  const more = res?.ok ? ((await res.json().catch(() => null)) as Partial<Account> | null) : null
  if (more && at === of) set({ name: '', email: '', image: null, agency: false, balance: 0, verify: false, ...who, ...more }, at)
}

function start() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null') as { at: string; who: Account } | null
    if (kept && kept.at === signedInAt(document.cookie)) set(kept.who, kept.at)
  } catch {}
  void load()
  // Several charges in a row are one question.
  window.addEventListener(CREDITS_CHANGED, () => { clearTimeout(timer); timer = setTimeout(load, 400) })
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - asked > REST_MS) void load() })
}

let started = false
function subscribe(f: () => void) {
  readers.add(f)
  if (!started) { started = true; start() }
  return () => { readers.delete(f) }
}

/** The signed-in account; null while it is being read and for a signed-out visitor. */
export const useAccount = (): Account | null => useSyncExternalStore(subscribe, () => who, () => null)

/** A tool went a step on (or back): it may have charged credits or returned them. */
export function useCreditsStep(step: unknown) {
  const was = useRef(step)
  useEffect(() => { if (was.current !== step) { was.current = step; creditsChanged() } }, [step])
}
