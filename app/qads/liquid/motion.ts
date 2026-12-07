// Qads liquid look — what moves, as pure functions of time (seconds since the stage woke up), so
// a frame can be drawn for any moment and tested without a browser (__tests__/qads-liquid.test.mjs).
// Everything is in CSS px of the stage's canvas box. Nothing here is random at run time.

/** One line of liquid text. */
export interface LineBox {
  /** Ink from x0 to x1 along the baseline. */
  x0: number
  x1: number
  /** Baseline y, cap height and font size. */
  base: number
  cap: number
  size: number
  /** How far the glyphs lean: x shift per px above the baseline. */
  shear: number
  /** Runs of ink along the baseline, [from, to). A drip only hangs from real ink. */
  spans: [number, number][]
}
export interface Drop { x: number; y: number; r: number; w: number }
export interface Ripple { x: number; y: number; age: number; k: number }

export const MAX_DROPS = 12
export const MAX_RIPPLES = 6

const TAU = Math.PI * 2
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (u: number) => { const v = clamp01(u); return v * v * (3 - 2 * v) }

/** How far line `i` has poured in, t seconds after the stage woke: 0 → 1, each line a beat later. */
export function fillAt(t: number, line: number): number {
  const start = 0.1 + line * 0.5
  const dur = line === 0 ? 1.55 : 1.15
  const u = clamp01((t - start) / dur)
  return 1 - (1 - u) * (1 - u)
}
/** When every line of an n-line stage has poured in. */
export function fillEnd(lines: number): number {
  return lines <= 1 ? 1.65 : 0.1 + (lines - 1) * 0.5 + 1.15
}

// Beads that keep the wordmark company. cx, cy: centre in wordmark units (x: 0–1 across the ink,
// y: 0 = cap top, 1 = baseline); ax, ay: how far they wander; r: radius in cap heights.
const SATELLITES = [
  { cx: 1.035, cy: 0.2, ax: 0.03, ay: 0.2, r: 0.062, f1: 0.071, f2: 0.113, p1: 0.4, p2: 1.9 },
  { cx: 0.3, cy: 1.2, ax: 0.085, ay: 0.075, r: 0.047, f1: 0.053, f2: 0.127, p1: 2.2, p2: 0.3 },
  { cx: -0.035, cy: 0.56, ax: 0.022, ay: 0.3, r: 0.054, f1: 0.097, f2: 0.061, p1: 4.0, p2: 5.1 },
]

/** The beads around the wordmark at time t. They bud off once the letters have poured in. */
export function satellites(wm: LineBox, t: number): Drop[] {
  const W = wm.x1 - wm.x0
  const top = wm.base - wm.cap
  return SATELLITES.map((s, i) => {
    const y = top + (s.cy + s.ay * Math.sin(TAU * s.f2 * t + s.p2)) * wm.cap
    const x = wm.x0 + (s.cx + s.ax * Math.sin(TAU * s.f1 * t + s.p1)) * W + wm.shear * (wm.base - y)
    const r = wm.cap * s.r * (1 + 0.1 * Math.sin(TAU * 0.19 * t + i * 2.1))
    return { x, y, r, w: smooth((t - 1.9 - i * 0.4) / 0.9) }
  })
}

// Drops that fly into the letters while they pour in (dx, dy from the wordmark's centre, in cap heights).
const GATHER = [
  { dx: -3.3, dy: -1.25, to: 0.14, at: 0.55 },
  { dx: 3.5, dy: -0.9, to: 0.82, at: 0.75 },
  { dx: -2.6, dy: 1.3, to: 0.4, at: 0.95 },
  { dx: 2.4, dy: 1.45, to: 0.63, at: 1.15 },
]

/** The intro: four drops race into the wordmark and are swallowed by it. */
export function gather(wm: LineBox, t: number): Drop[] {
  if (t > 1.6) return []
  const W = wm.x1 - wm.x0, mx = (wm.x0 + wm.x1) / 2, my = wm.base - wm.cap / 2
  return GATHER.map((g) => {
    const u = clamp01(t / g.at)
    const e = u * u * (3 - 2 * u)
    const tx = wm.x0 + g.to * W, ty = my
    const sx = mx + g.dx * wm.cap, sy = my + g.dy * wm.cap
    // swallowed: the bead shrinks to nothing in the last stretch
    const r = wm.cap * 0.1 * (1 - smooth((u - 0.82) / 0.18))
    return { x: sx + (tx - sx) * e, y: sy + (ty - sy) * e, r, w: smooth(t / 0.25) }
  })
}

export const DRIP = { first: 3.6, period: 6.8, swell: 1.35, land: 0.32, gravity: 1800 }

/** Where the k-th drip hangs: the middle of a run of ink, preferably above the line below. */
export function dripSpot(wm: LineBox, target: LineBox | null, k: number): number | null {
  const R = wm.cap * 0.085
  const wide = wm.spans.filter(([a, b]) => b - a >= R * 1.6)
  if (!wide.length) return null
  const over = target ? wide.filter(([a, b]) => (a + b) / 2 > target.x0 + R && (a + b) / 2 < target.x1 - R) : []
  const pool = over.length ? over : wide
  const [a, b] = pool[(k * 2 + 1) % pool.length]
  // a little left or right of the middle, so two drips from one stroke don't trace the same line
  return (a + b) / 2 + (((k * 7) % 5) - 2) * 0.06 * (b - a)
}

/**
 * The drip: a bead swells under the wordmark, lets go, falls onto the line below and is taken in;
 * the line answers with a ripple. Every `DRIP.period` seconds, from another letter each time.
 */
export function drip(wm: LineBox, target: LineBox | null, t: number): { drops: Drop[]; ripples: Ripple[] } {
  const drops: Drop[] = [], ripples: Ripple[] = []
  if (t < DRIP.first) return { drops, ripples }
  const k = Math.floor((t - DRIP.first) / DRIP.period)
  const tau = t - DRIP.first - k * DRIP.period
  const x = dripSpot(wm, target, k)
  if (x === null) return { drops, ripples }
  const R = wm.cap * 0.085
  const hang = wm.base + R * 0.95
  const landY = target ? target.base - target.cap / 2 : wm.base + wm.cap * 2.2
  const fall = Math.min(0.55, Math.max(0.2, Math.sqrt((2 * Math.max(8, landY - hang)) / DRIP.gravity)))
  if (tau < DRIP.swell) {
    const u = smooth(tau / DRIP.swell)
    const r = R * (0.25 + 0.75 * u)
    drops.push({ x, y: wm.base - r * 0.55 + r * 1.5 * u * u, r, w: 1 })
  } else if (tau < DRIP.swell + fall) {
    const u = (tau - DRIP.swell) / fall
    drops.push({ x, y: hang + (landY - hang) * u * u, r: R * (target ? 1 : 1 - smooth(u * 1.1 - 0.1)), w: 1 })
    // the thread it leaves behind: a smaller bead that follows and thins out
    const v = Math.max(0, u - 0.2)
    drops.push({ x, y: hang - R * 0.5 + (landY - hang) * v * v, r: R * 0.5 * (1 - u), w: 1 })
  } else if (target && tau < DRIP.swell + fall + DRIP.land) {
    const u = (tau - DRIP.swell - fall) / DRIP.land
    drops.push({ x, y: landY, r: R * (1 - smooth(u)), w: 1 })
  }
  const let_go = tau - DRIP.swell
  if (let_go >= 0 && let_go < 1.6) ripples.push({ x, y: wm.base - wm.cap * 0.2, age: let_go, k: 0.45 })
  const landed = tau - DRIP.swell - fall
  if (target && landed >= 0 && landed < 2.4) ripples.push({ x, y: landY, age: landed, k: 1 })
  return { drops, ripples }
}

/** Everything the hero's liquid does by itself at time t (the pointer's bead comes on top). */
export function heroScene(lines: LineBox[], t: number): { drops: Drop[]; ripples: Ripple[] } {
  const wm = lines[0]
  if (!wm) return { drops: [], ripples: [] }
  const d = drip(wm, lines[1] ?? null, t)
  // one long swell across the wordmark as it wakes
  const ripples = d.ripples.slice()
  if (t > 1.2 && t < 3.4) ripples.push({ x: wm.x0, y: wm.base - wm.cap / 2, age: t - 1.2, k: 0.7 })
  const drops = [...gather(wm, t), ...satellites(wm, t), ...d.drops].filter((p) => p.r > 0.2 && p.w > 0.003)
  return { drops: drops.slice(0, MAX_DROPS - 1), ripples: ripples.slice(0, MAX_RIPPLES - 3) }
}

/** The pointer's bead trails the cursor like something with weight: where it is `dt` seconds on. */
export function follow(pos: number, target: number, dt: number, rate = 9): number {
  return pos + (target - pos) * (1 - Math.exp(-rate * Math.max(0, dt)))
}
