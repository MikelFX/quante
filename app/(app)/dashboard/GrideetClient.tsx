'use client'

// Grideet's grid: brand cards (one per store, plus "Unassigned"), filters in the URL (the server
// filters and pages, lib/grideet/load.ts), items of a brand on expand. Every action leads into an
// existing flow; the few that change something here (share, undo, delete) ask first and call the
// API that module already has. Phase 2: each store's brand kit (BrandKitPanel) and "Assign to a
// store…" for Unassigned Qads generations and scans. Phases 3 + 4: each store's live numbers
// (paid orders and revenue in 30 days, orders to ship, a failed build) and rule-based next steps
// (lib/grideet/live.ts). Nothing here spends credits.
import { Download, Hammer, Image as ImageIcon, Package, PencilLine, Play, ScanSearch, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { AGENCY_BATCH_SIZE } from '@/lib/config'
import {
  KINDS, MODULES, STATUSES, brandOpen, viewKey,
  type BrandGroup, type GridAction, type GridItem, type GrideetFilters, type KindId, type StoreState,
} from '@/lib/grideet/model'
import type { BrandKit } from '@/lib/brand-kit/model'
import { LIVE_DAYS, type MoneySum } from '@/lib/grideet/live'
import { Bag } from '@/components/cream/Bag'
import { GridImage, GridVideo } from './GrideetMedia'
import { BrandKitPanel } from './BrandKitPanel'
import { AgentShopPanel } from './AgentShopPanel'
import { FeedsPanel } from './FeedsPanel'
import { deleteNameMatches } from '@/lib/projects/delete-confirm'

interface Props {
  groups: BrandGroup[]
  page: number
  pages: number
  total: number
  filters: GrideetFilters & { page: number }
  isAgency: boolean
  capped: string[]
  skipped: string[]
  stores: Array<{ id: string; name: string }>
  brandKitReady: boolean
}

interface Assign { source: 'qads' | 'qscan'; id: string; note: string; title: string }

const QADS_DRAFT_KEY = 'qads:draft:v1'
const ITEMS_STEP = 24

const STATE_LABEL: Record<StoreState, string> = {
  live: 'Live',
  changes: 'Unpublished changes',
  draft: 'Not published',
  generating: 'Generating',
}
const STATE_COLOR: Record<StoreState, string> = { live: 'green', changes: 'yellow', draft: 'blue', generating: 'peach' }
const MODULE_LABEL: Record<string, string> = Object.fromEntries(MODULES.map((m) => [m.id, m.label]))
const KIND_ICON: Record<KindId, LucideIcon> = { product: Package, video: Play, photo: ImageIcon, scan: ScanSearch, edit: PencilLine, export: Download, build: Hammer }

function timeAgo(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const mins = Math.floor((Date.now() - t) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return d < 60 ? `${d}d ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function money(m: MoneySum): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: m.currency, maximumFractionDigits: m.cents % 100 ? 2 : 0 }).format(m.cents / 100)
  } catch {
    return `${(m.cents / 100).toFixed(2)} ${m.currency}`
  }
}

const MAX_TIPS = 3

function countsLine(g: BrandGroup, capped: string[]): string[] {
  const out: string[] = []
  for (const k of KINDS) {
    if (k.id === 'store') continue
    const n = g.counts[k.id as KindId]
    if (!n) continue
    const plus = (k.id === 'video' || k.id === 'photo') && capped.includes('qads') ? '+' : ''
    out.push(`${n}${plus} ${n === 1 ? k.label.toLowerCase() : k.plural}`)
  }
  return out
}

// ─── Confirm dialog ─────────────────────────────────────────────────────────────────────────

interface Ask { text: string; ok: string; danger?: boolean; run: () => Promise<void> }

function ConfirmDialog({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const okRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    okRef.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [busy, onClose])
  return (
    <div className="gd-modal" role="presentation" onClick={() => { if (!busy) onClose() }}>
      <div className="gd-dialog q-card" role="dialog" aria-modal="true" aria-label="Confirm" onClick={(e) => e.stopPropagation()}>
        <p>{ask.text}</p>
        <div className="gd-dialog-actions">
          <button type="button" className="q-btn q-btn-gl" onClick={onClose} disabled={busy}>Cancel</button>
          <button
            ref={okRef}
            type="button"
            className={`q-btn${ask.danger ? ' gd-danger' : ''}`}
            disabled={busy}
            onClick={async () => { setBusy(true); try { await ask.run() } finally { setBusy(false); onClose() } }}
          >
            {busy ? 'Working…' : ask.ok}
          </button>
        </div>
      </div>
    </div>
  )
}

// Deleting a store: the owner types its name again (owner 2026-11-04, lib/projects/delete-confirm.ts).
// The dialog stays open on a refusal and shows why (payout pending, hosting, …) right there.
function DeleteStoreDialog({ store, onClose, onDeleted }: {
  store: { id: string; name: string }
  onClose: () => void
  onDeleted: (id: string) => void
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const ok = deleteNameMatches(typed, store.name)
  useEffect(() => {
    inputRef.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [busy, onClose])
  async function run() {
    if (!ok || busy) return
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/projects/${store.id}`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmName: typed }),
    }).catch(() => null)
    if (res?.ok) { onDeleted(store.id); return }
    const d = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    setError(d.error ?? (res ? 'Could not delete the store. Please try again.' : 'No connection. Please try again.'))
  }
  return (
    <div className="gd-modal" role="presentation" onClick={() => { if (!busy) onClose() }}>
      <form
        className="gd-dialog q-card" role="dialog" aria-modal="true" aria-labelledby="gd-del-title"
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void run() }}
      >
        <h2 id="gd-del-title" className="gd-dialog-h">Delete “{store.name}”?</h2>
        <p>The store goes offline and its code, versions and settings are removed. This cannot be undone. Export the code first if you want to keep it.</p>
        <label className="gd-confirm">
          <span>Type <b>{store.name}</b> to confirm</span>
          <input
            ref={inputRef} type="text" value={typed} onChange={(e) => { setTyped(e.target.value); setError(null) }}
            autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} disabled={busy}
            aria-invalid={typed.length > 0 && !ok}
          />
        </label>
        {error && <p className="gd-dialog-err" role="alert">{error}</p>}
        <div className="gd-dialog-actions">
          <button type="button" className="q-btn q-btn-gl" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="q-btn gd-danger" disabled={!ok || busy}>{busy ? 'Deleting…' : 'Delete store'}</button>
        </div>
      </form>
    </div>
  )
}

function AssignDialog({ assign, stores, onClose, onDone }: {
  assign: Assign
  stores: Array<{ id: string; name: string }>
  onClose: () => void
  onDone: (ok: boolean, text: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [projectId, setProjectId] = useState(stores[0]?.id ?? '')
  const selRef = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    selRef.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [busy, onClose])
  async function run() {
    setBusy(true)
    const url = assign.source === 'qads' ? `/api/qads/generations/${assign.id}/project` : `/api/qscan/${assign.id}/project`
    const res = await fetch(url, {
      method: assign.source === 'qads' ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId }),
    }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    const store = stores.find((x) => x.id === projectId)?.name ?? 'the store'
    setBusy(false)
    onDone(!!res?.ok, res?.ok ? `“${assign.title}” is now under ${store}.` : (d.error ?? 'Could not assign it.'))
  }
  return (
    <div className="gd-modal" role="presentation" onClick={() => { if (!busy) onClose() }}>
      <div className="gd-dialog q-card" role="dialog" aria-modal="true" aria-label="Assign to a store" onClick={(e) => e.stopPropagation()}>
        {stores.length === 0 ? (
          <p>You have no store to assign it to yet.</p>
        ) : (
          <>
            <p>Assign “{assign.title}” to which store? {assign.note}</p>
            <label className="gd-select gd-assign">
              <span className="sr-only">Store</span>
              <select ref={selRef} value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Store">
                {stores.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
          </>
        )}
        <div className="gd-dialog-actions">
          <button type="button" className="q-btn q-btn-gl" onClick={onClose} disabled={busy}>Cancel</button>
          {stores.length > 0 && <button type="button" className="q-btn" disabled={busy || !projectId} onClick={() => void run()}>{busy ? 'Working…' : 'Assign'}</button>}
        </div>
      </div>
    </div>
  )
}

// ─── Main ───────────────────────────────────────────────────────────────────────────────────

export function GrideetClient({ groups, page, pages, total, filters, isAgency, capped, skipped, stores: storeList, brandKitReady }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()
  const [q, setQ] = useState(filters.q ?? '')
  const [chosen, setChosen] = useState<Record<string, boolean>>({}) // cards the user opened or closed, per list
  const [ask, setAsk] = useState<Ask | null>(null)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [exporting, setExporting] = useState(false)
  const [deleted, setDeleted] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null)
  const [assign, setAssign] = useState<Assign | null>(null)

  const itemFilterOn = !!((filters.module && filters.module !== 'all')
    || (filters.kind && filters.kind !== 'all' && filters.kind !== 'store')
    || (filters.status && ['working', 'open', 'failed'].includes(filters.status))
    || filters.q)
  const anyFilter = itemFilterOn || (filters.kind && filters.kind !== 'all') || (filters.status && filters.status !== 'all')

  const setParams = useCallback((patch: Record<string, string | null>) => {
    const sp = new URLSearchParams()
    const cur: Record<string, string> = { q: filters.q ?? '', module: filters.module ?? 'all', kind: filters.kind ?? 'all', status: filters.status ?? 'all', page: String(filters.page) }
    for (const [k, v] of Object.entries({ ...cur, ...patch })) if (v && v !== 'all' && !(k === 'page' && v === '1')) sp.set(k, v)
    if (!('page' in patch)) sp.delete('page')
    const qs = sp.toString()
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: 'page' in patch }))
  }, [filters, pathname, router])

  // Search: debounced into the URL.
  useEffect(() => {
    if ((filters.q ?? '') === q.trim()) return
    const t = setTimeout(() => setParams({ q: q.trim() || null }), 350)
    return () => clearTimeout(t)
  }, [q, filters.q, setParams])

  const visible = useMemo(() => groups.filter((g) => !g.id || !deleted.has(g.id)), [groups, deleted])
  const cardKey = (g: BrandGroup) => `${viewKey(filters)}|${g.id ?? '_'}`
  const isOpen = (g: BrandGroup) => g.items.length > 0 && brandOpen(chosen[cardKey(g)], { itemFilter: itemFilterOn, only: visible.length === 1 })
  const toggleOpen = (g: BrandGroup) => setChosen((c) => ({ ...c, [cardKey(g)]: !isOpen(g) }))

  // ── Actions ──
  const refresh = () => startTransition(() => router.refresh())

  async function runAction(a: GridAction) {
    if (a.type === 'qadsDraft') {
      try { sessionStorage.setItem(QADS_DRAFT_KEY, JSON.stringify(a.payload ?? {})) } catch {}
      window.location.assign(a.href ?? '/qads')
      return
    }
    if (a.type === 'assign') {
      setAssign(a.payload as unknown as Assign)
      return
    }
    const go = async () => {
      if (a.type === 'qadsShare') {
        const p = a.payload as { generationId: string; share: boolean }
        const res = await fetch(`/api/qads/generations/${p.generationId}/share`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ share: p.share }),
        }).catch(() => null)
        const d = res ? await res.json().catch(() => ({})) : {}
        setNotice(res?.ok ? { kind: 'ok', text: p.share ? 'Shared in the community.' : 'Taken down from the community.' } : { kind: 'error', text: d.error ?? 'Could not update sharing.' })
        if (res?.ok) refresh()
      } else if (a.type === 'qgentRevert') {
        const p = a.payload as { projectId: string; actionId: string }
        const res = await fetch(`/api/projects/${p.projectId}/qgent/actions/${p.actionId}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'revert' }),
        }).catch(() => null)
        const d = res ? await res.json().catch(() => ({})) : {}
        setNotice(res?.ok ? { kind: 'ok', text: 'Undone and saved as a new draft version. Shoppers see it after you publish.' } : { kind: 'error', text: d.error ?? 'Could not undo this change.' })
        if (res?.ok) refresh()
      }
    }
    if (a.confirm) setAsk({ text: a.confirm, ok: a.label, run: go })
    else await go()
  }

  function askDelete(g: BrandGroup) {
    if (g.id) setDeleting({ id: g.id, name: g.name })
  }

  function onDeleted(id: string) {
    const name = deleting?.name ?? 'The store'
    setDeleting(null)
    setDeleted((s) => new Set([...s, id]))
    setSelected((s) => { const n = new Set(s); n.delete(id); return n })
    setNotice({ kind: 'ok', text: `“${name}” was deleted.` })
    refresh()
  }

  // ── Agency bulk export (up to AGENCY_BATCH_SIZE per ZIP, /api/export/bulk) ──
  const stores = visible.filter((g) => g.id).map((g) => g.id as string)
  const toggleSelect = (id: string) => setSelected((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else if (n.size < AGENCY_BATCH_SIZE) n.add(id)
    return n
  })
  async function bulkExport() {
    if (exporting || !selected.size) return
    setExporting(true)
    try {
      const res = await fetch('/api/export/bulk', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectIds: [...selected] }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setNotice({ kind: 'error', text: d.error ?? 'Export failed.' })
        return
      }
      const blob = await res.blob()
      const filename = (res.headers.get('Content-Disposition') ?? '').match(/filename="([^"]+)"/)?.[1] ?? 'stores.zip'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = filename; a.click()
      URL.revokeObjectURL(url)
      setSelected(new Set())
    } catch {
      setNotice({ kind: 'error', text: 'Export failed.' })
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      {/* ── Filters ── */}
      <div className="gd-filters" role="search" aria-busy={pending}>
        <label className="gd-search">
          <span className="sr-only">Search</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search stores, products, ads…"
            maxLength={100}
          />
        </label>
        <Select label="Tool" value={filters.module ?? 'all'} onChange={(v) => setParams({ module: v })}
          options={[{ id: 'all', label: 'All tools' }, ...MODULES]} />
        <Select label="Type" value={filters.kind ?? 'all'} onChange={(v) => setParams({ kind: v })}
          options={[{ id: 'all', label: 'All types' }, ...KINDS.filter((k) => k.id !== 'build').map((k) => ({ id: k.id, label: k.label }))]} />
        <Select label="Status" value={filters.status ?? 'all'} onChange={(v) => setParams({ status: v })}
          options={[{ id: 'all', label: 'Any status' }, ...STATUSES]} />
        {anyFilter && (
          <button type="button" className="gd-clear" onClick={() => { setQ(''); setParams({ q: null, module: null, kind: null, status: null }) }}>Clear</button>
        )}
        {pending && <span className="gd-pending" aria-live="polite">Loading…</span>}
      </div>

      {notice && (
        <div role="status" className="q-note gd-note" data-c={notice.kind === 'error' ? 'err' : 'ok'}>
          {notice.text}
          <button type="button" className="gd-note-x" aria-label="Dismiss" onClick={() => setNotice(null)}>✕</button>
        </div>
      )}

      {skipped.length > 0 && (
        <p className="gd-quiet">Some sources could not be read right now ({skipped.join(', ')}). What they hold is not shown.</p>
      )}

      {/* ── Agency bulk export ── */}
      {isAgency && stores.length > 0 && (
        <div className={`gd-bulk${selected.size ? ' gd-bulk-on' : ''}`}>
          <span>
            {selected.size ? `${selected.size} selected` : 'Select stores to export their code'}
            <span className="gd-dim"> · up to {AGENCY_BATCH_SIZE} per export</span>
          </span>
          <span style={{ display: 'flex', gap: 8 }}>
            {selected.size > 0 && <button type="button" className="gd-link" onClick={() => setSelected(new Set())}>Clear</button>}
            {selected.size > 0 && (
              <button type="button" className="q-btn" onClick={bulkExport} disabled={exporting}>
                {exporting ? 'Exporting…' : `Export ${selected.size} ZIP${selected.size > 1 ? 's' : ''}`}
              </button>
            )}
          </span>
        </div>
      )}

      {/* ── Brands ── */}
      {visible.length === 0 ? (
        <div className="q-card gd-none">
          <p>Nothing matches these filters.</p>
          <button type="button" className="q-btn q-btn-gl" onClick={() => { setQ(''); setParams({ q: null, module: null, kind: null, status: null }) }}>Show everything</button>
        </div>
      ) : (
        <div className="gd-grid">
          {visible.map((g) => (
            <BrandCard
              key={g.id ?? '_unassigned'}
              g={g}
              open={isOpen(g)}
              onToggle={() => toggleOpen(g)}
              capped={capped}
              isAgency={isAgency}
              selected={!!g.id && selected.has(g.id)}
              onSelect={() => g.id && toggleSelect(g.id)}
              onDelete={() => askDelete(g)}
              onAction={runAction}
              brandKitReady={brandKitReady}
            />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="gd-pager" aria-label="Pages">
          <button type="button" className="q-btn q-btn-gl" disabled={page <= 1 || pending} onClick={() => setParams({ page: String(page - 1) })}>← Newer</button>
          <span className="gd-mono">Page {page} / {pages} · {total} brands</span>
          <button type="button" className="q-btn q-btn-gl" disabled={page >= pages || pending} onClick={() => setParams({ page: String(page + 1) })}>Older →</button>
        </nav>
      )}

      {ask && <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />}
      {deleting && <DeleteStoreDialog store={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />}
      {assign && (
        <AssignDialog
          assign={assign}
          stores={storeList}
          onClose={() => setAssign(null)}
          onDone={(ok, text) => { setAssign(null); setNotice({ kind: ok ? 'ok' : 'error', text }); if (ok) refresh() }}
        />
      )}
    </>
  )
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: ReadonlyArray<{ id: string; label: string }> }) {
  return (
    <label className="gd-select">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  )
}

// ─── Brand card ─────────────────────────────────────────────────────────────────────────────

interface CardProps {
  g: BrandGroup
  open: boolean
  onToggle: () => void
  capped: string[]
  isAgency: boolean
  selected: boolean
  onSelect: () => void
  onDelete: () => void
  onAction: (a: GridAction) => void
  brandKitReady: boolean
}

// Product photos that are already Quante files (store-assets) — the kit only takes those.
const ASSETS_PREFIX = `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '')}/storage/v1/object/public/store-assets/`

function BrandCard({ g, open, onToggle, capped, isAgency, selected, onSelect, onDelete, onAction, brandKitReady }: CardProps) {
  const [shown, setShown] = useState(ITEMS_STEP)
  const [opened, setOpened] = useState(open) // the items load with the first opening and stay for the fold's animation
  if (open && !opened) setOpened(true)
  // On a wide screen an open card takes a row of its own, so the card moves: the page moves with it
  // and the button that was pressed stays under the pointer.
  const toggleRef = useRef<HTMLButtonElement>(null)
  const pressedAt = useRef<number | null>(null)
  const stay = useCallback(() => {
    const b = toggleRef.current
    if (!b || pressedAt.current === null) return
    const by = b.getBoundingClientRect().top - pressedAt.current
    if (Math.abs(by) >= 1) b.closest('main')?.scrollBy({ top: by, behavior: 'instant' })
  }, [])
  useLayoutEffect(stay, [open, stay])
  const [kitOpen, setKitOpen] = useState(false)
  const [agentsOpen, setAgentsOpen] = useState(false)
  const [feedsOpen, setFeedsOpen] = useState(false)
  const [kit, setKit] = useState<BrandKit | undefined>(g.meta.kit)
  const kitId = `gd-kit-${g.id ?? 'unassigned'}`
  const agentsId = `gd-agents-${g.id ?? 'unassigned'}`
  const feedsId = `gd-feeds-${g.id ?? 'unassigned'}`
  const kitCount = kit ? kit.photos.length : 0
  const kitTexts = kit ? Object.values(kit.texts).filter(Boolean).length : 0
  const store = !!g.id
  const state = g.meta.state
  const counts = countsLine(g, capped)
  const itemsId = `gd-items-${g.id ?? 'unassigned'}`
  const t = g.meta.theme
  const photo = t?.image ?? g.items.find((i) => i.kind === 'product' && i.thumb)?.thumb?.src

  return (
    <article className={`gd-brand q-card${open ? ' gd-open' : ''}${selected ? ' gd-selected' : ''}`} aria-label={g.name}
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && e.propertyName === 'grid-column-start') stay() }}>
      <div className="gd-brand-main">
        {/* Store preview: its own colours and logo / first product photo (config.design, data/products.ts). */}
        {store ? (
          <Link href={`/project/${g.id}`} className="gd-thumb" aria-hidden="true" tabIndex={-1}
            style={t ? { background: t.bg, color: t.text } : undefined}>
            <span className="gd-thumb-bar" style={t?.accent ? { background: t.accent } : undefined} />
            <span className="gd-thumb-name">{g.name}</span>
            <span className="gd-thumb-cta" style={t?.accent ? { background: t.accent } : undefined} />
            {photo && <GridImage src={photo} alt="" />}
          </Link>
        ) : (
          <div className="gd-thumb gd-thumb-none" aria-hidden="true"><Bag size={104} /></div>
        )}

        <div className="gd-brand-info">
          <div className="gd-brand-meta">
            {store && state && <span className="q-tag" data-c={STATE_COLOR[state]}>{STATE_LABEL[state]}</span>}
            {!store && <span className="q-tag">Not linked to a store</span>}
            {g.meta.hosting && <span className="q-tag">Hosting</span>}
            {store && g.meta.live && g.meta.live.toShip > 0 && <span className="q-tag" data-c="pink">{g.meta.live.toShip} to ship</span>}
            {store && g.meta.live?.build === 'failed' && <span className="q-tag" data-c="red">Build failed</span>}
            {store && g.meta.live?.build === 'running' && <span className="q-tag">Building…</span>}
          </div>
          <div className="gd-brand-title">
            <h2>{store ? <Link href={`/project/${g.id}`}>{g.name}</Link> : g.name}</h2>
            {isAgency && store && (
              <label className="gd-check">
                <input type="checkbox" checked={selected} onChange={onSelect} aria-label={`Select ${g.name} for export`} />
              </label>
            )}
          </div>
          {g.meta.domain && (
            <a className="gd-domain" href={`https://${g.meta.domain}`} target="_blank" rel="noopener noreferrer">{g.meta.domain} ↗</a>
          )}
          <p className="gd-counts">
            {counts.length > 0 ? counts.join(', ') : store ? 'No products, ads or imports yet' : 'Nothing here'}
            {g.lastActivity && <span> · {timeAgo(g.lastActivity)}</span>}
          </p>
          {store && g.meta.live && (g.meta.live.paidOrders > 0 || state === 'live' || state === 'changes') && (
            <p className="gd-counts">
              {g.meta.live.paidOrders > 0
                ? <>{g.meta.live.paidOrders} paid order{g.meta.live.paidOrders === 1 ? '' : 's'}, <strong>{g.meta.live.revenue.map(money).join(' + ')}</strong> in {LIVE_DAYS} days</>
                : `No paid orders in ${LIVE_DAYS} days`}
            </p>
          )}
          {store && g.meta.adSales && g.meta.adSales.orders > 0 && (
            <p className="gd-counts">
              From ad links: {g.meta.adSales.orders} order{g.meta.adSales.orders === 1 ? '' : 's'}, <strong>{g.meta.adSales.revenue.map(money).join(' + ')}</strong>
            </p>
          )}
          {store && kit && (kitCount > 0 || kitTexts > 0 || kit.logoUrl) && (
            <p className="gd-counts">Brand kit: {[kit.logoUrl ? 'logo' : null, kitCount ? `${kitCount} photo${kitCount === 1 ? '' : 's'}` : null, kitTexts ? `${kitTexts} text${kitTexts === 1 ? '' : 's'}` : null].filter(Boolean).join(', ')}</p>
          )}
        </div>
      </div>

      {store && g.meta.tips && g.meta.tips.length > 0 && (
        <ul className="gd-tips" aria-label={`Next steps for ${g.name}`}>
          {g.meta.tips.slice(0, MAX_TIPS).map((tip) => (
            <li key={tip.id} className="gd-tip">
              <span className="gd-tip-text">{tip.text}</span>
              <ActionButton a={tip.action} onAction={onAction} />
            </li>
          ))}
        </ul>
      )}

      {(store || g.items.length > 0) && (
        <div className="gd-brand-actions">
          {store && <Link href={`/project/${g.id}`} className="q-btn">Open in Studio</Link>}
          {store && state === 'changes' && <Link href={`/project/${g.id}?tab=publish`} className="q-btn q-btn-gl">Publish</Link>}
          {g.items.length > 0 && (
            <button ref={toggleRef} type="button" className="q-btn q-btn-gl" aria-expanded={open} aria-controls={itemsId}
              onClick={(e) => { pressedAt.current = e.currentTarget.getBoundingClientRect().top; onToggle() }}>
              {open ? 'Hide items' : `Show ${g.items.length} item${g.items.length === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      )}
      {store && (
        <div className="gd-tools">
          <Link href={`/project/${g.id}?tab=qgent`}>Code review</Link>
          <Link href={`/qads?mode=plan&project=${g.id}`}>Plan ads</Link>
          <button type="button" aria-expanded={kitOpen} aria-controls={kitId} onClick={() => setKitOpen((v) => !v)}>Brand kit</button>
          <button type="button" aria-expanded={agentsOpen} aria-controls={agentsId} onClick={() => setAgentsOpen((v) => !v)}>AI agents</button>
          <button type="button" aria-expanded={feedsOpen} aria-controls={feedsId} onClick={() => setFeedsOpen((v) => !v)}>Product feeds</button>
          <Link href={`/project/${g.id}?tab=publish`}>{state === 'draft' ? 'Go live' : 'Hosting and export'}</Link>
          <button type="button" className="gd-del" onClick={onDelete}>Delete</button>
        </div>
      )}

      {kitOpen && store && (
        <div id={kitId}>
          {brandKitReady && kit ? (
            <BrandKitPanel
              projectId={g.id!}
              name={g.name}
              kit={kit}
              theme={t}
              suggestions={g.items.filter((i) => i.kind === 'product' && i.thumb?.src.startsWith(ASSETS_PREFIX)).map((i) => i.thumb!.src)}
              onSaved={setKit}
            />
          ) : (
            <p className="gd-kit gd-quiet">The brand kit is not set up yet. It appears here once the database update has run.</p>
          )}
        </div>
      )}

      {agentsOpen && store && (
        <div id={agentsId}>
          <AgentShopPanel projectId={g.id!} name={g.name} />
        </div>
      )}

      {feedsOpen && store && (
        <div id={feedsId}>
          <FeedsPanel projectId={g.id!} name={g.name} />
        </div>
      )}

      {g.items.length > 0 && (
        <div id={itemsId} className="gd-fold" data-open={open} inert={!open}>
          <div className="gd-fold-in">
            {opened && (
              <div className="gd-items">
                {g.items.slice(0, shown).map((it) => <ItemCard key={it.id} it={it} onAction={onAction} />)}
                {g.items.length > shown && (
                  <button type="button" className="q-btn q-btn-gl gd-more" onClick={() => setShown((n) => n + ITEMS_STEP)}>
                    Show more ({g.items.length - shown})
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  )
}

// ─── Item card ──────────────────────────────────────────────────────────────────────────────

function ActionButton({ a, primary, onAction }: { a: GridAction; primary?: boolean; onAction: (a: GridAction) => void }) {
  const cls = primary ? 'q-btn q-btn-gl q-btn-s' : 'gd-link'
  if (a.type === 'link') return <Link href={a.href!} className={cls}>{a.label}</Link>
  if (a.type === 'download') return <a href={a.href} className={cls} download rel="noopener">{a.label}</a>
  return <button type="button" className={cls} onClick={() => onAction(a)}>{a.label}</button>
}

function ItemCard({ it, onAction }: { it: GridItem; onAction: (a: GridAction) => void }) {
  const Icon = KIND_ICON[it.kind]
  return (
    <div className={`gd-item gd-k-${it.kind}`}>
      <div className="gd-item-thumb">
        {it.thumb?.type === 'video' ? <GridVideo src={it.thumb.src} label={it.title} />
          : it.thumb ? <GridImage src={it.thumb.src} alt="" />
          : <span className="gd-item-icon" aria-hidden="true"><Icon strokeWidth={1.6} /></span>}
        <span className="gd-item-mod">{MODULE_LABEL[it.module]}</span>
      </div>
      <div className="gd-item-body">
        <p className="gd-item-title" title={it.title}>{it.title}</p>
        {it.subtitle && <p className="gd-item-sub">{it.subtitle}</p>}
        {it.sales && it.sales.orders > 0 && (
          <p className="gd-item-sales">{it.sales.orders} order{it.sales.orders === 1 ? '' : 's'} · {it.sales.revenue.map(money).join(' + ')} <span>from this ad</span></p>
        )}
        <p className="gd-item-status">
          <span className={`gd-dot gd-s-${it.status}`} aria-hidden="true" />{it.statusLabel}
          <span className="gd-dim">{timeAgo(it.updatedAt)}</span>
        </p>
        <div className="gd-item-actions">
          <ActionButton a={it.primaryAction} primary onAction={onAction} />
          {it.actions.map((a) => <ActionButton key={a.label} a={a} onAction={onAction} />)}
        </div>
      </div>
    </div>
  )
}
