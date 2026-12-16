'use client'
import { usePathname } from 'next/navigation'
import { fromVariantPath } from '@/lib/site-lang'

/** usePathname() as the visitor sees it. The Quante pages are pre-rendered once per language under
 *  /l/<lang>/… and served at their public address by proxy.ts (lib/site-lang.ts): while that page is
 *  pre-rendered usePathname() is the internal /l/<lang>/… path, in the browser the public one — read
 *  both as the public path, or hydration fails. */
export function usePublicPathname(): string | null {
  const p = usePathname()
  return p ? fromVariantPath(p)?.path ?? p : p
}
