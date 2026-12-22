'use client'

// Content Creator editor — the time of a video under the picture: play, a line to pull, and the picked
// element's bar, whose ends say when it comes and goes.
import { useRef, type PointerEvent } from 'react'
import type { Layer, Span } from '@/lib/creator/kit'
import { spanAt } from '@/lib/creator/kit-layout'
import { Icon } from './controls'
import type { EditorCopy } from './copy-editor'

const r1 = (n: number) => Math.round(n * 10) / 10
/** A moved end stays tied to the end of the video if it was tied to it, so it fits clips of any length. */
export function movedSpan(t: Span, S: number, start: number, end: number): Span {
  const s = r1(t.a === 'end' ? S - start : start)
  if (end >= S - 0.05) return { a: t.a, s, b: 'end', e: 0 }
  return t.b === 'end' && (t.e > 0 || t.a === 'end') ? { a: t.a, s, b: 'end', e: r1(S - end) } : { a: t.a, s, b: 'start', e: r1(end) }
}

export function Timeline({ e, seconds, t, onTime, playing, onPlay, layer, shown, onSpan }: {
  e: EditorCopy; seconds: number; t: number; onTime: (t: number) => void; playing: boolean; onPlay: () => void
  layer: Layer | null; /** When it really shows (words by AI have their own time). */ shown: { start: number; end: number } | null; onSpan: (s: Span) => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<{ kind: 't' | 'a' | 'b' | 'both'; from: number; span: { start: number; end: number } } | null>(null)
  const at = (x: number) => { const b = track.current!.getBoundingClientRect(); return Math.min(seconds, Math.max(0, ((x - b.left) / b.width) * seconds)) }
  const span = shown ?? (layer ? spanAt(layer.time, seconds) : null)
  function down(ev: PointerEvent<HTMLDivElement>) {
    const h = (ev.target as HTMLElement).closest<HTMLElement>('[data-e]')?.dataset.e as 'a' | 'b' | 'both' | undefined
    ev.currentTarget.setPointerCapture(ev.pointerId)
    drag.current = { kind: h ?? 't', from: at(ev.clientX), span: span ?? { start: 0, end: seconds } }
    if (!h) onTime(at(ev.clientX))
  }
  function move(ev: PointerEvent<HTMLDivElement>) {
    const g = drag.current
    if (!g) return
    const now = at(ev.clientX)
    if (g.kind === 't') { onTime(now); return }
    if (!layer) return
    const d = now - g.from
    if (!Math.abs(d) && !layer.follow) return
    const len = g.span.end - g.span.start
    const [a, b] = g.kind === 'a' ? [Math.min(g.span.end - 0.3, Math.max(0, g.span.start + d)), g.span.end] : g.kind === 'b' ? [g.span.start, Math.max(g.span.start + 0.3, Math.min(seconds, g.span.end + d))]
      : [Math.min(seconds - len, Math.max(0, g.span.start + d)), Math.min(seconds, Math.max(len, g.span.end + d))]
    onSpan(movedSpan(layer.time, seconds, a, b))
  }
  const pc = (n: number) => `${(n / seconds) * 100}%`
  return (
    <div className="ce-time" aria-label={e.time}>
      <button type="button" className="ce-play" aria-label={playing ? e.stop : e.play} onClick={onPlay}><Icon id={playing ? 'stop' : 'play'} /></button>
      <div ref={track} className="ce-track" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
        <div className="ce-ticks" aria-hidden>{Array.from({ length: Math.floor(seconds) + 1 }, (_, i) => <i key={i} style={{ left: pc(i) }}>{i}</i>)}</div>
        {span && layer && <div className="ce-span" data-e="both" title={e.timeOf} style={{ left: pc(span.start), width: pc(span.end - span.start) }}><i data-e="a" /><i data-e="b" /></div>}
        <input type="range" className="cr-sr" aria-label={e.time} min={0} max={seconds} step={0.1} value={t} onChange={(ev) => onTime(Number(ev.target.value))} />
        <b className="ce-head" style={{ left: pc(t) }} aria-hidden />
      </div>
      <output className="ce-now">{r1(t).toFixed(1)} {e.seconds}</output>
    </div>
  )
}
