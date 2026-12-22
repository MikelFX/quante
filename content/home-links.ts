// Client-safe: the few addresses client components need, without the price modules.
export const LINKS = {
  /** Where „Talk to us“ leads without JavaScript; with it the form opens on the spot (Talk.tsx). */
  contact: '/custom?lang=en#kontakt',
} as const
