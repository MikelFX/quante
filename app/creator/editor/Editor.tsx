'use client'

// Content Creator — the editor: what one sees right after signing in. Shelves on the left (on a phone
// at the bottom), the picture in the middle, tools of the picked thing above it. Everything is one Brand
// kit: colours, fonts, logo and the design made of them. It works without an account, too; uploads, AI,
// saving and files ask for one, and the work waits in the browser meanwhile.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type PointerEvent, type RefObject } from 'react'
import { Account } from '@/components/cream/Account'
import { Logo } from '@/components/cream/bits'
import { appHref, siteHref } from '@/lib/domains'
import { withAnswer, type Answer } from '@/lib/creator/answer'
import { IMAGE, box, kitEnd, kitRoles, type ArtPath, type AssetSlot, type DesignKit, type KitAsset } from '@/lib/creator/kit'
import { addLayers, arrivedPicture, awaiting, brandOf, centreOn, duplicate, edit, inBrand, layerOf, lookLayers, lookOf, moveMany, placeOf, removeLayers, reorder, writeText, type Awaited, type Look } from '@/lib/creator/kit-edit'
import { layoutKit, spanAt, type KitCanvas, type KitLayer } from '@/lib/creator/kit-layout'
import { addItem, itemLayers } from '@/lib/creator/kit-library'
import { BLANK_KIT } from '@/lib/creator/kit-templates'
import { planTexts } from '@/lib/creator/kit-text'
import type { TypePlan } from '@/lib/creator/type-build'
import { creatorCopy } from '../copy'
import { designCopy, errorText } from '../copy-design'
import type { Draft, SavedDesign } from '../drafts'
import { api, isOpen, useAssets } from '../designs/useAssets'
import { groundOf, type PreviewAssets } from '../KitPreview'
import { EDIT_AT, SAMPLE_SECONDS, editorTexts } from '../sample-words'
import { canvasOf } from '../samples'
import { AI_IDLE, AiPanel, type AiState, type AiWhat } from './AiPanel'
import { BrandPanel, type Meta } from './BrandPanel'
import { Canvas } from './Canvas'
import { Clock, useClock } from './clock'
import { Icon, Seg, Tool, type IconId } from './controls'
import { editorCopy } from './copy-editor'
import { ExportDialog, ShopDialog } from './Dialogs'
import { DrawOver, DrawTab, FIRST_PEN, drawingOf } from './Draw'
import { LibraryTab, PhotosTab, TemplatesTab, type Shelf, type Take } from './Library'
import { MineTab } from './MineTab'
import { useHistory } from './state'
import { Thumb } from './Thumb'
import { Timeline } from './Timeline'
import { Toolbar, type PanelId } from './Toolbar'
import { TypeStudio } from './TypeStudio'

export const KEEP = 'creator:editor:v2'
export interface Kept { id?: string; name: string; meta: Meta; visibility: string; kit: DesignKit }
const TABS = ['templates', 'elements', 'text', 'modules', 'photos', 'ai', 'brand', 'draw', 'mine'] as const
type Tab = (typeof TABS)[number]
const NONE: string[] = []
type Say = { text: string; bad?: boolean } | null

const PHONE = '(max-width: 900px)'
const usePhone = () => useSyncExternalStore((f) => { const m = matchMedia(PHONE); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => matchMedia(PHONE).matches, () => false)

/** The picture and its time: the only part that is drawn again while the design plays. */
function Board({ clock, seconds, timeline, ...p }: Omit<Parameters<typeof Canvas>[0], 't' | 'moving' | 'seconds'> & { clock: Clock; seconds: number; timeline: Omit<Parameters<typeof Timeline>[0], 't' | 'playing' | 'onTime' | 'onPlay' | 'seconds'> & { more: React.ReactNode } }) {
  const { t, playing } = useClock(clock)
  const { more, ...line } = timeline
  return (
    <>
      <Canvas {...p} seconds={seconds} t={seconds ? t : 0} moving={playing} />
      <div className="ce-foot">
        {seconds > 0 && <Timeline {...line} seconds={seconds} t={Math.min(t, seconds)} playing={playing} onTime={(x) => clock.set(x)} onPlay={() => (playing ? clock.stop() : clock.play(Math.abs(t - EDIT_AT) < 0.05 ? 0 : t, seconds, EDIT_AT))} />}
        {more}
      </div>
    </>
  )
}

export function Editor({ lang, signedIn, first, known, restored, startTab }: { lang: 'cs' | 'en'; signedIn: boolean; first: Draft; known: PreviewAssets; restored: boolean; startTab: Tab }) {
  const e = editorCopy(lang)
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const phone = usePhone()
  const { kit, change, undo, redo, reset, canUndo, canRedo } = useHistory(first.kit)
  const files = useAssets(known, signedIn)
  const { assets } = files
  const items = useMemo(() => files.items ?? [], [files.items])

  const [id, setId] = useState(first.id)
  const [name, setName] = useState(first.name)
  const [visibility] = useState(first.visibility)
  const [meta, setMetaAll] = useState<Meta>(() => ({ description: first.description, style: first.style, tone: first.tone, formats: first.formats, bans: first.bans, references: first.references, captionStyle: first.captionStyle, language: first.language, category: first.category }))
  const setMeta = (m: Partial<Meta>) => setMetaAll((x) => ({ ...x, ...m }))
  const [saved, setSaved] = useState<{ kit: DesignKit; name: string; meta: Meta } | null>(() => (first.id && !restored ? { kit: first.kit, name: first.name, meta } : null))
  const [saving, setSaving] = useState(false)
  const dirty = !saved || saved.kit !== kit || saved.name !== name || saved.meta !== meta

  const [view, setView] = useState<'reel' | 'post'>('reel')
  const [tab, setTab] = useState<Tab | null>(startTab)
  const [sel, setSel] = useState<string[]>([])
  const [panel, setPanel] = useState<PanelId | null>(null)
  const [writing, setWriting] = useState<string | null>(null)
  const [say, setSay] = useState<Say>(restored ? { text: e.restored } : null)
  const [busy, setBusy] = useState<AssetSlot | 'module' | null>(null)
  const [cutOut, setCutOut] = useState(false)
  const [ownFonts, setOwnFonts] = useState(false)
  const [ownBrand, setOwnBrand] = useState(false)
  /** What the next photo is for: a place in the picture, or the background. */
  const [target, setTarget] = useState<string | null>(null)
  const [pen, setPen] = useState(FIRST_PEN)
  const [draw, setDraw] = useState<{ id: string; strokes: ArtPath[] } | null>(null)
  const [open, setOpen] = useState<'export' | 'shop' | null>(null)
  const [type, setType] = useState<{ from: string | null; plan: TypePlan | null; error?: string } | null>(null)
  const [shop, setShop] = useState<{ busy: boolean; said: string | null; error: string | null }>({ busy: false, said: null, error: null })
  const [what, setWhat] = useState<AiWhat>('new')
  const [ai, setAi] = useState<AiState>(AI_IDLE)
  const [aiPhoto, setAiPhoto] = useState<{ url: string; file: File } | null>(null)
  const [waiting, setWaiting] = useState<(Awaited & { batch: string })[]>([])
  const [price, setPrice] = useState<{ ask: number; picture: number } | null>(null)
  const [carry, setCarry] = useState<{ take: Take; x: number; y: number } | null>(null)
  const [dropping, setDropping] = useState(false)

  const [clock] = useState(() => new Clock(EDIT_AT))
  const board = useRef<HTMLDivElement>(null)
  const clip = useRef<Look | null>(null)
  const carried = useRef(false)
  const now = useRef(kit)
  useEffect(() => { now.current = kit }, [kit])

  const cv = canvasOf(view)
  const seconds = view === 'reel' ? SAMPLE_SECONDS : 0
  const texts = useMemo(() => editorTexts(d), [d])
  const layers = useMemo(() => layoutKit(kit, assets, cv, { texts: planTexts(texts, { seconds, slides: 1, end: kitEnd(kit), roles: kitRoles(kit) }), seconds }), [kit, assets, cv, texts, seconds])
  const places = useMemo(() => new Map(kit.layers.map((l) => [l.id, layers.find((x) => x.src === l.id)?.box ?? placeOf(l, cv)])), [kit, layers, cv])
  const bg = useMemo(() => groundOf(kit, assets), [kit, assets])
  const picked = sel.filter((x) => layerOf(kit, x))
  const one = picked.length === 1 ? layerOf(kit, picked[0]) : undefined
  const loginUrl = appHref(`/login?redirect_url=${encodeURIComponent('/creator?start=1')}`)

  const tell = useCallback((text: string, bad = false) => setSay({ text, bad }), [])
  useEffect(() => { if (!say) return; const x = setTimeout(() => setSay(null), say.bad ? 9000 : 5000); return () => clearTimeout(x) }, [say])

  // The work waits in the browser: a closed page or a sign-in in between loses nothing.
  const keep = useCallback(() => { try { localStorage.setItem(KEEP, JSON.stringify({ id, name, meta, visibility, kit } satisfies Kept)) } catch {} }, [id, name, meta, visibility, kit])
  useEffect(() => {
    if (!dirty || (kit === first.kit && !restored)) return
    const x = setTimeout(keep, 500)
    return () => clearTimeout(x)
  }, [dirty, keep, kit, first.kit, restored])

  // ── Picking and showing ──
  const pick = (ids: string[]) => { clock.stop(); setSel(ids); setPanel(null); if (writing && !ids.includes(writing)) stopWriting() }
  /** Moves the time to where a thing can be seen. */
  function reveal(k: DesignKit, x: string) {
    const l = layerOf(k, x)
    if (!l || !seconds || l.follow) return
    const s = spanAt(l.time, seconds)
    const at = clock.get().t
    if (at < s.start + 0.9 || at > s.end - 0.2) clock.set(Math.max(0, Math.min(s.end - 0.1, s.start + 1.2)))
  }
  function arrived(k: DesignKit, ids: string[]) { change(k); setSel(ids); setPanel(null); setWriting(null); if (ids[0]) reveal(k, ids[0]); if (phone) setTab(null) }
  function showMove() {
    const l = layers.find((x) => x.src === picked[0])
    if (l && seconds) clock.play(Math.max(0, l.start - 0.1), Math.min(seconds, l.start + 2.6), Math.min(l.end - 0.1, l.start + 1.6))
  }
  function stopWriting() {
    if (writing) change((k) => { const l = layerOf(k, writing); return l?.kind === 'text' && l.role === 'own' && !l.text.trim() ? removeLayers(k, [writing]) : k })
    setWriting(null)
  }

  // ── Putting things in ──
  function put(take: Take, at: [number, number] | null = null) {
    if (carried.current) { carried.current = false; if (!at) return }
    if ('photo' in take) { putPhoto(take.photo, at); return }
    const r = 'lib' in take ? addItem(kit, take.lib, lang, assets, { fonts: ownFonts }) : addLayers(kit, lookLayers(take.look, kit))
    if (!r) { tell(e.full, true); return }
    let k = r.kit
    if (at && !('lib' in take && take.lib.full)) k = centreOn(k, r.ids, cv, at[0], at[1])
    else {
      // Two of the same thing are never exactly on top of each other.
      const lead = layerOf(k, r.ids[0])
      const step = lead ? kit.layers.filter((l) => Math.abs(l.tall.x - lead.tall.x) < 1 && Math.abs(l.tall.y - lead.tall.y) < 1 && l.tall.w < 99).length : 0
      if (step) k = moveMany(k, cv, new Map(r.ids.map((x) => [x, placeOf(layerOf(k, x)!, cv)])), step * 36, step * 44)
    }
    arrived(k, r.ids)
  }
  function putPhoto(a: KitAsset, at: [number, number] | null = null) {
    const free = one?.kind === 'image' && !one.scene && !one.asset && !one.logo ? one.id : null
    const to = target ?? (at ? null : free)
    setTarget(null)
    if (to === 'back') { change((k) => ({ ...k, back: { ...k.back, kind: 'photo', asset: a.id } })); if (phone) setTab(null); return }
    if (to && layerOf(kit, to)) { arrived(edit(kit, [to], (l) => (l.kind === 'image' ? { ...l, asset: a.id, moving: null } : l)), [to]); return }
    const ratio = a.w && a.h ? a.h / a.w : 1
    const w = Math.min(64, 100 / ratio)
    const r = addLayers(kit, [{ ...IMAGE, id: 'photo', name: a.name, asset: a.id, tall: box(50, 44, w, w * ratio) }])
    if (!r) { tell(e.full, true); return }
    arrived(at ? centreOn(r.kit, r.ids, cv, at[0], at[1]) : r.kit, r.ids)
  }
  function putLogo() {
    const r = addLayers(kit, [{ ...IMAGE, id: 'logo', name: e.logo, logo: true, tall: box(50, 16, 34, 16) }])
    if (r) arrived(r.kit, r.ids); else tell(e.full, true)
  }
  const pointOf = (x: number, y: number): [number, number] | null => {
    const b = board.current?.getBoundingClientRect()
    return b && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom ? [((x - b.left) / b.width) * cv.width, ((y - b.top) / b.height) * cv.height] : null
  }
  /** With a mouse a tile can be carried into the picture. */
  function drag(take: Take, ev: PointerEvent<HTMLElement>) {
    carried.current = false
    if (ev.pointerType !== 'mouse' || ev.button > 0) return
    const [x0, y0] = [ev.clientX, ev.clientY]
    let on = false
    const move = (m: globalThis.PointerEvent) => { if (!on && Math.hypot(m.clientX - x0, m.clientY - y0) < 7) return; on = true; setCarry({ take, x: m.clientX, y: m.clientY }); setDropping(!!pointOf(m.clientX, m.clientY)) }
    const up = (m: globalThis.PointerEvent) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up)
      setCarry(null); setDropping(false)
      if (!on) return
      carried.current = true
      const at = m.type === 'pointerup' ? pointOf(m.clientX, m.clientY) : null
      if (at) put(take, at)
      setTimeout(() => { carried.current = false }, 60)
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }

  // ── Files ──
  async function upload(slot: AssetSlot, f: File, take: (x: string, a: KitAsset) => void) {
    if (!signedIn) { tell(e.uploadSignIn); return }
    setBusy(slot)
    const r = await files.upload(slot, f, slot === 'logo' && cutOut)
    setBusy(null)
    if (!r.ok) { tell(errorText(d, r.code), true); return }
    if (r.data.missing) tell(`${d.missing} ${r.data.missing}. ${d.missingNote}`)
    take(r.data.asset.id, r.data.asset)
  }
  function dropped(ev: DragEvent) {
    ev.preventDefault()
    setDropping(false)
    const f = ev.dataTransfer.files[0]
    const at = pointOf(ev.clientX, ev.clientY)
    if (f) upload('photo', f, (_, a) => putPhoto(a, at))
  }
  async function keepMine(words: string) {
    setBusy('module')
    const r = await files.keep(words, lookOf(kit, picked))
    setBusy(null)
    if (r.ok) tell(e.saved); else tell(errorText(d, r.code), true)
  }
  async function saveType(plan: TypePlan, f: File) {
    if (!signedIn) { keep(); location.assign(loginUrl); return }
    setBusy('font')
    const r = await files.upload('font', new File([f], `${plan.name}.ttf`, { type: 'font/ttf' }), false, plan)
    setBusy(null)
    if (!r.ok) { setType((x) => x && { ...x, error: errorText(d, r.code) }); return }
    const [was, is] = [type?.from, r.data.asset.id]
    // A font drawn further is a new file; what this design wrote with the old one follows.
    change((k) => (was ? { ...k, fonts: k.fonts.map((x) => (x === was ? is : x)) as [string, string], layers: k.layers.map((l) => (l.kind === 'text' && l.font === was ? { ...l, font: is } : l)) } : { ...k, fonts: [is, k.fonts[1]] }))
    setType(null)
  }
  async function fromShop(url: string) {
    setShop({ busy: true, said: null, error: null })
    const r = await api<{ colors: string[]; fonts: [string | null, string | null]; logo: string | null; name: string | null }>('/api/creator/brand', 'POST', { url, rights: true })
    if (!r.ok) { setShop({ busy: false, said: null, error: errorText(d, r.code) }); return }
    const { colors, fonts, logo, name: shopName } = r.data
    if (logo) await files.reload()
    if (shopName && !name) setName(shopName)
    change((k) => inBrand(k, { colors: colors.length ? colors : k.colors, fonts: [fonts[0] ?? k.fonts[0], fonts[1] ?? fonts[0] ?? k.fonts[1]], logo: logo ?? k.logo, moving: k.moving }))
    setShop({ busy: false, said: colors.length && fonts[0] && logo ? e.shopDone : colors.length || fonts[0] || logo ? e.shopPart : e.shopNothing, error: null })
  }

  // ── AI ──
  useEffect(() => { if (tab === 'ai' && signedIn && !price) api<{ ask: number; picture: number }>('/api/creator/ask').then((r) => r.ok && setPrice(r.data)) }, [tab, signedIn, price])
  function choosePhoto(f: File | null) { if (aiPhoto) URL.revokeObjectURL(aiPhoto.url); setAiPhoto(f && { file: f, url: URL.createObjectURL(f) }) }
  async function ask(words: string) {
    setAi({ ...AI_IDLE, busy: 'think' })
    let photo: string | null = null
    if (aiPhoto) {
      const up = await files.upload('photo', aiPhoto.file, false)
      if (!up.ok) { setAi({ ...AI_IDLE, error: errorText(d, up.code) }); return }
      photo = up.data.asset.id
    }
    const r = await api<{ answer: Answer; batch: string | null }>('/api/creator/ask', 'POST', { text: words, what, kit: now.current, ids: what === 'change' ? picked : [], view, photo, lang })
    if (!r.ok) { setAi({ ...AI_IDLE, error: errorText(d, r.code) }); return }
    const out = withAnswer(now.current, r.data.answer)
    if (!out) { setAi({ ...AI_IDLE, error: e.full }); return }
    const { kit: next, list } = awaiting(now.current, out.kit, assets)
    const { batch } = r.data
    change(next, `!ai${batch}`)
    setSel(out.ids)
    if (out.ids[0]) reveal(next, out.ids[0])
    if (batch) { setWaiting((w) => [...w, ...list.map((a) => ({ ...a, batch }))]); files.watch(batch) }
    setAi({ busy: null, said: r.data.answer.said, error: null, done: true })
    // On a phone the panel makes room for the design, so what was done is said over it.
    if (phone && out.ids.length) { setTab(null); tell(r.data.answer.said) }
  }
  // Pictures come later than the answer; until then their places wait, and a changed photo stays as it was.
  useEffect(() => {
    const done = waiting.flatMap((a) => { const i = items.find((x) => x.id === a.asset); return i && !isOpen(i) ? [{ a, file: i.status === 'ready' ? i : null }] : [] })
    if (!done.length) return
    for (const { a, file } of done) change((k) => arrivedPicture(k, a, file), `!ai${a.batch}`)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the list of what one waits for follows the files
    setWaiting((w) => w.filter((x) => !done.some((q) => q.a === x)))
    if (done.some((x) => !x.file)) tell(e.aiNoPicture, true)
  }, [items, waiting, change, tell, e])
  const aiNow: AiState = { ...ai, busy: ai.busy ?? (files.batch ? 'draw' : null) }

  // ── Drawing by hand ──
  function drawn(strokes: ArtPath[]) {
    const x = draw?.id ?? (() => { let n = 1; while (layerOf(kit, `draw${n}`)) n++; return `draw${n}` })()
    if (!strokes.length) { change(removeLayers(kit, [x])); setDraw(null); return }
    const l = drawingOf(x, e.drawName, strokes, cv)
    if (layerOf(kit, x)) change(edit(kit, [x], () => l))
    else { const r = addLayers(kit, [l]); if (!r) { tell(e.full, true); return } change({ ...r.kit, layers: r.kit.layers.map((y) => (y.id === r.ids[0] ? { ...y, id: x } : y)) }) }
    setDraw({ id: x, strokes })
  }
  function drawnAll() { if (draw) { setSel([draw.id]); setDraw(null); setTab(phone ? null : 'elements') } }

  function back() { undo(); setDraw((x) => (x && x.strokes.length > 1 ? { ...x, strokes: x.strokes.slice(0, -1) } : null)) }
  function forth() { redo(); setDraw(null) }
  function choose(x: Tab) { setTab(tab === x ? null : x); setTarget(null); setDraw(null); if (x === 'draw') { setSel([]); clock.stop() } }

  // ── Saving ──
  async function save(): Promise<string | null> {
    if (!signedIn) { keep(); location.assign(loginUrl); return null }
    setSaving(true)
    const now = { kit, name: name.trim() || e.namePh, meta }
    const r = await api<{ design: SavedDesign }>(id ? `/api/creator/designs/${id}` : '/api/creator/designs', id ? 'PATCH' : 'POST', { ...meta, name: now.name, colors: kit.colors, visibility, kit })
    setSaving(false)
    if (!r.ok) { tell(errorText(d, r.code), true); return null }
    setId(r.data.design.id)
    setName(now.name)
    setSaved(now)
    try { localStorage.removeItem(KEEP) } catch {}
    history.replaceState(null, '', `/creator?design=${r.data.design.id}`)
    return r.data.design.id
  }
  async function make() { const x = dirty || !id ? await save() : id; if (x) location.assign(`/creator?make=1&design=${x}`) }
  function startNew() {
    if (dirty && !confirm(e.newSure)) return
    try { localStorage.removeItem(KEEP) } catch {}
    reset({ ...BLANK_KIT, ...brandOf(kit) })
    setId(undefined); setName(''); setSaved(null); setSel([]); setTab('templates')
    history.replaceState(null, '', '/creator')
  }

  // ── Keys ──
  const keys = useRef<(ev: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    keys.current = (ev) => {
      const el = ev.target as HTMLElement
      if (document.querySelector('dialog[open]') || el.closest('input:not([type="range"]):not([type="checkbox"]), textarea, select')) { if (ev.key === 'Escape' && writing) stopWriting(); return }
      const mod = ev.ctrlKey || ev.metaKey
      const key = ev.key.toLowerCase()
      const step = ev.shiftKey ? 40 : 6
      const by: Record<string, [number, number]> = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }
      if (mod && key === 'z') { if (ev.shiftKey) forth(); else back() }
      else if (mod && key === 'y') forth()
      else if (mod && key === 's') save()
      else if (mod && key === 'a') pick(kit.layers.filter((l) => !l.lock && !l.hide && l.kind !== 'frame').map((l) => l.id))
      else if (mod && key === 'c' && picked.length) { clip.current = lookOf(kit, picked); return }
      else if (mod && key === 'v' && clip.current) { const r = addLayers(kit, lookLayers(clip.current, kit)); if (r) arrived(moveMany(r.kit, cv, new Map(r.ids.map((x) => [x, placeOf(layerOf(r.kit, x)!, cv)])), 30, 36), r.ids) }
      else if (mod && key === 'd' && picked.length) { const r = duplicate(kit, picked); if (r) arrived(r.kit, r.ids) }
      else if (key === ' ' && seconds && !el.closest('button, a, summary')) { if (clock.get().playing) clock.stop(); else clock.play(0, seconds, EDIT_AT) }
      else if (!picked.length) return
      else if (key === 'delete' || key === 'backspace') { change(removeLayers(kit, picked)); setSel([]) }
      else if (key === 'escape') pick([])
      else if (key === '[' || key === ']') change(reorder(kit, picked, key === ']' ? 'up' : 'down'))
      else if (by[key] && !el.closest('input')) change(moveMany(kit, cv, new Map(picked.map((x) => [x, placeOf(layerOf(kit, x)!, cv)])), ...by[key]), `!k${picked.join()}${key}`)
      else return
      ev.preventDefault()
    }
  })
  useEffect(() => { const on = (ev: KeyboardEvent) => keys.current(ev); addEventListener('keydown', on); return () => removeEventListener('keydown', on) }, [])

  const shelf: Shelf = { e, lang, kit, assets, onTake: (x) => put(x), onDrag: drag }
  const photos = items.filter((i) => i.slot === 'photo' && i.status === 'ready')
  const canvasWords = { label: e.paper, photo: e.yourPhoto, logo: e.yourLogo, turn: e.turn, drawing: e.aiPicture }
  const editType = (x: string | null) => setType({ from: x, plan: x ? items.find((i) => i.id === x)?.typed ?? null : null })
  const writer = writing && one?.kind === 'text' && one.id === writing ? one : null
  const onWrite = (x: string) => { setWriting(x); setPanel(null) }
  const saveWords = saving ? e.saving : dirty ? (signedIn ? e.save : e.signInSave) : e.saved
  const outs = <>
    <button type="button" className="cm-pill plain sm" onClick={() => setOpen('export')}><Icon id="download" />{e.download}</button>
    <button type="button" className="cm-pill plain sm" onClick={() => setOpen('shop')}><Icon id="shop" />{e.toShop}</button>
    <button type="button" className="cm-pill sm" onClick={make} disabled={saving}>{e.makePost}</button>
  </>

  return (
    <div className="ce" data-tab={tab ?? undefined}>
      <header className="ce-top">
        <a className="ce-home" href={siteHref('/')} aria-label="AssetraDigital"><Logo /></a>
        <button type="button" className="ce-tool ce-burger" popoverTarget="ce-menu" aria-label={e.menu}><Icon id="menu" /></button>
        <div id="ce-menu" className="ce-pmenu" popover="auto">
          <label className="ce-lab ce-only-phone">{e.name}<input className="cr-field" value={name} maxLength={60} placeholder={e.namePh} onChange={(ev) => setName(ev.target.value)} /></label>
          <a href="/creator/designs">{t.navDesigns}</a><a href="/creator/library">{t.navLibrary}</a><a href="/creator?make=1">{t.navMake}</a>
          <button type="button" onClick={startNew} popoverTarget="ce-menu">{e.newOne}</button>
        </div>
        <input className="ce-name" aria-label={e.name} value={name} maxLength={60} placeholder={e.namePh} onChange={(ev) => setName(ev.target.value)} />
        <span className="ce-pair"><Tool icon="undo" label={e.undo} onClick={back} disabled={!canUndo} /><Tool icon="redo" label={e.redo} onClick={forth} disabled={!canRedo} /></span>
        <button type="button" className="ce-save" data-dirty={dirty || undefined} disabled={saving || !dirty} onClick={save}><Icon id="save" /><span>{saveWords}</span></button>
        <div className="ce-outs">{outs}</div>
        <button type="button" className="cm-pill sm ce-ready" popoverTarget="ce-out">{e.done}</button>
        <div id="ce-out" className="ce-pmenu ce-pout" popover="auto">{outs}</div>
        <Account lang={lang} credits />
        <a className="cm-login ce-login" href={loginUrl} onClick={keep}><Icon id="person" /><span>{e.signIn}</span></a>
      </header>

      <nav className="ce-rail" aria-label={e.editor}>
        {TABS.map((x) => <button key={x} type="button" aria-pressed={tab === x} onClick={() => choose(x)}><Icon id={x as IconId} /><span>{e.tabs[x]}</span></button>)}
      </nav>

      {tab && (
        <aside className="ce-drawer" aria-label={e.tabs[tab]}>
          <header><h2>{e.tabs[tab]}</h2><button type="button" className="ce-x" aria-label={e.close} onClick={() => choose(tab)}><Icon id="close" /></button></header>
          <div className="ce-drawer-in">
            {tab === 'templates' && <TemplatesTab e={e} lang={lang} kit={kit} assets={assets} mine={ownBrand} setMine={setOwnBrand} onUse={(k) => arrived({ ...k, logo: kit.logo, moving: kit.moving, back: kit.back }, [])} />}
            {(tab === 'text' || tab === 'elements' || tab === 'modules') && <LibraryTab key={tab} tab={tab} own={ownFonts} setOwn={setOwnFonts} {...shelf} />}
            {tab === 'photos' && <PhotosTab photos={photos} own={ownFonts} signedIn={signedIn} busy={busy === 'photo'} onUpload={(f) => upload('photo', f, (_, a) => putPhoto(a))} {...shelf} />}
            {tab === 'ai' && <AiPanel e={e} what={what} setWhat={setWhat} picked={picked.length} signedIn={signedIn} loginUrl={loginUrl} price={price} state={aiNow} photo={aiPhoto} setPhoto={choosePhoto} onAsk={ask} onUndo={() => { back(); setAi(AI_IDLE) }} />}
            {tab === 'brand' && <BrandPanel e={e} t={t} kit={kit} assets={assets} items={items} change={change} meta={meta} setMeta={setMeta} signedIn={signedIn} loginUrl={loginUrl} busy={busy === 'module' ? null : busy} cutOut={cutOut} setCutOut={setCutOut} onUpload={(slot, f, use) => upload(slot, f, use)} onShop={fromShop} shop={shop} onDrawFont={editType} onLogo={putLogo} onPhoto={() => { setTarget('back'); setTab('photos') }} />}
            {tab === 'draw' && <DrawTab e={e} kit={kit} pen={pen} setPen={setPen} strokes={draw?.strokes.length ?? 0} onBack={() => draw && drawn(draw.strokes.slice(0, -1))} onDone={drawnAll} />}
            {tab === 'mine' && <MineTab items={items} picked={picked.length} signedIn={signedIn} loginUrl={loginUrl} busy={busy === 'module'} onKeep={keepMine} onRemove={(x) => files.remove(x).then((ok) => ok || tell(errorText(d), true))} onFont={(x) => change((k) => (one?.kind === 'text' ? edit(k, [one.id], (l) => ({ ...l, font: x }) as typeof l) : { ...k, fonts: [x, k.fonts[1]] }))} onEditFont={editType} {...shelf} />}
          </div>
        </aside>
      )}

      <section className="ce-stage" onDragOver={(ev) => { ev.preventDefault(); setDropping(true) }} onDragLeave={() => setDropping(false)} onDrop={dropped}>
        <Toolbar e={e} kit={kit} assets={assets} sel={tab === 'draw' ? NONE : picked} cv={cv} places={places} panel={panel} setPanel={setPanel} change={change} video={seconds > 0}
          onWrite={onWrite} onPicture={(x, slot) => { if (slot === 'logo') setTab('brand'); else { setTarget(x); setTab('photos') } }} onAi={() => { setWhat('change'); setAi(AI_IDLE); setTab('ai') }}
          onCopy={() => { const r = duplicate(kit, picked); if (r) arrived(r.kit, r.ids); else tell(e.full, true) }} onDelete={() => { change(removeLayers(kit, picked)); setSel([]); setPanel(null) }} onSel={pick} onShow={showMove}
          onBack={(x) => { const l = layerOf(kit, x); if (l?.kind === 'image' && l.asset) { change({ ...removeLayers(kit, [x]), back: { ...kit.back, kind: 'photo', asset: l.asset } }); setSel([]) } }} />
        <Board clock={clock} boardRef={board as RefObject<HTMLDivElement | null>} kit={kit} assets={assets} cv={cv as KitCanvas} layers={layers as KitLayer[]} seconds={seconds} bg={bg} sel={tab === 'draw' ? NONE : picked} onSel={pick} onChange={change} dropping={dropping} reach={phone ? 20 : 12}
          words={canvasWords} onAgain={(x) => { const l = layerOf(kit, x); if (l?.kind === 'text') onWrite(x); else if (l?.kind === 'image' && !l.scene) { if (l.logo) setTab('brand'); else { setTarget(x); setTab('photos') } } }}
          cover={tab === 'draw' ? (r) => <DrawOver kit={kit} pen={pen} cv={cv} {...r} label={e.drawHint} onStroke={(p) => drawn([...(draw?.strokes ?? []), p])} /> : undefined}
          overlay={writer ? (r) => (
            <div className="ce-write" style={phone ? undefined : { left: Math.max(10, Math.min(r.x, r.W - 350)), top: r.y + r.h + 150 > r.H ? Math.max(10, r.y - 140) : r.y + r.h + 14 }} onPointerDown={(ev) => ev.stopPropagation()}>
              <textarea key={writer.id} className="cr-field" autoFocus rows={2} maxLength={120} aria-label={e.writeHere} defaultValue={writer.text} placeholder={writer.role === 'own' ? e.writeHere : e.sampleOf[writer.role]} onChange={(ev) => change((k) => writeText(k, writer.id, ev.target.value, assets), `w${writer.id}`)} />
              <button type="button" className="cm-pill sm" onClick={stopWriting}>{e.done}</button>
              {writer.role !== 'own' && <p>{e.aiWrites}</p>}
            </div>
          ) : undefined}
          timeline={{ e, layer: one ?? null, shown: (() => { const l = one && layers.find((x) => x.src === one.id); return l ? { start: l.start, end: l.end } : null })(), onSpan: (time) => one && change((k) => edit(k, [one.id], (l) => ({ ...l, time, follow: null })), `!time${one.id}`), more: <Seg label={e.format} value={view} onChange={(v) => { setView(v); clock.set(EDIT_AT) }} options={[['reel', e.reel], ['post', e.post]] as const} /> }} />
        {!kit.layers.length && tab !== 'draw' && <p className="ce-hint">{phone ? e.emptyHintPhone : e.emptyHint}</p>}
        <p className="ce-say" role={say?.bad ? 'alert' : 'status'} data-bad={say?.bad || undefined}>{say?.text ?? (busy === 'photo' ? e.uploading : '')}</p>
      </section>

      {carry && <span className="ce-carry" style={{ left: carry.x, top: carry.y }} aria-hidden>{'photo' in carry.take ? assets[carry.take.photo.id]?.url && <img src={assets[carry.take.photo.id].url as string} alt="" /> : <Thumb look={'look' in carry.take ? carry.take.look : { ...itemLayers(carry.take.lib, lang, kit, { fonts: ownFonts }), fonts: kit.fonts }} assets={assets} />}</span>}
      {open === 'export' && <ExportDialog lang={lang} at={clock.get().t} e={e} d={d} kit={kit} view={view} sel={picked} name={name} style={meta.style} signedIn={signedIn} loginUrl={loginUrl} onClose={() => setOpen(null)} />}
      {open === 'shop' && <ShopDialog lang={lang} at={clock.get().t} e={e} d={d} kit={kit} view={view} sel={picked} name={name} style={meta.style} signedIn={signedIn} loginUrl={loginUrl} onClose={() => setOpen(null)} />}
      {type && <TypeStudio e={e} first={type.plan} busy={busy === 'font'} error={type.error ?? null} onClose={() => setType(null)} onSave={saveType} />}
    </div>
  )
}
