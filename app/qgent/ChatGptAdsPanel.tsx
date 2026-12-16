'use client'

// /qgent → „ChatGPT Ads readiness“ (CLAUDE.md §13zq). Runs next to the agents' review (free, no
// model): the store's catalog as OpenAI's product feed, what would get products rejected, a short
// checklist (business profile, market, HTTPS, feed, identifiers, policies, pixel, conversions, agent chats) and the
// feed itself as a CSV / JSONL download built here from the rows (lib/feeds/openai.ts).

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, CircleDashed, Download, Info, Loader2, X } from 'lucide-react'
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
    k: 'ChatGPT Ads', h: 'Připravenost na reklamy v ChatGPT', loading: 'Čteme katalog obchodu a skládáme feed pro OpenAI…',
    score: (d: number, o: number) => `${d} z ${o} hotovo`, free: 'zdarma',
    feed: 'Produktový feed pro OpenAI',
    source: { google_feed: 'z feedu Google obchodu (/feeds/google.xml)', shopify: 'z veřejného katalogu Shopify', pages: 'ze strukturovaných dat na stránkách produktů', none: 'nenašli jsme zdroj produktů' },
    stats: (r: number, p: number) => `${r} z ${p} produktů v exportu`,
    left: 'vypadne', warn: 'upozornění', products: 'produkty',
    csv: 'Stáhnout CSV', jsonl: 'JSONL',
    where: 'Kam ho vložit', steps: ['ads.openai.com → Tools → Feeds → vytvořit feed', 'Nahrát CSV, nebo zadat jeho HTTPS adresu, nebo poslat přes SFTP', 'Kampaň typu Product Feed; zkontrolovat Upload History'],
    note: 'Feed je podle specifikace OpenAI (developers.openai.com/commerce/specs/feed, ověřeno 11. 12. 2026), jeden řádek na produkt, varianty zatím ne. Položky v Ads Manageru vyprší po 2 týdnech — stahujte ho znovu. Organické nákupy v ChatGPT (mimo reklamy) zatím jen USA, Kanada a Mexiko.',
    again: 'Zkusit znovu', how: 'Návod OpenAI', more: (n: number) => `a dalších ${n}`,
    status: { ok: 'Hotovo', warn: 'Doplnit', fail: 'Chybí', todo: 'Ověřte', info: 'Tip' },
  },
  en: {
    k: 'ChatGPT Ads', h: 'Ready for ads in ChatGPT', loading: 'Reading the store’s catalog and building the OpenAI feed…',
    score: (d: number, o: number) => `${d} of ${o} done`, free: 'free',
    feed: 'Product feed for OpenAI',
    source: { google_feed: 'from the store’s Google feed (/feeds/google.xml)', shopify: 'from Shopify’s public catalog', pages: 'from the structured data on product pages', none: 'no product source found' },
    stats: (r: number, p: number) => `${r} of ${p} products in the export`,
    left: 'drop out', warn: 'warnings', products: 'products',
    csv: 'Download CSV', jsonl: 'JSONL',
    where: 'Where to put it', steps: ['ads.openai.com → Tools → Feeds → create a feed', 'Upload the CSV, give its HTTPS address, or send it over SFTP', 'A Product Feed campaign; check Upload History'],
    note: 'Built to OpenAI’s spec (developers.openai.com/commerce/specs/feed, checked 11 Dec 2026), one row per product, no variants yet. Items in Ads Manager expire after 2 weeks — download it again. Organic shopping in ChatGPT (outside ads) is US, Canada and Mexico only so far.',
    again: 'Try again', how: 'OpenAI’s guide', more: (n: number) => `and ${n} more`,
    status: { ok: 'Done', warn: 'To fix', fail: 'Missing', todo: 'Check', info: 'Tip' },
  },
} as const

const ICON = { ok: Check, warn: AlertTriangle, fail: X, todo: CircleDashed, info: Info }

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
        if (!r.ok || !d?.feed) setError(d?.error ?? 'The check failed.')
        else setReport(d as Report)
      })
      .catch(() => { if (!ctrl.signal.aborted) setError('The check failed.') })
    return () => ctrl.abort()
  }, [url, run, retry])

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
    <section className="qs-card glass qg-oa" aria-label={t.h} data-oa-ready={report ? '' : undefined}>
      <header className="qg-oa-h">
        <div>
          <p className="qs-k">{t.k} · {t.free}</p>
          <h2>{t.h}</h2>
        </div>
        {report && <p className="qg-oa-score"><b>{report.score.done}</b>/{report.score.of}<span>{t.score(report.score.done, report.score.of)}</span></p>}
      </header>

      {loading && <p className="qg-oa-wait"><Loader2 className="qs-spin" aria-hidden="true" />{t.loading}</p>}
      {error && <p className="qg-note">{error} <button type="button" className="qg-oa-link" onClick={() => { setError(null); setRetry((n) => n + 1) }}>{t.again}</button></p>}

      {report && st && (
        <div className="qg-oa-grid">
          <ol className="qg-oa-list">
            {items.map((i) => {
              const Icon = ICON[i.status]
              return (
                <li key={i.id} data-st={i.status}>
                  <span className="qg-oa-ic" aria-hidden="true"><Icon /></span>
                  <div>
                    <p className="qg-oa-t">{i.title}<em>{t.status[i.status]}</em></p>
                    <p className="qg-oa-w">{i.why}{i.href && <> <a href={i.href} target="_blank" rel="noopener noreferrer">{t.how} ↗</a></>}</p>
                  </div>
                </li>
              )
            })}
          </ol>

          <div className="qg-oa-feed">
            <h3>{t.feed}</h3>
            <p className="qg-oa-src">{t.source[report.source]}{report.source === 'pages' ? ` · ${report.pagesRead}` : ''}</p>
            <div className="qg-oa-bar" role="img" aria-label={t.stats(st.rows, st.products)}>
              <i style={{ flexGrow: st.rows }} data-k="ok" />
              <i style={{ flexGrow: st.left }} data-k="left" />
            </div>
            <p className="qg-oa-num"><b>{t.stats(st.rows, st.products)}</b>{st.left ? <span> · {st.left} {t.left}</span> : null}</p>

            {!!groups.length && (
              <ul className="qg-oa-iss">
                {groups.slice(0, 6).map(([code, names]) => (
                  <li key={code} data-lv={ISSUE_LEVEL[code]}>
                    <p><b>{names.length}×</b> {ISSUE_TEXT[code][locale]}</p>
                    <p className="qg-oa-names">{names.slice(0, 3).join(' · ')}{names.length > 3 ? ` · ${t.more(names.length - 3)}` : ''}</p>
                  </li>
                ))}
              </ul>
            )}

            <div className="qg-row-b">
              <button type="button" className="qz-go" disabled={!st.rows} onClick={() => download(`openai-feed-${slug(report.url)}.csv`, toCsv(report.feed.rows), 'text/csv;charset=utf-8')}>
                {t.csv}<span className="ar"><Download /></span>
              </button>
              <button type="button" className="qz-b" disabled={!st.rows} onClick={() => download(`openai-feed-${slug(report.url)}.jsonl`, toJsonl(report.feed.rows), 'application/x-ndjson;charset=utf-8')}>
                <Download aria-hidden="true" />{t.jsonl}
              </button>
            </div>

            <details className="qg-oa-how">
              <summary>{t.where}</summary>
              <ol>{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            </details>
            <p className="qg-oa-fine">{t.note}</p>
          </div>
        </div>
      )}
    </section>
  )
}
