'use client'

// Studio → Settings → Market & language → Languages for shoppers (CLAUDE.md §13zh): which languages
// the store offers in its top bar. The store's main language is always on; the cart, checkout, cookie
// banner and legal pages come in every language word for word, the store's own texts and products are
// translated once by AI on the platform and kept. Saved with PUT /api/projects/[id]/languages; the
// live store reads the choice at run time (no rebuild).

import { useCallback, useEffect, useRef, useState } from 'react'
import { STORE_LANGS, STORE_LANG_NAMES, type StoreLang } from '@/lib/store-template/i18n-strings'

const ENGLISH_NAMES: Record<StoreLang, string> = { en: 'English', cs: 'Czech', sk: 'Slovak', de: 'German', fr: 'French' }

interface StoreState { live: boolean; liveVersion: number | null; outdated: boolean; building: boolean; canUpdate: boolean }
interface JobState {
  status: 'idle' | 'running' | 'done' | 'failed'
  missing: number
  error: string | null
  corpusSize: number
  finishedAt: string | null
  sentThisMonth: number
  monthlyCap: number
}
interface Data {
  ready: boolean
  main: StoreLang
  settings: { languages: StoreLang[] }
  offered: StoreLang[]
  store: StoreState | null
  job: JobState | null
  translated: Partial<Record<StoreLang, number>>
}

interface Props {
  projectId: string
  onUpdateStore?: () => void
  updating?: boolean
}

const note: React.CSSProperties = { fontSize: 11, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.55 }
const chip = (tone: 'ok' | 'off' | 'warn' | 'info'): React.CSSProperties => ({
  fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 4, whiteSpace: 'nowrap', letterSpacing: '.02em',
  background: tone === 'ok' ? 'rgb(var(--q-ok-rgb) / .12)' : tone === 'warn' ? 'rgb(var(--q-warn-rgb) / .14)' : tone === 'info' ? 'rgb(var(--q-acc-rgb) / .1)' : 'rgb(var(--q-ink-rgb) / .06)',
  color: tone === 'ok' ? 'var(--q-ok-text)' : tone === 'warn' ? 'var(--q-warn-text)' : tone === 'info' ? 'var(--q-acc-text)' : 'var(--q-fg3)',
})

function when(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function LanguagesPanel({ projectId, onUpdateStore, updating }: Props) {
  const [data, setData] = useState<Data | null>(null)
  const [loadError, setLoadError] = useState('')
  const [picked, setPicked] = useState<StoreLang[]>([])
  const [saving, setSaving] = useState(false)
  const [starting, setStarting] = useState(false)
  const [msg, setMsg] = useState('')
  const [watchUntil, setWatchUntil] = useState(0)
  const alive = useRef(true)

  // Reads the panel's data; never sets state itself (the effects set it from a callback).
  const fetchLanguages = useCallback(async (): Promise<Data | string> => {
    const failed = 'Could not load the languages. Reload the page to try again.'
    try {
      const r = await fetch(`/api/projects/${projectId}/languages`, { cache: 'no-store' })
      const d = (await r.json().catch(() => null)) as (Data & { error?: string }) | null
      return r.ok && d ? d : (d?.error ?? failed)
    } catch {
      return failed
    }
  }, [projectId])

  // keepPicked: a refresh while the merchant may be ticking boxes — keep their choice, and a
  // passing network error keeps the last good data instead of replacing the panel.
  const show = useCallback((res: Data | string, keepPicked: boolean) => {
    if (!alive.current) return
    if (typeof res === 'string') {
      if (!keepPicked) setLoadError(res)
      return
    }
    setLoadError('')
    setData(res)
    if (!keepPicked) setPicked(res.offered)
  }, [])

  const load = useCallback(async (keepPicked: boolean) => show(await fetchLanguages(), keepPicked), [fetchLanguages, show])

  useEffect(() => {
    alive.current = true
    fetchLanguages().then((res) => show(res, false))
    return () => { alive.current = false }
  }, [fetchLanguages, show])

  // While a translation runs (or was just asked for), look again every few seconds.
  const running = data?.job?.status === 'running'
  useEffect(() => {
    if (!running && Date.now() > watchUntil) return
    const t = window.setTimeout(() => void load(true), 5000)
    return () => window.clearTimeout(t)
  }, [running, watchUntil, data, load])

  if (loadError) return <p style={{ ...note, color: 'var(--q-danger-text)' }}>{loadError}</p>
  if (!data) return <p style={{ ...note, padding: '1.5rem 0', textAlign: 'center' }}>Loading languages…</p>

  const main = data.main
  const savedSet = new Set(data.offered)
  const dirty = picked.length !== data.offered.length || picked.some((l) => !savedSet.has(l))
  const ordered: StoreLang[] = [main, ...STORE_LANGS.filter((l) => l !== main)]
  const corpus = data.job?.corpusSize ?? 0

  function toggle(l: StoreLang) {
    if (l === main) return
    setMsg('')
    setPicked((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]))
  }

  async function save() {
    setSaving(true)
    setMsg('')
    try {
      const res = await fetch(`/api/projects/${projectId}/languages`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ languages: picked }),
      })
      const d = (await res.json().catch(() => null)) as { settings?: unknown; error?: string } | null
      if (!res.ok || !d?.settings) {
        setMsg(`Failed to save${d?.error ? `: ${d.error}` : '.'}`)
        return
      }
      const others = picked.filter((l) => l !== main)
      setMsg(others.length
        ? `Saved. Shoppers can switch to ${others.map((l) => ENGLISH_NAMES[l]).join(', ')} in the store's top bar within about 5 minutes. New texts are being translated now.`
        : 'Saved. The store shows only its main language — the switcher is hidden.')
      setWatchUntil(Date.now() + 3 * 60_000)
      await load(false)
    } catch {
      setMsg('Failed to save. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  async function translateNow() {
    setStarting(true)
    setMsg('')
    try {
      const res = await fetch(`/api/projects/${projectId}/languages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'translate' }),
      })
      const d = (await res.json().catch(() => null)) as { started?: boolean; running?: boolean; error?: string } | null
      if (!res.ok) {
        setMsg(d?.error ?? 'Could not start. Try again in a moment.')
        return
      }
      setMsg(d?.running ? 'A translation is already running.' : 'Translating your texts — this takes a minute or two.')
      setWatchUntil(Date.now() + 3 * 60_000)
      window.setTimeout(() => void load(true), 2500)
    } catch {
      setMsg('Could not start. Check your connection and try again.')
    } finally {
      setStarting(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, borderTop: '1px solid rgb(var(--q-ink-rgb) / .08)', paddingTop: 16 }}>
      <div>
        <p style={{ fontSize: 13, fontWeight: 600, margin: '0 0 4px', color: 'var(--q-fg)' }}>Languages for shoppers</p>
        <p style={note}>
          Shoppers pick the language in your store&apos;s top bar. Your store is written in {ENGLISH_NAMES[main]}; the cart,
          checkout, cookie banner and legal pages come in every language as written by people, and your own texts and products
          are translated once by AI and kept. Free.
        </p>
      </div>

      <Notice data={data} onUpdateStore={onUpdateStore} updating={updating} />

      <SwitcherPicture main={main} offered={ordered.filter((l) => picked.includes(l))} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {ordered.map((l) => {
          const on = picked.includes(l)
          const isMain = l === main
          const count = data.translated[l] ?? 0
          const status = isMain
            ? <span style={chip('info')}>Main language</span>
            : !savedSet.has(l)
              ? <span style={chip('off')}>{on ? 'Not saved' : 'Off'}</span>
              : corpus === 0
                ? <span style={chip('off')}>Waiting for the first translation</span>
                : count >= corpus
                  ? <span style={chip('ok')}>All {corpus} texts translated</span>
                  : <span style={chip(running ? 'info' : 'warn')}>{running ? 'Translating… ' : ''}{Math.min(count, corpus)} of {corpus} texts</span>
          return (
            <label
              key={l}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, cursor: isMain ? 'default' : 'pointer',
                border: `1px solid ${on ? 'rgb(var(--q-acc-rgb) / .28)' : 'rgb(var(--q-ink-rgb) / .1)'}`,
                background: on ? 'rgb(var(--q-acc-rgb) / .05)' : 'transparent',
              }}
            >
              <input type="checkbox" checked={on} disabled={isMain || !data.ready} onChange={() => toggle(l)} style={{ accentColor: 'var(--q-acc)' }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--q-fg)', minWidth: 22, fontFamily: 'var(--q-mono)' }}>{l.toUpperCase()}</span>
              <span style={{ fontSize: 12, color: 'var(--q-fg)', flex: 1 }}>
                {STORE_LANG_NAMES[l]} <span style={{ color: 'var(--q-fg3)' }}>· {ENGLISH_NAMES[l]}</span>
              </span>
              {status}
            </label>
          )
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button
          onClick={() => void save()}
          disabled={saving || !dirty || !data.ready}
          style={{
            padding: '0.5rem 0.9rem', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', border: 'none', borderRadius: 6,
            fontSize: 12, fontWeight: 600, cursor: saving || !dirty || !data.ready ? 'default' : 'pointer', opacity: saving || !dirty || !data.ready ? 0.55 : 1,
          }}
        >
          {saving ? 'Saving…' : 'Save languages'}
        </button>
        <button
          onClick={() => void translateNow()}
          disabled={starting || running || !data.ready || data.offered.length < 2}
          style={{
            padding: '0.5rem 0.75rem', background: 'transparent', color: 'var(--q-fg2)', border: '1px solid rgb(var(--q-ink-rgb) / .14)', borderRadius: 6,
            fontSize: 12, cursor: starting || running || !data.ready || data.offered.length < 2 ? 'default' : 'pointer',
            opacity: starting || running || !data.ready || data.offered.length < 2 ? 0.55 : 1,
          }}
        >
          {running ? 'Translating…' : starting ? 'Starting…' : 'Translate new texts now'}
        </button>
        {msg && <p role="status" style={{ ...note, color: /^(Failed|Could not)/.test(msg) ? 'var(--q-danger-text)' : 'var(--q-fg2)', flex: '1 1 220px' }}>{msg}</p>}
      </div>

      <JobLine job={data.job} />

      <ul style={{ ...note, paddingLeft: 16, listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <li>New texts and products are translated by themselves within minutes after you publish; the button does it right away.</li>
        <li>The order button says the order means paying in every language (as Czech and EU law ask), and the contract can be concluded in each language you offer.</li>
        <li>Legal pages are written from your business info in each language — under Czech law when your business is in the Czech Republic.</li>
        <li>Search engines index the main language: the other languages are put in by the shopper&apos;s browser.</li>
      </ul>
    </div>
  )
}

function Notice({ data, onUpdateStore, updating }: { data: Data; onUpdateStore?: () => void; updating?: boolean }) {
  const box = (tone: 'warn' | 'info'): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 8,
    background: tone === 'warn' ? 'rgb(var(--q-warn-rgb) / .08)' : 'rgb(var(--q-acc-rgb) / .05)',
    border: `1px solid ${tone === 'warn' ? 'rgb(var(--q-warn-rgb) / .25)' : 'rgb(var(--q-acc-rgb) / .16)'}`,
  })
  if (!data.ready) {
    return (
      <div style={box('warn')}>
        <p style={{ ...note, color: 'var(--q-warn-text)', flex: 1 }}>Languages are not set up on the server yet (a database update is pending). Until then the store shows its main language only.</p>
      </div>
    )
  }
  const store = data.store
  if (!store || !store.live) {
    return (
      <div style={box('info')}>
        <p style={{ ...note, flex: 1 }}>Your store is not published yet. Pick the languages now — the switcher shows on the published store.</p>
      </div>
    )
  }
  if (store.building) {
    return (
      <div style={box('info')}>
        <p style={{ ...note, flex: 1 }}>Your store is being updated. The language switcher is on once the build is live.</p>
      </div>
    )
  }
  if (store.outdated) {
    return (
      <div style={box('warn')}>
        <p style={{ ...note, color: 'var(--q-fg2)', flex: '1 1 260px' }}>
          Your live store runs an older version without the language switcher. The free store update brings it — your content
          stays the same. Otherwise it updates by itself overnight.
        </p>
        {onUpdateStore && store.canUpdate && (
          <button
            onClick={onUpdateStore}
            disabled={updating}
            style={{ fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 6, border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: updating ? 'default' : 'pointer', opacity: updating ? 0.6 : 1 }}
          >
            {updating ? 'Updating…' : 'Update now'}
          </button>
        )}
      </div>
    )
  }
  return null
}

function JobLine({ job }: { job: JobState | null }) {
  if (!job) return null
  let text = ''
  let tone: 'ok' | 'warn' | 'info' = 'info'
  if (job.status === 'running') text = 'Translating your texts now…'
  else if (job.error === 'monthly_cap') {
    tone = 'warn'
    text = `The monthly translation limit is reached (${job.monthlyCap.toLocaleString()} texts). ${job.missing} text${job.missing === 1 ? '' : 's'} will be translated next month; until then they show in the main language.`
  } else if (job.status === 'failed') {
    tone = 'warn'
    text = 'The last translation did not finish. It is tried again by itself within minutes.'
  } else if (job.status === 'idle' && job.missing > 0) text = `${job.missing} text${job.missing === 1 ? '' : 's'} still to translate — it goes on by itself.`
  else if (job.finishedAt) {
    tone = 'ok'
    text = `Up to date · last translated ${when(job.finishedAt)}.`
  }
  if (!text) return null
  return <p style={{ ...note, color: tone === 'warn' ? 'var(--q-warn-text)' : tone === 'ok' ? 'var(--q-ok-text)' : 'var(--q-fg2)' }}>{text}</p>
}

/** What shoppers see: the store's top bar with the language menu open. */
function SwitcherPicture({ main, offered }: { main: StoreLang; offered: StoreLang[] }) {
  const list = offered.length ? offered : [main]
  return (
    <div aria-hidden="true" style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .03)', padding: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', borderRadius: 7, background: 'var(--q-bg)', border: '1px solid rgb(var(--q-ink-rgb) / .08)' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--q-fg)' }}>Your store</span>
        <span style={{ flex: 1, display: 'flex', gap: 10, justifyContent: 'center' }}>
          {[48, 36, 42].map((w, i) => <span key={i} style={{ width: w, height: 6, borderRadius: 3, background: 'rgb(var(--q-ink-rgb) / .12)' }} />)}
        </span>
        <span style={{ position: 'relative', fontSize: 10, fontWeight: 700, color: 'var(--q-fg)', padding: '3px 7px', borderRadius: 5, border: '1px solid rgb(var(--q-acc-rgb) / .35)', fontFamily: 'var(--q-mono)' }}>
          {list.length > 1 ? `${main.toUpperCase()} ▾` : main.toUpperCase()}
        </span>
        <span style={{ width: 14, height: 14, borderRadius: 4, border: '1.5px solid rgb(var(--q-ink-rgb) / .35)' }} />
      </div>
      {list.length > 1 ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
          <div style={{ minWidth: 150, borderRadius: 7, background: 'var(--q-bg)', border: '1px solid rgb(var(--q-ink-rgb) / .1)', padding: 4, boxShadow: '0 6px 18px rgba(0,0,0,.12)' }}>
            {list.map((l) => (
              <div key={l} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 8px', borderRadius: 5, fontSize: 11, fontWeight: l === main ? 700 : 500, color: 'var(--q-fg)', background: l === main ? 'rgb(var(--q-ink-rgb) / .05)' : 'transparent' }}>
                <span>{STORE_LANG_NAMES[l]}</span>
                <span style={{ fontSize: 9, color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)' }}>{l === main ? '✓' : l.toUpperCase()}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p style={{ ...note, marginTop: 6, textAlign: 'right' }}>With one language the switcher stays hidden.</p>
      )}
    </div>
  )
}
