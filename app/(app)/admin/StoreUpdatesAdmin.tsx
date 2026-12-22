'use client'

// Admin → Store updates: the automatic store scaffold rollout
// (/api/admin/scaffold-rollout, lib/hosting/scaffold-rollout.ts). Check (dry run)
// first, then update. The daily cron (/api/cron/scaffold-rollout) does the same in
// batches of 15.

import { useCallback, useEffect, useState } from 'react'

interface Counts { scanned: number; upToDate: number; outdated: number; building: number; failed: number; skipped: number }

interface StoreRow {
  projectId: string
  name: string | null
  ownerId: string
  liveVersion: number | null
  attempts: number
  lastError: string | null
  skipReason?: string
}

interface ResultRow {
  projectId: string
  status: 'started' | 'skipped' | 'failed'
  reason?: string
  error?: string
  deploymentId?: string
  url?: string
  droppedFiles?: Array<{ path: string; reason: string }>
}

export function StoreUpdatesAdmin() {
  const [scaffoldVersion, setScaffoldVersion] = useState<number | null>(null)
  const [counts, setCounts] = useState<Counts | null>(null)
  const [partial, setPartial] = useState(false)
  const [migrationPending, setMigrationPending] = useState(false)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [busy, setBusy] = useState<null | 'check' | 'update'>(null)
  const [dryRunResult, setDryRunResult] = useState<{ stores: StoreRow[]; skipped: StoreRow[]; more: boolean } | null>(null)
  const [results, setResults] = useState<ResultRow[] | null>(null)
  // Stores the update run did not reach (its time budget ran out) — run again for them.
  const [notStarted, setNotStarted] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [limit, setLimit] = useState(10)

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true)
    try {
      const res = await fetch('/api/admin/scaffold-rollout')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error ?? `The numbers did not load (${res.status}).`); return }
      setScaffoldVersion(data.scaffoldVersion ?? null)
      setCounts(data.counts ?? null)
      setPartial(!!data.partial)
      setMigrationPending(!!data.migrationPending)
    } catch {
      setError('The numbers did not load.')
    } finally {
      setLoadingSummary(false)
    }
  }, [])

  useEffect(() => { void loadSummary() }, [loadSummary])

  async function run(dryRun: boolean) {
    setBusy(dryRun ? 'check' : 'update')
    setError(null)
    if (!dryRun) { setResults(null); setNotStarted([]) }
    try {
      // Update exactly the stores the dry run listed (what you saw is what gets deployed).
      const projectIds = !dryRun && dryRunResult ? dryRunResult.stores.slice(0, limit).map((s) => s.projectId) : undefined
      const res = await fetch('/api/admin/scaffold-rollout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun, limit, ...(projectIds ? { projectIds } : {}) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error ?? `That did not work (${res.status}).`); return }
      if (data.migrationPending) setMigrationPending(true)
      if (dryRun) {
        setDryRunResult({ stores: data.stores ?? [], skipped: data.skipped ?? [], more: !!data.more })
      } else {
        setResults(data.results ?? [])
        setNotStarted(Array.isArray(data.notStarted) ? data.notStarted : [])
        setDryRunResult(null)
        void loadSummary()
      }
    } catch {
      setError('That did not work. Try it again.')
    } finally {
      setBusy(null)
    }
  }

  const storeTable = (rows: StoreRow[], showReason: boolean) => (
    <div className="am-wide">
      <table className="q-table">
        <thead><tr>{['Store', 'Owner', 'Version', 'Tries', showReason ? 'Why it is left out' : 'Last error'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.projectId}>
              <td title={s.projectId}><b>{s.name ?? s.projectId}</b></td>
              <td><small>{s.ownerId}</small></td>
              <td>{s.liveVersion ?? ''}</td>
              <td>{s.attempts}</td>
              <td data-err={(!showReason && !!s.lastError) || undefined}>{showReason ? s.skipReason : s.lastError ?? 'None'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  const count = dryRunResult ? Math.min(dryRunResult.stores.length, limit) : 0

  return (
    <section id="updates" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">Store updates</h2>
        {scaffoldVersion !== null && <p>Version {scaffoldVersion}</p>}
        <button type="button" onClick={() => void loadSummary()} disabled={loadingSummary} className="q-btn q-btn-gl q-btn-s">{loadingSummary ? 'Loading…' : 'Refresh'}</button>
      </header>
      <p className="q-sub">
        Every live store gets the newest engine for free. What shoppers see now is built again, a draft stays a draft, and when a build fails the old one stays up.
        It runs by itself every day, 15 stores at a time. A store that failed three times waits for you here.
      </p>
      {migrationPending && <p className="q-note">Run <code>supabase/migration-scaffold-version.sql</code> first. Nothing updates until then.</p>}

      <dl className="am-nums">
        {([['Up to date', counts?.upToDate, 'green'], ['Waiting', counts?.outdated, 'yellow'], ['Building', counts?.building, 'blue'], ['Failed', counts?.failed, counts?.failed ? 'peach' : undefined], ['Left out', counts?.skipped, undefined]] as const).map(([k, v, c]) => (
          <div key={k} data-c={c}><dt>{k}</dt><dd>{v ?? '…'}</dd></div>
        ))}
      </dl>
      {partial && <p className="q-sub">There was not enough time to count them all.</p>}

      <div className="am-form">
        <label className="q-field" data-w="s">At once
          <input type="number" min={1} max={25} value={limit} onChange={(e) => setLimit(Math.min(25, Math.max(1, Number(e.target.value) || 1)))} className="q-in" />
        </label>
        <button type="button" onClick={() => void run(true)} disabled={busy !== null || migrationPending} className="q-btn q-btn-gl q-btn-s">{busy === 'check' ? 'Looking…' : 'See which ones'}</button>
        <button type="button" onClick={() => void run(false)} disabled={busy !== null || migrationPending || count === 0} className="q-btn q-btn-s" title={!dryRunResult ? 'See which ones first' : undefined}>
          {busy === 'update' ? 'Updating…' : count === 0 ? 'Update them' : `Update ${count} ${count === 1 ? 'store' : 'stores'}`}
        </button>
      </div>

      {error && <p role="alert" className="q-note" data-c="err">{error}</p>}

      {dryRunResult && (
        <>
          <h3 className="q-h3">{dryRunResult.stores.length === 0 ? 'Every store is up to date' : `${dryRunResult.stores.length} to update${dryRunResult.more ? ', more after them' : ''}`}</h3>
          {dryRunResult.stores.length > 0 && storeTable(dryRunResult.stores, false)}
          {dryRunResult.skipped.length > 0 && <><h3 className="q-h3">Left out</h3>{storeTable(dryRunResult.skipped, true)}</>}
        </>
      )}

      {results && (results.length === 0 && notStarted.length === 0 ? <p className="am-none">Nothing was updated.</p> : (
        <ul className="am-list">
          {results.map((r) => (
            <li key={r.projectId}>
              <div>
                <div className="am-head"><b>{r.projectId}</b><span className="q-tag" data-c={r.status === 'started' ? 'green' : r.status === 'failed' ? 'red' : 'yellow'}>{r.status}</span></div>
                <p data-err={r.status === 'failed' || undefined}>
                  {r.status === 'started' ? `${r.deploymentId ?? ''}${r.droppedFiles && r.droppedFiles.length > 0 ? `, without ${r.droppedFiles.map((d) => d.path).join(', ')}` : ''}` : (r.error ?? r.reason ?? '')}
                </p>
              </div>
            </li>
          ))}
          {notStarted.map((id) => (
            <li key={`ns-${id}`}><div><div className="am-head"><b>{id}</b><span className="q-tag">Not started</span></div><p>There was no time left for this one. Run it again.</p></div></li>
          ))}
        </ul>
      ))}
    </section>
  )
}
