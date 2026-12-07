// Qads liquid look — the glass cubes that float in the studio behind the page (owner's reference:
// the frames of our 4K Qads ad). Pure: where every cube is at a time and a scroll position, as
// plain numbers the renderer (studio.ts) turns into matrices. Nothing is random at run time: the
// field is dealt once from a seed, so the page looks the same on every visit and in every test.

export type CubeKind = 0 | 1 | 2   // clear glass · frosted · dark and glossy
export type CubeLayer = 0 | 1 | 2  // far (small, soft) · middle (sharp) · near (large, out of focus)

export interface Cube {
  layer: CubeLayer
  kind: CubeKind
  /** Home position: x in half-widths of the view (−1 … 1 = edge to edge), y in view heights along the layer's loop. */
  x: number
  y: number
  /** Edge length as a share of the view's height. */
  size: number
  /** Turning: unit axis, radians per second, starting angle. */
  axis: [number, number, number]
  spin: number
  phase: number
  /** Bobbing: amplitude (view heights) and speed (rad/s). */
  bob: number
  bobSpeed: number
}

/**
 * How each layer answers to scrolling (share of the page's own speed), how fast it rises by itself
 * (view heights a second — owner 2026-12-07: „pozadí je nehybné, nic se v něm neděje“), how long its
 * loop is (view heights) and how far it lies.
 */
export const LAYERS = [
  { parallax: 0.22, rise: 0.012, loop: 2.4, depth: 20 },
  { parallax: 0.48, rise: 0.02, loop: 3.0, depth: 10 },
  { parallax: 1.12, rise: 0.03, loop: 4.2, depth: 4.4 },
] as const

/** Small deterministic generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Deals the cubes. The middle column of the view is where the page's content sits, so the sharp
 * middle layer and the big near cubes keep to the sides; only small far ones cross behind the text.
 */
export function dealCubes(seed = 7, count: [number, number, number] = [26, 13, 5]): Cube[] {
  const r = rng(seed)
  const out: Cube[] = []
  const between = (a: number, b: number) => a + (b - a) * r()
  for (const layer of [0, 1, 2] as CubeLayer[]) {
    const n = count[layer]
    for (let i = 0; i < n; i++) {
      // spread along the loop in even steps with a little disorder, so no stretch of the page is empty
      const y = ((i + between(0.15, 0.85)) / n) * LAYERS[layer].loop
      const side = (i + layer) % 2 ? 1 : -1
      // every fourth middle cube strays towards the text: a sharp shape passing behind a glass panel is what makes it glass
      const x = layer === 0 ? between(-1.08, 1.08) : side * (layer === 1 ? (i % 4 === 1 ? between(0.3, 0.56) : between(0.56, 1.04)) : between(0.72, 1.16))
      const size = layer === 0 ? between(0.028, 0.08) : layer === 1 ? between(0.06, 0.125) : between(0.2, 0.32)
      const k = r()
      const kind: CubeKind = layer === 2 ? (k < 0.7 ? 1 : 0) : k < 0.46 ? 0 : k < 0.8 ? 1 : 2
      const ax: [number, number, number] = [between(-1, 1), between(-1, 1), between(-1, 1)]
      const len = Math.hypot(ax[0], ax[1], ax[2]) || 1
      out.push({
        layer, kind, x, y, size,
        axis: [ax[0] / len, ax[1] / len, ax[2] / len],
        spin: (r() < 0.5 ? -1 : 1) * between(0.1, 0.26) * (layer === 2 ? 0.6 : 1),
        phase: between(0, Math.PI * 2),
        bob: between(0.012, 0.034),
        bobSpeed: between(0.25, 0.6),
      })
    }
  }
  return out
}

export interface CubePose {
  /** Centre in view units: x in half-widths, y in half-heights (+1 = top), both may lie outside the view. */
  x: number
  y: number
  /** Turn so far (radians about the cube's axis). */
  angle: number
}

/**
 * Where a cube is `t` seconds in, with the page scrolled by `scroll` view heights and the pointer
 * at (px, py) in −1 … 1. The layers rise slowly by themselves and pass by faster while the page
 * scrolls; a cube that leaves through the top comes back from below: the layer loops. `turn` is an
 * extra turn (radians) the renderer adds from the scroll, so scrolling also tumbles the cubes.
 */
export function cubePose(c: Cube, t: number, scroll: number, px = 0, py = 0, turn = 0): CubePose {
  const L = LAYERS[c.layer]
  // position along the loop, measured downwards from 0.5 view heights above the top edge
  const along = (((c.y - scroll * L.parallax - t * L.rise) % L.loop) + L.loop) % L.loop
  const down = along - 0.5 + c.bob * Math.sin(t * c.bobSpeed + c.phase)
  const lean = 0.012 + 0.03 * c.layer
  return {
    x: c.x + 0.6 * c.bob * Math.cos(t * c.bobSpeed * 0.7 + c.phase) - px * lean,
    y: 1 - 2 * down + py * lean,
    angle: c.phase + c.spin * t + Math.sign(c.spin) * turn,
  }
}

/** A cube with rounded edges: positions and normals (interleaved x y z nx ny nz) and triangle indices. */
export function roundedCube(bevel = 0.16): { vertices: Float32Array; indices: Uint16Array } {
  const b = bevel
  const lines = [-1, -1 + b / 3, -1 + (2 * b) / 3, -1 + b, 0, 1 - b, 1 - (2 * b) / 3, 1 - b / 3, 1]
  const n = lines.length
  const v: number[] = [], idx: number[] = []
  const faces: [number, number, number][] = [[0, 1, 2], [1, 2, 0], [2, 0, 1]]
  for (const [a, bb, c] of faces) {
    for (const s of [1, -1]) {
      const start = v.length / 6
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const p = [0, 0, 0]
          p[a] = lines[i]
          p[bb] = lines[j]
          p[c] = s
          const inner = p.map((q) => Math.max(-(1 - b), Math.min(1 - b, q)))
          const d = [p[0] - inner[0], p[1] - inner[1], p[2] - inner[2]]
          const len = Math.hypot(d[0], d[1], d[2]) || 1
          const nn = [d[0] / len, d[1] / len, d[2] / len]
          v.push(inner[0] + nn[0] * b, inner[1] + nn[1] * b, inner[2] + nn[2] * b, nn[0], nn[1], nn[2])
        }
      }
      for (let j = 0; j < n - 1; j++) {
        for (let i = 0; i < n - 1; i++) {
          const q = start + j * n + i
          // counter-clockwise seen from outside
          if (s > 0) idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n)
          else idx.push(q, q + n, q + 1, q + 1, q + n, q + n + 1)
        }
      }
    }
  }
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) }
}

/** Rotation by `angle` about a unit axis, column-major 3 × 3. */
export function rotation(axis: [number, number, number], angle: number): Float32Array {
  const [x, y, z] = axis
  const c = Math.cos(angle), s = Math.sin(angle), k = 1 - c
  return new Float32Array([
    c + x * x * k, y * x * k + z * s, z * x * k - y * s,
    x * y * k - z * s, c + y * y * k, z * y * k + x * s,
    x * z * k + y * s, y * z * k - x * s, c + z * z * k,
  ])
}
