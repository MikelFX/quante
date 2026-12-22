'use client'

// Studio → Settings → Ads & tracking (CLAUDE.md §13zf): the public ids of the store's ad networks
// (Meta, TikTok, Google Analytics 4, Google Ads, Sklik). Saved on the platform
// (PUT /api/projects/[id]/marketing); the live store reads them at run time and loads a network only
// for visitors who allowed it in the store's cookie banner. Every field takes the bare id or the
// network's whole pasted code (the id is taken out of it here and again on the server).

import { useEffect, useState } from 'react'
import {
  EVENT_TABLE,
  MARKETING_KEYS,
  NETWORK_GUIDE,
  extractIds,
  type MarketingKey,
  type NetworkGuide,
} from '@/lib/marketing/model'

type Form = Record<MarketingKey, string>
const EMPTY: Form = { meta: '', tiktok: '', ga4: '', googleAds: '', googleAdsLabel: '', sklik: '' }

interface StoreState { live: boolean; liveVersion: number | null; outdated: boolean; building: boolean; canUpdate: boolean }

interface Props {
  projectId: string
  /** The Studio's free store update (same as its "Update now" strip). */
  onUpdateStore?: () => void
  updating?: boolean
}

function toForm(raw: unknown): Form {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const out = { ...EMPTY }
  for (const k of MARKETING_KEYS) if (typeof r[k] === 'string') out[k] = r[k] as string
  return out
}

const NAMES: Record<MarketingKey, string> = {
  meta: 'Meta pixel', tiktok: 'TikTok pixel', ga4: 'Google Analytics', googleAds: 'Google Ads', googleAdsLabel: 'conversion label', sklik: 'Sklik',
}

export function MarketingPanel({ projectId, onUpdateStore, updating }: Props) {
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [ready, setReady] = useState(true)
  const [store, setStore] = useState<StoreState | null>(null)
  const [saved, setSaved] = useState<Form>(EMPTY)
  const [form, setForm] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<MarketingKey, string>>>({})
  const [guide, setGuide] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let alive = true
    fetch(`/api/projects/${projectId}/marketing`, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => null) as { ready?: boolean; settings?: unknown; store?: StoreState; error?: string } | null
        if (!alive) return
        if (!r.ok || !d) {
          setLoadError(d?.error ?? 'Could not load the settings. Reload the page to try again.')
        } else {
          const s = toForm(d.settings)
          setSaved(s)
          setForm(s)
          setReady(d.ready !== false)
          setStore(d.store ?? null)
        }
        setLoaded(true)
      })
      .catch(() => {
        if (!alive) return
        setLoadError('Could not load the settings. Reload the page to try again.')
        setLoaded(true)
      })
    return () => { alive = false }
  }, [projectId])

  const dirty = MARKETING_KEYS.some((k) => form[k].trim() !== saved[k])

  function set(key: MarketingKey, value: string) {
    setMsg('')
    setErrors((e) => ({ ...e, [key]: undefined }))
    // "AW-123456789/AbC-D_efG12" (Google's send_to) fills both Google Ads fields.
    const sendTo = key === 'googleAds' ? /^\s*'?(AW-\d{6,14})\/([A-Za-z0-9_-]{4,64})'?\s*$/i.exec(value) : null
    if (sendTo) {
      setForm((f) => ({ ...f, googleAds: sendTo[1].toUpperCase(), googleAdsLabel: sendTo[2] }))
      return
    }
    setForm((f) => ({ ...f, [key]: value }))
  }

  // Pasted base code or event snippet: take the ids out of it (also the other networks' when the
  // snippet carries them, e.g. one Google tag with G- and AW-).
  function paste(key: MarketingKey, e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text')
    if (!text || text.length < 40) return
    const found = extractIds(text)
    const keys = Object.keys(found) as MarketingKey[]
    if (!keys.length) return
    e.preventDefault()
    setForm((f) => {
      const next = { ...f }
      for (const k of keys) if (k === key || !f[k].trim()) next[k] = found[k] as string
      return next
    })
    setErrors({})
    setMsg(`Found in the pasted code: ${keys.map((k) => `${NAMES[k]} ${found[k]}`).join(', ')}. Save to switch it on.`)
  }

  async function save() {
    setSaving(true)
    setMsg('')
    setErrors({})
    try {
      const body = Object.fromEntries(MARKETING_KEYS.map((k) => [k, form[k].trim()]))
      const res = await fetch(`/api/projects/${projectId}/marketing`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const d = await res.json().catch(() => null) as { settings?: unknown; errors?: Partial<Record<MarketingKey, string>>; error?: string } | null
      if (res.status === 400 && d?.errors) {
        setErrors(d.errors)
        setMsg('Nothing was saved. Check the marked field.')
        return
      }
      if (!res.ok || !d?.settings) {
        setMsg(`Failed to save${d?.error ? `: ${d.error}` : '.'}`)
        return
      }
      const s = toForm(d.settings)
      setSaved(s)
      setForm(s)
      const on = NETWORK_GUIDE.filter((g) => s[g.key]).map((g) => g.name)
      setMsg(on.length
        ? `Saved. ${on.join(', ')} ${on.length === 1 ? 'starts' : 'start'} in about 5 minutes, for visitors who say yes.`
        : 'Saved. Nothing is switched on.')
    } catch {
      setMsg('Failed to save. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  if (!loaded) return <div className="st-ghosts" aria-label="Loading"><i /><i /><i /></div>
  if (loadError) return <p className="q-note" data-c="err">{loadError}</p>

  return (
    <>
      <p className="q-sub">See which ads bring orders. Paste the number a network gives you, or its whole code. We take the number out of it.</p>

      <StoreNotice ready={ready} store={store} onUpdateStore={onUpdateStore} updating={updating} />

      <div className="st-pair">
        {NETWORK_GUIDE.map((g) => (
          <NetworkCard
            key={g.key}
            g={g}
            form={form}
            saved={saved}
            errors={errors}
            open={guide === g.key}
            onToggle={() => setGuide((cur) => (cur === g.key ? null : g.key))}
            onChange={set}
            onPaste={paste}
          />
        ))}
        <BannerPicture />
      </div>

      <div className="st-end">
        <button onClick={() => void save()} disabled={saving || !dirty || !ready} className="q-btn">{saving ? 'Saving…' : 'Save'}</button>
        {dirty && !saving && <button onClick={() => { setForm(saved); setErrors({}); setMsg('') }} className="q-btn q-btn-gl">Put it back</button>}
        {msg && <p role="status" className="q-note" data-c={/^(Failed|Nothing)/.test(msg) ? 'err' : 'ok'}>{msg}</p>}
      </div>

      <section className="st-card">
        <h2 className="q-h3">What your store tells them</h2>
        <div className="st-wide">
          <table className="q-table">
            <thead><tr>{['When', 'Meta', 'TikTok', 'Google', 'Sklik'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {EVENT_TABLE.map((r) => (
                <tr key={r.when}><td><b>{r.when}</b></td>{[r.meta, r.tiktok, r.google, r.sklik].map((v, i) => <td key={i}>{v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="st-points">
          <li>Nothing starts before the visitor says yes, and they can change their mind on the cookie page.</li>
          <li>Each order is reported once, with the value of the goods. Test payments never.</li>
          <li>Sklik gets crowns without VAT if you pay VAT.</li>
          <li>Products carry the same numbers as in your product feeds, so catalog ads show the right ones.</li>
        </ul>
      </section>
    </>
  )
}

function StoreNotice({ ready, store, onUpdateStore, updating }: { ready: boolean; store: StoreState | null; onUpdateStore?: () => void; updating?: boolean }) {
  if (!ready) return <p className="q-note" data-c="warn">This is not ready on our side yet, so saving will not work for now.</p>
  if (!store || !store.live) return <p className="q-note">Your store is not live yet. Save the numbers now, they start with it.</p>
  if (store.building) return <p className="q-note">We are updating your store. The measuring starts when it finishes.</p>
  if (store.outdated) {
    return (
      <div className="q-note q-row" data-c="warn">
        <span>Your store needs a free update before it can measure ads. Your content stays as it is, and it happens by itself overnight.</span>
        {onUpdateStore && store.canUpdate && <button onClick={onUpdateStore} disabled={updating} className="q-btn q-btn-gl q-btn-s">{updating ? 'Updating…' : 'Update now'}</button>}
      </div>
    )
  }
  return null
}

// What a visitor sees first: the store's cookie banner with three equally easy answers.
function BannerPicture() {
  return (
    <section className="st-card" data-c="lilac">
      <h2 className="q-h3">First we ask your visitors</h2>
      <div aria-hidden className="st-cookie"><p>We would like to use cookies.</p><span>Accept all</span><span>Only necessary</span><span>Settings</span></div>
      <p className="st-dim">Your store has this question already, in its own language. Saying no is as easy as saying yes, and your privacy page names everyone you switch on.</p>
    </section>
  )
}

function NetworkCard({ g, form, saved, errors, open, onToggle, onChange, onPaste }: {
  g: NetworkGuide
  form: Form
  saved: Form
  errors: Partial<Record<MarketingKey, string>>
  open: boolean
  onToggle: () => void
  onChange: (key: MarketingKey, value: string) => void
  onPaste: (key: MarketingKey, e: React.ClipboardEvent<HTMLInputElement>) => void
}) {
  const on = !!saved[g.key]
  const changed = form[g.key].trim() !== saved[g.key] || (g.key === 'googleAds' && form.googleAdsLabel.trim() !== saved.googleAdsLabel)
  const err = errors[g.key] || (g.key === 'googleAds' ? errors.googleAdsLabel : undefined)
  return (
    <section className="st-card" data-c={on ? 'green' : undefined}>
      <div className="q-row">
        <h2 className="q-h3">{g.name}</h2>
        {(changed || on) && <span className="q-tag" data-c={changed ? 'yellow' : undefined}>{changed ? 'Not saved' : 'On'}</span>}
      </div>
      <p className="st-dim">{g.gets}</p>
      <label className="q-field">{g.field}
        <input
          className="q-in"
          value={form[g.key]}
          onChange={(e) => onChange(g.key, e.target.value)}
          onPaste={(e) => onPaste(g.key, e)}
          placeholder={g.key === 'googleAds' ? 'AW-123456789' : g.example}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!!errors[g.key]}
        />
      </label>
      {g.key === 'googleAds' && (
        <label className="q-field">Conversion label
          <input
            className="q-in"
            value={form.googleAdsLabel}
            onChange={(e) => onChange('googleAdsLabel', e.target.value)}
            onPaste={(e) => onPaste('googleAdsLabel', e)}
            placeholder="Without it Google does not count purchases"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!errors.googleAdsLabel}
          />
        </label>
      )}
      {err && <p className="q-note" data-c="err">{err}</p>}
      <button onClick={onToggle} aria-expanded={open} className="q-link" style={{ justifySelf: 'start' }}>{open ? 'Hide the steps' : 'Where do I find it?'}</button>
      {open && (
        <ol className="st-points">
          {g.steps.map((s) => <li key={s}>{s}</li>)}
          <li><a href={g.link.href} target="_blank" rel="noopener noreferrer" className="q-link">Open {g.link.label}</a></li>
        </ol>
      )}
    </section>
  )
}
