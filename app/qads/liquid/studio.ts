// Qads liquid look — the studio behind the page (owner's reference: the frames of our 4K Qads ad):
// a soft wall of light with rays from behind the wordmark and glass cubes drifting in three depths.
// The far ones are small and a little soft, the middle ones sharp, the near ones large and out of
// focus (drawn small, blurred, laid over). They turn, rise slowly and lean a little with the mouse.
// It is always alive (owner 2026-12-07: „pozadí je nehybné, nic se v něm neděje“): a band of light
// sweeps the wall, the light breathes, the softbox the cubes mirror wanders, and scrolling carries
// the layers past (each at its depth's share) and tumbles the cubes — eased, with a little inertia.
// It stays cheap so scrolling stays smooth (owner, the same day: „když scrolluju tak se to seká“):
// one canvas at a capped pixel ratio, ~30 frames a second on a desktop and ~25 on touch screens
// (pixel ratio 1 there, one blur round for the near cubes), the page's layout read only a few times
// a second, and pace.ts steps it down for good on a device that keeps missing frames.
// WebGL2, its own context on the fixed canvas; where it cannot run, the CSS gradient under the
// canvas (qads-liquid.css) stays. Cube positions are pure maths in cubes.ts.

import { cubePose, dealCubes, LAYERS, roundedCube, rotation, type Cube } from './cubes'
import { liquidContext, liquidForced } from './gl'
import { PACE_LEVELS, pagePace, paceStep } from './pace'
import { scrollingAt, watchScroll } from './scroll'

export interface StudioHandle { dispose(): void }

const REDUCE = '(prefers-reduced-motion: reduce)'
/** The moving studio's frames at least this far apart (ms), ~30 a second: it drifts slowly. */
const FRAME_MS = 30
/** On touch screens ~25 a second: the phone has the page to scroll as well. */
const FRAME_MS_TOUCH = 40
/** How far the layers pass by while the page scrolls (share of LAYERS' parallax) and how much the cubes tumble (rad per view height). */
const SCROLL_PASS = 0.55
const SCROLL_TURN = 0.7
/** How often the wordmark's place is measured (ms): reading the layout every frame would cost the scroll. */
const AIM_MS = 400
/** The still picture's time (s): the frame shown on touch screens and with animations off. */
const STILL_T = 12
const FOV = (34 * Math.PI) / 180
const TAN = Math.tan(FOV / 2)

const QUAD_VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`

// The wall is one function, shared by the pass that paints it and by the cubes, which show it bent.
const WALL_FN = `
uniform vec2 uRes;     // the whole view, device px
uniform vec2 uFocus;   // where the wordmark is, device px from the top left
uniform float uTime;
uniform float uScroll;  // eased scroll, view heights: the rays turn with it
uniform vec3 uA, uB, uC;
uniform vec4 uRay;
// The wall at a point of the view (device px from the top left); rays 0 = without the fans of light.
vec3 wall(vec2 px, float rays) {
  vec2 d = (px - uFocus) / uRes.y;
  float r = length(d);
  // the light behind the wordmark, and a weaker one above the view so the page below is not flat
  vec2 d2 = (px - vec2(.5 * uRes.x, -.2 * uRes.y)) / uRes.y;
  float lit = (exp(-r * r * 3.4) + .5 * exp(-dot(d2, d2) * 1.2)) * (.9 + .1 * sin(uTime * .45));   // the light breathes
  vec3 c = mix(uB, uA, clamp(lit, 0., 1.));
  // darker towards the floor and the sides: the eye stays in the middle
  c = mix(c, uC, smoothstep(.3, 1.2, px.y / uRes.y) * .85);
  c = mix(c, uC, smoothstep(.5, 1.05, abs(px.x / uRes.x - .5) * 2.) * .4);
  // rays from behind the wordmark: three slow fans of different fineness
  float a = atan(d.y, d.x) + uScroll * .35;
  float f = pow(.5 + .5 * sin(a * 9. + sin(a * 4. + uTime * .09) * 1.4 + uTime * .07), 3.)
          + .7 * pow(.5 + .5 * sin(a * 17. - uTime * .1 + 1.3), 4.)
          + .5 * pow(.5 + .5 * sin(a * 29. + uTime * .13 + 4.), 6.);
  f *= exp(-r * 2.3) * smoothstep(.03, .25, r);
  // a soft band of light sweeps the wall on the slant every 13 s
  vec2 q = px / uRes.y;
  float band = exp(-pow((q.x * .8 + q.y * .45 - (fract(uTime / 13.) * 3.4 - .9)) / .16, 2.));
  return c + uRay.rgb * uRay.a * (f * rays + band * .55);
}`

const WALL_FRAG = `#version 300 es
precision highp float;
${WALL_FN}
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main() {
  vec3 c = wall(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), 1.);
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * (1.6 / 255.);   // dither: no banding in the dark
  o = vec4(c, 1.);
}`

const CUBE_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
uniform mat4 uProj;
uniform mat3 uRot;
uniform vec3 uCenter;
uniform float uSize;
out vec3 vN;
out vec3 vP;
out vec3 vL;
void main() {
  vec3 w = uRot * (aPos * uSize) + uCenter;
  vN = uRot * aNor;
  vP = w;
  vL = aPos;
  gl_Position = uProj * vec4(w, 1.);
}`

const CUBE_FRAG = `#version 300 es
precision highp float;
${WALL_FN}
uniform mat4 uProj;
uniform mat3 uRot;
uniform vec3 uCenter;
uniform float uSize;
uniform float uThrow;  // how far behind a cube the wall stands
uniform vec2 uView;    // the target being drawn into, px
uniform vec3 uLight;   // the wall's light, view space
uniform vec3 uGlass, uMilk, uInk;
uniform float uKind;   // 0 clear glass, 1 frosted, 2 dark and glossy
uniform float uFade;
in vec3 vN;            // normal and position in view space; the eye sits at the origin
in vec3 vP;
in vec3 vL;            // position in the cube's own space, -1..1
out vec4 o;

// What a cube mirrors: the wall's light, a softbox overhead, strips at the sides, the dark floor.
vec3 env(vec3 r) {
  float e = r.y;
  vec3 c = mix(uB, uA * 1.5 + .06, smoothstep(-.25, .7, e));
  if (e > 0.) {
    vec2 q = r.xz / e + vec2(sin(uTime * .21) * .45, cos(uTime * .16) * .25);   // the softbox wanders: highlights travel
    float box = (1. - smoothstep(.7, 1., abs(q.x))) * (1. - smoothstep(.55, .85, abs(q.y)));
    c = mix(c, uGlass, box);
  }
  c += uGlass * smoothstep(.78, .93, abs(r.x)) * (1. - smoothstep(.1, .55, abs(e - .1))) * .75;
  c = mix(c, uC * .7, smoothstep(.08, .6, -e));
  return c;
}

vec2 toPx(vec3 p) {
  vec4 c = uProj * vec4(p, 1.);
  return (c.xy / c.w * vec2(.5, -.5) + .5) * uRes;
}

// Light that entered a clear cube here: it crosses the glass, leaves through the far side (rounded
// where two faces meet) and shows the wall from there — bent. Where it cannot get out it is
// mirrored inside, the bright bands every glass block has.
vec3 through(vec3 v, vec3 n, float ior) {
  vec3 d = refract(v, n, 1. / ior) * uRot;          // vector * matrix: into the cube's own space
  vec3 s = mix(vec3(-1.), vec3(1.), step(0., d));
  vec3 t3 = (s - vL) / (s * max(abs(d), vec3(1e-4)));
  vec3 hit = vL + d * min(t3.x, min(t3.y, t3.z));
  vec3 a = abs(hit);
  a *= a; a *= a; a *= a;
  vec3 far = normalize(sign(hit) * a);
  vec3 e = refract(d, -far, ior);
  float kept = step(dot(e, e), .001);
  e = mix(e, reflect(d, -far), kept);
  vec3 ev = uRot * e;
  vec3 hv = uRot * (hit * uSize) + uCenter;
  vec3 seen = wall(toPx(hv + ev * (uThrow / max(-ev.z, .04))), 1.);
  return mix(seen, env(ev) * (1. + .5 * kept), smoothstep(-.14, -.03, ev.z));
}

void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vP);
  float facing = clamp(dot(n, -v), 0., 1.);
  float f = .04 + .96 * pow(1. - facing, 5.);       // glass mirrors most at a glancing angle
  vec3 r = reflect(v, n);
  vec3 refl = env(r);
  float spark = pow(max(dot(r, normalize(vec3(.25, .8, .55))), 0.), 70.);
  vec3 c;
  if (uKind < .5) {
    vec3 seen = vec3(through(v, n, 1.43).r, through(v, n, 1.47).g, through(v, n, 1.51).b);
    c = mix(seen * mix(vec3(1.), uGlass, .22) + uGlass * .035, refl, f) + uGlass * spark * .7;
  } else if (uKind < 1.5) {
    // frosted: lit from behind by the wall's light, which gets in — no hard shadow side, and the
    // edges of a face, where the glass is thinnest for the light, glow
    vec3 l = normalize(uLight - vP);
    float wrap = clamp((dot(n, l) + .7) / 1.7, 0., 1.);
    vec3 a = abs(vL);
    float edge = smoothstep(.45, 1., max(min(a.x, a.y), max(min(a.y, a.z), min(a.x, a.z))));
    vec2 here = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y) * (uRes / uView);
    c = uMilk * (.32 + .64 * wrap * wrap + .2 * max(n.y, 0.)) + wall(here, 0.) * .45 + uGlass * edge * (.08 + .26 * wrap);
    c = mix(c, refl, f * .45) + uGlass * spark * .3;
  } else {
    c = through(v, n, 1.47) * .2 + uInk * (.3 + .45 * facing) + refl * (f * .9 + .08) + uGlass * spark * .5;
  }
  o = vec4(c, 1.) * uFade;
}`

const BLUR_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uStep;
in vec2 vUv;
out vec4 o;
void main() {
  vec4 c = texture(uTex, vUv) * .227027;
  c += (texture(uTex, vUv + uStep * 1.3846) + texture(uTex, vUv - uStep * 1.3846)) * .316216;
  c += (texture(uTex, vUv + uStep * 3.2308) + texture(uTex, vUv - uStep * 3.2308)) * .070270;
  o = c;
}`

type GL = WebGL2RenderingContext
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

function build(gl: GL, vs: string, fs: string, names: string[]): Prog | null {
  const mk = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      if (process.env.NODE_ENV !== 'production') console.warn('[qads studio]', gl.getShaderInfoLog(s))
      return null
    }
    return s
  }
  const a = mk(gl.VERTEX_SHADER, vs), b = mk(gl.FRAGMENT_SHADER, fs)
  if (!a || !b) return null
  const p = gl.createProgram()!
  gl.attachShader(p, a)
  gl.attachShader(p, b)
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    if (process.env.NODE_ENV !== 'production') console.warn('[qads studio]', gl.getProgramInfoLog(p))
    return null
  }
  const u: Prog['u'] = {}
  for (const n of names) u[n] = gl.getUniformLocation(p, n)
  return { p, u }
}

function target(gl: GL, w: number, h: number): Target | null {
  const tex = gl.createTexture(), fb = gl.createFramebuffer()
  if (!tex || !fb) return null
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { fb, tex, w, h }
}

function token(cs: CSSStyleDeclaration, name: string): [number, number, number, number] {
  const n = cs.getPropertyValue(name).trim().split(/[\s,/]+/).map(Number).filter(Number.isFinite)
  return [(n[0] ?? 0) / 255, (n[1] ?? 0) / 255, (n[2] ?? 0) / 255, n[3] ?? 1]
}

/** Starts the studio on a fixed, full-view canvas. `focus` returns the element the light sits behind. */
export function mountStudio(canvas: HTMLCanvasElement, focus: () => Element | null): StudioHandle {
  const none: StudioHandle = { dispose() {} }
  const gl = liquidContext(canvas, { alpha: false, antialias: true, depth: false, stencil: false, powerPreference: 'low-power' })
  if (!gl) return none
  const g = gl
  const WALL_UNIFORMS = ['uRes', 'uFocus', 'uTime', 'uScroll', 'uA', 'uB', 'uC', 'uRay']
  const mesh = roundedCube()
  // Everything that lives in the context; made again when a lost context comes back.
  function make() {
    const wall = build(g, QUAD_VERT, WALL_FRAG, WALL_UNIFORMS)
    const cube = build(g, CUBE_VERT, CUBE_FRAG, [...WALL_UNIFORMS, 'uProj', 'uRot', 'uCenter', 'uSize', 'uThrow', 'uView', 'uLight', 'uGlass', 'uMilk', 'uInk', 'uKind', 'uFade'])
    const blur = build(g, QUAD_VERT, BLUR_FRAG, ['uTex', 'uStep'])
    if (!wall || !cube || !blur) return null
    const vao = g.createVertexArray()
    g.bindVertexArray(vao)
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ARRAY_BUFFER, mesh.vertices, g.STATIC_DRAW)
    g.enableVertexAttribArray(0)
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0)
    g.enableVertexAttribArray(1)
    g.vertexAttribPointer(1, 3, g.FLOAT, false, 24, 12)
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, mesh.indices, g.STATIC_DRAW)
    g.bindVertexArray(null)
    return { wall, cube, blur, vao, quad: g.createVertexArray() }
  }
  const first = make()
  if (!first) return none
  let { wall, cube, blur, vao, quad } = first

  // touch screens: fewer cubes, pixel ratio 1, ~25 frames a second, one blur round for the near ones
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const forced = liquidForced()
  const cubes: Cube[] = dealCubes(7, coarse ? [14, 8, 3] : [26, 13, 5])
  let W = 0, H = 0, cw = 0, ch = 0
  let far: [Target, Target] | null = null, near: [Target, Target] | null = null
  let pal: Record<string, [number, number, number, number]> | null = null
  let raf = 0, alive = true, lost = false, dirty = true, aimed = false
  let px = 0, py = 0, tx = 0, ty = 0, fx = 0, fy = 0, clock = STILL_T, drewAt = 0
  let sc = 0, aimAt = -Infinity, ax = 0, ay = 0
  const t0 = performance.now()
  const proj = new Float32Array(16)

  const still = () => document.documentElement.dataset.motion === 'off' || window.matchMedia(REDUCE).matches

  function resize() {
    const dpr = Math.min(PACE_LEVELS[pagePace.level].studioDpr, coarse ? 1 : 2, window.devicePixelRatio || 1)
    cw = canvas.clientWidth
    ch = canvas.clientHeight
    const w = Math.max(2, Math.round(cw * dpr)), h = Math.max(2, Math.round(ch * dpr))
    if (w === W && h === H) return
    W = canvas.width = w
    H = canvas.height = h
    for (const pair of [far, near]) if (pair) for (const t of pair) { g.deleteFramebuffer(t.fb); g.deleteTexture(t.tex) }
    const hw = Math.max(2, W >> 1), hh = Math.max(2, H >> 1), qw = Math.max(2, W >> 2), qh = Math.max(2, H >> 2)
    const a = target(g, hw, hh), b = target(g, hw, hh), c = target(g, qw, qh), d = target(g, qw, qh)
    far = a && b ? [a, b] : null
    near = c && d ? [c, d] : null
    const aspect = W / H, f = 1 / TAN, n = 0.5, fr = 80
    proj.set([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, (2 * fr * n) / (n - fr), 0])
    dirty = true
  }

  /**
   * Where the light stands (device px of the canvas): behind the wordmark as it sits at the top of
   * the page — measured in the page, so it is the same at any scroll, and the light stays put while
   * the page scrolls over it.
   */
  function aim(): [number, number] {
    const k = W / Math.max(1, cw)
    const r = focus()?.getBoundingClientRect()
    if (!r || !r.width) return [W / 2, H * 0.4]
    const y = r.top + window.scrollY + r.height / 2
    return [(r.left + r.width / 2) * k, Math.min(0.5 * ch, Math.max(0.1 * ch, y)) * k]
  }

  // The wall's uniforms, for the program that paints it and for the cubes that show it bent.
  function wallUniforms(u: Prog['u'], t: number) {
    const P = pal!
    g.uniform2f(u.uRes, W, H)
    g.uniform2f(u.uFocus, fx, fy)
    g.uniform1f(u.uTime, t)
    g.uniform1f(u.uScroll, sc)
    g.uniform3f(u.uA, P.a[0], P.a[1], P.a[2])
    g.uniform3f(u.uB, P.b[0], P.b[1], P.b[2])
    g.uniform3f(u.uC, P.c[0], P.c[1], P.c[2])
    g.uniform4f(u.uRay, P.ray[0], P.ray[1], P.ray[2], P.ray[3])
  }

  function drawCubes(layer: number, t: number, scroll: number, fade: number, vw: number, vh: number) {
    const P = pal!
    const aspect = W / H
    // on a narrow view the cubes would crowd the text: smaller there
    const fit = Math.min(1, Math.max(0.55, aspect / 1.5))
    const depth = LAYERS[layer].depth
    g.useProgram(cube.p)
    g.bindVertexArray(vao)
    wallUniforms(cube.u, t)
    g.uniformMatrix4fv(cube.u.uProj, false, proj)
    g.uniform1f(cube.u.uThrow, depth * 0.55)
    g.uniform2f(cube.u.uView, vw, vh)
    const far = depth * 1.6
    g.uniform3f(cube.u.uLight, ((fx / W) * 2 - 1) * aspect * far * TAN, (1 - (fy / H) * 2) * far * TAN, -far)
    g.uniform3f(cube.u.uGlass, P.glass[0], P.glass[1], P.glass[2])
    g.uniform3f(cube.u.uMilk, P.milk[0], P.milk[1], P.milk[2])
    g.uniform3f(cube.u.uInk, P.ink[0], P.ink[1], P.ink[2])
    g.uniform1f(cube.u.uFade, fade)
    g.enable(g.CULL_FACE)
    g.cullFace(g.BACK)
    for (const c of cubes) {
      if (c.layer !== layer) continue
      const pose = cubePose(c, t, scroll * SCROLL_PASS, px, py, scroll * SCROLL_TURN)
      const size = c.size * fit
      if (pose.y > 1 + size * 3 || pose.y < -1 - size * 3) continue
      g.uniformMatrix3fv(cube.u.uRot, false, rotation(c.axis, pose.angle))
      g.uniform3f(cube.u.uCenter, pose.x * aspect * depth * TAN, pose.y * depth * TAN, -depth)
      g.uniform1f(cube.u.uSize, size * depth * TAN)
      g.uniform1f(cube.u.uKind, c.kind)
      g.drawElements(g.TRIANGLES, mesh.indices.length, g.UNSIGNED_SHORT, 0)
    }
    g.disable(g.CULL_FACE)
  }

  // Blurs `pair[0]` (two passes per round, ping-pong) and lays the result over the screen.
  function soften(pair: [Target, Target], spread: number, rounds: number) {
    g.useProgram(blur.p)
    g.bindVertexArray(quad)
    g.activeTexture(g.TEXTURE0)
    g.uniform1i(blur.u.uTex, 0)
    for (let i = 0; i < rounds; i++) {
      const last = i === rounds - 1
      g.bindFramebuffer(g.FRAMEBUFFER, pair[1].fb)
      g.viewport(0, 0, pair[1].w, pair[1].h)
      g.disable(g.BLEND)
      g.bindTexture(g.TEXTURE_2D, pair[0].tex)
      g.uniform2f(blur.u.uStep, spread / pair[0].w, 0)
      g.drawArrays(g.TRIANGLES, 0, 3)
      g.bindFramebuffer(g.FRAMEBUFFER, last ? null : pair[0].fb)
      if (last) { g.viewport(0, 0, W, H); g.enable(g.BLEND) } else g.viewport(0, 0, pair[0].w, pair[0].h)
      g.bindTexture(g.TEXTURE_2D, pair[1].tex)
      g.uniform2f(blur.u.uStep, 0, spread / pair[1].h)
      g.drawArrays(g.TRIANGLES, 0, 3)
    }
  }

  function draw(now: number) {
    resize()
    if (!pal) {
      const cs = getComputedStyle(document.documentElement)
      pal = { a: token(cs, '--q-studio-a'), b: token(cs, '--q-studio-b'), c: token(cs, '--q-studio-c'), ray: token(cs, '--q-studio-ray'), glass: token(cs, '--q-studio-glass'), milk: token(cs, '--q-studio-milk'), ink: token(cs, '--q-studio-ink') }
    }
    const calm = still()
    // its own clock runs only while it is drawn moving: a pause (a hidden tab) never jumps
    const dt = drewAt ? Math.min(0.1, Math.max(0, now - drewAt) / 1000) : 0
    if (!calm) clock += dt
    drewAt = now
    const t = calm ? STILL_T : clock
    // the mouse's lean and the light's place, eased the same at any frame rate
    const ease = (rate: number) => 1 - Math.exp(-rate * dt)
    px += (tx - px) * ease(3.7)
    py += (ty - py) * ease(3.7)
    if (calm || now - aimAt > AIM_MS) { [ax, ay] = aim(); aimAt = now }
    if (!aimed || calm) { fx = ax; fy = ay; aimed = true } else { fx += (ax - fx) * ease(4); fy += (ay - fy) * ease(4) }
    // the scroll, eased: the layers pass by and the cubes tumble with a little inertia, never a jump
    const goal = calm ? 0 : window.scrollY / Math.max(1, ch)
    sc = !aimed || calm ? goal : sc + (goal - sc) * ease(5)
    const scroll = sc

    g.bindFramebuffer(g.FRAMEBUFFER, null)
    g.viewport(0, 0, W, H)
    g.disable(g.BLEND)
    g.useProgram(wall.p)
    g.bindVertexArray(quad)
    wallUniforms(wall.u, t)
    g.drawArrays(g.TRIANGLES, 0, 3)

    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    if (far) {
      g.bindFramebuffer(g.FRAMEBUFFER, far[0].fb)
      g.viewport(0, 0, far[0].w, far[0].h)
      g.clearColor(0, 0, 0, 0)
      g.clear(g.COLOR_BUFFER_BIT)
      g.enable(g.BLEND)
      drawCubes(0, t, scroll, 0.82, far[0].w, far[0].h)
      soften(far, 1, 1)
    }
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    g.viewport(0, 0, W, H)
    g.enable(g.BLEND)
    drawCubes(1, t, scroll, 1, W, H)
    if (near) {
      g.bindFramebuffer(g.FRAMEBUFFER, near[0].fb)
      g.viewport(0, 0, near[0].w, near[0].h)
      g.clearColor(0, 0, 0, 0)
      g.clear(g.COLOR_BUFFER_BIT)
      g.enable(g.BLEND)
      drawCubes(2, t, scroll, 0.9, near[0].w, near[0].h)
      soften(near, coarse ? 3.2 : 2.1, coarse ? 1 : 2)
    }
    g.disable(g.BLEND)
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    dirty = false
  }

  function tick(now: number) {
    raf = 0
    if (!alive || lost) return
    const calm = still()
    const scrolling = scrollingAt(now)
    // a device that keeps missing frames gets a lighter studio (pace.ts); the first seconds of a page
    // are busy with everything else and are not counted, nor is a scrolling page
    if (!calm && !forced && !scrolling && now - t0 > 2500) paceStep(pagePace, now)
    const gap = (coarse ? FRAME_MS_TOUCH : FRAME_MS) * PACE_LEVELS[pagePace.level].studioEvery
    if (dirty || (!calm && now - drewAt >= gap)) draw(now)
    if (!calm && !document.hidden) raf = requestAnimationFrame(tick)
  }
  const kick = () => { if (!raf && alive && !document.hidden) raf = requestAnimationFrame(tick) }
  const redo = () => { pal = null; dirty = true; kick() }
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1
    ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1
  }
  // (a phone's toolbar sliding away changes nothing: the canvas is as tall as the largest view)
  const onResize = () => { if (canvas.clientWidth !== cw || canvas.clientHeight !== ch) { dirty = true; kick() } }
  // the still picture follows the wordmark when it moves (mode switch, fonts, a closed banner)
  const watch = window.setInterval(() => {
    if (!still() || !aimed || lost || document.hidden) return
    const [ax, ay] = aim()
    if (Math.abs(ax - fx) > 3 || Math.abs(ay - fy) > 3) { dirty = true; kick() }
  }, 700)
  // a lost context shows nothing: hand the view back to the CSS gradient until it returns
  const onLost = (e: Event) => { e.preventDefault(); lost = true; delete canvas.dataset.on }
  const onBack = () => {
    const again = make()
    if (!again) return
    ;({ wall, cube, blur, vao, quad } = again)
    far = near = null
    W = H = 0
    lost = false
    dirty = true
    canvas.dataset.on = ''
    kick()
  }
  const mo = new MutationObserver(redo)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-brand', 'data-motion'] })
  const mq = window.matchMedia(REDUCE)
  mq.addEventListener('change', redo)
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  document.addEventListener('visibilitychange', kick)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onBack)
  watchScroll()
  canvas.dataset.on = ''
  kick()

  return {
    dispose() {
      alive = false
      if (raf) cancelAnimationFrame(raf)
      window.clearInterval(watch)
      mo.disconnect()
      mq.removeEventListener('change', redo)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', kick)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onBack)
      delete canvas.dataset.on
      g.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
