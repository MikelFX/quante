// Qads liquid look (owner 2026-12-07: „rtuť reálná místo hlavních nadpisů“) — the liquid field of
// a text. A glyph mask blurred with a small Gaussian: 0 outside, 1 inside, .5 on the outline. The
// shader thresholds it (crisp at any size, corners rounded the way surface tension rounds them),
// raises a round shoulder from it and lets drops fuse with it. Pure maths, no DOM
// (__tests__/qads-liquid.test.mjs).

/** Sizes of n box blurs that together approximate a Gaussian of this sigma (odd, ≥ 1). */
export function gaussBoxes(sigma: number, n = 3): number[] {
  const ideal = Math.sqrt((12 * sigma * sigma) / n + 1)
  let lo = Math.floor(ideal)
  if (lo % 2 === 0) lo--
  lo = Math.max(1, lo)
  const hi = lo + 2
  const m = Math.round((12 * sigma * sigma - n * lo * lo - 4 * n * lo - 3 * n) / (-4 * lo - 4))
  return Array.from({ length: n }, (_, i) => (i < m ? lo : hi))
}

// One box blur over `lines` lines of `n` samples (rows: stride 1, lineStride w; columns: stride w,
// lineStride 1). Outside the image counts as empty.
function boxPass(src: Float32Array, dst: Float32Array, n: number, lines: number, stride: number, lineStride: number, r: number, pre: Float64Array) {
  const k = 1 / (2 * r + 1)
  for (let l = 0; l < lines; l++) {
    const o = l * lineStride
    pre[0] = 0
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + src[o + i * stride]
    for (let i = 0; i < n; i++) {
      const a = i - r < 0 ? 0 : i - r
      const b = i + r + 1 > n ? n : i + r + 1
      dst[o + i * stride] = (pre[b] - pre[a]) * k
    }
  }
}

/** Gaussian blur of a w × h image (three box passes each way). Returns a new array. */
export function gaussBlur(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const a = Float32Array.from(src)
  if (!(sigma > 0.3)) return a
  const b = new Float32Array(w * h)
  const pre = new Float64Array(Math.max(w, h) + 1)
  for (const box of gaussBoxes(sigma)) {
    const r = (box - 1) / 2
    if (r < 1) continue
    boxPass(a, b, w, h, 1, w, r, pre)   // along rows: a → b
    boxPass(b, a, h, w, w, 1, r, pre)   // along columns: b → a
  }
  return a
}

/** One line of text: its own glyphs only, on the rows it can reach. */
export interface FieldLayer {
  /** Coverage of the line's glyphs on rows y0 … y0 + rows − 1: w × rows floats, 0–1. */
  mask: Float32Array
  /** Coverage of only its tinted glyphs (the <em> part), same size; optional. */
  tint?: Float32Array | null
  /** Blur of the surface in texels: how round the liquid's edge is. */
  sigma: number
  /** The wide blur in texels: the broad dome over thick strokes, the soft shadow, the melted shape. */
  wide: number
  y0: number
  rows: number
}

/**
 * The texture the shader reads, RGB float, w × h: R = the liquid field, G = the wide field,
 * B = how much of the liquid here is tinted. Where lines meet, the fuller one wins.
 */
export function composeField(layers: FieldLayer[], w: number, h: number): Float32Array {
  const out = new Float32Array(w * h * 3)
  for (const L of layers) {
    const y0 = Math.max(0, Math.floor(L.y0)), rows = Math.min(h - y0, Math.floor(L.rows))
    if (rows <= 0 || L.mask.length < w * rows) continue
    const m = L.mask.length === w * rows ? L.mask : L.mask.subarray(0, w * rows)
    const surf = gaussBlur(m, w, rows, L.sigma)
    const wide = gaussBlur(m, w, rows, L.wide)
    const tint = L.tint ? gaussBlur(L.tint.subarray(0, w * rows), w, rows, L.sigma) : null
    for (let i = 0, o = y0 * w * 3; i < surf.length; i++, o += 3) {
      if (surf[i] > out[o]) out[o] = surf[i]
      if (wide[i] > out[o + 1]) out[o + 1] = wide[i]
      if (tint && tint[i] > out[o + 2]) out[o + 2] = tint[i]
    }
  }
  return out
}

/** How round the liquid's edge is for a font size, in CSS px (never under a readable minimum). */
export function surfaceSigma(fontSize: number, soft = 1): number {
  return Math.max(1.05, fontSize * 0.021 * soft)
}

/** The wide blur for a font size, in CSS px: about a third of a heavy stroke. */
export function wideSigma(fontSize: number, soft = 1): number {
  return Math.max(2.4 * surfaceSigma(fontSize, soft), fontSize * 0.062)
}

/** Texels per CSS px so the smallest edge still spans ≥ 2 texels, within a texture budget. */
export function fieldScale(minSigmaCss: number, wCss: number, hCss: number, maxDim = 2048): number {
  let s = Math.min(3, Math.max(1, 2.1 / Math.max(0.2, minSigmaCss)))
  const big = Math.max(wCss, hCss)
  if (big * s > maxDim) s = maxDim / big
  return s
}

/** Runs of ink along one row of a coverage mask: [from, to) in texels, at least `min` wide. */
export function inkSpans(mask: Float32Array, w: number, row: number, min = 2): [number, number][] {
  const out: [number, number][] = []
  let from = -1
  for (let x = 0; x <= w; x++) {
    const on = x < w && mask[row * w + x] > 0.5
    if (on && from < 0) from = x
    else if (!on && from >= 0) { if (x - from >= min) out.push([from, x]); from = -1 }
  }
  return out
}
