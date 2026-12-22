'use client'

// /qgent, the check for ads in ChatGPT (CLAUDE.md §13zq). Runs next to the audit (free, no
// model): the store's catalog as OpenAI's product feed, what would get products rejected, a short
// checklist (business profile, market, HTTPS, feed, identifiers, policies, pixel, conversions, agent chats) and the
// feed itself as a CSV / JSONL download built here from the rows (lib/feeds/openai.ts).

import { useEffect, useMemo, useState } from 'react'
import { Check, Minus, X } from 'lucide-react'
import type { QuanteLang } from '@/lib/quante-lang'
import { ISSUE_LEVEL, ISSUE_TEXT, toCsv, toJsonl, type IssueCode, type OaiFeed, type ReadinessItem } from '@/lib/feeds/openai'

interface Report {
  url: string
  sellerName: string
  country: string | null
  source: 'google_feed' | 'shopify' | 'pages' | 'none'
  quanteStore: boolean
  pagesRead: number
  feed: OaiFeed
  checklist: Record<QuanteLang, ReadinessItem[]>
  score: { done: number; of: number }
}

const T = {
  cs: {
    h: 'Připraveno na reklamy v ChatGPT', free: 'Zdarma', loading: 'Čteme vaše produkty…',
    score: (d: number, o: number) => `${d} z ${o} hotovo`,
    feed: 'Seznam produktů pro OpenAI',
    source: { google_feed: 'Vzali jsme ho z vašeho feedu pro Google.', shopify: 'Vzali jsme ho z veřejného katalogu na Shopify.', pages: (n: number) => `Přečetli jsme stránky produktů, celkem ${n}.`, none: 'Žádné produkty jsme nenašli.' },
    stats: (r: number, p: number) => `Projde ${r} z ${p}`,
    more: (n: number) => ` a dalších ${n}`,
    csv: 'Stáhnout CSV', jsonl: 'Stáhnout JSONL',
    where: 'Co s ním', steps: ['Na ads.openai.com otevřete Tools a Feeds a založte feed.', 'Nahrajte CSV. Místo souboru můžete dát i jeho adresu.', 'Založte kampaň typu Product Feed a podívejte se do Upload History, jestli se všechno nahrálo.'],
    note: 'Podle pravidel OpenAI z 11. 12. 2026. Jeden řádek je jeden produkt, varianty zatím ne. Po dvou týdnech seznam vyprší, pak ho stáhněte znovu.',
    again: 'Zkusit znovu', failed: 'Kontrola se nepovedla.', how: 'Návod od OpenAI',
    status: { ok: 'Hotovo', warn: 'Doplnit', fail: 'Chybí', todo: 'Podívejte se sami', info: 'Tip' },
  },
  en: {
    h: 'Ready for ads in ChatGPT', free: 'Free', loading: 'Reading your products…',
    score: (d: number, o: number) => `${d} of ${o} done`,
    feed: 'Product list for OpenAI',
    source: { google_feed: 'We took it from your Google feed.', shopify: 'We took it from your public Shopify catalog.', pages: (n: number) => (n === 1 ? 'We read one product page.' : `We read ${n} product pages.`), none: 'We found no products.' },
    stats: (r: number, p: number) => `${r} of ${p} pass`,
    more: (n: number) => ` and ${n} more`,
    csv: 'Download CSV', jsonl: 'Download JSONL',
    where: 'What to do with it', steps: ['Open Tools and Feeds at ads.openai.com and create a feed.', 'Upload the CSV. You can also give its address instead of the file.', 'Create a Product Feed campaign and look into Upload History to see that everything went in.'],
    note: 'By OpenAI’s rules of 11 December 2026. One line is one product, variants are not in yet. The list expires after two weeks, then download it again.',
    again: 'Try again', failed: 'The check did not work.', how: 'OpenAI’s guide',
    status: { ok: 'Done', warn: 'To fix', fail: 'Missing', todo: 'Check it yourself', info: 'Tip' },
  },
} as const

/** The sticker of a check: green done, yellow to fix, peach missing; plain for what we can't see. */
const LOOK = { ok: { c: 'green', Icon: Check }, warn: { c: 'yellow', Icon: Minus }, fail: { c: 'peach', Icon: X }, todo: { c: undefined, Icon: null }, info: { c: 'blue', Icon: null } } as const

function download(name: string, body: string, type: string) {
  const blob = new Blob([body], { type })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function slug(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, '').replace(/[^a-z0-9.-]/gi, '') } catch { return 'store' }
}

// The parent remounts the panel for every run (key), so a new check starts from an empty state.
export function ChatGptAdsPanel({ url, run, locale }: { url: string; run: number; locale: QuanteLang }) {
  const t = T[locale]
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!run || !url) return
    const ctrl = new AbortController()
    fetch('/api/qgent/chatgpt-ads', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, rights: true }), signal: ctrl.signal,
    })
      .then(async (r) => {
        const d = await r.json().catch(() => null)
        if (!r.ok || !d?.feed) setError(d?.error ?? t.failed)
        else setReport(d as Report)
      })
      .catch(() => { if (!ctrl.signal.aborted) setError(t.failed) })
    return () => ctrl.abort()
  }, [url, run, retry, t.failed])

  // problems grouped by kind, errors first
  const groups = useMemo(() => {
    if (!report) return []
    const by = new Map<IssueCode, string[]>()
    for (const i of report.feed.issues) by.set(i.code, [...(by.get(i.code) ?? []), i.title])
    return [...by.entries()].sort((a, b) => (ISSUE_LEVEL[a[0]] === ISSUE_LEVEL[b[0]] ? b[1].length - a[1].length : ISSUE_LEVEL[a[0]] === 'error' ? -1 : 1))
  }, [report])

  if (!run) return null
  const loading = !report && !error
  const items = report?.checklist[locale] ?? []
  const st = report?.feed.stats

  return (
    <section className="q-card qg-oa" aria-label={t.h} data-oa-ready={report ? '' : undefined}>
      <header className="qg-oa-h">
        <h2>{t.h}</h2>
        <span className="q-tag" data-c="green">{t.free}</span>
        {report && <p>{t.score(report.score.done, report.score.of)}</p>}
      </header>

      {loading && <p className="qg-oa-wait" role="status">{t.loading}</p>}
      {error && <p className="q-note" data-c="warn">{error} <button type="button" className="qg-oa-link" onClick={() => { setError(null); setRetry((n) => n + 1) }}>{t.again}</button></p>}

      {report && st && (
        <div className="qg-oa-grid">
          <ol className="qg-oa-list">
            {items.map((i) => {
              const { c, Icon } = LOOK[i.status]
              return (
                <li key={i.id}>
                  <span className="qg-oa-ic" data-c={c} aria-hidden="true">{Icon && <Icon />}</span>
                  <div>
                    <p className="qg-oa-t">{i.title}</p>
                    <p>{i.why}{i.href && <> <a href={i.href} target="_blank" rel="noopener noreferrer">{t.how}</a></>}</p>
                  </div>
                  <span className="q-tag" data-c={c}>{t.status[i.status]}</span>
                </li>
              )
            })}
          </ol>

          <div className="qg-oa-feed">
            <h3>{t.feed}</h3>
            <p>{report.source === 'pages' ? t.source.pages(report.pagesRead) : t.source[report.source]}</p>
            <b className="qg-oa-num">{t.stats(st.rows, st.products)}</b>
            <div className="qg-oa-bar" aria-hidden="true">
              <i style={{ flexGrow: st.rows }} data-k="ok" />
              <i style={{ flexGrow: st.left }} data-k="left" />
            </div>

            {!!groups.length && (
              <ul className="qg-oa-iss">
                {groups.slice(0, 6).map(([code, names]) => (
                  <li key={code} data-lv={ISSUE_LEVEL[code]}>
                    <p><b>{names.length}×</b> {ISSUE_TEXT[code][locale]}</p>
                    <p className="qg-oa-names">{names.slice(0, 3).join(', ')}{names.length > 3 ? t.more(names.length - 3) : ''}</p>
                  </li>
                ))}
              </ul>
            )}

            <div className="qg-btns">
              <button type="button" className="q-btn" disabled={!st.rows} onClick={() => download(`openai-feed-${slug(report.url)}.csv`, toCsv(report.feed.rows), 'text/csv;charset=utf-8')}>{t.csv}</button>
              <button type="button" className="q-btn q-btn-gl" disabled={!st.rows} onClick={() => download(`openai-feed-${slug(report.url)}.jsonl`, toJsonl(report.feed.rows), 'application/x-ndjson;charset=utf-8')}>{t.jsonl}</button>
            </div>

            <details className="qg-oa-how">
              <summary>{t.where}</summary>
              <ol>{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              <p>{t.note}</p>
            </details>
          </div>
        </div>
      )}
    </section>
  )
}
