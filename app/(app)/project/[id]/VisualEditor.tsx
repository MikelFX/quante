'use client'

// Visual editor (v1 2026-09-26, v2 + v3 2026-09-27, design panel 2026-09-28): the store
// runs in a Vercel Sandbox (`next dev`, hot reload) with data-oid instrumentation; clicking
// an element selects it, double-clicking a text edits it in place.
//   Look tab: the panel in DesignPanel.tsx: typography, fill, layout, size,
//   spacing, border — per device (computer / tablet / phone), previewed instantly.
//   Content tab: text, order, ready-made blocks, photos, a described element, saved elements
//   (/api/editor-blocks), delete.
// Everything is written straight into the store's code as a draft version
// (/api/projects/[id]/editor). Nothing reaches shoppers until Publish.

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, MousePointer2, Hand, RotateCcw, X, ImagePlus, Trash2, Heading, Type, Minus, Plus, RectangleHorizontal, LayoutTemplate, Monitor, Tablet, Smartphone, ChevronDown } from 'lucide-react'
import { Bag } from '@/components/cream/Bag'
import { EDITOR_MESSAGE_SOURCE } from '@/lib/editor/bridge'
import type { EditorNode, EditorOp } from '@/lib/editor/oid'
import { applyStyleEdits, DEVICE_WIDTH, type Device, type StyleEdit } from '@/lib/editor/styles'
import { DesignPanel, type Styles } from './DesignPanel'

/** The draft build the editor started on close (build_draft), or null when nothing was built. */
export interface EditorDraftBuild { deploymentId: string | null; previewUrl: string | null }

interface Props {
  projectId: string
  /** Live store with draft/publish — shows the Publish button. */
  canPublish?: boolean
  /** Closed with Done (publish false) or Publish (publish true). */
  onExit: (build: EditorDraftBuild | null, publish: boolean) => void
  /** A draft version was saved (refresh version list / publish state). */
  onSaved: (versionNo: number) => void
}

type Phase = 'starting' | 'ready' | 'error'
type Tab = 'design' | 'content'

/** A saved "My elements" block (lib/editor/blocks.ts). */
interface SavedBlock { id: string; name: string; snippet: string }

const TOKEN_HINTS = ['bg-accent', 'text-accent', 'text-muted', 'bg-surface', 'border-border', 'rounded-store', 'font-heading']

/** The picked element in plain words. */
const PARTS: Record<string, string> = {
  h1: 'Main heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', h5: 'Heading', h6: 'Heading', p: 'Text', span: 'Text', strong: 'Text', em: 'Text', small: 'Text', blockquote: 'Quote', figcaption: 'Caption',
  a: 'Link', Link: 'Link', button: 'Button', img: 'Photo', Image: 'Photo', video: 'Video', svg: 'Icon', hr: 'Divider', ul: 'List', ol: 'List', li: 'List item', input: 'Field', form: 'Form',
  section: 'Section', header: 'Top of the page', footer: 'Footer', nav: 'Menu', main: 'Page', article: 'Card', aside: 'Side column', figure: 'Picture',
}
const NO_TEXT = new Set(['img', 'Image', 'video', 'svg', 'hr', 'input'])
const partName = (tag: string) => PARTS[tag] ?? (/^[A-Z]/.test(tag) ? tag.replace(/([a-z])([A-Z])/g, '$1 $2') : 'Box')

const DEVICES: Array<{ id: Device; icon: React.ElementType; title: string }> = [
  { id: 'desktop', icon: Monitor, title: 'Computer' },
  { id: 'tablet', icon: Tablet, title: 'Tablet' },
  { id: 'phone', icon: Smartphone, title: 'Phone' },
]

interface SaveResult { versionId: string; versionNo: number; nodes: Record<string, EditorNode>; selectOid: string | null; sessionLost?: boolean; reply?: string; warning?: string | null; unchanged?: boolean; undoable?: boolean; changedFiles?: string[] }

/** What the bridge saw at the click (context for the AI, lib/editor/element-edit.ts). */
interface ClickInfo { ancestors?: string[]; [k: string]: unknown }
type SendResult = { ok: true; data: SaveResult } | { ok: false; error: string }

export function VisualEditor({ projectId, canPublish = false, onExit, onSaved }: Props) {
  const [phase, setPhase] = useState<Phase>('starting')
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [nodes, setNodes] = useState<Record<string, EditorNode>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [selectedCount, setSelectedCount] = useState(1)
  const [selectMode, setSelectMode] = useState(true)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [savedNote, setSavedNote] = useState<string | null>(null)
  const [frameKey, setFrameKey] = useState(0)
  const [blocks, setBlocks] = useState<SavedBlock[]>([])
  const [blocksAvailable, setBlocksAvailable] = useState(false)
  const [brandPhotos, setBrandPhotos] = useState<string[]>([])
  const [device, setDevice] = useState<Device>(() => (typeof window !== 'undefined' && window.innerWidth < 900 ? 'phone' : 'desktop'))
  const [tab, setTab] = useState<Tab>('design')
  const [styles, setStyles] = useState<Styles | null>(null)
  const [theme, setTheme] = useState<Styles>({})
  const [stamp, setStamp] = useState(0)
  const [area, setArea] = useState({ w: 0, h: 0 })
  // Phone / narrow window: preview on top, inspector below, toolbar wraps; starts on the Phone frame.
  // (The editor only ever mounts in the browser, after a click — window is there.)
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 900)
  useEffect(() => {
    const check = () => setNarrow(window.innerWidth < 900)
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  const [selRect, setSelRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [askBusySince, setAskBusySince] = useState<number | null>(null)
  const [askResult, setAskResult] = useState<{ ok: boolean; text: string } | null>(null)
  // The version an AI change created: Undo is offered while it is the newest.
  const [undoVersion, setUndoVersion] = useState<string | null>(null)
  const [undoBusy, setUndoBusy] = useState(false)
  const clickRef = useRef<{ oid: string; click: ClickInfo } | null>(null)
  const [parentOid, setParentOid] = useState<string | null>(null)
  const [askHidden, setAskHidden] = useState(false)
  const pathRef = useRef('/')
  const askRef = useRef(false)
  const frameRef = useRef<HTMLIFrameElement | null>(null)
  const areaRef = useRef<HTMLDivElement | null>(null)
  const startedRef = useRef(false)
  // Saves run one at a time and always read the newest state through these refs, so a
  // burst of style changes never works on an outdated className or version.
  const nodesRef = useRef<Record<string, EditorNode>>({})
  const selectedRef = useRef<string | null>(null)
  const versionIdRef = useRef<string | null>(null)
  const deviceRef = useRef<Device>('desktop')
  const lockRef = useRef<Promise<unknown>>(Promise.resolve())
  const styleQueue = useRef<Array<{ edits: StyleEdit[]; device: Device }>>([])
  const styleRunning = useRef(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/editor-blocks')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return
        setBlocks(Array.isArray(d.blocks) ? d.blocks : [])
        setBlocksAvailable(d.available === true)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  // Photos from the store's brand kit (Dashboard): inserted as plain <img> snippets.
  useEffect(() => {
    let cancelled = false
    fetch(`/api/projects/${projectId}/brand`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && Array.isArray(d?.kit?.photos)) setBrandPhotos(d.kit.photos.filter((u: unknown) => typeof u === 'string')) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [projectId])

  // Preview area size (for the device frame).
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setArea({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [phase])

  const api = useCallback(async (payload: Record<string, unknown>, keepalive = false) => {
    const res = await fetch(`/api/projects/${projectId}/editor`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive,
    })
    const data = await res.json().catch(() => ({}))
    return { res, data }
  }, [projectId])

  const applyNodes = (next: Record<string, EditorNode>, versionId: string | null, sel: string | null) => {
    nodesRef.current = next
    versionIdRef.current = versionId
    selectedRef.current = sel
    setNodes(next)
    setSelected(sel)
  }

  const start = useCallback(async () => {
    setPhase('starting')
    setError(null)
    applyNodes({}, null, null)
    setStyles(null)
    try {
      const { res, data } = await api({ action: 'start' })
      if (!res.ok) { setPhase('error'); setError(data.error ?? `The editor could not start (${res.status}).`); return }
      setUrl(data.url)
      applyNodes(data.nodes ?? {}, data.versionId, null)
      setFrameKey((k) => k + 1)
      setPhase('ready')
    } catch {
      setPhase('error')
      setError('The editor could not start. Check your connection and try again.')
    }
  }, [api])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    void start()
  }, [start])

  // Keep the sandbox alive while the editor is open. It is stopped by Done or when the
  // page goes away; otherwise it stops itself EDITOR_IDLE_MS after the last heartbeat.
  useEffect(() => {
    const beat = window.setInterval(() => { void api({ action: 'heartbeat' }) }, 60_000)
    const stop = () => { void api({ action: 'stop' }, true) }
    window.addEventListener('pagehide', stop)
    return () => { window.clearInterval(beat); window.removeEventListener('pagehide', stop) }
  }, [api])

  // Done / Publish: wait for pending saves, build the draft right away (so Publish is an
  // instant promote instead of a full rebuild), stop the sandbox.
  const [closing, setClosing] = useState<null | 'done' | 'publish'>(null)
  const done = async (publish: boolean) => {
    if (closing) return
    setClosing(publish ? 'publish' : 'done')
    await lockRef.current.catch(() => {})
    let build: EditorDraftBuild | null = null
    try {
      const { res, data } = await api({ action: 'build_draft' })
      if (res.ok && data.built) build = { deploymentId: data.deploymentId ?? null, previewUrl: data.previewUrl ?? null }
    } catch { /* Publish in the Studio rebuilds anyway */ }
    void api({ action: 'stop' }, true)
    onExit(build, publish)
  }

  const post = useCallback((msg: Record<string, unknown>) => {
    const win = frameRef.current?.contentWindow
    if (!win || !url) return
    win.postMessage({ source: EDITOR_MESSAGE_SOURCE, ...msg }, new URL(url).origin)
  }, [url])

  /** Runs saves one after another. */
  const locked = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const p = lockRef.current.then(fn, fn)
    lockRef.current = p.catch(() => {})
    return p
  }, [])

  /** One editor API call for an element; updates nodes / version on success. */
  const send = useCallback(async (payload: Record<string, unknown>, target: EditorNode, quiet = false): Promise<SendResult> => {
    const versionId = versionIdRef.current
    if (!versionId) return { ok: false, error: 'The editor is not ready yet.' }
    const failed = (error: string): SendResult => { if (!quiet) setEditError(error); return { ok: false, error } }
    try {
      const { res, data } = await api({ ...payload, oid: target.oid, tag: target.tag, baseVersionId: versionId })
      if (res.status === 409 && data.code === 'stale') { const r = failed(data.error); await start(); return r }
      if (!res.ok) return failed(data.error ?? `That did not save (${res.status}).`)
      const r = data as SaveResult
      if (r.unchanged) return { ok: true, data: r }
      applyNodes(r.nodes ?? {}, r.versionId, r.selectOid ?? null)
      setUndoVersion((u) => (u === r.versionId ? u : null))
      post({ type: 'select', oid: r.selectOid ?? null })
      setSavedNote('Saved as a draft')
      onSaved(r.versionNo)
      if (r.sessionLost) await start()
      return { ok: true, data: r }
    } catch {
      return failed('That did not save. Check your connection and try again.')
    }
  }, [api, onSaved, post, start])

  const textEdit = useCallback((oid: string, value: string) => locked(async () => {
    const n = nodesRef.current[oid]
    if (!n || n.text === null) {
      post({ type: 'text-rejected', oid, value })
      setEditError('This text comes from your products or settings. Change it in Products or in Chat.')
      return
    }
    setEditError(null)
    setSaving(true)
    const ok = (await send({ action: 'edit', op: { kind: 'text', value } }, n)).ok
    setSaving(false)
    if (!ok) post({ type: 'text-rejected', oid, value })
  }), [locked, post, send])

  useEffect(() => {
    if (!url) return
    const origin = new URL(url).origin
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frameRef.current?.contentWindow) return
      const d = e.data as { source?: unknown; type?: unknown; oid?: unknown; count?: unknown; styles?: unknown; theme?: unknown; value?: unknown; path?: unknown; rect?: unknown; click?: unknown } | null
      if (!d || d.source !== EDITOR_MESSAGE_SOURCE) return
      const oid = typeof d.oid === 'string' ? d.oid : null
      const report = () => {
        if (oid && d.click && typeof d.click === 'object') {
          const click = d.click as ClickInfo
          clickRef.current = { oid, click }
          const up = Array.isArray(click.ancestors) ? click.ancestors.find((a) => typeof a === 'string' && !!nodesRef.current[a]) : undefined
          setParentOid(up ?? null)
        }
        if (d.styles && typeof d.styles === 'object') setStyles(d.styles as Styles)
        if (d.theme && typeof d.theme === 'object') setTheme(d.theme as Styles)
        setStamp((n) => n + 1)
      }
      if (d.type === 'ready') {
        if (typeof d.path === 'string') pathRef.current = d.path
        post({ type: 'mode', edit: selectMode })
        if (selectedRef.current) post({ type: 'select', oid: selectedRef.current })
      } else if (d.type === 'select' && oid) {
        selectedRef.current = oid
        setSelected(oid)
        setSelectedCount(typeof d.count === 'number' ? d.count : 1)
        setEditError(null)
        if (!askRef.current) { setAskResult(null); setAskHidden(false) }
        report()
      } else if (d.type === 'styles' && oid && oid === selectedRef.current) {
        report()
      } else if (d.type === 'rect') {
        const r = d.rect as { left?: unknown; top?: unknown; width?: unknown; height?: unknown } | null
        setSelRect(r && typeof r.left === 'number' && typeof r.top === 'number' && typeof r.width === 'number' && typeof r.height === 'number'
          ? { left: r.left, top: r.top, width: r.width, height: r.height } : null)
      } else if (d.type === 'text' && oid && typeof d.value === 'string') {
        void textEdit(oid, d.value)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [url, post, selectMode, textEdit])

  useEffect(() => { post({ type: 'mode', edit: selectMode }) }, [selectMode, post])

  // Another device width → other breakpoint styles: re-read them once the frame re-laid out.
  useEffect(() => {
    deviceRef.current = device
    const id = selectedRef.current
    if (!id) return
    const t = window.setTimeout(() => post({ type: 'inspect', oid: id }), 250)
    return () => window.clearTimeout(t)
  }, [device, post])

  const node = selected ? nodes[selected] : undefined

  async function run(payload: Record<string, unknown>): Promise<boolean> {
    if (!selectedRef.current || busy) return false
    setBusy(true)
    setEditError(null)
    try {
      return await locked(async () => {
        const n = selectedRef.current ? nodesRef.current[selectedRef.current] : undefined
        return n ? (await send(payload, n)).ok : false
      })
    } finally {
      setBusy(false)
    }
  }
  const edit = (op: EditorOp) => run({ action: 'edit', op })

  // Design panel: preview instantly, save the classes in the background (queued).
  const previewStyle = (css: Record<string, string>) => {
    if (selectedRef.current) post({ type: 'preview-style', oid: selectedRef.current, style: css })
  }
  const commitStyle = (edits: StyleEdit[], css?: Record<string, string>) => {
    if (css && Object.keys(css).length > 0) previewStyle(css)
    styleQueue.current.push({ edits, device: deviceRef.current })
    if (styleRunning.current) return
    styleRunning.current = true
    setSaving(true)
    setEditError(null)
    void locked(async () => {
      try {
        while (styleQueue.current.length > 0) {
          const batch = styleQueue.current.splice(0)
          const n = selectedRef.current ? nodesRef.current[selectedRef.current] : undefined
          if (!n || n.className === null) { post({ type: 'clear-preview' }); break }
          const before = n.className.split(/\s+/).filter(Boolean).join(' ')
          const next = batch.reduce((cls, b) => applyStyleEdits(cls, b.edits, b.device, n.tag), before)
          if (next === before) { post({ type: 'clear-preview', oid: n.oid }); continue }
          const ok = (await send({ action: 'edit', op: { kind: 'classes', value: next } }, n)).ok
          post({ type: ok ? 'commit-preview' : 'clear-preview', oid: selectedRef.current ?? n.oid })
        }
      } finally {
        styleRunning.current = false
        setSaving(false)
      }
    })
  }

  // The box next to the picked element: the merchant writes, the AI edits the real code.
  async function askAi(instruction: string): Promise<boolean> {
    if (!selectedRef.current || askRef.current) return false
    askRef.current = true
    setAskBusySince(Date.now())
    setAskResult(null)
    try {
      const r = await locked(async (): Promise<SendResult> => {
        const n = selectedRef.current ? nodesRef.current[selectedRef.current] : undefined
        if (!n) return { ok: false, error: 'Pick something in the store first.' }
        const click = clickRef.current && clickRef.current.oid === n.oid ? clickRef.current.click : null
        return send({ action: 'ai_edit', instruction, path: pathRef.current, click }, n, true)
      })
      if (!r.ok) { setAskResult({ ok: false, text: r.error }); return false }
      const text = [r.data.reply, r.data.warning].filter(Boolean).join(' ')
      setAskResult({ ok: !r.data.unchanged, text: text || 'Done.' })
      setUndoVersion(!r.data.unchanged && r.data.undoable ? r.data.versionId : null)
      const again = selectedRef.current
      if (again) window.setTimeout(() => post({ type: 'inspect', oid: again }), 1500)
      return true
    } finally {
      askRef.current = false
      setAskBusySince(null)
    }
  }

  // Undo the last AI change (the version before it is saved again as a draft).
  async function undoAsk() {
    const v = undoVersion
    if (!v || undoBusy) return
    setUndoBusy(true)
    try {
      const r = await locked(async (): Promise<SendResult> => {
        if (versionIdRef.current !== v) return { ok: false, error: 'The store has changed since then. Go back to an older version from the menu in the Studio.' }
        const { res, data } = await api({ action: 'ai_undo', baseVersionId: v })
        if (!res.ok) return { ok: false, error: data.error ?? `It could not be undone (${res.status}).` }
        const d = data as SaveResult
        applyNodes(d.nodes ?? {}, d.versionId, null)
        post({ type: 'select', oid: null })
        setSavedNote('Undone')
        onSaved(d.versionNo)
        if (d.sessionLost) await start()
        return { ok: true, data: d }
      })
      setUndoVersion(null)
      setAskResult(r.ok ? { ok: true, text: 'Undone. It is back to how it was.' } : { ok: false, text: r.error })
    } catch {
      setAskResult({ ok: false, text: 'It could not be undone. Check your connection and try again.' })
    } finally {
      setUndoBusy(false)
    }
  }

  // Widen the selection to the enclosing element (e.g. from a photo to its frame or section).
  function selectParent() {
    const up = parentOid
    if (!up || !nodesRef.current[up]) return
    selectedRef.current = up
    setSelected(up)
    setAskResult(null)
    post({ type: 'select', oid: up, report: true })
  }

  async function insertImage(file: File, position: 'after' | 'inside') {
    setEditError(null)
    const form = new FormData()
    form.append('file', file)
    form.append('projectId', projectId)
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || typeof data.url !== 'string') { setEditError(data.error ?? 'The photo did not upload.'); return }
      const alt = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').replace(/["<>{}\\]/g, '').slice(0, 80)
      await edit({ kind: 'insert', position, snippet: `<img src="${data.url}" alt="${alt}" className="w-full h-auto rounded-store" />` })
    } catch {
      setEditError('The photo did not upload. Check your connection and try again.')
    }
  }

  async function saveBlock(name: string): Promise<boolean> {
    const n = selectedRef.current ? nodesRef.current[selectedRef.current] : undefined
    if (!n || !versionIdRef.current || busy) return false
    setBusy(true)
    setEditError(null)
    try {
      const { res, data } = await api({ action: 'save_block', oid: n.oid, tag: n.tag, name, baseVersionId: versionIdRef.current })
      if (res.status === 409 && data.code === 'stale') { setEditError(data.error); await start(); return false }
      if (!res.ok || !data.block) { setEditError(data.error ?? `That did not save (${res.status}).`); return false }
      setBlocks((b) => [data.block as SavedBlock, ...b])
      setSavedNote(`Saved “${(data.block as SavedBlock).name}” for later`)
      return true
    } catch {
      setEditError('That did not save. Check your connection and try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function removeBlock(id: string) {
    setEditError(null)
    try {
      const res = await fetch(`/api/editor-blocks?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (res.ok || res.status === 404) setBlocks((b) => b.filter((x) => x.id !== id))
      else setEditError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Delete failed.')
    } catch {
      setEditError('It was not removed. Check your connection and try again.')
    }
  }

  const fileLabel = node ? node.file.replace(/^components\/store\//, '').replace(/\.tsx$/, '') : ''

  // Device frame: Desktop uses the available width (1024–1279 px, so exactly `lg:` applies)
  // or 1200 px scaled down on small screens; Tablet / Phone are fixed widths, centered.
  const pad = device === 'desktop' ? 0 : 24
  const frameW = device === 'desktop'
    ? (area.w >= 1024 ? Math.min(area.w, 1279) : DEVICE_WIDTH.desktop)
    : DEVICE_WIDTH[device]
  const scale = area.w > 0 ? Math.min(1, (area.w - pad * 2) / frameW) : 1
  const frameH = area.h > 0 ? (area.h - pad * 2) / scale : 800

  const frameR = device === 'desktop' ? undefined : true
  return (
    <div className="ve">
      <div data-editor-toolbar className="ve-bar" style={{ flexWrap: narrow ? 'wrap' : 'nowrap' }}>
        <div className="q-seg" role="radiogroup" aria-label="What a click does">
          <button type="button" role="radio" aria-checked={selectMode} onClick={() => setSelectMode(true)} title="Click an element to pick it, double-click a text to rewrite it"><MousePointer2 aria-hidden /> Edit</button>
          <button type="button" role="radio" aria-checked={!selectMode} onClick={() => setSelectMode(false)} title="Use the store as a shopper would, with its links and menus"><Hand aria-hidden /> Browse</button>
        </div>
        <button type="button" onClick={() => setFrameKey((k) => k + 1)} title="Load the store again" aria-label="Load the store again" className="st-ic"><RotateCcw aria-hidden /></button>
        <div className="q-seg ve-devs" role="radiogroup" aria-label="Screen size">
          {DEVICES.map((d) => (
            <button key={d.id} type="button" role="radio" aria-checked={device === d.id} onClick={() => setDevice(d.id)} title={d.title} aria-label={d.title}><d.icon aria-hidden /></button>
          ))}
        </div>
        <p className="ve-saved" role="status">{saving ? 'Saving…' : savedNote}</p>
        <button type="button" onClick={() => void done(false)} disabled={!!closing} title="Close the editor. Your changes stay saved as a draft." className="q-btn q-btn-gl q-btn-s">{closing === 'done' ? 'Closing…' : 'Done'}</button>
        {canPublish && (
          <button type="button" onClick={() => void done(true)} disabled={!!closing} title="Close the editor and put your changes live. It takes about a minute." className="q-btn q-btn-s">{closing === 'publish' ? 'Publishing…' : 'Publish'}</button>
        )}
      </div>

      <div className="ve-body" style={{ flexDirection: narrow ? 'column' : 'row' }}>
        <div ref={areaRef} className="ve-stage" data-narrow={narrow || undefined}>
          {phase === 'ready' && url ? (
            <div className="ve-frame" data-device={frameR} style={{ top: pad, width: frameW * scale, height: frameH * scale }}>
              <iframe key={frameKey} ref={frameRef} src={url} title="Your store in the editor" style={{ width: frameW, height: frameH, transform: `scale(${scale})` }} />
            </div>
          ) : null}
          {phase === 'ready' && url && node && selectMode && !askHidden && (selRect || askBusySince) ? (
            <AskBox
              name={partName(node.tag)}
              anchor={selRect ? {
                left: (area.w - frameW * scale) / 2 + selRect.left * scale,
                top: pad + selRect.top * scale,
                bottom: pad + (selRect.top + selRect.height) * scale,
              } : null}
              area={area}
              busySince={askBusySince}
              result={askResult}
              onSubmit={askAi}
              onClose={() => setAskHidden(true)}
              onParent={parentOid && nodes[parentOid] ? selectParent : null}
              onUndo={undoVersion && !askBusySince ? () => void undoAsk() : null}
              undoBusy={undoBusy}
            />
          ) : null}
          {phase !== 'ready' || !url ? (
            <div className="st-wait ve-wait">
              {phase === 'starting' ? (
                <>
                  <span className="q-bag" aria-hidden><Bag size={92} color="yellow" /></span>
                  <p>Opening your store for editing. It takes about ten seconds.</p>
                </>
              ) : (
                <>
                  <p className="q-note" data-c="err">{error}</p>
                  <button type="button" onClick={() => void start()} className="q-btn q-btn-s">Try again</button>
                </>
              )}
            </div>
          ) : null}
        </div>

        <aside data-editor-inspector className="ve-side" data-narrow={narrow || undefined}>
          {!node ? (
            <div className="ve-empty">
              {phase === 'ready' && (
                <>
                  <h2 className="q-h2">{selectMode ? (narrow ? 'Tap anything in the store' : 'Click anything in the store') : 'You are browsing'}</h2>
                  {selectMode ? (
                    <ul>
                      <li>Its text, look and place on the page open here.</li>
                      {!narrow && <li>Double-click a text to rewrite it right there.</li>}
                      <li>Pick a computer, a tablet or a phone above to set each size on its own.</li>
                      <li>Changes are saved as a draft. Shoppers see them once you publish.</li>
                    </ul>
                  ) : <p>Links and menus work as they do for shoppers. Switch to Edit to change something.</p>}
                </>
              )}
              {editError && <p className="q-note" data-c="err">{editError}</p>}
            </div>
          ) : (
            <>
              <div className="ve-what">
                <div>
                  <h2 className="q-h2">{partName(node.tag)}</h2>
                  <p title={fileLabel}>{fileLabel}</p>
                </div>
                {parentOid && nodes[parentOid] && (
                  <button type="button" onClick={selectParent} title="Pick the whole card, frame or section it sits in" className="q-btn q-btn-gl q-btn-s">Whole block</button>
                )}
                <button type="button" onClick={() => { applyNodes(nodesRef.current, versionIdRef.current, null); post({ type: 'select', oid: null }) }} title="Close" aria-label="Close" className="st-ic"><X aria-hidden /></button>
              </div>
              {(node.repeated || selectedCount > 1) && <p className="q-note" data-c="warn">This is in the store more than once. A change shows on every copy.</p>}

              <div className="q-seg ve-tabs" role="radiogroup" aria-label="What to change">
                {(['design', 'content'] as const).map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={tab === t} onClick={() => setTab(t)}>{t === 'design' ? 'Look' : 'Content'}</button>
                ))}
              </div>

              {editError && <p className="q-note" data-c="err">{editError}</p>}

              {tab === 'design' ? (
                <>
                  <DesignPanel key={node.oid} node={node} styles={styles} theme={theme} stamp={stamp} device={device} onPreview={previewStyle} onCommit={commitStyle} />
                  <ClassesField key={`cls|${node.oid}|${node.className}`} node={node} busy={busy || saving} onEdit={(op) => void edit(op)} />
                </>
              ) : (
                <>
                  <TextField key={`${node.oid}|${node.text}`} node={node} busy={busy} onEdit={(op) => void edit(op)} />

                  <section className="ve-part">
                    <h3 className="q-h3">Place on the page</h3>
                    <div className="ve-two">
                      <button type="button" onClick={() => void edit({ kind: 'move', direction: 'up' })} disabled={busy || !node.canMoveUp} className="q-btn q-btn-gl q-btn-s"><ArrowUp aria-hidden /> Move up</button>
                      <button type="button" onClick={() => void edit({ kind: 'move', direction: 'down' })} disabled={busy || !node.canMoveDown} className="q-btn q-btn-gl q-btn-s"><ArrowDown aria-hidden /> Move down</button>
                    </div>
                  </section>

                  <AddBlock
                    key={`add|${node.oid}`}
                    node={node}
                    busy={busy}
                    onInsert={(position, snippet) => void edit({ kind: 'insert', position, snippet })}
                    onImage={(file, position) => void insertImage(file, position)}
                    blocks={blocksAvailable ? blocks : null}
                    onRemoveBlock={(id) => void removeBlock(id)}
                    brandPhotos={brandPhotos}
                  />

                  <AiBlock key={`ai|${node.oid}`} node={node} busy={busy} onRun={(mode, instruction) => run({ action: 'ai', mode, instruction })} />

                  {blocksAvailable && <SaveBlock key={`save|${node.oid}`} node={node} busy={busy} onSave={saveBlock} />}

                  <DeleteButton key={`del|${node.oid}`} disabled={busy || !node.canDelete} onDelete={() => void edit({ kind: 'delete' })} />
                </>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  )
}

/** Seconds since mount (remounted per request through its key). */
function Elapsed() {
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setSecs((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [])
  return <>{secs} s</>
}

/**
 * A small box next to the picked element: whatever the merchant writes is done to it by
 * the AI (1 credit, refunded when it fails).
 */
function AskBox({ name, anchor, area, busySince, result, onSubmit, onClose, onParent, onUndo, undoBusy }: {
  /** What was picked, in plain words. */
  name: string
  /** Selected element in preview-area coordinates (null = not visible). */
  anchor: { left: number; top: number; bottom: number } | null
  area: { w: number; h: number }
  busySince: number | null
  result: { ok: boolean; text: string } | null
  onSubmit: (instruction: string) => Promise<boolean>
  onClose: () => void
  /** Widen the selection to the enclosing element (null = none). */
  onParent: (() => void) | null
  /** Undo the last change (null = nothing to undo). */
  onUndo: (() => void) | null
  undoBusy: boolean
}) {
  const [text, setText] = useState('')
  const busy = busySince !== null
  const W = Math.min(380, Math.max(240, area.w - 16))
  const H = result ? 246 : 184
  let left = anchor ? anchor.left : area.w / 2 - W / 2
  left = Math.max(8, Math.min(left, area.w - W - 8))
  let top = anchor ? anchor.bottom + 10 : area.h - H - 12
  if (anchor && top + H > area.h - 8) top = anchor.top - H - 10
  if (top < 8) top = Math.max(8, area.h - H - 12)
  const ready = text.trim().length >= 2 && !busy
  const submit = async () => {
    if (!ready) return
    if (await onSubmit(text.trim())) setText('')
  }
  return (
    <div className="ve-ask" style={{ left, top, width: W }}>
      <header>
        <b>What should change here?</b>
        <button type="button" onClick={onClose} title="Hide. It comes back when you pick something else." aria-label="Hide" className="st-ic"><X aria-hidden /></button>
      </header>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit() }
          else if (e.key === 'Escape') onClose()
        }}
        rows={2}
        maxLength={2000}
        disabled={busy}
        aria-label={`What should change on the ${name.toLowerCase()}`}
        placeholder="The photo does not fill its frame. Make this three columns."
        className="q-in"
      />
      {result && <p className="q-note" data-c={result.ok ? 'ok' : 'err'}>{result.text}</p>}
      <footer>
        {busy ? <p role="status">Working on it, <Elapsed key={busySince} /></p> : <p>1 credit</p>}
        {!busy && onParent && <button type="button" onClick={onParent} title="Pick the whole card, frame or section it sits in" className="st-link">Whole block</button>}
        {!busy && onUndo && <button type="button" onClick={onUndo} disabled={undoBusy} title="Put the store back to how it was before this change" className="st-link">{undoBusy ? 'Undoing…' : 'Undo'}</button>}
        <button type="button" onClick={() => void submit()} disabled={!ready} className="q-btn q-btn-s">Change it</button>
      </footer>
    </div>
  )
}

/** Text of the selected element (also editable in place by double-click). */
function TextField({ node, busy, onEdit }: { node: EditorNode; busy: boolean; onEdit: (op: EditorOp) => void }) {
  const [textDraft, setTextDraft] = useState(node.text ?? '')
  const textSame = textDraft === node.text
  if (node.text === null && NO_TEXT.has(node.tag)) return null
  return (
    <section className="ve-part">
      <h3 className="q-h3">Text</h3>
      {node.text === null ? (
        <p>There is more than one thing in here. Pick the text itself, or ask for the change in Chat.</p>
      ) : (
        <>
          <textarea value={textDraft} onChange={(e) => setTextDraft(e.target.value)} rows={3} aria-label="Text" className="q-in" disabled={busy} />
          <button type="button" onClick={() => onEdit({ kind: 'text', value: textDraft })} disabled={busy || textSame} className="q-btn q-btn-s">Save the text</button>
        </>
      )}
    </section>
  )
}

/** Raw Tailwind classes (advanced, collapsed by default). */
function ClassesField({ node, busy, onEdit }: { node: EditorNode; busy: boolean; onEdit: (op: EditorOp) => void }) {
  const [classDraft, setClassDraft] = useState(node.className ?? '')
  const classSame = classDraft.trim() === (node.className ?? '').trim()
  if (node.className === null) return null
  return (
    <details className="ve-fold">
      <summary><ChevronDown aria-hidden /> For developers: classes</summary>
      <div>
        <textarea value={classDraft} onChange={(e) => setClassDraft(e.target.value)} rows={3} spellCheck={false} aria-label="Tailwind classes" className="q-in ve-code" disabled={busy} />
        <div className="ve-hints">
          {TOKEN_HINTS.map((t) => (
            <button key={t} type="button" onClick={() => setClassDraft((c) => (c.split(/\s+/).includes(t) ? c : `${c} ${t}`.trim()))} className="st-pick">{t}</button>
          ))}
        </div>
        <button type="button" onClick={() => onEdit({ kind: 'classes', value: classDraft })} disabled={busy || classSame} className="q-btn q-btn-gl q-btn-s">Save the classes</button>
      </div>
    </details>
  )
}

// Ready-made blocks (validated server-side like AI snippets — lib/editor/snippet.ts).
// Texts are placeholders the merchant overwrites right away (the new element is selected).
const PALETTE: Array<{ id: string; label: string; icon: React.ElementType; snippet: string }> = [
  { id: 'button', label: 'Button', icon: RectangleHorizontal, snippet: '<Link href="/collections/all" className="inline-flex items-center gap-2 bg-accent text-accent-text rounded-store px-6 py-3 font-semibold hover:opacity-90 transition">Button text <ArrowRight size={16} /></Link>' },
  { id: 'outline', label: 'Light button', icon: RectangleHorizontal, snippet: '<Link href="/collections/all" className="inline-flex items-center gap-2 border border-border text-text rounded-store px-6 py-3 font-semibold hover:bg-surface transition">Button text</Link>' },
  { id: 'heading', label: 'Heading', icon: Heading, snippet: '<h2 className="font-heading text-3xl md:text-4xl text-text">New heading</h2>' },
  { id: 'text', label: 'Text', icon: Type, snippet: '<p className="text-muted leading-relaxed">New paragraph. Click it to write your text.</p>' },
  { id: 'divider', label: 'Divider', icon: Minus, snippet: '<hr className="border-border my-8" />' },
  {
    id: 'section',
    label: 'Section',
    icon: LayoutTemplate,
    snippet: [
      '<section className="py-16 px-6 bg-surface">',
      '  <div className="max-w-3xl mx-auto text-center">',
      '    <h2 className="font-heading text-3xl md:text-4xl text-text mb-4">New section</h2>',
      '    <p className="text-muted leading-relaxed mb-8">Describe what this section is about.</p>',
      '    <Link href="/collections/all" className="inline-flex items-center gap-2 bg-accent text-accent-text rounded-store px-6 py-3 font-semibold">Button text <ArrowRight size={16} /></Link>',
      '  </div>',
      '</section>',
    ].join('\n'),
  },
]

function PositionToggle({ node, value, onChange }: { node: EditorNode; value: 'after' | 'inside'; onChange: (v: 'after' | 'inside') => void }) {
  return (
    <div className="q-seg" role="radiogroup" aria-label="Where to add it">
      {(['after', 'inside'] as const).map((p) => (
        <button key={p} type="button" role="radio" aria-checked={value === p} disabled={p === 'after' ? !node.canDelete : !node.canInsertInside} onClick={() => onChange(p)}>
          {p === 'after' ? 'After it' : 'Inside it'}
        </button>
      ))}
    </div>
  )
}

/** "Add something": ready-made blocks and an image upload, after / inside the selection. */
function AddBlock({ node, busy, onInsert, onImage, blocks, onRemoveBlock, brandPhotos }: {
  node: EditorNode
  busy: boolean
  onInsert: (position: 'after' | 'inside', snippet: string) => void
  onImage: (file: File, position: 'after' | 'inside') => void
  /** The merchant's saved elements; null = feature not set up (migration pending). */
  blocks: SavedBlock[] | null
  onRemoveBlock: (id: string) => void
  /** Photos from the store's brand kit (public store-assets URLs of this owner). */
  brandPhotos: string[]
}) {
  const [position, setPosition] = useState<'after' | 'inside'>(node.canDelete ? 'after' : 'inside')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const possible = node.canDelete || node.canInsertInside
  return (
    <section className="ve-part">
      <h3 className="q-h3">Add something</h3>
      {!possible ? (
        <p>Nothing fits here. Pick a section, or the thing next to it.</p>
      ) : (
        <>
          <PositionToggle node={node} value={position} onChange={setPosition} />
          <div className="ve-tiles">
            {PALETTE.map((b) => (
              <button key={b.id} type="button" disabled={busy} onClick={() => onInsert(position, b.snippet)}><b.icon aria-hidden /> {b.label}</button>
            ))}
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus aria-hidden /> Photo</button>
          </div>
          {brandPhotos.length > 0 && (
            <>
              <h4>From your brand kit</h4>
              <div className="ve-photos">
                {brandPhotos.map((url) => (
                  <button
                    key={url}
                    type="button"
                    disabled={busy}
                    onClick={() => onInsert(position, `<img src="${url}" alt="" className="w-full h-auto rounded-store" />`)}
                    title="Add this photo"
                    aria-label="Add this photo from the brand kit"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </>
          )}
          {blocks && (
            <>
              <h4>Your saved elements</h4>
              {blocks.length === 0 ? (
                <p>Nothing here yet. Save an element you like and use it again in any of your stores.</p>
              ) : (
                <ul className="ve-mine">
                  {blocks.map((b) => (
                    <li key={b.id}>
                      <button type="button" disabled={busy} onClick={() => onInsert(position, b.snippet)} title="Add it to the store"><Plus aria-hidden /> <span>{b.name}</span></button>
                      <button type="button" onClick={() => onRemoveBlock(b.id)} title="Forget it. The store stays as it is." aria-label={`Forget ${b.name}`} className="st-ic"><X aria-hidden /></button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            hidden
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onImage(f, position) }}
          />
        </>
      )}
    </section>
  )
}

/** "Have it written": the model makes a static element after / inside / instead of the selection. */
function AiBlock({ node, busy, onRun }: { node: EditorNode; busy: boolean; onRun: (mode: 'after' | 'inside' | 'replace', instruction: string) => Promise<boolean> }) {
  const [prompt, setPrompt] = useState('')
  const ready = prompt.trim().length >= 3 && !busy
  const go = async (mode: 'after' | 'inside' | 'replace') => { if (await onRun(mode, prompt.trim())) setPrompt('') }
  return (
    <section className="ve-part">
      <h3 className="q-h3">Describe a new one <span className="q-tag" data-c="yellow">1 credit</span></h3>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        rows={3}
        disabled={busy}
        aria-label="What to make"
        placeholder="Three cards with an icon: fast delivery, free returns, made by hand"
        className="q-in"
      />
      <div className="ve-two">
        <button type="button" disabled={!ready || !node.canDelete} onClick={() => void go('after')} className="q-btn q-btn-gl q-btn-s">Add after it</button>
        <button type="button" disabled={!ready || !node.canInsertInside} onClick={() => void go('inside')} className="q-btn q-btn-gl q-btn-s">Add inside it</button>
        <button type="button" disabled={!ready || !node.static} title={node.static ? undefined : 'This one shows live data from your store. Rewrite it in Chat.'} onClick={() => void go('replace')} className="q-btn q-btn-gl q-btn-s">Put it in its place</button>
      </div>
      {busy && <p role="status">Working on it…</p>}
    </section>
  )
}

/** Stores the selected plain element for reuse in any of the merchant's stores. */
function SaveBlock({ node, busy, onSave }: { node: EditorNode; busy: boolean; onSave: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState((node.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40))
  const [saved, setSaved] = useState(false)
  const ready = name.trim().length > 0 && !busy && node.static
  return (
    <section className="ve-part">
      <h3 className="q-h3">Keep it for later</h3>
      {!node.static ? (
        <p>This one shows live data from your store. Plain texts, buttons, photos and sections can be saved.</p>
      ) : (
        <div className="ve-keep">
          <input value={name} onChange={(e) => { setName(e.target.value); setSaved(false) }} maxLength={60} placeholder="Gold button" aria-label="Its name" disabled={busy} className="q-in" />
          <button type="button" disabled={!ready || saved} onClick={() => void onSave(name.trim()).then((ok) => setSaved(ok))} className="q-btn q-btn-gl q-btn-s">{saved ? 'Saved' : 'Save'}</button>
        </div>
      )}
    </section>
  )
}

/** Two-step delete (no browser confirm dialog). */
function DeleteButton({ disabled, onDelete }: { disabled: boolean; onDelete: () => void }) {
  const [armed, setArmed] = useState(false)
  return (
    <div className="ve-part">
      {armed ? (
        <div className="ve-two">
          <button type="button" onClick={() => { setArmed(false); onDelete() }} className="q-btn q-btn-s st-red">Yes, remove it</button>
          <button type="button" onClick={() => setArmed(false)} className="q-btn q-btn-gl q-btn-s">Keep it</button>
        </div>
      ) : (
        <button type="button" disabled={disabled} onClick={() => setArmed(true)} className="q-btn q-btn-gl q-btn-s"><Trash2 aria-hidden /> Remove from the page</button>
      )}
    </div>
  )
}
