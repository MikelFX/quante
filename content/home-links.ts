// Client-safe: the few addresses client components need, without the price modules.
export const LINKS = {
  /** Where „Talk to us“ leads without JavaScript; with it the form opens on the spot (Talk.tsx). */
  contact: '/custom?lang=en#kontakt',
  /** The offer „a new website instead of an outdated one“ with its before/after slider (§13zy). */
  renewal: '/custom?lang=en#novy-web',
} as const
