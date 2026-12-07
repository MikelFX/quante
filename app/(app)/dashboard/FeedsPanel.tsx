'use client'

// Feeds panel of one store (Dashboard, CLAUDE.md §13ze): the store's catalog as product feeds for
// Google Merchant Center, the Meta catalog (Facebook & Instagram), Heureka and Zboží.cz + Sklik.
// The store builds them itself (/feeds/<channel>.xml); here the owner copies an address, sees how
// many products each feed holds and what was left out and why, and where to paste it. Free, reads
// only (/api/projects/[id]/feeds).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FEED_CHANNELS, FEED_GUIDE, feedUrl, skipSummary, type FeedChannel, type FeedsState } from '@/lib/feeds/model'

async function loadFeeds(projectId: string): Promise<FeedsState> {
  const r = await fetch(`/api/projects/${projectId}/feeds`, { cache: 'no-store' })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((d as { error?: string }).error ?? 'Could not load the feeds.')
  return d as FeedsState
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function FeedsPanel({ projectId, name }: { projectId: string; name: string }) {
  const [s, setS] = useState<FeedsState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState<FeedChannel | null>(null)

  useEffect(() => {
    let alive = true
    loadFeeds(projectId)
      .then((d) => { if (alive) setS(d) })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Could not load the feeds.') })
    return () => { alive = false }
  }, [projectId])

  async function again() {
    setBusy(true); setError(null)
    try { setS(await loadFeeds(projectId)) } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the feeds.') } finally { setBusy(false) }
  }

  async function copy(c: FeedChannel, url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(c)
      setTimeout(() => setCopied((x) => (x === c ? null : x)), 2000)
    } catch {
      setError('Copying did not work — select the address and copy it by hand.')
    }
  }

  const label = `Product feeds for ${name}`
  const lead = (
    <p className="gd-kit-lead">
      Your catalog as product feeds for Google, Facebook &amp; Instagram, Heureka and Zboží.cz. Paste an address once in the
      channel — it then reads names, prices, stock and photos from the store by itself, every few hours.
    </p>
  )
  const retry = (
    <button type="button" className="gd-link" disabled={busy} onClick={again}>{busy ? 'Checking…' : 'Check again'}</button>
  )

  if (!s) {
    return (
      <section className="gd-kit" aria-label={label}>
        {lead}
        <p className={error ? 'gd-kit-err' : 'gd-kit-lead'} role="status">{error ?? 'Reading the store’s feeds…'}</p>
        {error && <div className="gd-brand-actions">{retry}</div>}
      </section>
    )
  }

  if (s.state === 'not_live') {
    return (
      <section className="gd-kit" aria-label={label}>
        {lead}
        <p className="gd-kit-lead">Publish the store first — the feeds live on the store’s own address.</p>
        <div className="gd-brand-actions"><Link href={`/project/${projectId}?tab=publish`} className="q-btn">Go live / hosting</Link></div>
      </section>
    )
  }

  if (s.state === 'update') {
    return (
      <section className="gd-kit" aria-label={label}>
        {lead}
        <p className="gd-kit-lead">
          {s.building
            ? 'The store update with the feeds is being built right now. Check again in a few minutes.'
            : s.canUpdate
              ? 'The feeds come with the latest store update — free, your products and design stay the same. Open the Studio and press Update now, or wait: live stores update by themselves overnight.'
              : 'The feeds come with a new build of the store. Publish the store once more from the Studio — your products and design stay the same.'}
        </p>
        <div className="gd-brand-actions">
          {!s.building && <Link href={s.canUpdate ? `/project/${projectId}` : `/project/${projectId}?tab=publish`} className="q-btn">{s.canUpdate ? 'Open in Studio' : 'Publish…'}</Link>}
          {retry}
        </div>
      </section>
    )
  }

  if (s.state === 'unreachable') {
    return (
      <section className="gd-kit" aria-label={label}>
        {lead}
        <p className="gd-kit-err" role="status">The store did not answer: {s.error}</p>
        <div className="gd-brand-actions">{retry}</div>
      </section>
    )
  }

  const { check } = s
  return (
    <section className="gd-kit" aria-label={label}>
      {lead}
      <p className="gd-counts">{plural(check.products, 'product')} in the store · every feed below says how many it carries and what it left out.</p>
      <ul className="gd-fd-list">
        {FEED_CHANNELS.map((c) => {
          const g = FEED_GUIDE[c]
          const ch = check.channels[c]
          const url = feedUrl(s.origin, c)
          return (
            <li key={c} className="gd-fd" data-ch={c}>
              <div className="gd-fd-head">
                <h3>{g.label}</h3>
                <span className={`gd-fd-n${ch.items ? '' : ' gd-fd-zero'}`}>{plural(ch.items, 'product')}</span>
              </div>
              <p className="gd-kit-hint">{g.what}</p>
              <div className="gd-fd-url">
                <a className="gd-mono gd-domain" href={url} target="_blank" rel="noopener noreferrer" title={url}>{url.replace(/^https:\/\//, '')}</a>
                <button type="button" className="q-btn q-btn-gl gd-fd-copy" onClick={() => copy(c, url)} aria-label={`Copy the ${g.label} feed address`}>
                  {copied === c ? 'Copied' : 'Copy'}
                </button>
              </div>
              {ch.note && <p className="gd-fd-note">{ch.note}</p>}
              {ch.skippedCount > 0 && (
                <details className="gd-fd-skip">
                  <summary>{ch.skippedCount} left out: {skipSummary(ch)}</summary>
                  <ul>
                    {ch.skipped.map((x, i) => (
                      <li key={`${x.id}-${i}`}><span title={x.name || x.id}>{x.name || x.id}</span><small>{x.reason}</small></li>
                    ))}
                  </ul>
                </details>
              )}
              <ol className="gd-fd-steps">{g.steps.map((st) => <li key={st}>{st}</li>)}</ol>
              <a className="gd-link gd-fd-go" href={g.link.href} target="_blank" rel="noopener noreferrer">{g.link.text} ↗</a>
            </li>
          )
        })}
      </ul>
      <p className="gd-kit-hint">
        Brand and EAN barcode: Studio → Products → Edit. Google and the comparison sites pair products by them; a product
        without a barcode goes out as your own goods. Stock, prices and shipping follow the store — nothing to update here.
      </p>
      {error && <p role="status" className="gd-kit-err">{error}</p>}
    </section>
  )
}
