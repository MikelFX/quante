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

function when(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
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

  if (loadError) return <p className="q-note" data-c="err">{loadError}</p>
  if (!data) return <div className="st-ghosts" aria-label="Loading"><i /><i /></div>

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
        ? `Saved. In about 5 minutes shoppers can switch to ${others.map((l) => ENGLISH_NAMES[l]).join(', ')}. We are translating your texts now.`
        : 'Saved. The store speaks its main language only, so there is no switcher.')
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
      setMsg(d?.running ? 'A translation is already running.' : 'We are translating your texts. It takes a minute or two.')
      setWatchUntil(Date.now() + 3 * 60_000)
      window.setTimeout(() => void load(true), 2500)
    } catch {
      setMsg('Could not start. Check your connection and try again.')
    } finally {
      setStarting(false)
    }
  }

  return (
    <>
      <section className="st-card">
        <h2 className="q-h2">More languages for your shoppers</h2>
        <p className="st-dim">
          They pick one in your store&apos;s top bar. Your store is written in {ENGLISH_NAMES[main]}. The cart, the cookie
          question and the legal pages are ready in all of them, your own texts are translated once and kept. It is free.
        </p>

        <Notice data={data} onUpdateStore={onUpdateStore} updating={updating} />

        <div className="st-langs">
          <ul className="st-ways">
            {ordered.map((l) => {
              const on = picked.includes(l)
              const isMain = l === main
              const count = data.translated[l] ?? 0
              return (
                <li key={l} data-on={on || undefined}>
                  <label className="st-check">
                    <input type="checkbox" checked={on} disabled={isMain || !data.ready} onChange={() => toggle(l)} />
                    {STORE_LANG_NAMES[l]}
                  </label>
                  {isMain
                    ? <span className="q-tag">Main language</span>
                    : !savedSet.has(l)
                      ? on ? <span className="q-tag" data-c="yellow">Not saved</span> : null
                      : corpus === 0
                        ? <span className="q-tag">Not translated yet</span>
                        : count >= corpus
                          ? <span className="q-tag" data-c="green">All {corpus} texts done</span>
                          : <span className="q-tag" data-c={running ? 'blue' : 'yellow'}>{Math.min(count, corpus)} of {corpus} texts</span>}
                </li>
              )
            })}
          </ul>
          <SwitcherPicture main={main} offered={ordered.filter((l) => picked.includes(l))} />
        </div>

        <div className="st-end">
          <button onClick={() => void save()} disabled={saving || !dirty || !data.ready} className="q-btn">{saving ? 'Saving…' : 'Save'}</button>
          <button onClick={() => void translateNow()} disabled={starting || running || !data.ready || data.offered.length < 2} className="q-btn q-btn-gl">
            {running ? 'Translating…' : starting ? 'One moment…' : 'Translate new texts now'}
          </button>
        </div>
        {msg && <p role="status" className="q-note" data-c={/^(Failed|Could not)/.test(msg) ? 'err' : 'ok'}>{msg}</p>}
        <JobLine job={data.job} />
      </section>

      <section className="st-card" data-c="lilac">
        <h2 className="q-h3">Good to know</h2>
        <ul className="st-points">
          <li>New products are translated by themselves a few minutes after you publish.</li>
          <li>The order button says that ordering means paying, in every language. Czech and EU law ask for it.</li>
          <li>Legal pages follow Czech law when your business is in Czechia.</li>
          <li>Google sees your store in its main language.</li>
        </ul>
      </section>
    </>
  )
}

function Notice({ data, onUpdateStore, updating }: { data: Data; onUpdateStore?: () => void; updating?: boolean }) {
  if (!data.ready) return <p className="q-note" data-c="warn">Languages are not ready on our side yet. Until then your store speaks its main language.</p>
  const store = data.store
  if (!store || !store.live) return <p className="q-note">Your store is not live yet. Pick the languages now, the switcher shows once it is.</p>
  if (store.building) return <p className="q-note">We are updating your store. The switcher is there when it finishes.</p>
  if (store.outdated) {
    return (
      <div className="q-note q-row" data-c="warn">
        <span>Your store needs a free update for the switcher. Your content stays as it is, and it happens by itself overnight.</span>
        {onUpdateStore && store.canUpdate && <button onClick={onUpdateStore} disabled={updating} className="q-btn q-btn-gl q-btn-s">{updating ? 'Updating…' : 'Update now'}</button>}
      </div>
    )
  }
  return null
}

function JobLine({ job }: { job: JobState | null }) {
  if (!job) return null
  const texts = `${job.missing} text${job.missing === 1 ? '' : 's'}`
  let text = ''
  let warn = false
  if (job.status === 'running') text = 'We are translating your texts…'
  else if (job.error === 'monthly_cap') {
    warn = true
    text = `This month's limit of ${job.monthlyCap.toLocaleString('en-US')} texts is used up. ${texts} wait for next month and show in the main language until then.`
  } else if (job.status === 'failed') {
    warn = true
    text = 'The last translation did not finish. We try again in a few minutes.'
  } else if (job.status === 'idle' && job.missing > 0) text = `${texts} left. It goes on by itself.`
  else if (job.finishedAt) text = `Everything is translated, last time ${when(job.finishedAt)}.`
  if (!text) return null
  return warn ? <p className="q-note" data-c="warn">{text}</p> : <p className="st-dim">{text}</p>
}

/** What shoppers see: the store's top bar with the language menu open. */
function SwitcherPicture({ main, offered }: { main: StoreLang; offered: StoreLang[] }) {
  const list = offered.length ? offered : [main]
  return (
    <div aria-hidden="true" className="st-langpic">
      <div><b>Your store</b><i /><i /><i /><em>{main.toUpperCase()}</em></div>
      {list.length > 1
        ? <ul>{list.map((l) => <li key={l} data-on={l === main || undefined}>{STORE_LANG_NAMES[l]}</li>)}</ul>
        : <p>One language, no switcher.</p>}
    </div>
  )
}
