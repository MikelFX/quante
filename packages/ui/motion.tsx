'use client'

import { useSyncExternalStore } from 'react'

// The visitor's animation switch lives on <html> (data-motion="on|off"), set before the first paint
// by <MotionScript> in the root layout and persisted in localStorage. There is one theme (cream).

export const MOTION_KEY = 'ad-motion'

const html = () => document.documentElement

function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb)
  mo.observe(html(), { attributes: true, attributeFilter: ['data-motion'] })
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  mq.addEventListener('change', cb)
  return () => {
    mo.disconnect()
    mq.removeEventListener('change', cb)
  }
}

const readMotion = () => html().getAttribute('data-motion') !== 'off'
const readReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The user's animation switch (independent of prefers-reduced-motion). */
export function useMotionSetting(): boolean {
  return useSyncExternalStore(subscribe, readMotion, () => true)
}

/** True when animations may run: switch on and no reduced-motion preference. */
export function useMotionAllowed(): boolean {
  const on = useMotionSetting()
  const reduced = useSyncExternalStore(subscribe, readReduced, () => false)
  return on && !reduced
}

export function setMotion(on: boolean) {
  html().setAttribute('data-motion', on ? 'on' : 'off')
  try {
    localStorage.setItem(MOTION_KEY, on ? 'on' : 'off')
  } catch {
    // private mode / blocked storage: the choice still applies for this page view
  }
}
