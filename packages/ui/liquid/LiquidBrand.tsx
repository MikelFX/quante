'use client'

// Which brand's metal and studio the page shows: AssetraDigital (magenta + lilac) or Quante (mint).
// The liquid renderers read their colours from <html> (--q-merc-*, --q-studio-*), and
// html[data-brand] switches them (liquid.css). The root layout's inline script sets it before the
// first paint (lib/lang-script.ts BRAND_SCRIPT); this keeps it right after a client navigation
// between the two.

import { useEffect, useLayoutEffect } from 'react'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function LiquidBrand({ brand }: { brand: 'ad' | 'q' }) {
  useBeforePaint(() => {
    const d = document.documentElement
    if (d.dataset.brand === brand) return
    d.dataset.brand = brand   // the renderers watch data-brand and read their colours again
  }, [brand])
  return null
}
