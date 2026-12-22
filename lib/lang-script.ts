import { ENGLISH_SITE_PATHS, PLNOLET_PATHS, QUANTE_PATHS, SITE_PATHS, WEB_LANG_PATHS } from './domains'
import { TOOL_PATHS } from './quante-lang'
import { SITE_LANGS } from './site-lang'

// <html lang> for the shared, static root layout (app/layout.tsx), run while <head> is parsed so screen
// readers, translators and rendering crawlers see the page's real language. Pages in the visitor's
// language (lib/domains.ts followsLang: the Quante pages, quantecode.com/, the website; and the tool pages
// /start, /qads, /qscan, /qgent, lib/quante-lang.ts TOOL_PATHS) take it from `?lang=` or the
// q_lang cookie (lib/site-lang.ts chooseLang, the rule proxy.ts renders by); every other page from its
// path (pageLang). Without JS the server's lang stays; proxy.ts / next.config.ts also send
// Content-Language. The website's homepage and pricing are English for everybody (ENGLISH_SITE_PATHS);
// they are marked as picked, so a link from them opens our other domain in English (lib/lang-carry.ts).
const list = (l: readonly string[]) => JSON.stringify(l)

export const LANG_SCRIPT =
  '(function(){var p=location.pathname,d=document.documentElement,m=function(l){return l.some(function(x){' +
  "return x.slice(-7)==='/:path*'?p.indexOf(x.slice(0,-7)+'/')===0:p===x})},ok=function(v){return " +
  `${list(SITE_LANGS)}.indexOf(v)>=0};` +
  `var a=/(^|\\.)quantecode\\.com$/.test(location.hostname);if(!a&&m(${list(ENGLISH_SITE_PATHS)})){d.lang='en';d.setAttribute('data-lang-picked','');return}` +
  `if(p==='/'||m(${list(QUANTE_PATHS)})||m(${list(TOOL_PATHS.flatMap((t) => [t, `${t}/:path*`]))})||(!a&&m(${list(WEB_LANG_PATHS)}))){` +
  "var q=(/[?&]lang=([a-zA-Z]{2})(&|$)/.exec(location.search)||[])[1],c=(/(?:^|;\\s*)q_lang=([a-z]{2})(;|$)/.exec(document.cookie)||[])[1];" +
  "q=q&&q.toLowerCase();d.lang=ok(q)?q:ok(c)?c:'cs';d.setAttribute('data-lang-picked','');return}" +
  `d.lang=(p==='/'||m(${list(SITE_PATHS)})||m(${list(PLNOLET_PATHS)}))?'cs':'en'})()`

// html[data-brand] for the liquid look (packages/ui/liquid): the website's pages are AssetraDigital
// (magenta), everything else — the Quante pages, the app — is Quante (mint). quantecode.com/ is the
// Quante overview (rewritten to /quante), so the app host's root is Quante too.
export const BRAND_SCRIPT =
  '(function(){var p=location.pathname,h=location.hostname,m=function(l){return l.some(function(x){' +
  "return x.slice(-7)==='/:path*'?p.indexOf(x.slice(0,-7)+'/')===0:p===x})};" +
  `document.documentElement.dataset.brand=!/(^|\\.)quantecode\\.com$/.test(h)&&m(${list(SITE_PATHS)})?'ad':'q'})()`
