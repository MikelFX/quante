// The pink ribbon that ties the homepage together. Every ribbon is a list of points along its middle,
// [x, y, width]; this file turns them into the outline of a flat band whose width follows the points
// (thin where it turns its edge to the viewer, wide where it lies flat) and into the middle line that
// a mask draws along while the page scrolls. Pure maths, run on the server: the page ships only paths.
export type RibbonPoint = readonly [x: number, y: number, width: number]

const r1 = (n: number) => Math.round(n * 10) / 10

/** Points on a smooth curve through `pts` (centripetal enough for our gentle bends), `step` per span. */
function sample(pts: readonly RibbonPoint[], step: number): RibbonPoint[] {
  const out: RibbonPoint[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let s = 0; s < step; s++) {
      const t = s / step, t2 = t * t, t3 = t2 * t
      const at = (k: 0 | 1 | 2) =>
        0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)
      out.push([at(0), at(1), Math.max(0.6, at(2))])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

const line = (pts: readonly (readonly [number, number])[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('')

/** `band` = the whole ribbon, `shade` = its darker lower edge, `mid` = the line a mask draws along. */
export function ribbonPaths(pts: readonly RibbonPoint[], step = 14): { band: string; shade: string; mid: string; max: number } {
  const s = sample(pts, step)
  const left: [number, number][] = [], right: [number, number][] = [], inner: [number, number][] = []
  s.forEach(([x, y, w], i) => {
    const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
    const nx = -dy / len, ny = dx / len
    left.push([x + (nx * w) / 2, y + (ny * w) / 2])
    right.push([x - (nx * w) / 2, y - (ny * w) / 2])
    inner.push([x + nx * w * 0.14, y + ny * w * 0.14])
  })
  return {
    band: `${line([...left, ...right.reverse()])}Z`,
    shade: `${line([...left, ...inner.reverse()])}Z`,
    mid: line(s.map(([x, y]) => [x, y] as const)),
    max: Math.max(...s.map((p) => p[2])),
  }
}
