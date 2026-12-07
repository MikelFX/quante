// The languages of a code-gen store (scaffold 11, 2026-12-07, CLAUDE.md §13zh).
//
//   lib/store-i18n.ts                     the pure core: which language a page shows, the visitor's
//                                         cookie, the dictionary (exact texts + {0} patterns)
//   lib/store-i18n-client.ts              in the browser: after hydration it puts the visitor's language
//                                         over the page — text nodes, a few attributes, the title — and
//                                         keeps doing it for everything React renders later
//   components/layout/LanguageSwitcher.tsx  the switcher (the default Navbar has it; any Navbar may)
//   components/layout/StoreI18n.tsx       starts the translator; a floating switcher when no Navbar has one
//   components/layout/StoreI18nHead.tsx   rendered by ThemeStyle (every layout must render it): hides the
//                                         page until it is translated (≤ 2.5 s, also without JavaScript)
//   app/api/i18n/route.ts                 the offered languages and one language's dictionary, from the
//                                         platform (Studio → Settings → Market & language)
//
// How it works: every page is written and rendered in the store's MAIN language (config.brand.language,
// what t() in lib/i18n.ts renders). A visitor who picks another language gets a cookie (store-lang, a
// preference the visitor asked for: no consent needed) and the page is translated in the browser from
// a dictionary: the fixed words of the store from lib/i18n.ts (written by people, word for word) and the
// store's own texts — the AI-written pages, products, menus — translated once by the platform and kept
// there. Legal pages come from the platform already in the visitor's language. Nothing here names the
// platform (white-label). All LOCKED. The pure core has no imports, so __tests__/store-i18n.test.mjs
// loads it straight from this string.
//
// The sources are String.raw literals: they must not contain a backtick or a dollar-brace.

const CORE = String.raw`// The store's languages (locked, platform-managed): pure rules, no imports.

export const LANG_COOKIE = 'store-lang'
export const LANG_PARAM = 'lang'
/** Fired on window when the offered languages arrived or the language changed. */
export const LANG_EVENT = 'store:lang'
/** data-store-i18n="skip" on an element: it and everything inside stay as they are. */
export const SKIP_ATTR = 'data-store-i18n'
/** On a block the server already rendered in the visitor's language (legal pages): its value is
 *  that language, and a page whose language changes is loaded again. */
export const RELOAD_ATTR = 'data-store-i18n-reload'
/** On <html> while the page waits for its translation (set before the first paint). */
export const PENDING_ATTR = 'data-store-i18n-pending'
/** Attributes whose words people read. */
export const TEXT_ATTRS = ['alt', 'title', 'placeholder', 'aria-label']

const LANG_RE = /^[a-z]{2}$/

/** The language a page shows: ?lang= first, then the cookie — only an offered one, else the main one. */
export function pickLang(search: string, cookie: string, offered: string[], main: string): string {
  const fromUrl = langFromSearch(search)
  if (fromUrl && offered.indexOf(fromUrl) >= 0) return fromUrl
  const fromCookie = langFromCookie(cookie)
  if (fromCookie && offered.indexOf(fromCookie) >= 0) return fromCookie
  return main
}

export function langFromSearch(search: string): string | null {
  const m = /[?&]lang=([a-zA-Z]{2})(?:&|#|$)/.exec(search || '')
  return m ? m[1].toLowerCase() : null
}

export function langFromCookie(cookie: string): string | null {
  const parts = String(cookie || '').split(';')
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i].trim()
    if (p.indexOf(LANG_COOKIE + '=') === 0) {
      const v = p.slice(LANG_COOKIE.length + 1)
      return LANG_RE.test(v) ? v : null
    }
  }
  return null
}

/** The Set-Cookie value for a choice (a year), or one that deletes it (null). */
export function langCookie(lang: string | null, secure: boolean): string {
  const tail = '; Path=/; SameSite=Lax' + (secure ? '; Secure' : '')
  if (!lang || !LANG_RE.test(lang)) return LANG_COOKIE + '=; Max-Age=0' + tail
  return LANG_COOKIE + '=' + lang + '; Max-Age=31536000' + tail
}

/** The address with ?lang= set to a language (or removed), for history.replaceState. */
export function withLangParam(href: string, lang: string | null): string {
  const hashAt = href.indexOf('#')
  const hash = hashAt >= 0 ? href.slice(hashAt) : ''
  const base = hashAt >= 0 ? href.slice(0, hashAt) : href
  const qAt = base.indexOf('?')
  const path = qAt >= 0 ? base.slice(0, qAt) : base
  const params = (qAt >= 0 ? base.slice(qAt + 1) : '').split('&').filter((p) => p && p.split('=')[0] !== LANG_PARAM)
  if (lang) params.push(LANG_PARAM + '=' + lang)
  return path + (params.length ? '?' + params.join('&') : '') + hash
}

/** Whitespace-normalized text: what the dictionary is keyed by. */
export function normText(s: string): string {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
}

/** Worth looking up: has a letter, and is not an address, an e-mail, a price or a code. */
export function translatable(s: string): boolean {
  const t = normText(s)
  if (!t || t.length > 5000) return false
  if (!/\p{L}/u.test(t)) return false
  if (/^(https?:\/\/|www\.|\/)\S*$/i.test(t)) return false
  if (/^\S+@\S+\.\S+$/.test(t)) return false
  return true
}

interface Pattern { parts: string[]; target: string }
export interface Dictionary { exact: Map<string, string>; patterns: Pattern[] }

const PLACEHOLDER = /\{(\d)\}/g

/** A dictionary from [source, translation] pairs. A source with {0}, {1} … matches any text with
 *  something in their place, and the translation gets the same things in its {0}, {1} …. */
export function buildDictionary(entries: Array<[string, string]>): Dictionary {
  const exact = new Map<string, string>()
  const patterns: Pattern[] = []
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]
    if (!e || typeof e[0] !== 'string' || typeof e[1] !== 'string') continue
    const src = normText(e[0])
    const dst = normText(e[1])
    if (!src || !dst) continue
    if (/\{\d\}/.test(src)) {
      const parts = src.split(PLACEHOLDER)
      patterns.push({ parts, target: dst })
    } else if (!exact.has(src)) exact.set(src, dst)
  }
  return { exact, patterns }
}

function matchPattern(p: Pattern, text: string): Record<string, string> | null {
  // parts = [literal, index, literal, index, …, literal]
  const first = p.parts[0]
  const last = p.parts[p.parts.length - 1]
  if (text.indexOf(first) !== 0) return null
  if (text.length < first.length + last.length) return null
  if (last && text.slice(text.length - last.length) !== last) return null
  const values: Record<string, string> = {}
  let at = first.length
  for (let i = 1; i < p.parts.length - 1; i += 2) {
    const index = p.parts[i]
    const next = p.parts[i + 1]
    const isLast = i + 2 >= p.parts.length
    let end: number
    if (isLast) end = text.length - next.length
    else {
      if (!next) return null
      end = text.indexOf(next, at + 1)
    }
    if (end <= at) return null
    values[index] = text.slice(at, end)
    at = end + next.length
  }
  return at === text.length ? values : null
}

/** The translation of one text (its own leading and trailing spaces kept), or null. */
export function lookup(d: Dictionary, text: string): string | null {
  if (!translatable(text)) return null
  const core = normText(text)
  const lead = /^\s*/.exec(text)![0] ? ' ' : ''
  const trail = /\s*$/.exec(text)![0] ? ' ' : ''
  let out = d.exact.get(core)
  if (out === undefined) {
    for (let i = 0; i < d.patterns.length && out === undefined; i++) {
      const values = matchPattern(d.patterns[i], core)
      if (values) out = d.patterns[i].target.replace(PLACEHOLDER, (_m, n: string) => (values[n] !== undefined ? values[n] : ''))
    }
  }
  if (out === undefined || out === core) return null
  return lead + out + trail
}

/** The store's fixed words in its main language → the same words in another one. A string with
 *  {markers} also maps the pieces between them (the page renders links in their place). */
export function fixedEntries(main: Record<string, string>, other: Record<string, string>): Array<[string, string]> {
  const out: Array<[string, string]> = []
  for (const key in main) {
    const a = main[key]
    const b = other[key]
    if (typeof a !== 'string' || typeof b !== 'string') continue
    if (/\{[a-z]+\}/.test(a)) {
      const pa = a.split(/\{[a-z]+\}/)
      const pb = b.split(/\{[a-z]+\}/)
      if (pa.length === pb.length) for (let i = 0; i < pa.length; i++) out.push([pa[i], pb[i]])
    } else out.push([a, b])
  }
  return out
}

/** A string with {markers} as pieces: text, or the name of the marker. */
export function templateParts(s: string): Array<{ text: string } | { marker: string }> {
  const out: Array<{ text: string } | { marker: string }> = []
  const re = /\{([a-z]+)\}/g
  let at = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    if (m.index > at) out.push({ text: s.slice(at, m.index) })
    out.push({ marker: m[1] })
    at = m.index + m[0].length
  }
  if (at < s.length) out.push({ text: s.slice(at) })
  return out
}

/** What /api/i18n answers, read strictly. */
export function cleanLanguages(raw: unknown, known: string[], main: string): string[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { languages?: unknown }).languages)
    ? (raw as { languages: unknown[] }).languages : []
  const out: string[] = [main]
  for (let i = 0; i < list.length; i++) {
    const l = list[i]
    if (typeof l === 'string' && known.indexOf(l) >= 0 && out.indexOf(l) < 0) out.push(l)
  }
  return out
}

export function cleanEntries(raw: unknown, max: number): Array<[string, string]> {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { entries?: unknown }).entries)
    ? (raw as { entries: unknown[] }).entries : []
  const out: Array<[string, string]> = []
  for (let i = 0; i < list.length && out.length < max; i++) {
    const e = list[i]
    if (Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string' && e[0].length <= 5000 && e[1].length <= 6000) out.push([e[0], e[1]])
  }
  return out
}
`

const CLIENT = String.raw`// The store's languages in the browser (locked, platform-managed). Started by StoreI18n after the
// page has hydrated: it puts the visitor's language over the page and keeps doing it for everything
// rendered later. The page itself is always rendered in the store's main language; nothing here
// changes what the store sends or stores, only what the visitor reads.
import { MAIN_LANG, STORE_LANGS, STORE_LANG_NAMES, stringsFor, type StoreLang } from '@/lib/i18n'
import {
  LANG_EVENT, PENDING_ATTR, RELOAD_ATTR, SKIP_ATTR, TEXT_ATTRS,
  buildDictionary, cleanEntries, cleanLanguages, fixedEntries, langCookie, langFromCookie, langFromSearch,
  lookup, pickLang, withLangParam, type Dictionary,
} from '@/lib/store-i18n'

export interface I18nState {
  /** The languages the switcher offers (main first); one = nothing to switch. */
  offered: Array<{ code: string; name: string }>
  lang: string
  /** Mounted switchers in the page's own header: when none, StoreI18n shows a floating one. */
  inline: number
}

const SKIP_TAGS: Record<string, true> = { SCRIPT: true, STYLE: true, NOSCRIPT: true, TEXTAREA: true, CODE: true, PRE: true, SVG: true, TEMPLATE: true, IFRAME: true }
const CACHE_PREFIX = 'store-i18n:'
const MAX_ENTRIES = 20000

let state: I18nState = { offered: [], lang: MAIN_LANG, inline: 0 }
const listeners = new Set<() => void>()
let started = false
let dict: Dictionary | null = null
let observer: MutationObserver | null = null
const texts = new WeakMap<Node, { orig: string; out: string }>()
const attrs = new WeakMap<Element, Record<string, { orig: string; out: string }>>()
let titleRec: { orig: string; out: string } | null = null

function emit(next: Partial<I18nState>): void {
  state = { ...state, ...next }
  for (const l of listeners) l()
  try {
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: { lang: state.lang } }))
  } catch {
    // old browsers
  }
}

export function subscribeI18n(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function i18nSnapshot(): I18nState {
  return state
}

const SERVER_STATE: I18nState = { offered: [], lang: MAIN_LANG, inline: 0 }
export function i18nServerSnapshot(): I18nState {
  return SERVER_STATE
}

/** A switcher in the page's own header is mounted (+1) or gone (-1). */
export function inlineSwitcher(delta: number): void {
  emit({ inline: Math.max(0, state.inline + delta) })
}

function revealPage(): void {
  document.documentElement.removeAttribute(PENDING_ATTR)
}

function skipped(el: Element | null): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    if (SKIP_TAGS[e.tagName] || SKIP_TAGS[e.tagName.toUpperCase()]) return true
    if (e.getAttribute(SKIP_ATTR) === 'skip' || e.hasAttribute(RELOAD_ATTR)) return true
    if (e.getAttribute('translate') === 'no' || e.classList.contains('notranslate')) return true
    if ((e as HTMLElement).isContentEditable) return true
  }
  return false
}

function translateText(node: Node): void {
  if (!dict) return
  const now = node.nodeValue || ''
  const rec = texts.get(node)
  if (rec && now === rec.out) return
  const out = lookup(dict, now)
  if (out === null) {
    if (rec) texts.delete(node)
    return
  }
  texts.set(node, { orig: now, out })
  node.nodeValue = out
}

function translateAttr(el: Element, name: string): void {
  if (!dict) return
  const now = el.getAttribute(name)
  if (now === null) return
  const recs = attrs.get(el) || {}
  const rec = recs[name]
  if (rec && now === rec.out) return
  const out = lookup(dict, now)
  if (out === null) {
    if (rec) delete recs[name]
    return
  }
  recs[name] = { orig: now, out }
  attrs.set(el, recs)
  el.setAttribute(name, out.trim())
}

function translateTree(root: Node): void {
  if (!dict) return
  if (root.nodeType === 3) {
    if (!skipped(root.parentElement)) translateText(root)
    return
  }
  if (root.nodeType !== 1) return
  const start = root as Element
  if (skipped(start)) return
  const walker = document.createTreeWalker(start, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (n.nodeType === 3) return NodeFilter.FILTER_ACCEPT
      const el = n as Element
      if (SKIP_TAGS[el.tagName.toUpperCase()] || el.getAttribute(SKIP_ATTR) === 'skip' || el.hasAttribute(RELOAD_ATTR) ||
          el.getAttribute('translate') === 'no' || el.classList.contains('notranslate') || (el as HTMLElement).isContentEditable) {
        return NodeFilter.FILTER_REJECT
      }
      for (const a of TEXT_ATTRS) if (el.hasAttribute(a)) translateAttr(el, a)
      if (el.tagName === 'INPUT') {
        const type = (el.getAttribute('type') || '').toLowerCase()
        if (type === 'submit' || type === 'button') translateAttr(el, 'value')
      }
      return NodeFilter.FILTER_SKIP
    },
  })
  for (const a of TEXT_ATTRS) if (start.hasAttribute(a)) translateAttr(start, a)
  const nodes: Node[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n)
  for (const n of nodes) translateText(n)
}

function translateTitle(): void {
  if (!dict) return
  const now = document.title
  if (titleRec && now === titleRec.out) return
  const out = lookup(dict, now)
  if (out === null) {
    titleRec = null
    return
  }
  titleRec = { orig: now, out: out.trim() }
  document.title = titleRec.out
}

function restoreAll(): void {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const rec = texts.get(n)
    if (rec && n.nodeValue === rec.out) n.nodeValue = rec.orig
    if (n.nodeType === 1) {
      const recs = attrs.get(n as Element)
      if (recs) {
        for (const name in recs) if ((n as Element).getAttribute(name) === recs[name].out) (n as Element).setAttribute(name, recs[name].orig)
        attrs.delete(n as Element)
      }
    }
  }
  if (titleRec && document.title === titleRec.out) document.title = titleRec.orig
  titleRec = null
}

function observe(): void {
  if (observer) return
  observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') {
        if (m.target.nodeName === 'TITLE') {
          translateTitle()
          continue
        }
        m.addedNodes.forEach((n) => translateTree(n))
      } else if (m.type === 'characterData') {
        if (m.target.parentElement && m.target.parentElement.nodeName === 'TITLE') translateTitle()
        else if (!skipped(m.target.parentElement)) translateText(m.target)
      } else if (m.type === 'attributes' && m.attributeName) {
        const el = m.target as Element
        if (!skipped(el)) translateAttr(el, m.attributeName)
      }
    }
  })
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TEXT_ATTRS })
  observer.observe(document.head, { childList: true, subtree: true, characterData: true })
}

function stopObserving(): void {
  if (observer) observer.disconnect()
  observer = null
}

function readCache(lang: string): { v: string; entries: Array<[string, string]> } | null {
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + lang)
    if (!raw) return null
    const d = JSON.parse(raw) as { v?: unknown; entries?: unknown }
    return typeof d.v === 'string' ? { v: d.v, entries: cleanEntries(d, MAX_ENTRIES) } : null
  } catch {
    return null
  }
}

function writeCache(lang: string, v: string, entries: Array<[string, string]>): void {
  try {
    window.localStorage.setItem(CACHE_PREFIX + lang, JSON.stringify({ v, entries }))
  } catch {
    // storage full or blocked: the next page asks again
  }
}

function makeDictionary(lang: string, entries: Array<[string, string]>): Dictionary {
  // The store's own texts first, then its fixed words (which always win for the same text).
  const fixed = fixedEntries(stringsFor(MAIN_LANG as StoreLang), stringsFor(lang as StoreLang))
  const d = buildDictionary(entries)
  const f = buildDictionary(fixed)
  f.exact.forEach((v, k) => d.exact.set(k, v))
  return d
}

async function fetchEntries(lang: string, timeoutMs: number): Promise<{ v: string; entries: Array<[string, string]> } | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch('/api/i18n?lang=' + encodeURIComponent(lang), { signal: ctrl.signal })
    if (!res.ok) return null
    const d = (await res.json()) as { version?: unknown }
    return { v: typeof d.version === 'string' ? d.version : '', entries: cleanEntries(d, MAX_ENTRIES) }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function applyAll(): void {
  translateTree(document.body)
  translateTitle()
  observe()
}

async function showLanguage(lang: string): Promise<void> {
  const cached = readCache(lang)
  if (cached) {
    dict = makeDictionary(lang, cached.entries)
    applyAll()
    revealPage()
  }
  const fresh = await fetchEntries(lang, cached ? 15000 : 4000)
  if (state.lang !== lang) return
  if (fresh && (!cached || fresh.v !== cached.v || fresh.entries.length !== cached.entries.length)) {
    writeCache(lang, fresh.v, fresh.entries)
    dict = makeDictionary(lang, fresh.entries)
    applyAll()
  } else if (!cached) {
    // No answer: the fixed words at least.
    dict = makeDictionary(lang, [])
    applyAll()
  }
  revealPage()
}

function rememberChoice(lang: string): void {
  try {
    document.cookie = langCookie(lang === MAIN_LANG ? null : lang, window.location.protocol === 'https:')
  } catch {
    // cookies blocked: the choice lasts for this page
  }
}

function reloadNeeded(lang: string): boolean {
  const block = document.querySelector('[' + RELOAD_ATTR + ']')
  return !!block && block.getAttribute(RELOAD_ATTR) !== lang
}

async function fetchLanguages(): Promise<string[]> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 4000)
  try {
    const res = await fetch('/api/i18n', { signal: ctrl.signal })
    if (!res.ok) return [MAIN_LANG]
    return cleanLanguages(await res.json(), STORE_LANGS as unknown as string[], MAIN_LANG)
  } catch {
    return [MAIN_LANG]
  } finally {
    clearTimeout(timer)
  }
}

/** Starts the translator once per page load (StoreI18n calls it after hydration). */
export function startStoreI18n(): void {
  if (started || typeof window === 'undefined') return
  started = true
  const pending = document.documentElement.hasAttribute(PENDING_ATTR)
  // Never wait forever, whatever happens below.
  const failsafe = window.setTimeout(revealPage, pending ? 2500 : 0)
  fetchLanguages().then((codes) => {
    const offered = codes.map((code) => ({ code, name: (STORE_LANG_NAMES as Record<string, string>)[code] || code }))
    const lang = pickLang(window.location.search, document.cookie, codes, MAIN_LANG)
    const asked = langFromSearch(window.location.search)
    const remembered = langFromCookie(document.cookie)
    if ((asked && asked === lang) || (remembered && remembered !== lang)) rememberChoice(lang)
    emit({ offered, lang })
    if (lang !== MAIN_LANG) document.documentElement.lang = lang
    if (reloadNeeded(lang) && window.sessionStorage.getItem('store-i18n-reloaded') !== lang) {
      window.sessionStorage.setItem('store-i18n-reloaded', lang)
      window.location.reload()
      return
    }
    if (lang === MAIN_LANG) {
      window.clearTimeout(failsafe)
      revealPage()
      return
    }
    showLanguage(lang).finally(() => window.clearTimeout(failsafe))
  })
}

/** The visitor picked a language in the switcher. */
export function setStoreLanguage(lang: string): void {
  if (lang === state.lang || !state.offered.some((o) => o.code === lang)) return
  rememberChoice(lang)
  try {
    if (/[?&]lang=/.test(window.location.search)) window.history.replaceState(window.history.state, '', withLangParam(window.location.href, lang === MAIN_LANG ? null : lang))
  } catch {
    // keep the address as it is
  }
  emit({ lang })
  document.documentElement.lang = lang
  if (reloadNeeded(lang)) {
    window.location.reload()
    return
  }
  if (lang === MAIN_LANG) {
    stopObserving()
    restoreAll()
    dict = null
    return
  }
  stopObserving()
  restoreAll()
  void showLanguage(lang)
}
`

const SWITCHER = String.raw`'use client'
// The language switcher (locked). The default Navbar renders it next to the cart; any Navbar may:
//   import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
// It shows nothing until the store offers a second language. Its own words are never translated.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { t } from '@/lib/i18n'
import { i18nServerSnapshot, i18nSnapshot, inlineSwitcher, setStoreLanguage, subscribeI18n } from '@/lib/store-i18n-client'

export function LanguageSwitcher({ floating = false }: { floating?: boolean }) {
  const s = useSyncExternalStore(subscribeI18n, i18nSnapshot, i18nServerSnapshot)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (floating) return
    inlineSwitcher(1)
    return () => inlineSwitcher(-1)
  }, [floating])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (s.offered.length < 2) return null
  const current = s.offered.find((o) => o.code === s.lang) || s.offered[0]

  return (
    <div
      ref={root}
      data-store-i18n="skip"
      data-store-lang-switcher={floating ? 'floating' : 'inline'}
      style={floating
        ? { position: 'fixed', left: 16, bottom: 16, zIndex: 35 }
        : { position: 'relative', display: 'inline-flex' }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('language') + ': ' + current.name}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer',
          minHeight: 36, padding: floating ? '0 12px' : '0 8px', borderRadius: floating ? 999 : 'var(--radius)',
          border: floating ? '1px solid var(--color-border)' : '1px solid transparent',
          background: floating ? 'var(--color-surface)' : 'transparent', color: 'var(--color-text)',
          boxShadow: floating ? '0 4px 18px rgba(0,0,0,.12)' : 'none',
          fontSize: 13, fontWeight: 600, letterSpacing: '.02em', fontFamily: 'inherit',
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M2.5 12h19M12 2.5c2.6 2.6 3.9 5.8 3.9 9.5s-1.3 6.9-3.9 9.5c-2.6-2.6-3.9-5.8-3.9-9.5s1.3-6.9 3.9-9.5z" />
        </svg>
        <span>{current.code.toUpperCase()}</span>
        <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true" style={{ opacity: 0.6, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('language')}
          style={{
            position: 'absolute', zIndex: 60, margin: 0, padding: 6, listStyle: 'none', minWidth: 172,
            ...(floating ? { left: 0, bottom: 'calc(100% + 8px)' } : { right: 0, top: 'calc(100% + 6px)' }),
            background: 'var(--color-surface)', color: 'var(--color-text)', border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius)', boxShadow: '0 12px 32px rgba(0,0,0,.16)',
          }}
        >
          {s.offered.map((o) => {
            const active = o.code === s.lang
            return (
              <li key={o.code} role="option" aria-selected={active}>
                <button
                  type="button"
                  lang={o.code}
                  onClick={() => {
                    setOpen(false)
                    setStoreLanguage(o.code)
                  }}
                  style={{
                    display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                    minHeight: 40, padding: '0 10px', border: 'none', borderRadius: 'calc(var(--radius) * .6)', cursor: 'pointer',
                    background: active ? 'var(--color-bg)' : 'transparent', color: 'var(--color-text)',
                    fontSize: 14, fontWeight: active ? 700 : 500, fontFamily: 'inherit', textAlign: 'left',
                  }}
                >
                  <span>{o.name}</span>
                  <span style={{ fontSize: 11, opacity: 0.55, letterSpacing: '.06em' }}>{active ? '✓' : o.code.toUpperCase()}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
`

const STARTER = String.raw`'use client'
// Starts the store's languages after hydration (locked; rendered by StoreI18nHead inside ThemeStyle,
// which every layout renders). When no header renders a LanguageSwitcher, a floating one shows —
// put straight into <body>, wherever the layout placed ThemeStyle.
import { useEffect, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { i18nServerSnapshot, i18nSnapshot, startStoreI18n, subscribeI18n } from '@/lib/store-i18n-client'
import { LanguageSwitcher } from './LanguageSwitcher'

export function StoreI18n() {
  const s = useSyncExternalStore(subscribeI18n, i18nSnapshot, i18nServerSnapshot)
  useEffect(() => {
    startStoreI18n()
  }, [])
  // The offered languages arrive only in the browser, after hydration: the server renders nothing here.
  if (s.inline > 0 || s.offered.length < 2 || typeof document === 'undefined') return null
  return createPortal(<LanguageSwitcher floating />, document.body)
}
`

const HEAD = String.raw`// Before the first paint (locked; rendered by ThemeStyle): a visitor who picked another language than
// the store's main one does not see the page in the wrong language first — it stays hidden until the
// translator has put the right words in, at most 2.5 seconds (also when JavaScript never runs).
import { MAIN_LANG, STORE_LANGS } from '@/lib/i18n'
import { StoreI18n } from './StoreI18n'

const CSS = 'html[data-store-i18n-pending] body>*{visibility:hidden;animation:store-i18n-reveal 0s linear 2.5s forwards}@keyframes store-i18n-reveal{to{visibility:visible}}'

function bootScript(): string {
  return '(function(){try{var m=' + JSON.stringify(MAIN_LANG) + ',L=' + JSON.stringify(STORE_LANGS) +
    ';var q=(/[?&]lang=([a-zA-Z]{2})(?:&|#|$)/.exec(location.search)||[])[1];q=q&&q.toLowerCase()' +
    ';var c=(/(?:^|;[ ]*)store-lang=([a-z]{2})(?:;|$)/.exec(document.cookie)||[])[1]' +
    ';var l=q&&L.indexOf(q)>=0?q:c;if(l&&l!==m&&L.indexOf(l)>=0)document.documentElement.setAttribute("data-store-i18n-pending","")' +
    '}catch(e){}})()'
}

export function StoreI18nHead() {
  return (
    <>
      <style>{CSS}</style>
      <script dangerouslySetInnerHTML={{ __html: bootScript() }} />
      <StoreI18n />
    </>
  )
}
`

const ROUTE = String.raw`// GET /api/i18n — the languages this store offers; GET /api/i18n?lang=de — the store's own texts in
// that language, as [text, translation] pairs. Locked file. Hosted stores read both from the
// platform (Studio → Settings → Market & language); a store running on its own offers its main
// language only. The fixed words of the store (lib/i18n.ts) are not here: the browser has them.
import { NextResponse } from 'next/server'
import { MAIN_LANG, STORE_LANGS } from '@/lib/i18n'
import { cleanEntries, cleanLanguages } from '@/lib/store-i18n'
import { platformUrl } from '@/lib/platform'

export const dynamic = 'force-dynamic'

const HEADERS = { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400' }
const KNOWN = STORE_LANGS as unknown as string[]

export async function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get('lang')
  if (lang !== null && KNOWN.indexOf(lang) < 0) return NextResponse.json({ error: 'Unknown language' }, { status: 400 })
  const projectId = process.env.QUANTE_PROJECT_ID
  const base = platformUrl()
  let raw: unknown = null
  if (projectId && base) {
    try {
      const url = base + '/api/store/i18n?projectId=' + encodeURIComponent(projectId) + '&main=' + MAIN_LANG + (lang ? '&lang=' + lang : '')
      const res = await fetch(url, { cache: 'no-store' })
      if (res.ok) raw = await res.json()
    } catch {
      raw = null
    }
  }
  const version = raw && typeof raw === 'object' && typeof (raw as { version?: unknown }).version === 'string' ? (raw as { version: string }).version : ''
  if (lang) return NextResponse.json({ lang, version, entries: cleanEntries(raw, 20000) }, { headers: HEADERS })
  return NextResponse.json({ main: MAIN_LANG, languages: cleanLanguages(raw, KNOWN, MAIN_LANG), version }, { headers: HEADERS })
}
`

/** The language files of every code-gen store, by path (all locked). */
export const I18N_FILES: Readonly<Record<string, string>> = {
  'lib/store-i18n.ts': CORE,
  'lib/store-i18n-client.ts': CLIENT,
  'components/layout/LanguageSwitcher.tsx': SWITCHER,
  'components/layout/StoreI18n.tsx': STARTER,
  'components/layout/StoreI18nHead.tsx': HEAD,
  'app/api/i18n/route.ts': ROUTE,
}
