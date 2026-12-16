// „Qscan zdarma“ — the floating address field on the Quante pages (quantecode.com), in place of the
// former free-audit panel (owner 2026-12-16: „na SaaS webu by na jeho místě sedělo pole na adresu
// e-shopu, které rovnou spustí sken zdarma a pošle člověka do produktu“). The AssetraDigital website
// has no floating offer at all: only the Qgent assistant's „Zeptat se“ button floats there.
//
// Pure rules: where it shows, its copy (cs/en/de/ru), the address check and the hand-off to /qscan.
// The hand-off goes through sessionStorage, never the address bar: a link can only fill the field on
// /qscan (?url=), it can never start a scan or tick the rights box for someone.
// Component: app/(site)/_components/qscan-offer/QscanOffer.tsx. Tested in __tests__/qscan-offer.test.mjs.

import { normalizeScanUrl } from '../qscan/net.ts'

export type OfferLang = 'cs' | 'en' | 'de' | 'ru'

/** localStorage: 'closed' once the visitor closed it with × (it never comes back by itself). */
export const QSCAN_OFFER_SEEN_KEY = 'q:qscan-offer:v1'
/** sessionStorage: the visitor asked for a scan here; /qscan starts it (after sign-in if needed). */
export const QSCAN_GO_KEY = 'qscan:go:v1'
/** Set once /qscan has sent the visitor to sign in for a hand-off (only once: the back button must work). */
export const QSCAN_GO_SIGNIN_KEY = 'qscan:go:signin:v1'
/** A hand-off older than this is ignored (the visitor walked away during sign-up). */
export const QSCAN_GO_TTL_MS = 30 * 60 * 1000
/** It glides in only after the visitor has scrolled this share of a screen (the hero has its own field). */
export const QSCAN_OFFER_SCROLL = 0.75
/** …and not sooner than this after arrival. */
export const QSCAN_OFFER_DELAY_MS = 1600

/** The bar speaks the page's language (`<html lang>`, set from ?lang= / the q_lang cookie before
 *  paint, owner 2026-12-16: one address, the visitor picks cs / en / de / ru); anything else is Czech. */
export function offerLang(htmlLang: string | null | undefined): OfferLang {
  const l = (htmlLang ?? '').slice(0, 2).toLowerCase()
  return l === 'en' || l === 'de' || l === 'ru' ? l : 'cs'
}

/** The address as Qscan will read it, or null when it is not a public web address. */
export function offerUrl(input: string): string | null {
  const u = normalizeScanUrl(input)
  return u ? u.toString() : null
}

export interface QscanGo { url: string; rights: true; at: number }

export function encodeGo(url: string, now: number): string {
  return JSON.stringify({ url, rights: true, at: now } satisfies QscanGo)
}

/** A hand-off that /qscan may act on: a valid address, the rights confirmed, recent. */
export function parseGo(raw: string | null, now: number): QscanGo | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<QscanGo>
    if (!v || v.rights !== true || typeof v.at !== 'number' || typeof v.url !== 'string') return null
    if (now - v.at > QSCAN_GO_TTL_MS || v.at - now > 60_000) return null
    const url = offerUrl(v.url)
    return url ? { url, rights: true, at: v.at } : null
  } catch {
    return null
  }
}

export const OFFER_COPY = {
  cs: {
    region: 'Qscan: sken e-shopu zdarma',
    kicker: 'Qscan · zdarma',
    title: 'Jak by mohl vypadat váš e-shop?',
    lead: 'Qscan přečte produkty, fotky a texty vašeho e-shopu. Pak z nich v Quante postavíte nový obchod.',
    label: 'Adresa vašeho e-shopu',
    placeholder: 'vas-eshop.cz',
    go: 'Skenovat zdarma',
    goShort: 'Skenovat',
    rights: 'E-shop je můj, nebo smím použít jeho obsah.',
    note: 'Sken je zdarma. Nový obchod stojí až po skenu, když ho budete chtít.',
    close: 'Zavřít',
    fold: 'Skrýt',
    errUrl: 'Napište prosím adresu e-shopu, třeba vas-eshop.cz.',
    errRights: 'Potvrďte prosím, že e-shop je váš nebo smíte použít jeho obsah.',
  },
  en: {
    region: 'Qscan: free store scan',
    kicker: 'Qscan · free',
    title: 'How could your store look?',
    lead: 'Qscan reads your store’s products, photos and copy. Then you build a new store from them in Quante.',
    label: 'Your store’s address',
    placeholder: 'yourstore.com',
    go: 'Scan for free',
    goShort: 'Scan',
    rights: 'The store is mine, or I may use its content.',
    note: 'The scan is free. A new store costs only after the scan, if you want one.',
    close: 'Close',
    fold: 'Hide',
    errUrl: 'Please type your store’s address, e.g. yourstore.com.',
    errRights: 'Please confirm the store is yours or that you may use its content.',
  },
  de: {
    region: 'Qscan: kostloser Shop-Scan',
    kicker: 'Qscan · kostenlos',
    title: 'Wie könnte Ihr Shop aussehen?',
    lead: 'Qscan liest Produkte, Fotos und Texte Ihres Shops. Daraus bauen Sie in Quante einen neuen Shop.',
    label: 'Adresse Ihres Shops',
    placeholder: 'ihr-shop.de',
    go: 'Kostenlos scannen',
    goShort: 'Scannen',
    rights: 'Der Shop gehört mir, oder ich darf seine Inhalte verwenden.',
    note: 'Der Scan ist kostenlos. Ein neuer Shop kostet erst nach dem Scan, wenn Sie ihn möchten.',
    close: 'Schließen',
    fold: 'Ausblenden',
    errUrl: 'Bitte geben Sie die Adresse Ihres Shops ein, z. B. ihr-shop.de.',
    errRights: 'Bitte bestätigen Sie, dass der Shop Ihnen gehört oder Sie seine Inhalte verwenden dürfen.',
  },
  ru: {
    region: 'Qscan: бесплатное сканирование магазина',
    kicker: 'Qscan · бесплатно',
    title: 'Каким мог бы быть ваш магазин?',
    lead: 'Qscan прочитает товары, фото и тексты вашего магазина. Из них вы соберёте в Quante новый магазин.',
    label: 'Адрес вашего магазина',
    placeholder: 'vash-magazin.ru',
    go: 'Сканировать бесплатно',
    goShort: 'Сканировать',
    rights: 'Магазин мой, или я вправе использовать его содержимое.',
    note: 'Сканирование бесплатно. Новый магазин стоит денег только после сканирования, если вы его захотите.',
    close: 'Закрыть',
    fold: 'Скрыть',
    errUrl: 'Укажите, пожалуйста, адрес магазина, например vash-magazin.ru.',
    errRights: 'Подтвердите, пожалуйста, что магазин ваш или что вы вправе использовать его содержимое.',
  },
} as const
