// A torn paper edge: a jagged line across 2400 units, the same on every visit (seeded). Pure maths,
// run on the server. `fibre` is the pale inner paper that shows where the coloured sheet was ripped.
const W = 2400
function rng(seed: number) {
  let s = seed * 9301 + 49297
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280)
}

export function tornPaths(seed: number): { sheet: string; fibre: string } {
  const r = rng(seed), a = r() * 6, b = r() * 6
  const top: [number, number][] = [], rip: [number, number][] = []
  let x = -10, drift = 0
  while (x < W + 20) {
    drift = drift * 0.72 + (r() - 0.5) * 9
    const y = 30 + 7 * Math.sin(x / 210 + a) + 4 * Math.sin(x / 67 + b) + drift
    top.push([x, y])
    rip.push([x + (r() - 0.5) * 8, y - 4 - r() * 9 - (r() > 0.86 ? 6 : 0)])
    x += 7 + r() * 17
  }
  const d = (p: [number, number][]) => `M-10 80L${p.map(([px, py]) => `${px.toFixed(0)} ${py.toFixed(1)}`).join('L')}L${W + 20} 80Z`
  return { sheet: d(top), fibre: d(rip) }
}
