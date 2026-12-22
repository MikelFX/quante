'use client'

// Plan → Results (2026-12-21, owner: „aby to vážně měřilo reklamy a učilo se a zlepšovalo se“): the
// loop measure, compare, next round, under a finished plan.
//   measured   visits through each ad's link (counted by the store), orders and revenue (store
//              orders), and impressions / clicks / spend from an ad network's CSV export
//   compared   hook type, format, kind, style, customer — revenue per 100 visits; under the owner's
//              threshold a group is "few data", never a winner or a loser (evaluate, pure)
//   next round the winners + a share of new ideas → a new plan (same price as a plan)
// Every setting shows what it does: the threshold re-judges the groups live, the explore slider
// draws the mix of the next round. Numbers are only ever measured ones; with none, it says so.
// Styles .qn-r-* in qads-panels.css, tokens only.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, FileUp, Info, RotateCw } from 'lucide-react'
import { CREDIT_COSTS } from '@/lib/config'
import { adRef } from '@/lib/qads/ad-link'
import { hookTypeLabel, type Plan } from '@/lib/qads/plan/model'
import {
  DEFAULT_MIN_VISITS,
  MIN_VISITS_RANGE,
  STAT_SOURCES,
  conceptResults,
  evaluate,
  formatMoney,
  visitsOf,
  winnerAdCount,
  type AdStat,
  type ConceptLink,
  type GroupResult,
  type ResultOrderRow,
  type StatSource,
  type VersionRow,
} from '@/lib/qads/plan/results'
import { assignRef, parseReport, sumByRef, type CsvRow, type ParsedReport } from '@/lib/qads/plan/results-csv'
import { Seg } from './QadsKit'

interface Rows {
  ready: boolean
  ordersReady: boolean
  links: ConceptLink[]
  versions: VersionRow[]
  orders: ResultOrderRow[]
  clicks: Record<string, number>
  stats: AdStat[]
}

const COST = CREDIT_COSTS.qads_plan
const STATUS_TEXT: Record<GroupResult['status'], string> = { win: 'leads', lose: 'no order', few: 'few data', ok: '' }
const EXPLORE_STEPS = [0, 10, 20, 30, 40, 50, 60]

export function PlanResults({
  planId,
  plan,
  adCount,
  agency,
  writing,
  onWriteNext,
}: {
  planId: string
  plan: Plan
  /** Ads in the next round (the same settings as this plan). */
  adCount: number
  agency: boolean
  writing: boolean
  onWriteNext: (explore: number, minVisits: number) => void
}) {
  const [rows, setRows] = useState<Rows | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [minVisits, setMinVisits] = useState(DEFAULT_MIN_VISITS)
  const [explore, setExplore] = useState(30)

  const fetchRows = useCallback(async () => {
    try {
      const r = await fetch(`/api/qads/plan/${planId}/results`, { cache: 'no-store' })
      if (!r.ok) throw new Error()
      setRows((await r.json()) as Rows)
      setLoadError(null)
    } catch {
      setLoadError('The results could not be loaded.')
    }
  }, [planId])
  const load = () => { setLoadError(null); void fetchRows() }
  useEffect(() => {
    let live = true
    void (async () => { if (live) await fetchRows() })()
    return () => { live = false }
  }, [fetchRows])

  const results = useMemo(
    () => (rows ? conceptResults(plan, rows.links, rows.versions, rows.orders, rows.clicks, rows.stats) : []),
    [rows, plan],
  )
  const ev = useMemo(() => evaluate(plan, results, { minVisits }), [plan, results, minVisits])
  const cur = ev.currency
  const money = (c: number) => formatMoney(c, cur)

  // Versions to assign a CSV row to: "Ad 3, version 2".
  const versionChoices = useMemo(() => {
    if (!rows) return []
    const conceptOf = new Map(rows.links.map((l) => [l.generationId, l.adIndex]))
    const perConcept = new Map<number, number>()
    return rows.versions.flatMap((v) => {
      const c = conceptOf.get(v.generationId)
      const ref = adRef(v.generationId, v.id)
      if (c === undefined || !ref) return []
      const n = (perConcept.get(c) ?? 0) + 1
      perConcept.set(c, n)
      return [{ ref, label: `Ad ${c + 1}, version ${n}`, concept: c }]
    }).sort((a, b) => a.concept - b.concept)
  }, [rows])

  if (loadError) {
    return (
      <div className="qn-sec qn-r" id="qp-results">
        <h2 className="qn-h">How these ads did</h2>
        <p className="qz-err" role="alert">{loadError} <button type="button" className="qz-b" onClick={() => void load()}><RotateCw aria-hidden="true" /> Try again</button></p>
      </div>
    )
  }
  if (!rows) {
    return (
      <div className="qn-sec qn-r" id="qp-results" aria-busy="true">
        <h2 className="qn-h">How these ads did</h2>
        <p className="qn-note">Reading the results</p>
      </div>
    )
  }
  if (!rows.ready) {
    return (
      <div className="qn-sec qn-r" id="qp-results">
        <h2 className="qn-h">How these ads did</h2>
        <p className="qn-note">Results aren’t set up on this server yet. Ads made from the plan work as usual.</p>
      </div>
    )
  }

  const t = ev.totals
  const madeConcepts = results.filter((r) => r.made > 0).length
  const winners = winnerAdCount(adCount, explore, ev)
  const fresh = adCount - winners
  const round = (plan.round ?? 1) + 1

  return (
    <div className="qn-sec qn-r" id="qp-results">
      <h2 className="qn-h">How these ads did {plan.round && plan.round > 1 ? <span>round {plan.round}</span> : null}</h2>

      <ol className="qn-r-loop" aria-label="How the plan learns">
        <li data-on={madeConcepts > 0 || undefined}><b>1</b>Make ads from the plan</li>
        <li data-on={t.visits + t.networkClicks > 0 || undefined}><b>2</b>Post them with their ad links</li>
        <li data-on={ev.enough || undefined}><b>3</b>See what wins</li>
        <li><b>4</b>Write the next round from it</li>
      </ol>

      <ul className="qn-kpis qn-r-kpis" aria-label="Measured so far">
        <li><b>{madeConcepts}<small>/{plan.ads.length}</small></b><span>ads made</span></li>
        <li><b>{visitsOf(t)}</b><span>{t.visits ? 'visits from ad links' : t.networkClicks ? 'clicks (networks)' : 'visits'}</span></li>
        <li><b>{t.orders}</b><span>orders</span></li>
        <li><b className="qn-r-money">{t.revenueCents ? money(t.revenueCents) : '0'}</b><span>revenue</span></li>
        {t.spendCents > 0 && <li><b className="qn-r-money">{money(t.spendCents)}</b><span>spend (imported)</span></li>}
        {t.spendCents > 0 && t.orders > 0 && <li><b className="qn-r-money">{money(Math.round(t.spendCents / t.orders))}</b><span>cost per order</span></li>}
      </ul>
      <p className="qn-note qn-r-src">
        <Info aria-hidden="true" />
        Visits, orders and revenue are counted by your store from each ad’s link, by itself. Impressions and spend come from the report you import below.
        {!rows.ordersReady && ' Order counting isn’t set up on this server yet.'}
      </p>

      <div className="qn-card qn-r-table" role="region" aria-label="Each ad" tabIndex={0}>
        <table>
          <thead>
            <tr><th>Ad</th><th>Hook</th><th>Made</th><th>Visits</th><th>Orders</th><th>Revenue</th><th>Spend</th></tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const ad = plan.ads[r.index]
              const v = visitsOf(r)
              const win = ev.winners.includes(r.index)
              const lose = ev.losers.includes(r.index)
              return (
                <tr key={r.index} data-made={r.made > 0 || undefined}>
                  <td><b>{r.index + 1}</b> <span className="qn-kind" data-kind={ad.kind}>{ad.format}</span></td>
                  <td className="qn-r-hook">
                    <span>{ad.hook}</span>
                    <small>{hookTypeLabel(ad.hookType)}{win ? <i className="qn-r-tag" data-s="win">leads</i> : lose ? <i className="qn-r-tag" data-s="lose">no order</i> : r.made && v < minVisits ? <i className="qn-r-tag" data-s="few">few data</i> : null}</small>
                  </td>
                  <td>{r.made ? `${r.versions} ${r.versions === 1 ? 'version' : 'versions'}` : <span className="qn-r-dim">not yet</span>}</td>
                  <td>{r.made ? v : ''}</td>
                  <td>{r.made ? r.orders : ''}</td>
                  <td>{r.revenue[0] ? formatMoney(r.revenue[0].cents, r.revenue[0].currency) : r.made ? '0' : ''}</td>
                  <td>{r.spend[0] ? formatMoney(r.spend[0].cents, r.spend[0].currency) : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <ReportImport planId={planId} currency={cur} versions={versionChoices} disabled={versionChoices.length === 0} onSaved={() => void load()} />

      <div className="qn-r-grid">
        <div className="qn-card qn-r-cmp">
          <p className="qn-l">What wins</p>
          <label className="qn-r-range">
            <span>Call a winner or a loser from <b>{minVisits}</b> visits</span>
            <input type="range" min={MIN_VISITS_RANGE[0]} max={100} step={5} value={minVisits} onChange={(e) => setMinVisits(Number(e.target.value))} aria-describedby="qp-thr-h" />
          </label>
          <p className="qn-note" id="qp-thr-h">
            Fewer visits is luck, not a result. Below that a group says “few data” and the next round tries it again.
          </p>
          {ev.dimensions.length === 0 ? (
            <p className="qn-note qn-r-empty">Nothing to compare yet: make ads from the plan and post them with their ad links.</p>
          ) : (
            <div className="qn-r-dims">
              {ev.dimensions.map((d) => {
                const max = Math.max(1, ...d.groups.map((g) => g.per100))
                return (
                  <div key={d.id} className="qn-r-dim">
                    <p className="qn-r-dim-h">{d.label}</p>
                    {d.groups.map((g) => (
                      <div key={g.key} className="qn-r-g" data-s={g.status}>
                        <div className="qn-r-g-t">
                          <span>{g.label}{STATUS_TEXT[g.status] && <i className="qn-r-tag" data-s={g.status}>{STATUS_TEXT[g.status]}</i>}</span>
                          <span className="qn-r-g-n">{money(g.per100)} <small>per 100 visits</small></span>
                        </div>
                        <span className="qn-r-bar" aria-hidden="true"><i style={{ width: `${(g.per100 / max) * 100}%` }} /></span>
                        <small className="qn-r-g-s">{g.visits} visits, {g.orders} {g.orders === 1 ? 'order' : 'orders'}{g.costPerOrder !== null ? `, ${money(g.costPerOrder)} spent per order` : ''}</small>
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="qn-card qn-r-learn">
          <p className="qn-l">What the plan learned</p>
          <ul>{ev.lessons.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="qn-note">These come from your measured numbers by simple rules. Nothing is guessed, and no number ends up in your ads.</p>
        </div>
      </div>

      <div className="qn-card qn-r-next">
        <div className="qn-r-next-t">
          <p className="qn-l">Next round</p>
          <p className="qn-r-next-h">Round {round}: {adCount} new ads from what worked</p>
          <label className="qn-r-range">
            <span>New ideas to test: <b>{explore}%</b></span>
            <Seg label="New ideas" size="sm" value={explore} onChange={setExplore} options={EXPLORE_STEPS.map((n) => ({ id: n, label: `${n}` }))} wide />
          </label>
          <div className="qn-r-mix" aria-hidden="true">
            {winners > 0 && <span className="w" style={{ flex: winners }}>{winners} from winners</span>}
            {fresh > 0 && <span className="e" style={{ flex: fresh }}>{fresh} new</span>}
          </div>
          <p className="qn-note">
            {ev.winners.length === 0
              ? 'Nothing has won yet, so every ad of the next round tries something new. Groups with few data get another chance.'
              : explore === 0
                ? 'Only variations of the winners. Over time that runs out of ideas, so a little testing keeps the plan learning.'
                : `${winners} ads build on the winners (a new first line, product or customer), ${fresh} test hooks and formats this round didn’t prove.`}
          </p>
        </div>
        <div className="qn-r-next-a">
          <button type="button" className="qz-go" disabled={writing} onClick={() => onWriteNext(explore, minVisits)}>
            {writing ? 'Writing it' : `Write round ${round}`}
            <span className="cr">{agency ? 'Included' : `${COST} cr`}</span>
            <span className="ar" aria-hidden="true"><ArrowRight /></span>
          </button>
          <p className="qk-fine">Like the first plan, it only suggests. Nothing gets posted and no ad money is spent until you do it yourself.</p>
        </div>
      </div>
    </div>
  )
}

/** Drop an ad network's report (CSV): matched rows by the ad link's ref, the rest assigned by hand. */
function ReportImport({ planId, currency, versions, disabled, onSaved }: {
  planId: string
  currency: string
  versions: Array<{ ref: string; label: string }>
  disabled: boolean
  onSaved: () => void
}) {
  const [report, setReport] = useState<ParsedReport | null>(null)
  const [rows, setRows] = useState<CsvRow[]>([])
  const [source, setSource] = useState<StatSource>('meta')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const known = useMemo(() => new Set(versions.map((v) => v.ref)), [versions])

  const read = async (file: File | undefined) => {
    setMsg(null)
    setErr(null)
    if (!file) return
    const parsed = parseReport(await file.text(), currency)
    if (parsed.error) { setErr(parsed.error); setReport(null); setRows([]); return }
    setReport(parsed)
    setSource(parsed.source)
    // A ref that isn't one of this plan's ads is cleared, so the owner sees it as unassigned.
    setRows(parsed.rows.map((r) => (r.ref && !known.has(r.ref) ? { ...r, ref: null } : r)))
  }

  const matched = sumByRef(rows)
  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      const res = await fetch(`/api/qads/plan/${planId}/results`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, rows: matched }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(String(d.error ?? 'Could not save the report.'))
      setMsg(`Saved the numbers of ${d.saved} ${d.saved === 1 ? 'ad version' : 'ad versions'}.`)
      setReport(null)
      setRows([])
      onSaved()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save the report.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="qn-card qn-r-imp">
      <div className="qn-r-imp-h">
        <div>
          <p className="qn-l">Spend and impressions from your ad account</p>
          <p className="qn-note">Export a report as CSV in Meta Ads Manager, TikTok Ads Manager, Sklik or Google Ads (with the ad name, impressions, clicks, amount spent and, best, the website URL) and drop it here. Rows whose link carries an ad’s tag match by themselves; the rest you assign. A new report of the same network replaces its numbers.</p>
        </div>
        <button type="button" className="qz-b" disabled={disabled} onClick={() => fileRef.current?.click()}>
          <FileUp aria-hidden="true" /> Choose report (.csv)
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {disabled && <p className="qn-note">Make an ad from the plan first: the report is matched to its versions.</p>}
      {report && (
        <div className="qn-r-imp-b">
          <Seg label="Network" size="sm" value={source} onChange={setSource} options={STAT_SOURCES.map((s) => ({ id: s.id, label: s.label.split(' (')[0] }))} wide />
          <p className="qn-note">
            Columns found: {Object.values(report.found).join(', ') || 'none'}. {rows.length} rows{report.skipped ? `, ${report.skipped} skipped (totals or empty)` : ''}.
          </p>
          <ul className="qn-r-rows">
            {rows.slice(0, 60).map((r, i) => (
              <li key={i} data-ok={r.ref ? '' : undefined}>
                <span className="qn-r-row-n" title={r.name}>{r.name}</span>
                <span className="qn-r-row-v">{r.impressions} views, {r.clicks} clicks, {formatMoney(r.spendCents, r.currency)}</span>
                <label className="vh" htmlFor={`qp-row-${i}`}>Which ad is “{r.name}”</label>
                <select id={`qp-row-${i}`} className="qk-input qn-r-sel" value={r.ref ?? ''} onChange={(e) => setRows((prev) => assignRef(prev, i, e.target.value || null))}>
                  <option value="">Not one of these ads</option>
                  {versions.map((v) => <option key={v.ref} value={v.ref}>{v.label}</option>)}
                </select>
              </li>
            ))}
          </ul>
          {rows.length > 60 && <p className="qn-note">Showing 60 of {rows.length} rows; all matched rows are saved.</p>}
          <div className="qn-r-imp-a">
            <button type="button" className="qz-b" onClick={() => { setReport(null); setRows([]) }}>Cancel</button>
            <button type="button" className="qz-go" disabled={busy || matched.length === 0} onClick={() => void save()}>
              {busy ? 'Saving' : `Save ${matched.length} matched ${matched.length === 1 ? 'ad' : 'ads'}`}
            </button>
          </div>
        </div>
      )}
      {msg && <p className="qn-note qn-r-ok" role="status">{msg}</p>}
      {err && <p className="qz-err" role="alert">{err}</p>}
    </div>
  )
}
