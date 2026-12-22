// Hand-off to the homepage lead form — from the Qgent panel (after the visitor clicked „Vyplnit
// formulář“) or from the ideas calculator („Poslat poptávku s tímto nápadem“, via 'napad'). The form may not be mounted yet (another page), so the values
// also wait in sessionStorage until <LeadForm> picks them up. Nothing is sent anywhere — the
// visitor still submits the form themselves.

export const PREFILL_EVENT = 'qgent:prefill-lead'
const KEY = 'qgent-prefill'

export interface LeadPrefill {
  jmeno: string
  kontakt: string
  potreba: string
  /** The message field (ideas calculator: the idea + the estimate). */
  zprava?: string
  /** Who filled it in; the lead is stored with this source. Default 'qgent'. */
  via?: 'qgent' | 'napad'
}

export function offerPrefill(p: LeadPrefill) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(p))
  } catch {}
  window.dispatchEvent(new CustomEvent<LeadPrefill>(PREFILL_EVENT, { detail: p }))
}

/** Reads and clears a waiting prefill. */
export function takePrefill(): LeadPrefill | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    sessionStorage.removeItem(KEY)
    const v = JSON.parse(raw) as Partial<LeadPrefill>
    return {
      jmeno: String(v.jmeno ?? ''),
      kontakt: String(v.kontakt ?? ''),
      potreba: String(v.potreba ?? ''),
      zprava: String(v.zprava ?? '').slice(0, 4000),
      via: v.via === 'napad' ? 'napad' : 'qgent',
    }
  } catch {
    return null
  }
}

export function clearPrefill() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {}
}

/**
 * A package card's button („Probrat projekt“) or a product page's „Chci podobné“ (homepage „Orientační ceny“) picks the need and a first line of the
 * message in the lead form on the same page. Only fills fields — the visitor still submits.
 */
export const PICK_NEED_EVENT = 'lead:pick-need'

export interface NeedPick {
  potreba: string
  zprava: string
  /** „Chci podobné“ on a product page: the lead is stored with source 'produkt'; a personal page
   *  /pro/<firma> or the „Nový web místo zastaralého“ card: 'pro'; the free website check: 'audit'. */
  via?: 'produkt' | 'pro' | 'audit'
}

export function pickNeed(p: NeedPick) {
  window.dispatchEvent(new CustomEvent<NeedPick>(PICK_NEED_EVENT, { detail: p }))
}
