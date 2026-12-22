// ChatGPT Ads measurement pixel (OpenAI Ads Manager, owner 2026-11-25) — the pure rules.
// Only on quantecode.com (the Quante products + app), never on assetradigital.agency, never on a
// customer's store (stores are separate deployments; the Studio's store preview runs under
// /preview here and is skipped), and only after the visitor agreed to marketing cookies.
// The loader is components/consent/MarketingConsent.tsx. Plain rules, tested in
// __tests__/marketing-pixel.test.mjs.
import { APP_HOST_PATTERN, pageLang } from './domains.ts'

/** Pixel id from ChatGPT Ads Manager → Conversions. Public by design (it is in the page source). */
export const OAI_PIXEL_ID = process.env.NEXT_PUBLIC_OAI_PIXEL_ID || '2jbZ3Jc65W5dKCPcDFZm2y'
/** Debug logging in the browser console while the owner checks events arrive in Ads Manager.
 *  On with NEXT_PUBLIC_OAI_PIXEL_DEBUG=1 (Vercel env, then Redeploy); remove it to switch off. */
export const OAI_PIXEL_DEBUG = process.env.NEXT_PUBLIC_OAI_PIXEL_DEBUG === '1'
export const OAI_PIXEL_SRC = 'https://bzrcdn.openai.com/sdk/oaiq.min.js'

/** localStorage key of the visitor's choice (per host — consent is never shared across hosts). */
export const CONSENT_KEY = 'q:consent:v1'
/** Window event that opens the consent bar again (footer link „Nastavení cookies“). */
export const CONSENT_OPEN_EVENT = 'q:consent:open'
/** Window event fired after the visitor answered the consent bar (the audit panel waits for it). */
export const CONSENT_CHANGED_EVENT = 'q:consent:changed'

export type Consent = { marketing: boolean; at: string }

const APP_HOST = new RegExp('^' + APP_HOST_PATTERN + '$', 'i')

/** Pages on the app host that must never carry the pixel: the store preview (a customer's store),
 *  the supplier's order link and invoices (tokens / third parties' data in the URL). */
const NEVER = ['/preview', '/supplier-order', '/invoice']

/** Whether this page may carry the pixel at all (consent is checked separately). */
export function pixelAllowed(hostname: string, pathname: string): boolean {
  if (!APP_HOST.test(hostname)) return false
  return !NEVER.some((p) => pathname === p || pathname.startsWith(p + '/'))
}

/** The stored choice, or null when the visitor has not decided (or the value is broken). */
export function parseConsent(raw: string | null): Consent | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw)
    if (v && typeof v.marketing === 'boolean' && typeof v.at === 'string') return { marketing: v.marketing, at: v.at }
  } catch {}
  return null
}

export function consentValue(marketing: boolean, now = new Date()): string {
  return JSON.stringify({ marketing, at: now.toISOString() })
}

/** The bootstrap that runs once the visitor agreed: OpenAI's own snippet (queue + async SDK),
 *  consent set before init (the SDK otherwise assumes consent), then init. Runs once per page load. */
export function pixelBootstrap(pixelId = OAI_PIXEL_ID, debug = OAI_PIXEL_DEBUG): string {
  return (
    '!function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments)};q.q=[];w.oaiq=q;' +
    'var j=d.createElement(s);j.async=1;j.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(j,f);}' +
    `(window,document,"script",${JSON.stringify(OAI_PIXEL_SRC)});` +
    'oaiq("consent",true);' +
    `oaiq("init",${JSON.stringify({ pixelId, debug })});`
  )
}

/** Words of the consent panel: Czech on the Quante pages, English on /en and in the app. `short`
 *  is the one-line question phones show (the full text is one tap away, on /cookies). */
/** The bar's words: the page's language, or `lang` where the page speaks the visitor's choice
 *  (the Quante tool pages, components/useToolLang.ts). */
type ConsentLang = 'cs' | 'en' | 'de' | 'ru'
export function consentCopy(pathname: string, lang?: ConsentLang | null) {
  // the bar lives on quantecode.com only (pixelAllowed), where „/“ is the Czech Quante overview
  const l = lang ?? (pathname === '/' ? 'cs' : pageLang(pathname))
  if (l === 'de') return CONSENT_DE
  if (l === 'ru') return CONSENT_RU
  return l === 'cs'
    ? {
        text: 'Nezbytné cookies potřebujeme k provozu. S vaším souhlasem použijeme i marketingové cookies (měření reklam v ChatGPT od OpenAI), abychom věděli, které reklamy fungují.',
        short: 'Cookies k měření reklam?',
        more: 'Více informací',
        accept: 'Povolit marketing',
        acceptShort: 'Povolit',
        reject: 'Jen nezbytné',
        label: 'Souhlas s cookies',
        settings: 'Nastavení cookies',
      }
    : {
        text: 'We need essential cookies to run the site. With your consent we also use marketing cookies (OpenAI’s ChatGPT ads measurement) to learn which ads work.',
        short: 'Cookies to measure ads?',
        more: 'Learn more',
        accept: 'Allow marketing',
        acceptShort: 'Allow',
        reject: 'Essential only',
        label: 'Cookie consent',
        settings: 'Cookie settings',
      }
}

const CONSENT_DE = {
  text: 'Notwendige Cookies brauchen wir für den Betrieb. Mit Ihrer Einwilligung nutzen wir auch Marketing-Cookies (Messung von Anzeigen in ChatGPT von OpenAI), um zu sehen, welche Anzeigen funktionieren.',
  short: 'Cookies zur Anzeigenmessung?',
  more: 'Mehr erfahren',
  accept: 'Marketing erlauben',
  acceptShort: 'Erlauben',
  reject: 'Nur notwendige',
  label: 'Cookie-Einwilligung',
  settings: 'Cookie-Einstellungen',
}
const CONSENT_RU = {
  text: 'Необходимые cookie нужны для работы сайта. С вашего согласия мы также используем маркетинговые cookie (измерение рекламы в ChatGPT от OpenAI), чтобы понимать, какая реклама работает.',
  short: 'Cookie для измерения рекламы?',
  more: 'Подробнее',
  accept: 'Разрешить маркетинг',
  acceptShort: 'Разрешить',
  reject: 'Только необходимые',
  label: 'Согласие на cookie',
  settings: 'Настройки cookie',
}
