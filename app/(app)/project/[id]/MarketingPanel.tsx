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

const field: React.CSSProperties = {
  width: '100%', padding: '0.45rem 0.6rem', background: 'rgb(var(--q-ink-rgb) / .05)',
  border: '1px solid rgb(var(--q-ink-rgb) / .12)', borderRadius: 6, color: 'var(--q-fg)',
  fontSize: 12, fontFamily: 'var(--q-mono)', boxSizing: 'border-box',
}
const chip = (tone: 'ok' | 'off' | 'warn' | 'info'): React.CSSProperties => ({
  fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 4, whiteSpace: 'nowrap', letterSpacing: '.02em',
  background: tone === 'ok' ? 'rgb(var(--q-ok-rgb) / .12)' : tone === 'warn' ? 'rgb(var(--q-warn-rgb) / .14)' : tone === 'info' ? 'rgb(var(--q-acc-rgb) / .1)' : 'rgb(var(--q-ink-rgb) / .06)',
  color: tone === 'ok' ? 'var(--q-ok-text)' : tone === 'warn' ? 'var(--q-warn-text)' : tone === 'info' ? 'var(--q-acc-text)' : 'var(--q-fg3)',
})
const note: React.CSSProperties = { fontSize: 11, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.55 }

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
        setMsg('Nothing was saved — check the highlighted field.')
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
        ? `Saved. ${on.join(', ')} ${on.length === 1 ? 'runs' : 'run'} for visitors who allow ${on.length === 1 ? 'it' : 'them'} — live within about 5 minutes.`
        : 'Saved. No ad network is switched on.')
    } catch {
      setMsg('Failed to save. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  if (!loaded) {
    return <p style={{ ...note, padding: '2rem 0', textAlign: 'center' }}>Loading…</p>
  }
  if (loadError) {
    return <p style={{ ...note, color: 'var(--q-danger-text)' }}>{loadError}</p>
  }

  const anyOn = NETWORK_GUIDE.some((g) => saved[g.key])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <p style={{ fontSize: 13, fontWeight: 600, margin: '0 0 4px', color: 'var(--q-fg)' }}>Ads & tracking</p>
        <p style={note}>
          Measure your ads in Meta, TikTok, Google and Sklik. Paste a pixel ID (or the network&apos;s whole code) and save —
          the store loads a network only for visitors who allow it in its cookie banner, and tells it about product views,
          carts, checkouts and purchases. Your privacy and cookie policies name every network you switch on.
        </p>
      </div>

      <StoreNotice ready={ready} store={store} onUpdateStore={onUpdateStore} updating={updating} />

      <BannerPicture />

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

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button
          onClick={() => void save()}
          disabled={saving || !dirty || !ready}
          style={{
            padding: '0.5rem 0.9rem', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', border: 'none', borderRadius: 6,
            fontSize: 12, fontWeight: 600, cursor: saving || !dirty || !ready ? 'default' : 'pointer', opacity: saving || !dirty || !ready ? 0.55 : 1,
          }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        {dirty && !saving && (
          <button
            onClick={() => { setForm(saved); setErrors({}); setMsg('') }}
            style={{ padding: '0.5rem 0.75rem', background: 'transparent', color: 'var(--q-fg3)', border: '1px solid rgb(var(--q-ink-rgb) / .12)', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}
          >
            Undo changes
          </button>
        )}
        {msg && (
          <p role="status" style={{ ...note, color: /^(Failed|Nothing)/.test(msg) ? 'var(--q-danger-text)' : 'var(--q-fg2)', flex: '1 1 220px' }}>{msg}</p>
        )}
      </div>

      <div style={{ borderTop: '1px solid rgb(var(--q-ink-rgb) / .08)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <p style={{ fontSize: 11, fontWeight: 600, margin: 0, color: 'var(--q-fg)' }}>What the store tells each network</p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, minWidth: 460 }}>
            <thead>
              <tr>
                {['When', 'Meta', 'TikTok', 'Google', 'Sklik'].map((h) => (
                  <th key={h} style={{ textAlign: 'left', fontWeight: 600, color: 'var(--q-fg3)', padding: '4px 6px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .1)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {EVENT_TABLE.map((r) => (
                <tr key={r.when}>
                  <td style={{ padding: '4px 6px', color: 'var(--q-fg)', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)' }}>{r.when}</td>
                  {[r.meta, r.tiktok, r.google, r.sklik].map((v, i) => (
                    <td key={i} style={{ padding: '4px 6px', fontFamily: 'var(--q-mono)', fontSize: 10, color: 'var(--q-fg2)', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)' }}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul style={{ ...note, paddingLeft: 16, listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: 3 }}>
          <li>A purchase is sent once per order, from the order as saved at checkout (never from the address bar): paid orders, and cash on delivery or bank transfer once placed. Test payments are never sent.</li>
          <li>Purchase value = the products incl. VAT, without shipping; Google Analytics also gets the shipping. Sklik gets CZK without VAT (when your business info says you are a VAT payer).</li>
          <li>Product IDs are the same as in your product feeds (Dashboard → Product feeds), so catalog ads match the products people viewed.</li>
          <li>Nothing runs before the visitor answers the cookie banner. Google Analytics needs “Analytics”, everything else “Marketing”. Visitors can change their answer any time on the Cookie Policy page.</li>
        </ul>
        {!anyOn && <p style={note}>No network is switched on yet — the store sets no tracking cookies.</p>}
      </div>
    </div>
  )
}

function StoreNotice({ ready, store, onUpdateStore, updating }: { ready: boolean; store: StoreState | null; onUpdateStore?: () => void; updating?: boolean }) {
  const box = (tone: 'warn' | 'info'): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 8,
    background: tone === 'warn' ? 'rgb(var(--q-warn-rgb) / .08)' : 'rgb(var(--q-acc-rgb) / .05)',
    border: `1px solid ${tone === 'warn' ? 'rgb(var(--q-warn-rgb) / .25)' : 'rgb(var(--q-acc-rgb) / .16)'}`,
  })
  if (!ready) {
    return (
      <div style={box('warn')}>
        <p style={{ ...note, color: 'var(--q-warn-text)', flex: 1 }}>Ads & tracking is not set up on the server yet (a database update is pending). You can look around; saving will work once it is done.</p>
      </div>
    )
  }
  if (!store || !store.live) {
    return (
      <div style={box('info')}>
        <p style={{ ...note, flex: 1 }}>Your store is not published yet. Save the IDs now — the pixels start on the published store.</p>
      </div>
    )
  }
  if (store.building) {
    return (
      <div style={box('info')}>
        <p style={{ ...note, flex: 1 }}>Your store is being updated. Pixels and the new cookie banner are on once the build is live.</p>
      </div>
    )
  }
  if (store.outdated) {
    return (
      <div style={box('warn')}>
        <p style={{ ...note, color: 'var(--q-fg2)', flex: '1 1 260px' }}>
          Your live store runs an older version without pixels and the new cookie banner. The free store update brings them —
          your content stays the same. Otherwise it updates by itself overnight.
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

// What a visitor sees first: the store's cookie banner with three equally easy answers.
function BannerPicture() {
  const btn = (kind: 'quiet' | 'plain' | 'accent'): React.CSSProperties => ({
    fontSize: 9, fontWeight: 600, padding: '4px 8px', borderRadius: 5, whiteSpace: 'nowrap',
    border: kind === 'quiet' ? '1px solid rgb(var(--q-ink-rgb) / .18)' : '1px solid transparent',
    background: kind === 'accent' ? 'var(--q-acc)' : kind === 'plain' ? 'var(--q-fg)' : 'transparent',
    color: kind === 'accent' ? 'var(--q-acc-ink)' : kind === 'plain' ? 'var(--q-bg)' : 'var(--q-fg2)',
  })
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', padding: 10, borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .08)', background: 'rgb(var(--q-ink-rgb) / .02)' }}>
      <div aria-hidden style={{ flex: '0 0 200px', borderRadius: 8, padding: 8, background: 'var(--q-s2)', border: '1px solid rgb(var(--q-ink-rgb) / .1)', boxShadow: 'var(--q-shadow)' }}>
        <div style={{ height: 4, width: '88%', borderRadius: 2, background: 'rgb(var(--q-ink-rgb) / .22)', marginBottom: 4 }} />
        <div style={{ height: 4, width: '64%', borderRadius: 2, background: 'rgb(var(--q-ink-rgb) / .14)', marginBottom: 8 }} />
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          <span style={btn('quiet')}>Settings</span>
          <span style={btn('plain')}>Only necessary</span>
          <span style={btn('accent')}>Accept all</span>
        </div>
      </div>
      <p style={{ ...note, flex: '1 1 200px' }}>
        <strong style={{ color: 'var(--q-fg)' }}>What visitors see.</strong>{' '}Every store has this banner (in the store&apos;s language).
        “Only necessary” is as easy as “Accept all”, Settings lets them pick Analytics or Marketing, and nothing is pre-ticked.
      </p>
    </div>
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
  const inputId = `mk-${g.key}`
  return (
    <div style={{ borderRadius: 10, border: `1px solid ${err ? 'rgb(var(--q-danger-rgb) / .4)' : 'rgb(var(--q-ink-rgb) / .08)'}`, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, background: on ? 'rgb(var(--q-ok-rgb) / .03)' : 'transparent' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--q-fg)', flex: '1 1 auto' }}>{g.name}</span>
        <span style={chip(g.consent === 'analytics' ? 'info' : 'off')} title="Which answer in the cookie banner it needs">
          {g.consent === 'analytics' ? 'Needs: analytics consent' : 'Needs: marketing consent'}
        </span>
        <span style={chip(changed ? 'warn' : on ? 'ok' : 'off')}>{changed ? 'Not saved' : on ? 'On' : 'Off'}</span>
      </div>
      <p style={note}>{g.gets}</p>
      <label htmlFor={inputId} style={{ fontSize: 10, fontWeight: 500, color: 'var(--q-fg3)', textTransform: 'uppercase', letterSpacing: '.06em' }}>{g.field}</label>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <input
          id={inputId}
          style={{ ...field, flex: '2 1 180px' }}
          value={form[g.key]}
          onChange={(e) => onChange(g.key, e.target.value)}
          onPaste={(e) => onPaste(g.key, e)}
          placeholder={g.key === 'googleAds' ? 'AW-123456789' : g.example || g.field}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!!errors[g.key]}
        />
        {g.key === 'googleAds' && (
          <input
            aria-label="Purchase conversion label"
            style={{ ...field, flex: '1 1 140px' }}
            value={form.googleAdsLabel}
            onChange={(e) => onChange('googleAdsLabel', e.target.value)}
            onPaste={(e) => onPaste('googleAdsLabel', e)}
            placeholder="conversion label"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!errors.googleAdsLabel}
          />
        )}
      </div>
      {err && <p style={{ ...note, color: 'var(--q-danger-text)' }}>{err}</p>}
      {g.key === 'googleAds' && !err && (
        <p style={note}>Without the label Google Ads still gets visits for remarketing, but no purchase conversions.</p>
      )}
      <button
        onClick={onToggle}
        aria-expanded={open}
        style={{ alignSelf: 'flex-start', fontSize: 11, padding: 0, border: 'none', background: 'transparent', color: 'var(--q-acc-text)', cursor: 'pointer' }}
      >
        {open ? 'Hide where to find it' : 'Where do I find it?'}
      </button>
      {open && (
        <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgb(var(--q-ink-rgb) / .03)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <ol style={{ ...note, paddingLeft: 18, margin: 0, listStyle: 'decimal', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {g.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <p style={note}>
            You can also paste the network&apos;s whole code here — the ID is taken out of it.
            {g.example && (
              <>
                {' '}Example: <code style={{ fontFamily: 'var(--q-mono)', color: 'var(--q-fg2)' }}>{g.example}</code>
              </>
            )}
          </p>
          <a href={g.link.href} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, color: 'var(--q-acc-text)', alignSelf: 'flex-start' }}>
            Open {g.link.label} ↗
          </a>
        </div>
      )}
    </div>
  )
}
