'use client'

// Content Creator editor — the owner's own typeface: a start, a few sliders for the whole alphabet, and
// any letter drawn over by hand. The real font file is made in the browser (typeFile) and saved like an
// uploaded font, together with the plan it was made from, so it can be opened and changed again.
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { dotsPath, fitCurve, type Nd, type Pt } from '@/lib/creator/outline'
import { ASC, CAP, DESC, LIMITS, TYPE_ENDS, TYPE_STARTS, glyphOf, isSmall, normalizeType, skeletonOf, typeFile, type TypePlan, type TypeShape } from '@/lib/creator/type-build'
import { DRAW_ORDER } from '@/lib/creator/type-letters'
import { Icon, Row, Seg, Slide, Tiles } from './controls'
import type { EditorCopy } from './copy-editor'

const SLIDERS = ['weight', 'width', 'contrast', 'slant', 'square', 'serif', 'small', 'wobble', 'nib', 'space'] as const
const fresh = (name: string): TypePlan => ({ v: 1, name, shape: TYPE_STARTS[0].shape, own: {} })

/** One letter as the font will draw it. */
function Letter({ plan, ch, className }: { plan: TypePlan; ch: string; className?: string }) {
  const g = useMemo(() => glyphOf(plan, ch), [plan, ch])
  if (!g) return null
  return <svg className={className} viewBox={`0 ${-ASC - 180} ${Math.max(120, g.adv)} ${ASC + 180 - DESC + 40}`} aria-hidden><path d={g.contours.map((c) => dotsPath(c, (x, y) => [x, -y])).join('')} fill="currentColor" /></svg>
}
/** Words set in it, without waiting for a font file. */
function Words({ plan, text }: { plan: TypePlan; text: string }) {
  const { d, w } = useMemo(() => {
    let x = 0
    let out = ''
    for (const ch of [...text].slice(0, 40)) { const g = glyphOf(plan, ch); if (!g) continue; const at = x; out += g.contours.map((c) => dotsPath(c, (a, b) => [a + at, -b])).join(''); x += g.adv }
    return { d: out, w: Math.max(400, x) }
  }, [plan, text])
  return <svg className="ct-words" viewBox={`-20 ${-ASC - 200} ${w + 40} ${ASC + 200 - DESC + 30}`} role="img" aria-label={text}><path d={d} fill="currentColor" /></svg>
}

const [LEFT, TOP, W, H] = [-160, ASC + 160, 1160, ASC + 160 - DESC + 90]
/** The big sheet one letter is drawn on: the lines of the pen, the letter they make, and guides. */
function Pad({ e, plan, ch, setLetter }: { e: EditorCopy; plan: TypePlan; ch: string; setLetter: (lines: { n: Nd[]; z: boolean }[] | null) => void }) {
  const svg = useRef<SVGSVGElement>(null)
  const [live, setLive] = useState<Pt[]>([])
  const pts = useRef<Pt[]>([])
  const on = useRef(false)
  const own = plan.own[ch]
  const ghost = useMemo(() => skeletonOf(ch, plan.shape), [ch, plan.shape])
  const g = useMemo(() => glyphOf(plan, ch), [plan, ch])
  // What the glyph was moved by when the font spaced it, so the letter sits on the lines it is drawn from.
  const lines = own?.lines ?? ghost.lines
  const at = (ev: { clientX: number; clientY: number }): Pt => { const b = svg.current!.getBoundingClientRect(); return [LEFT + ((ev.clientX - b.left) / b.width) * W, TOP - ((ev.clientY - b.top) / b.height) * H] }
  const down = (ev: PointerEvent) => { if (ev.button > 0) return; svg.current!.setPointerCapture(ev.pointerId); on.current = true; pts.current = [at(ev)]; setLive(pts.current) }
  const move = (ev: PointerEvent) => { if (!on.current) return; const p = at(ev); const l = pts.current[pts.current.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 4) { pts.current = [...pts.current, p]; setLive(pts.current) } }
  const up = () => {
    if (!on.current) return
    on.current = false
    const raw = pts.current
    setLive([])
    const long = raw.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) : 0), 0)
    if (long < 20) return
    const gap = Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1])
    const z = long > 200 && gap < Math.max(50, long * 0.07)
    const n = fitCurve(raw, 9, z).map((x) => x.map(Math.round) as Nd)
    // The first stroke replaces the ready letter, the next ones are added to it.
    if (n.length > 1) setLetter([...(own?.lines ?? []), { n, z }])
  }
  const guide = (y: number, words: string) => <g key={words}><line x1={LEFT} x2={LEFT + W} y1={-y} y2={-y} /><text x={LEFT + 10} y={-y - 10}>{words}</text></g>
  return (
    <svg ref={svg} className="ct-pad" viewBox={`${LEFT} ${-TOP} ${W} ${H}`} role="application" aria-label={`${e.tLetters} ${ch}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <g className="ct-guides">{guide(0, e.tBase)}{guide(CAP, e.tCapital)}{isSmall(ch) && guide(plan.shape.small, e.tSmall)}</g>
      {g && !live.length && <path className="ct-ink" d={g.contours.map((c) => dotsPath(c, (x, y) => [x - shiftOf(plan, ch), -y])).join('')} data-ghost={!own || undefined} />}
      {lines.map((l, i) => <path key={i} className="ct-line" d={`M${l.n.map((p, j) => { const q = l.n[j - 1]; return j ? `C${q[0] + q[4]} ${-(q[1] + q[5])} ${p[0] + p[2]} ${-(p[1] + p[3])} ${p[0]} ${-p[1]}` : `${p[0]} ${-p[1]}` }).join('')}${l.z ? closing(l.n) : ''}`} />)}
      {live.length > 1 && <path className="ct-live" strokeWidth={plan.shape.weight} d={`M${live.map((p) => `${p[0]} ${-p[1]}`).join('L')}`} />}
    </svg>
  )
}
const closing = (n: Nd[]) => { const [a, b] = [n[n.length - 1], n[0]]; return `C${a[0] + a[4]} ${-(a[1] + a[5])} ${b[0] + b[2]} ${-(b[1] + b[3])} ${b[0]} ${-b[1]}Z` }
/** How far the font moved a letter sideways to space it: its outline against its pen lines. */
function shiftOf(plan: TypePlan, ch: string): number {
  const g = glyphOf({ ...plan, shape: { ...plan.shape, slant: 0, wobble: 0, serif: 0 } }, ch)
  const lines = plan.own[ch]?.lines ?? skeletonOf(ch, plan.shape).lines
  if (!g || !lines.length) return 0
  const xs = g.contours.flat().map((d) => d.x)
  const px = lines.flatMap((l) => l.n.map((p) => p[0]))
  return (Math.min(...xs) + Math.max(...xs)) / 2 - (Math.min(...px) + Math.max(...px)) / 2
}

export function TypeStudio({ e, first, busy, error, onClose, onSave }: { e: EditorCopy; first: TypePlan | null; busy: boolean; error: string | null; onClose: () => void; onSave: (plan: TypePlan, file: File) => void }) {
  const [plan, setPlan] = useState<TypePlan>(() => (first ? normalizeType(first) : fresh(e.tTitle)))
  const [ch, setCh] = useState<string | null>(null)
  const [sample, setSample] = useState(e.tSampleText)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])
  const shape = (s: Partial<TypeShape>) => setPlan((p) => ({ ...p, shape: { ...p.shape, ...s } }))
  const letter = (c: string) => (lines: { n: Nd[]; z: boolean }[] | null) => setPlan((p) => {
    const own = { ...p.own }
    if (lines) own[c] = { lines, dots: p.own[c]?.dots ?? (skeletonOf(c, p.shape).dots.length ? skeletonOf(c, p.shape).dots : undefined) }
    else delete own[c]
    return { ...p, own }
  })
  const start = TYPE_STARTS.find((s) => JSON.stringify(s.shape) === JSON.stringify(plan.shape))?.id ?? null
  const step = (n: number) => ch && setCh(DRAW_ORDER[(DRAW_ORDER.indexOf(ch) + n + DRAW_ORDER.length) % DRAW_ORDER.length])
  const save = () => { const p = normalizeType({ ...plan, name: plan.name.trim() || e.tTitle }); onSave(p, new File([typeFile(p) as BlobPart], 'own.ttf', { type: 'font/ttf' })) }

  return (
    <dialog ref={box} className="ct" aria-label={e.tTitle} onCancel={(ev) => { ev.preventDefault(); if (ch) setCh(null); else onClose() }}>
      <header className="ct-top">
        <h2>{e.tTitle}</h2>
        <input className="cr-field" aria-label={e.tName} maxLength={40} value={plan.name} onChange={(ev) => setPlan({ ...plan, name: ev.target.value })} />
        <button type="button" className="cm-pill sm" disabled={busy} onClick={save}>{busy ? e.tSaving : e.tSave}</button>
        <button type="button" className="ce-x" aria-label={e.close} onClick={onClose}><Icon id="close" /></button>
      </header>
      {error && <p className="cr-error" role="alert">{error}</p>}
      <div className="ct-in">
        <aside className="ct-side">
          <p className="ce-note">{e.tLead}</p>
          <Row label={e.tStart}><Tiles label={e.tStart} value={start} onChange={(id) => shape(TYPE_STARTS.find((s) => s.id === id)!.shape)} options={TYPE_STARTS.map((s) => [s.id, <Letter key={s.id} plan={{ v: 1, name: '', shape: s.shape, own: {} }} ch="a" />, e.tStarts[s.id as keyof EditorCopy['tStarts']]] as const)} /></Row>
          {SLIDERS.map((k) => <Slide key={k} label={e.tShape[k]} value={plan.shape[k]} min={LIMITS[k][0]} max={LIMITS[k][1]} onChange={(v) => shape({ [k]: v })} />)}
          <Row label={e.tEnds}><Seg label={e.tEnds} value={plan.shape.ends} options={TYPE_ENDS.map((x) => [x, e.tEndKinds[x]] as const)} onChange={(ends) => shape({ ends })} /></Row>
        </aside>
        <div className="ct-main">
          {ch ? (
            <>
              <div className="ct-bar">
                <button type="button" className="ce-tool" onClick={() => setCh(null)}><Icon id="undo" /><span>{e.tLetters}</span></button>
                <button type="button" className="ce-tool" aria-label={e.tPrev} onClick={() => step(-1)}>‹</button><b>{ch}</b><button type="button" className="ce-tool" aria-label={e.tNext} onClick={() => step(1)}>›</button>
                <button type="button" className="ce-tool" disabled={!plan.own[ch]?.lines.length} onClick={() => letter(ch)(plan.own[ch].lines.slice(0, -1))}><span>{e.tUndo}</span></button>
                <button type="button" className="ce-tool" onClick={() => letter(ch)([])}><span>{e.tClear}</span></button>
                {plan.own[ch] && <button type="button" className="ce-tool" onClick={() => letter(ch)(null)}><span>{e.tOriginal}</span></button>}
              </div>
              <Pad e={e} plan={plan} ch={ch} setLetter={letter(ch)} />
            </>
          ) : (
            <>
              <Words plan={plan} text={sample || e.tSampleText} />
              <input className="cr-field" aria-label={e.tSample} placeholder={e.tSample} maxLength={40} value={sample} onChange={(ev) => setSample(ev.target.value)} />
              <h3>{e.tLetters}</h3>
              <p className="ce-note">{e.tLettersNote}</p>
              <div className="ct-grid">{DRAW_ORDER.map((c) => <button key={c} type="button" aria-label={c} data-own={!!plan.own[c]?.lines.length || undefined} onClick={() => setCh(c)}><Letter plan={plan} ch={c} /></button>)}</div>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
