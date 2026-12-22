// How a batch of Agency stores builds (lib/generation/batch.ts runs AGENCY_BATCH_CONCURRENCY at a time;
// the next brief starts as soon as a place frees up). Pure: the batch picture on /agencies
// (app/(home)/_components/tools/BatchStreet.tsx) replays it, sped up, and a test checks it never builds more at once.

/** Start and finish (ms) of every brief: `concurrency` places, each brief takes the first free one. */
export function schedule(size: number, concurrency: number): { start: number; end: number }[] {
  const free = Array.from({ length: Math.max(1, Math.floor(concurrency)) }, () => 0)
  return Array.from({ length: Math.max(0, Math.floor(size)) }, (_, i) => {
    const slot = free.indexOf(Math.min(...free))
    const start = free[slot]
    const end = start + 2300 + ((i * 37) % 7) * 240
    free[slot] = end
    return { start, end }
  })
}

export type BatchState = 'queued' | 'building' | 'done'
export const stateAt = (s: { start: number; end: number }, t: number): BatchState => (t >= s.end ? 'done' : t >= s.start ? 'building' : 'queued')

/** The frame shown before the run plays (and with reduced motion): a third done, every place busy. */
export function stillFrame(plan: { start: number; end: number }[]): number {
  if (!plan.length) return 0
  const ends = plan.map((p) => p.end).sort((a, b) => a - b)
  return ends[Math.max(0, Math.floor(plan.length / 3) - 1)] + 400
}
