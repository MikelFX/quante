// Content Creator editor — the time of the picture. It lives outside the editor's own state, so that
// playing redraws the picture and the time line only, never the shelves.
import { useSyncExternalStore } from 'react'

export class Clock {
  private now: { t: number; playing: boolean }
  private ears = new Set<() => void>()
  private raf = 0
  constructor(t: number) { this.now = { t, playing: false } }
  get = () => this.now
  hear = (f: () => void) => { this.ears.add(f); return () => { this.ears.delete(f) } }
  private tell(t: number, playing: boolean) { this.now = { t, playing }; for (const f of this.ears) f() }
  set(t: number) { cancelAnimationFrame(this.raf); this.tell(t, false) }
  stop() { this.set(this.now.t) }
  /** Plays from `from` to `to`, then stands at `rest` (or where it began). */
  play(from: number, to: number, rest = from) {
    cancelAnimationFrame(this.raf)
    let start = 0
    let last = 0
    const step = (at: number) => {
      start ||= at
      const t = from + (at - start) / 1000
      if (t >= to) { this.tell(rest, false); return }
      this.raf = requestAnimationFrame(step)
      if (at - last < 24) return
      last = at
      this.tell(t, true)
    }
    this.tell(from, true)
    this.raf = requestAnimationFrame(step)
  }
}
export const useClock = (c: Clock) => useSyncExternalStore(c.hear, c.get, c.get)
