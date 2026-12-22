'use client'

// Theme panel for code-gen stores (2026-09-26). Edits only config.design in the store's
// data/config.ts (GET/PUT /api/projects/[id]/theme). Every change is shown instantly in
// the preview iframe through the store's ThemeBridge (postMessage — no build), and saved
// a moment later as a draft code version. It reaches shoppers with the next Publish.

import { useEffect, useRef, useState } from 'react'
import {
  THEME_COLOR_KEYS,
  THEME_COLOR_RE,
  THEME_RADIUS_RE,
  sanitizeTheme,
  themeFirstFamily,
  themePreviewPayload,
  type StoreTheme,
  type ThemeColorKey,
} from '@/lib/store-theme-shared'

interface FontOption { name: string; stack: string; kind: 'sans' | 'serif' | 'mono' }

interface Props {
  projectId: string
  /** Sends a theme to the preview iframe (and remembers it for iframe reloads). */
  onPreview: (payload: ReturnType<typeof themePreviewPayload>) => void
  /** A draft version with the new theme was saved. */
  onSaved: (versionNo: number) => void
  /** Short explanation shown under the panel title (publish state). */
  publishHint: string
}

const COLOR_LABELS: Record<ThemeColorKey, string> = {
  bg: 'Background',
  surface: 'Surface',
  text: 'Text',
  muted: 'Muted text',
  accent: 'Accent',
  accentText: 'Text on accent',
  border: 'Borders',
}

const SAVE_DEBOUNCE_MS = 900

/** #rgb → #rrggbb for <input type="color">; anything that isn't a hex color → null. */
function toPickerHex(value: string): string | null {
  const v = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase()
  if (/^#[0-9a-fA-F]{3}$/.test(v)) return ('#' + v.slice(1).split('').map((c) => c + c).join('')).toLowerCase()
  if (/^#[0-9a-fA-F]{8}$/.test(v)) return v.slice(0, 7).toLowerCase()
  return null
}

function radiusPx(value: string): number | null {
  const m = value.trim().match(/^(\d{1,3}(?:\.\d+)?)px$/)
  if (m) return Math.round(Number(m[1]))
  return value.trim() === '0' ? 0 : null
}

export function CodeThemePanel({ projectId, onPreview, onSaved, publishHint }: Props) {
  const [theme, setTheme] = useState<StoreTheme | null>(null)
  const [fonts, setFonts] = useState<FontOption[]>([])
  const [editable, setEditable] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<{ kind: 'idle' | 'dirty' | 'saving' | 'saved' | 'error'; text?: string }>({ kind: 'idle' })
  const [hexDrafts, setHexDrafts] = useState<Partial<Record<ThemeColorKey, string>>>({})
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<StoreTheme | null>(null)
  const saving = useRef(false)
  // Callbacks change identity on every Studio render; the save/unmount logic reads the latest.
  const onSavedRef = useRef(onSaved)
  useEffect(() => { onSavedRef.current = onSaved }, [onSaved])

  useEffect(() => {
    let cancelled = false
    fetch(`/api/projects/${projectId}/theme`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}))
        if (cancelled) return
        if (!r.ok) { setLoadError(d.error ?? 'Could not load the theme.'); return }
        setFonts(Array.isArray(d.fonts) ? d.fonts : [])
        setEditable(!!d.editable)
        const t = sanitizeTheme(d.theme)
        if (t) setTheme(t)
        else setLoadError("The theme of this store can't be edited here, describe the change in the chat instead.")
      })
      .catch(() => { if (!cancelled) setLoadError('Could not load the theme.') })
    return () => { cancelled = true }
  }, [projectId])

  async function save(): Promise<void> {
    if (saving.current || !pending.current) return
    const toSave = pending.current
    pending.current = null
    saving.current = true
    setSaveState({ kind: 'saving' })
    try {
      const res = await fetch(`/api/projects/${projectId}/theme`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: toSave }),
        keepalive: true,
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        // Keep the unsaved values queued so the next change (or a retry) saves them.
        if (!pending.current) pending.current = toSave
        setSaveState({ kind: 'error', text: d.error ?? `Could not save (${res.status}).` })
      } else {
        if (!d.unchanged && typeof d.versionNo === 'number') onSavedRef.current(d.versionNo)
        setSaveState(pending.current ? { kind: 'dirty' } : { kind: 'saved', text: d.unchanged ? 'No changes' : `Saved as version ${d.versionNo}` })
      }
    } catch {
      if (!pending.current) pending.current = toSave
      setSaveState({ kind: 'error', text: 'Could not save. Please check your connection.' })
    } finally {
      saving.current = false
      if (pending.current && saveTimer.current === null) void save()
    }
  }

  // Flush an unsaved change when the panel closes (e.g. switching to Chat), so the next
  // chat edit builds on top of it.
  useEffect(() => () => {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null }
    if (pending.current) void save()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function update(next: StoreTheme) {
    setTheme(next)
    onPreview(themePreviewPayload(next))
    pending.current = next
    setSaveState({ kind: 'dirty' })
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => { saveTimer.current = null; void save() }, SAVE_DEBOUNCE_MS)
  }

  function setColor(key: ThemeColorKey, value: string) {
    if (!theme) return
    update({ ...theme, colors: { ...theme.colors, [key]: value } })
  }

  if (loadError) return <p className="q-note" style={{ margin: '0 18px' }}>{loadError}</p>
  if (!theme) return <p className="st-dim" style={{ padding: '0 18px' }}>Loading the theme…</p>

  const fontGroups: Array<{ kind: FontOption['kind']; title: string }> = [
    { kind: 'sans', title: 'Sans serif' },
    { kind: 'serif', title: 'Serif' },
    { kind: 'mono', title: 'Monospace' },
  ]
  const fontSelect = (which: 'heading' | 'body') => {
    const current = theme.fonts[which]
    const known = fonts.some((f) => f.stack === current)
    return (
      <select
        value={current}
        disabled={!editable}
        onChange={(e) => update({ ...theme, fonts: { ...theme.fonts, [which]: e.target.value } })}
        className="q-in"
      >
        {!known && <option value={current}>{themeFirstFamily(current)} (current)</option>}
        {fontGroups.map((g) => (
          <optgroup key={g.kind} label={g.title}>
            {fonts.filter((f) => f.kind === g.kind).map((f) => (
              <option key={f.name} value={f.stack}>{f.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
    )
  }
  const px = radiusPx(theme.radius)

  const status = saveState.kind === 'dirty' ? 'Not saved yet…' : saveState.kind === 'saving' ? 'Saving…' : saveState.text
  const c = theme.colors

  return (
    <div className="st-scroll">
      <div className="st-cards">
        <p className="st-dim">
          {publishHint}
          {!editable && ' The settings file of this store can\'t be edited here, please describe the change in the chat.'}
        </p>

        {/* the store's look in small: it follows every change below */}
        <div className="st-swatch" aria-hidden="true" style={{ background: c.bg, color: c.text, borderColor: 'var(--q-edge)', fontFamily: theme.fonts.body }}>
          <b style={{ fontFamily: theme.fonts.heading }}>A headline</b>
          <p style={{ color: c.muted }}>And the words under it.</p>
          <div style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: theme.radius }}>
            <span>Product</span>
            <em style={{ background: c.accent, color: c.accentText, borderRadius: theme.radius }}>Add to cart</em>
          </div>
        </div>
        {status && <p className="q-note" data-c={saveState.kind === 'error' ? 'err' : saveState.kind === 'saved' ? 'ok' : 'warn'} role="status">{status}</p>}

        <section className="st-card">
          <h3 className="q-h3">Colours</h3>
          <ul className="st-inks">
            {THEME_COLOR_KEYS.map((key) => {
              const value = theme.colors[key]
              const picker = toPickerHex(value)
              return (
                <li key={key}>
                  <input
                    type="color"
                    value={picker ?? '#000000'}
                    disabled={!editable}
                    onChange={(e) => { setHexDrafts((d) => ({ ...d, [key]: undefined })); setColor(key, e.target.value) }}
                    aria-label={COLOR_LABELS[key]}
                  />
                  <span>{COLOR_LABELS[key]}</span>
                  <input
                    type="text"
                    value={hexDrafts[key] ?? value}
                    disabled={!editable}
                    spellCheck={false}
                    aria-label={`${COLOR_LABELS[key]}, code`}
                    onChange={(e) => {
                      const v = e.target.value
                      setHexDrafts((d) => ({ ...d, [key]: v }))
                      if (THEME_COLOR_RE.test(v.trim())) setColor(key, v.trim())
                    }}
                    onBlur={() => setHexDrafts((d) => ({ ...d, [key]: undefined }))}
                    className="q-in"
                  />
                </li>
              )
            })}
          </ul>
        </section>

        <section className="st-card">
          <h3 className="q-h3">Fonts</h3>
          <label className="q-field">Headlines{fontSelect('heading')}</label>
          <label className="q-field">Text{fontSelect('body')}</label>
        </section>

        <section className="st-card">
          <div className="q-row"><h3 className="q-h3">Round corners</h3><span className="st-dim">{theme.radius}</span></div>
          <input
            type="range"
            className="st-range"
            aria-label="Round corners"
            min={0}
            max={32}
            step={1}
            value={px ?? 8}
            disabled={!editable}
            onChange={(e) => {
              const v = `${e.target.value}px`
              if (THEME_RADIUS_RE.test(v)) update({ ...theme, radius: v })
            }}
          />
        </section>
      </div>
    </div>
  )
}
