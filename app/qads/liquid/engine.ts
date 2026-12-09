// Qads liquid look — the engine behind <LiquidStage>. One WebGL2 context for every stage on the
// page (browsers allow only a handful): each stage is drawn into it and copied into the stage's own
// 2D canvas, which scrolls with the page like any other element. A title is still metal: drawn
// once, ahead of time (before it scrolls into view, never a blank heading), and again only for a
// hover, a tap, new words or a new theme. The hero (the wordmark) is alive: it pours in, beads keep
// it company, it drips. It holds still while the page scrolls and moves at ~30 frames a second on
// touch screens (owner 2026-12-07: „když scrolluju tak se to seká“). Off screen, a hidden tab and
// "no motion" cost nothing. Without WebGL2 the stages simply stay CSS chrome text.

import { surfaceSigma } from './field'
import { liquidContext, liquidForced } from './gl'
import { measure, rasterize, type Layout, type Pad } from './glyphs'
import { fillAt, follow, heroScene, MAX_DROPS, MAX_RIPPLES, type Drop, type Ripple } from './motion'
import { PACE_LEVELS, pagePace, paceStep } from './pace'
import { scrollingAt, watchScroll } from './scroll'
import { LIQUID_FRAG, LIQUID_VERT, MAX_BANDS } from './shader'

export type LiquidScene = 'hero' | 'title'
export interface LiquidHandle { dispose(): void }

const PAD: Record<LiquidScene, Pad> = {
  hero: { l: 56, r: 56, t: 44, b: 64 },
  title: { l: 30, r: 30, t: 26, b: 32 },
}
const MORPH_MS = 950
const SWELL = 0.03
const HORIZON = 0.25
const REDUCE = '(prefers-reduced-motion: reduce)'
/** A title's surface: the settled one the hero reaches once it has poured in (also the "no motion" frame). */
const SETTLED_T = 40
/** A hero that stands formed from its first frame starts its clock here: past the pour and the
 *  drops that fly in (motion.ts), so only the afterglow is left — the swell across the finished
 *  letters, the beads that bud off, the drips. */
const FORMED_T = 1.6
/** Rings from the mouse, a click or a tap fade within this (ms). */
const RIPPLE_MS = 2200
/** Touch screens: the hero's frames at least this far apart (ms), ~30 a second. */
const TOUCH_GAP_MS = 30
/** How far beyond the view a stage is already drawn (IntersectionObserver rootMargin). */
const AHEAD = '75% 0px'

const TOKENS = ['sky', 'low', 'glow', 'ground', 'deep', 'rim', 'tint', 'cool', 'shade', 'halo'] as const
type Palette = Record<(typeof TOKENS)[number], [number, number, number, number]>

interface GLState {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  prog: WebGLProgram
  vao: WebGLVertexArrayObject | null
  u: Record<string, WebGLUniformLocation | null>
  lost: boolean
}

let state: GLState | null | false = null
const stages = new Set<Stage>()
let raf = 0
let palette: Palette | null = null
let wired = false
let born = 0, paced = 0, forced = false, coarse = false
const pointer = { x: -1e4, y: -1e4, mouse: false, nx: 0.5, ny: 0.5, tx: 0, ty: 0 }

/** True when the visitor (site setting or system) asked for no motion. */
export function liquidStill(): boolean {
  return document.documentElement.dataset.motion === 'off' || window.matchMedia(REDUCE).matches
}

/** Before first paint: the liquid will pour in, so the CSS chrome text must not flash first. */
export function promiseLiquid() {
  try {
    if (state === false || !('WebGL2RenderingContext' in window) || liquidStill()) return
    document.documentElement.dataset.qlq = '1'
    window.setTimeout(dropPromise, 4000)
  } catch { /* the CSS text stays */ }
}
function dropPromise() { delete document.documentElement.dataset.qlq }

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    if (process.env.NODE_ENV !== 'production') console.warn('[qads liquid]', gl.getShaderInfoLog(s))
    gl.deleteShader(s)
    return null
  }
  return s
}

function program(gl: WebGL2RenderingContext) {
  const vs = compile(gl, gl.VERTEX_SHADER, LIQUID_VERT), fs = compile(gl, gl.FRAGMENT_SHADER, LIQUID_FRAG)
  if (!vs || !fs) return null
  const p = gl.createProgram()!
  gl.attachShader(p, vs)
  gl.attachShader(p, fs)
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    if (process.env.NODE_ENV !== 'production') console.warn('[qads liquid]', gl.getProgramInfoLog(p))
    return null
  }
  return p
}

const UNIFORMS = ['uField', 'uPrev', 'uRes', 'uTex', 'uPrevTex', 'uPrevShift', 'uTime', 'uDpr', 'uSamples', 'uBands', 'uBand', 'uBandB', 'uDrops', 'uDrop', 'uRipples', 'uRipple', 'uTilt', 'uSky', 'uLow', 'uGlow', 'uGround', 'uDeep', 'uRim', 'uTint', 'uCool', 'uShade', 'uHalo']

function setup(gl: WebGL2RenderingContext): Pick<GLState, 'prog' | 'vao' | 'u'> | null {
  const prog = program(gl)
  if (!prog) return null
  const u: GLState['u'] = {}
  for (const n of UNIFORMS) u[n] = gl.getUniformLocation(prog, n)
  return { prog, vao: gl.createVertexArray(), u }
}

function glState(): GLState | null {
  if (state !== null) return state || null
  try {
    const canvas = document.createElement('canvas')
    const gl = liquidContext(canvas, { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
    const made = gl && setup(gl)
    if (!gl || !made) { state = false; dropPromise(); return null }
    const s: GLState = { canvas, gl, ...made, lost: false }
    // a lost context draws nothing: every stage goes back to its CSS text until it is restored
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); s.lost = true; for (const st of stages) st.off() })
    canvas.addEventListener('webglcontextrestored', () => {
      const again = setup(gl)
      if (!again) { state = false; for (const st of stages) st.off(); return }
      Object.assign(s, again, { lost: false })
      for (const st of stages) st.rebuild()
    })
    state = s
    return s
  } catch {
    state = false
    dropPromise()
    return null
  }
}

function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement)
  const out = {} as Palette
  for (const k of TOKENS) {
    const n = cs.getPropertyValue(`--q-merc-${k}`).trim().split(/[\s,/]+/).map(Number).filter(Number.isFinite)
    out[k] = [(n[0] ?? 128) / 255, (n[1] ?? 128) / 255, (n[2] ?? 128) / 255, n[3] ?? 1]
  }
  return out
}

function kick() {
  if (!raf && !document.hidden) raf = requestAnimationFrame(tick)
}

function tick(now: number) {
  raf = 0
  const g = glState()
  if (!g || g.lost) return
  if (!born) { born = now; forced = liquidForced() }
  const scrolling = scrollingAt(now)
  if (pagePace.level !== paced) { paced = pagePace.level; for (const s of stages) s.schedule() }
  // the hero's reflections lean a little with the pointer, eased
  pointer.tx += ((pointer.nx - 0.5) * 0.16 - pointer.tx) * 0.08
  pointer.ty += ((0.5 - pointer.ny) * 0.1 - pointer.ty) * 0.08
  let again = false
  for (const s of stages) again = s.frame(g, now, scrolling) || again
  if (!again) return
  // a device that keeps missing frames gets lighter headings (pace.ts); a busy page start and a
  // scrolling page are not counted
  if (!forced && !scrolling && now - born > 2500 && !liquidStill()) paceStep(pagePace, now)
  kick()
}

function wire() {
  if (wired) return
  wired = true
  coarse = window.matchMedia('(pointer: coarse)').matches
  watchScroll()
  const move = (e: PointerEvent) => {
    pointer.mouse = e.pointerType === 'mouse'
    if (!pointer.mouse) return
    pointer.x = e.clientX
    pointer.y = e.clientY
    pointer.nx = e.clientX / Math.max(1, window.innerWidth)
    pointer.ny = e.clientY / Math.max(1, window.innerHeight)
    kick()   // a title under the mouse gets its bead (an idle loop wakes for it)
  }
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('pointerdown', (e) => { for (const s of stages) s.tap(e.clientX, e.clientY) }, { passive: true })
  document.addEventListener('pointerleave', () => { pointer.x = pointer.y = -1e4; kick() })
  document.addEventListener('visibilitychange', kick)
  const redo = () => { palette = null; for (const s of stages) s.dirty = true; kick() }
  new MutationObserver(redo).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-brand', 'data-motion'] })
  window.matchMedia(REDUCE).addEventListener('change', redo)
  let timer = 0
  window.addEventListener('resize', () => { window.clearTimeout(timer); timer = window.setTimeout(() => { for (const s of stages) s.schedule() }, 140) }, { passive: true })
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

class Stage {
  layout: Layout | null = null
  dirty = true
  private tex: WebGLTexture | null = null
  private texW = 0
  private texH = 0
  private texScale = 1
  private prev: { tex: WebGLTexture; w: number; h: number; scale: number; sx: number; sy: number } | null = null
  private morphAt = 0
  private morphing: boolean[] = []
  /** The canvas holds the current words at the current size (sizing a canvas empties it). */
  private drawn = false
  /** The canvas's size in device px for the current words; it has it only while it is near. */
  private cw = 1
  private ch = 1
  /** When it was last drawn (an animation frame's time). */
  private drewAt = 0
  /** The hero's own time (s). It runs only while the hero is drawn moving, so a pause never jumps. */
  private clock = 0
  /** Within AHEAD of the view: drawn ahead of time. */
  private near = false
  /** In the view itself: the hero moves only here. */
  private shown = false
  private pending = 0
  private tries = 0
  private dpr = 1
  private px = 0
  private py = 0
  private pw = 0
  private made: { x: number; y: number; at: number; k: number }[] = []
  private ripple = { x: 0, y: 0, at: 0 }
  private ctx: CanvasRenderingContext2D | null
  private io: IntersectionObserver
  private vis: IntersectionObserver
  private ro: ResizeObserver
  private mo: MutationObserver
  private pad: Pad
  private band = new Float32Array(MAX_BANDS * 4)
  private bandB = new Float32Array(MAX_BANDS * 4)
  private drop = new Float32Array(MAX_DROPS * 4)
  private rip = new Float32Array(MAX_RIPPLES * 4)

  constructor(private el: HTMLElement, private canvas: HTMLCanvasElement, private scene: LiquidScene, private formed = false) {
    this.pad = PAD[scene]
    if (formed) this.clock = FORMED_T
    this.ctx = canvas.getContext('2d')
    // drawn ahead of time: a heading is metal before it scrolls into view, never blank on arrival
    this.io = new IntersectionObserver(([e]) => {
      this.near = e.isIntersecting
      if (this.near) kick()
      else this.release()
    }, { rootMargin: AHEAD })
    this.io.observe(el)
    this.vis = new IntersectionObserver(([e]) => {
      this.shown = e.isIntersecting
      if (this.shown) kick()
    })
    this.vis.observe(el)
    this.ro = new ResizeObserver(() => this.schedule())
    this.ro.observe(el)
    this.mo = new MutationObserver(() => this.schedule())
    this.mo.observe(el, { childList: true, subtree: true, characterData: true })
    document.fonts?.ready.then(() => this.schedule()).catch(() => {})
    this.schedule()
  }

  /** Re-read the text on the next frame (layout has settled by then). */
  schedule() {
    if (this.pending) return
    this.pending = requestAnimationFrame((now) => { this.pending = 0; this.build(now) })
  }

  rebuild() {
    this.layout = null
    this.tex = null
    this.prev = null
    this.drawn = false
    this.schedule()
  }

  off() {
    delete this.el.dataset.liquidOn
    this.layout = null
    this.drawn = false
  }

  /**
   * Far from the view the canvas gives its memory back (a long page has many headings, and a
   * phone allows only so much canvas); it is sized and drawn again before it comes near.
   */
  private release() {
    delete this.el.dataset.liquidOn
    this.drawn = false
    if (this.canvas.width > 1 || this.canvas.height > 1) this.canvas.width = this.canvas.height = 1
  }

  private build(now: number) {
    const g = glState()
    if (!g || g.lost || !this.ctx) return
    const layout = measure(this.el, this.pad)
    if (!layout) return
    const dpr = Math.min(PACE_LEVELS[pagePace.level].liquidDpr, window.devicePixelRatio || 1)
    if (this.layout && this.layout.key === layout.key && dpr === this.dpr) return
    // the liquid is cut from the real fonts: wait for them rather than pour a fallback
    const missing = layout.lines.filter((l) => !document.fonts.check(l.font, l.text))
    if (missing.length && this.tries < 3) {
      this.tries++
      Promise.all(missing.map((l) => document.fonts.load(l.font, l.text))).then(() => this.schedule(), () => this.schedule())
      return
    }
    const raster = rasterize(layout, Math.min(2048, g.gl.getParameter(g.gl.MAX_TEXTURE_SIZE) as number))
    const gl = g.gl
    const tex = gl.createTexture()
    if (!tex) return
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB16F, raster.w, raster.h, 0, gl.RGB, gl.FLOAT, raster.data)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    const old = this.layout
    const said = (l: Layout) => l.lines.map((x) => x.text).join('|')
    if (this.prev) { gl.deleteTexture(this.prev.tex); this.prev = null }
    if (old && this.tex && this.drawn && said(old) !== said(layout) && !liquidStill()) {
      // new words: the old ones melt and the liquid sets again. Lines that say the same stay put.
      const a = old.lines[0], b = layout.lines[0]
      const sx = (a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2, sy = a.base - b.base
      this.prev = { tex: this.tex, w: this.texW, h: this.texH, scale: this.texScale, sx, sy }
      this.morphAt = performance.now()
      this.morphing = layout.lines.map((l) => !old.lines.some((o) => o.text === l.text && Math.abs(o.base - sy - l.base) < 1.5 && Math.abs(o.x0 - sx - l.x0) < 1.5))
    } else if (this.tex) {
      gl.deleteTexture(this.tex)
    }
    this.tex = tex
    this.texW = raster.w
    this.texH = raster.h
    this.texScale = raster.scale
    this.layout = layout
    this.dpr = dpr
    const c = this.canvas
    c.style.left = `${-this.pad.l}px`
    c.style.top = `${-this.pad.t}px`
    c.style.width = `${layout.w}px`
    c.style.height = `${layout.h}px`
    this.cw = Math.max(1, Math.round(layout.w * dpr))
    this.ch = Math.max(1, Math.round(layout.h * dpr))
    this.drawn = false
    this.dirty = true
    // The canvas is sized (which empties it) in the frame that draws it, and this frame's loop has
    // usually run already: draw now, or the heading would be gone for one frame every time its
    // words change. Far off screen it is drawn once it comes near; until then (and wherever it
    // cannot be drawn) its CSS text stands in.
    this.frame(g, now, scrollingAt(now), true)
    if (!this.drawn) this.release()
    kick()
  }

  /** A click or a tap on the liquid sends a ring through it. */
  tap(cx: number, cy: number) {
    const L = this.layout
    if (!L || !this.near || liquidStill()) return
    const r = this.el.getBoundingClientRect()   // (the canvas may not be shown yet; it sits at -pad)
    const x = cx - r.left + this.pad.l, y = cy - r.top + this.pad.t
    if (x < 0 || y < 0 || x > L.w || y > L.h) return
    this.made.push({ x, y, at: performance.now(), k: 1 })
    kick()
  }

  /**
   * Draws the stage when it needs it; returns true while it wants more frames. A title is drawn
   * when it is new, changed or touched; the hero also while it moves — never while the page
   * scrolls (it goes on from there once the page rests), at most ~30 times a second on touch.
   * `force`: draw now whatever else is going on (the canvas was just sized, which emptied it).
   */
  frame(g: GLState, now: number, scrolling: boolean, force = false): boolean {
    const L = this.layout
    if (!L || !this.tex || !this.ctx || !this.near) return false
    const stillNow = liquidStill()
    const live = this.scene === 'hero' && !stillNow
    const moving = live && this.shown
    // the mouse's bead, and the rings it leaves (titles and hero alike)
    let inside = false, mx = 0, my = 0
    if (!stillNow && pointer.mouse && this.shown) {
      const r = this.el.getBoundingClientRect()
      mx = pointer.x - r.left + this.pad.l
      my = pointer.y - r.top + this.pad.t
      inside = mx > 0 && my > 0 && mx < L.w && my < L.h
    }
    if (stillNow) { this.pw = 0; this.made.length = 0 }
    this.made = this.made.filter((m) => now - m.at < RIPPLE_MS)
    const busy = () => moving || inside || this.pw > 0.01 || this.made.length > 0 || !!this.prev
    if (!force && !this.dirty && this.drawn) {
      if (!busy()) return false
      if (scrolling) return true   // hold still: the page is scrolling
      if (coarse && moving && now - this.drewAt < TOUCH_GAP_MS) return true
    }
    const gl = g.gl
    const c = this.canvas
    if (c.width !== this.cw || c.height !== this.ch) { c.width = this.cw; c.height = this.ch }
    const W = c.width, H = c.height, dpr = W / L.w
    const dt = this.drewAt ? Math.min(0.1, Math.max(0, now - this.drewAt) / 1000) : 0
    if (moving && !scrolling) this.clock += dt
    const t = live ? this.clock : SETTLED_T

    const n = Math.min(MAX_BANDS, L.lines.length)
    const morph = this.prev ? clamp01((now - this.morphAt) / MORPH_MS) : 1
    for (let i = 0; i < n; i++) {
      const l = L.lines[i], up = L.lines[i - 1]
      this.band[i * 4] = i ? ((up.base + up.size * 0.2 + l.base - l.cap) / 2) * dpr : 0
      this.band[i * 4 + 1] = surfaceSigma(l.size, l.soft) * dpr
      this.band[i * 4 + 2] = (l.base - l.cap / 2) * dpr
      this.band[i * 4 + 3] = (l.cap / 2) * dpr
      this.bandB[i * 4] = live && !this.formed ? fillAt(t, i) : 1
      this.bandB[i * 4 + 1] = SWELL
      this.bandB[i * 4 + 2] = HORIZON
      this.bandB[i * 4 + 3] = this.prev && this.morphing[i] ? morph * morph * (3 - 2 * morph) : 1
    }
    if (this.prev && morph >= 1) { gl.deleteTexture(this.prev.tex); this.prev = null }

    // what moves by itself, then what the visitor moves
    let drops: Drop[] = [], ripples: Ripple[] = []
    if (!stillNow) {
      if (live) ({ drops, ripples } = heroScene(L.lines, t))
      if (inside) {
        if (this.pw < 0.02) { this.px = mx; this.py = my }
        this.px = follow(this.px, mx, dt)
        this.py = follow(this.py, my, dt)
        const far = Math.hypot(mx - this.ripple.x, my - this.ripple.y)
        if (far > 30 && now - this.ripple.at > 170) {
          this.made.push({ x: mx, y: my, at: now, k: Math.min(0.5, 0.2 + far / 400) })
          this.ripple = { x: mx, y: my, at: now }
        }
      }
      this.pw = follow(this.pw, inside ? 1 : 0, dt, inside ? 7 : 4)
      if (this.pw > 0.01) drops.push({ x: this.px, y: this.py, r: Math.min(20, Math.max(6, L.lines[0].cap * 0.1)), w: this.pw })
      this.made = this.made.slice(-3)
      for (const m of this.made) ripples.push({ x: m.x, y: m.y, age: (now - m.at) / 1000, k: m.k })
    }
    const nd = Math.min(MAX_DROPS, drops.length), nr = Math.min(MAX_RIPPLES, ripples.length)
    for (let i = 0; i < nd; i++) this.drop.set([drops[i].x * dpr, drops[i].y * dpr, drops[i].r * dpr, drops[i].w], i * 4)
    for (let i = 0; i < nr; i++) this.rip.set([ripples[i].x * dpr, ripples[i].y * dpr, ripples[i].age, ripples[i].k], i * 4)

    if (g.canvas.width < W || g.canvas.height < H) {
      g.canvas.width = Math.max(g.canvas.width, W)
      g.canvas.height = Math.max(g.canvas.height, H)
    }
    const pal = palette ?? (palette = readPalette())
    const u = g.u
    gl.viewport(0, 0, W, H)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, W, H)
    gl.disable(gl.BLEND)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(g.prog)
    gl.bindVertexArray(g.vao)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.prev ? this.prev.tex : this.tex)
    gl.uniform1i(u.uField, 0)
    gl.uniform1i(u.uPrev, 1)
    gl.uniform2f(u.uRes, W, H)
    gl.uniform3f(u.uTex, 1 / this.texW, 1 / this.texH, this.texScale / dpr)
    if (this.prev) {
      gl.uniform3f(u.uPrevTex, 1 / this.prev.w, 1 / this.prev.h, this.prev.scale / dpr)
      gl.uniform2f(u.uPrevShift, this.prev.sx * dpr, this.prev.sy * dpr)
    } else {
      gl.uniform3f(u.uPrevTex, 1 / this.texW, 1 / this.texH, this.texScale / dpr)
      gl.uniform2f(u.uPrevShift, 0, 0)
    }
    gl.uniform1f(u.uTime, t % 3600)
    gl.uniform1f(u.uDpr, dpr)
    gl.uniform1i(u.uSamples, dpr < 1.5 ? PACE_LEVELS[pagePace.level].liquidSamples : 1)
    gl.uniform1i(u.uBands, n)
    gl.uniform4fv(u.uBand, this.band)
    gl.uniform4fv(u.uBandB, this.bandB)
    gl.uniform1i(u.uDrops, nd)
    gl.uniform4fv(u.uDrop, this.drop)
    gl.uniform1i(u.uRipples, nr)
    gl.uniform4fv(u.uRipple, this.rip)
    // (a title's reflections stay put — they never lean with the scroll or the mouse — so a title
    // nobody touches needs no frames at all)
    gl.uniform2f(u.uTilt, live ? pointer.tx : 0, live ? pointer.ty : 0)
    gl.uniform3f(u.uSky, pal.sky[0], pal.sky[1], pal.sky[2])
    gl.uniform3f(u.uLow, pal.low[0], pal.low[1], pal.low[2])
    gl.uniform3f(u.uGlow, pal.glow[0], pal.glow[1], pal.glow[2])
    gl.uniform3f(u.uGround, pal.ground[0], pal.ground[1], pal.ground[2])
    gl.uniform3f(u.uDeep, pal.deep[0], pal.deep[1], pal.deep[2])
    gl.uniform3f(u.uRim, pal.rim[0], pal.rim[1], pal.rim[2])
    gl.uniform3f(u.uTint, pal.tint[0], pal.tint[1], pal.tint[2])
    gl.uniform3f(u.uCool, pal.cool[0], pal.cool[1], pal.cool[2])
    gl.uniform4f(u.uShade, pal.shade[0] * pal.shade[3], pal.shade[1] * pal.shade[3], pal.shade[2] * pal.shade[3], pal.shade[3])
    gl.uniform4f(u.uHalo, pal.halo[0], pal.halo[1], pal.halo[2], pal.halo[3])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.SCISSOR_TEST)

    this.ctx.clearRect(0, 0, W, H)
    this.ctx.drawImage(g.canvas, 0, g.canvas.height - H, W, H, 0, 0, W, H)
    this.dirty = false
    this.drawn = true
    this.drewAt = now
    // the CSS text gives way only now that the metal is on the canvas
    if (this.el.dataset.liquidOn === undefined) this.el.dataset.liquidOn = ''
    return busy()
  }

  dispose() {
    stages.delete(this)
    this.io.disconnect()
    this.vis.disconnect()
    this.ro.disconnect()
    this.mo.disconnect()
    if (this.pending) cancelAnimationFrame(this.pending)
    const g = state || null
    if (g && !g.lost) {
      if (this.tex) g.gl.deleteTexture(this.tex)
      if (this.prev) g.gl.deleteTexture(this.prev.tex)
    }
    this.tex = null
    this.prev = null
    delete this.el.dataset.liquidOn
  }
}

/** Turns the [data-liquid] text inside `el` into liquid metal, drawn on `canvas` (a child of `el`). */
/** `formed`: a hero whose letters stand from the first frame (no pour); only the afterglow plays. */
export function mountLiquid(el: HTMLElement, canvas: HTMLCanvasElement, scene: LiquidScene, formed = false): LiquidHandle {
  if (!glState()) return { dispose() {} }
  wire()
  const stage = new Stage(el, canvas, scene, formed)
  stages.add(stage)
  window.setTimeout(dropPromise, 1500)
  return { dispose: () => stage.dispose() }
}
