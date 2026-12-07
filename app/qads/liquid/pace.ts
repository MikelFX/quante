// Keeps the liquid look smooth on a device that cannot hold the frame rate: both loops (the studio
// behind the page and the mercury headings) feed the time between animation frames in, and step
// their own quality down when frames keep arriving late. It never steps back up — a page that
// flickers between two qualities is worse than one that settled on the lower one. Pure.

export interface PaceLevel {
  /** The studio's pixel-ratio cap, and how many animation frames pass per drawn one. */
  studioDpr: number
  studioEvery: number
  /** The headings' pixel-ratio cap, and their samples per pixel on a 1× screen. */
  liquidDpr: number
  liquidSamples: number
}

export const PACE_LEVELS: readonly PaceLevel[] = [
  { studioDpr: 1.5, studioEvery: 1, liquidDpr: 2, liquidSamples: 4 },
  { studioDpr: 1, studioEvery: 1, liquidDpr: 1.5, liquidSamples: 1 },
  { studioDpr: 1, studioEvery: 2, liquidDpr: 1, liquidSamples: 1 },
  { studioDpr: 0.75, studioEvery: 2, liquidDpr: 1, liquidSamples: 1 },
]

/** Frames slower than this (smoothed, ms) count as late: under ~42 frames a second. */
export const PACE_LATE_MS = 24
/** This many late frames in a row-ish (two on-time ones forgive one late one) → one level down. */
export const PACE_PATIENCE = 45

export interface Pace { level: number; last: number; ema: number; late: number }

export function newPace(): Pace {
  return { level: 0, last: 0, ema: 16.7, late: 0 }
}

/**
 * Feed it every animation frame's timestamp (ms). Callbacks of the same frame carry the same
 * timestamp, so several loops may call it — the frame is counted once. Returns true when the level
 * just dropped.
 */
export function paceStep(p: Pace, now: number): boolean {
  if (now === p.last) return false
  const dt = now - p.last
  const first = p.last === 0
  p.last = now
  // the first frame, a tab that was hidden, a long task: none of them says anything about the GPU
  if (first || dt <= 0 || dt > 250) return false
  p.ema += (dt - p.ema) * 0.12
  if (p.ema > PACE_LATE_MS) p.late++
  else p.late = Math.max(0, p.late - 2)
  if (p.late < PACE_PATIENCE || p.level >= PACE_LEVELS.length - 1) return false
  p.level++
  p.late = 0
  p.ema = 16.7
  return true
}

/** The one pace of the page: the studio and the headings share the screen and the GPU. */
export const pagePace: Pace = newPace()
