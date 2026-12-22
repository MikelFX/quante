// Content Creator — how a layer arrives, moves and leaves. Every movement is written once, as a small
// expression that can both be calculated (the browser's preview, .v) and written out for ffmpeg (.s),
// so the finished file moves exactly like the preview. Pure.

export const ENTERS = ['none', 'fade', 'rise', 'drop', 'left', 'right', 'flyL', 'flyR', 'flyT', 'flyB', 'pop', 'zoom', 'spin', 'wipe', 'mask', 'type', 'words'] as const
export type EnterKind = (typeof ENTERS)[number]
export const EXITS = ['none', 'fade', 'rise', 'drop', 'left', 'right', 'flyL', 'flyR', 'flyT', 'flyB', 'pop', 'zoom', 'spin', 'wipe', 'mask'] as const
export type ExitKind = (typeof EXITS)[number]
export const LOOPS = ['none', 'float', 'pulse', 'sway', 'spin'] as const
export type LoopKind = (typeof LOOPS)[number]

// ─── Expressions of the time t ───────────────────────────────────────────────────────────────────
export interface Ex { v: (t: number) => number; s: string; c?: number }
const show = (n: number) => { const s = String(Math.round(n * 10000) / 10000); return n < 0 ? `(${s})` : s }
const num = (n: number): Ex => ({ v: () => n, s: show(n), c: n })
const ex = (x: Ex | number) => (typeof x === 'number' ? num(x) : x)
const T: Ex = { v: (t) => t, s: 't' }
const add = (a0: Ex | number, b0: Ex | number): Ex => { const a = ex(a0); const b = ex(b0); return a.c !== undefined && b.c !== undefined ? num(a.c + b.c) : a.c === 0 ? b : b.c === 0 ? a : { v: (t) => a.v(t) + b.v(t), s: `(${a.s}+${b.s})` } }
const mul = (a0: Ex | number, b0: Ex | number): Ex => { const a = ex(a0); const b = ex(b0); return a.c !== undefined && b.c !== undefined ? num(a.c * b.c) : a.c === 1 ? b : b.c === 1 ? a : a.c === 0 || b.c === 0 ? num(0) : { v: (t) => a.v(t) * b.v(t), s: `(${a.s}*${b.s})` } }
/** 0 before `from`, then evenly to 1 within `d` seconds. */
const ramp = (from: number, d: number): Ex => ({ v: (t) => Math.min(1, Math.max(0, (t - from) / d)), s: `min(1,max(0,(t-${show(from)})/${show(d)}))` })
const cube = (a: Ex): Ex => ({ v: (t) => a.v(t) ** 3, s: `pow(${a.s},3)` })
const sin = (a: Ex): Ex => ({ v: (t) => Math.sin(a.v(t)), s: `sin(${a.s})` })
const less = (a: Ex, n: number, x: Ex, y: Ex): Ex => ({ v: (t) => (a.v(t) < n ? x.v(t) : y.v(t)), s: `if(lt(${a.s},${show(n)}),${x.s},${y.s})` })
/** A staircase: after each of `at` it goes up by that step's share. */
const stairs = (at: number[], by: number[]): Ex => ({ v: (t) => at.reduce((a, x, i) => a + (t >= x ? by[i] : 0), 0), s: at.length ? `(${at.map((x, i) => `gte(t,${show(x)})*${show(by[i])}`).join('+')})` : '0' })

// ─── A layer's movement ──────────────────────────────────────────────────────────────────────────
export interface Moving {
  x: number; y: number; w: number; h: number; r: number
  start: number
  /** 0 = until the end. */
  end: number
  anim: { in: EnterKind; inD: number; out: ExitKind; outD: number; loop: LoopKind; amp: number; every: number }
  /** For "typed": what part of the line's width each letter ends at. */
  steps?: number[]
}
/** null = that part never moves. Shifts are in px of the format, `turn` in degrees. */
export interface Moves {
  fadeIn: [number, number] | null
  fadeOut: [number, number] | null
  dx: Ex | null; dy: Ex | null; k: Ex | null; turn: Ex | null
  /** What is seen through the layer's own rectangle: 0 → 1 = uncovered from the left (from below),
   *  1 = all of it, 1 → 2 = covered again. */
  across: Ex | null; up: Ex | null
}
const NEAR = 46
const TYPE_STEP = 0.045

/** How long the arrival takes: never more than half of the time the layer is there. */
const time = (d: number, l: Moving, S: number) => Math.min(d, Math.max(0.08, ((l.end || S || 60) - l.start) / 2))

export function movesOf(l: Moving, cv: { width: number; height: number }, seconds: number): Moves {
  const m: Moves = { fadeIn: null, fadeOut: null, dx: null, dy: null, k: null, turn: null, across: null, up: null }
  if (!(seconds > 0)) return m
  const { anim } = l
  // Turned layers can't be uncovered along a straight edge of the picture: they fade instead.
  const cut = (k: EnterKind | ExitKind) => (l.r % 360 !== 0 && ['wipe', 'mask', 'type'].includes(k) ? 'fade' : k)
  const inD = time(anim.inD, l, seconds)
  const outD = time(anim.outD, l, seconds)
  const far = { flyL: -(l.x + l.w + 30), flyR: cv.width - l.x + 30, flyT: -(l.y + l.h + 30), flyB: cv.height - l.y + 30 }
  let dx: Ex = num(0); let dy: Ex = num(0); let k: Ex = num(1); let turn: Ex = num(0); let across: Ex | null = null; let up: Ex | null = null

  const go = (kind: string, rest: Ex, out: boolean) => {
    // `rest` = how far from its place it still is: 1 → 0 arriving, 0 → 1 leaving.
    if (kind === 'rise') dy = add(dy, mul(rest, out ? -NEAR : NEAR))
    else if (kind === 'drop') dy = add(dy, mul(rest, out ? NEAR : -NEAR))
    else if (kind === 'left') dx = add(dx, mul(rest, out ? -NEAR * 1.6 : NEAR * 1.6))
    else if (kind === 'right') dx = add(dx, mul(rest, out ? NEAR * 1.6 : -NEAR * 1.6))
    else if (kind === 'flyL' || kind === 'flyR') dx = add(dx, mul(rest, far[kind]))
    else if (kind === 'flyT' || kind === 'flyB') dy = add(dy, mul(rest, far[kind]))
    else if (kind === 'zoom') k = mul(k, add(1, mul(rest, out ? 0.5 : 0.6)))
    else if (kind === 'spin') { turn = add(turn, mul(rest, out ? 160 : -160)); k = mul(k, add(1, mul(rest, -0.7))) }
  }

  const enter = cut(anim.in)
  if (enter !== 'none') {
    const p = ramp(l.start, inD)
    const rest = cube(add(1, mul(p, -1)))
    if (enter === 'pop' || enter === 'words') k = mul(k, less(p, 0.7, add(0.6, mul(p, 0.47 / 0.7)), add(1.07, mul(add(p, -0.7), -0.07 / 0.3))))
    else if (enter === 'wipe') across = add(1, mul(rest, -1))
    else if (enter === 'mask') up = add(1, mul(rest, -1))
    else if (enter === 'type') {
      const s = l.steps ?? [1]
      const each = Math.min(TYPE_STEP, Math.max(0.012, (((l.end || seconds) - l.start) * 0.5) / s.length))
      across = stairs(s.map((_, i) => l.start + i * each), s.map((x, i) => x - (i ? s[i - 1] : 0)))
    } else go(enter, rest, false)
    if (!['wipe', 'mask', 'type'].includes(enter) && !enter.startsWith('fly')) m.fadeIn = [l.start, enter === 'pop' || enter === 'words' ? inD / 2 : inD]
  }
  const leave = cut(anim.out)
  if (leave !== 'none' && l.end > 0) {
    const p = ramp(l.end - outD, outD)
    const rest = cube(p)
    if (leave === 'pop') k = mul(k, add(1, mul(rest, -0.4)))
    else if (leave === 'wipe') across = add(across ?? 1, rest)
    else if (leave === 'mask') up = add(up ?? 1, rest)
    else go(leave, rest, true)
    if (!['wipe', 'mask'].includes(leave) && !leave.startsWith('fly')) m.fadeOut = [l.end - outD, outD]
  }
  if (anim.loop !== 'none') {
    const wave = sin(mul(add(T, -l.start), (2 * Math.PI) / anim.every))
    const amp = anim.amp / 100
    if (anim.loop === 'float') dy = add(dy, mul(wave, amp * 48))
    else if (anim.loop === 'pulse') k = mul(k, add(1, mul(wave, amp * 0.14)))
    else if (anim.loop === 'sway') turn = add(turn, mul(wave, amp * 16))
    else turn = add(turn, mul(add(T, -l.start), 360 / anim.every))
  }
  const moving = (e: Ex, still: number) => (e.c === still ? null : e)
  return { ...m, dx: moving(dx, 0), dy: moving(dy, 0), k: moving(k, 1), turn: moving(turn, 0), across, up }
}

export interface Pose { a: number; dx: number; dy: number; k: number; r: number; across: number; up: number }
const HIDDEN: Pose = { a: 0, dx: 0, dy: 0, k: 1, r: 0, across: 1, up: 1 }

/** Where a layer is at a time (opacity 0 when it isn't there). */
export function poseAt(l: Pick<Moving, 'start' | 'end'>, m: Moves, t: number): Pose {
  if (t < l.start || (l.end > 0 && t >= l.end)) return HIDDEN
  const a = Math.min(m.fadeIn ? Math.min(1, (t - m.fadeIn[0]) / m.fadeIn[1]) : 1, m.fadeOut ? Math.min(1, Math.max(0, 1 - (t - m.fadeOut[0]) / m.fadeOut[1])) : 1)
  return { a, dx: m.dx?.v(t) ?? 0, dy: m.dy?.v(t) ?? 0, k: m.k?.v(t) ?? 1, r: m.turn?.v(t) ?? 0, across: m.across?.v(t) ?? 1, up: m.up?.v(t) ?? 1 }
}

/** The pose as CSS, for the preview. The window (clip-path) moves against the content for "mask". */
export function poseStyle(p: Pose, h: number, turned: number): { opacity: string; transform: string; clipPath: string } {
  const slide = p.up === 1 ? 0 : (1 - p.up) * h
  const clip = p.across !== 1 ? (p.across < 1 ? `inset(0 ${(1 - p.across) * 100}% 0 0)` : `inset(0 0 0 ${(p.across - 1) * 100}%)`)
    : p.up !== 1 ? (p.up < 1 ? `inset(0 0 ${(1 - p.up) * 100}% 0)` : `inset(${(p.up - 1) * 100}% 0 0 0)`) : 'none'
  const turn = p.r + turned
  return {
    opacity: String(Math.round(p.a * 1000) / 1000), clipPath: clip,
    transform: `translate(${(p.dx).toFixed(2)}px,${(p.dy + slide).toFixed(2)}px)${turn ? ` rotate(${turn.toFixed(3)}deg)` : ''}${p.k !== 1 ? ` scale(${p.k.toFixed(4)})` : ''}`,
  }
}
