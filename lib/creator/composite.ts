// Content Creator — burns a design into a finished video or photo (server-only). The layers come from
// layoutKit (kit-layout.ts), the same ones the preview shows; each is drawn once as a transparent
// picture and laid over with ffmpeg, which moves it by the very expressions the preview runs
// (kit-motion.ts). The words are real type from the design's font, never drawn by a model.
import 'server-only'
import { createElement } from 'react'
import { ImageResponse } from 'next/og'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { libraryFont, type DesignKit } from './kit'
import { FX, fontFamily, fxId, gradeOf, layerNodes } from './kit-dom'
import { VIGNETTE, layoutKit, type KitLayer, type KitNode } from './kit-layout'
import { movesOf, type Moves } from './kit-motion'
import { STOCK } from './stock'
import type { OverlayText } from './kit-text'
import { download, probe, run } from './media'
import type { CreatorFormat, SavedAssets } from './model'

const KIT_BUCKET = 'creator-kits'
const FONT_DIR = join(process.cwd(), 'public', 'creator', 'fonts')

type Font = { name: string; data: ArrayBuffer; weight: 400; style: 'normal' }
const libraryFonts = new Map<string, ArrayBuffer>()
const buffer = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer

async function fontData(id: string, assets: SavedAssets, dir: string): Promise<ArrayBuffer | null> {
  if (libraryFont(id)) {
    const have = libraryFonts.get(id)
    if (have) return have
    const data = buffer(await readFile(join(FONT_DIR, `${id}.ttf`)))
    libraryFonts.set(id, data)
    return data
  }
  const a = assets[id]
  const f = a?.path ? await download(KIT_BUCKET, a.path, dir, `font-${id}`) : null
  return f ? buffer(await readFile(f)) : null
}

const n3 = (n: number) => String(Math.round(n * 1000) / 1000)
const rad = (d: number) => (d * Math.PI) / 180

/** A picture of whole output pixels. */
interface Cut { x: number; y: number; w: number; h: number }

/** The area layers cover on the output, turned ones included; `inside` = no bigger than the picture. */
function cutOf(layers: KitLayer[], k: number, turned: boolean, inside?: { w: number; h: number }): Cut {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const l of layers) {
    const a = turned ? rad(l.r) : 0
    const [w, h] = [(Math.abs(Math.cos(a)) * l.w + Math.abs(Math.sin(a)) * l.h) * k, (Math.abs(Math.sin(a)) * l.w + Math.abs(Math.cos(a)) * l.h) * k]
    const [cx, cy] = [(l.x + l.w / 2) * k, (l.y + l.h / 2) * k]
    x0 = Math.min(x0, cx - w / 2); y0 = Math.min(y0, cy - h / 2); x1 = Math.max(x1, cx + w / 2); y1 = Math.max(y1, cy + h / 2)
  }
  if (inside) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(inside.w, x1); y1 = Math.min(inside.h, y1) }
  // The same middle as the layer, so that growing and turning happen around it.
  const [w, h] = [Math.max(2, 2 * Math.ceil((x1 - x0) / 2) + 2), Math.max(2, 2 * Math.ceil((y1 - y0) / 2) + 2)]
  return { x: Math.round((x0 + x1 - w) / 2), y: Math.round((y0 + y1 - h) / 2), w, h }
}

const px = (s: string, k: number) => s.replace(/(-?[\d.]+)px/g, (_m, v) => `${(Number(v) * k).toFixed(2)}px`)
function scaleNode(n: KitNode, k: number): KitNode {
  const o = { ...n, x: n.x * k, y: n.y * k, w: n.w * k }
  if (o.t === 'text') return { ...o, size: o.size * k, ...(o.gap ? { gap: o.gap * k } : {}), ...(o.stroke ? { stroke: { ...o.stroke, w: o.stroke.w * k } } : {}), ...(o.shadow ? { shadow: px(o.shadow, k) } : {}) }
  if (o.t === 'rect') return { ...o, h: o.h * k, r: o.r * k }
  if (o.t === 'svg') return { ...o, h: o.h * k }
  return {
    ...o, h: o.h * k, ...(o.clip ? { clip: { x: o.clip.x * k, y: o.clip.y * k, w: o.clip.w * k, h: o.clip.h * k } } : {}),
    ...(o.round ? { round: { ...o.round, r: o.round.r * k, edge: o.round.edge * k, ...(o.round.shadow ? { shadow: px(o.round.shadow, k) } : {}) } } : {}),
  }
}

/** Draws layers on a transparent picture; `k` = output pixels per pixel of the format. */
async function draw(layers: KitLayer[], c: Cut, k: number, turned: boolean, src: (id: string) => string | undefined, fonts: Font[]): Promise<Buffer> {
  const tree = createElement('div', { style: { position: 'relative', display: 'flex', width: c.w, height: c.h } }, ...layers.map((l) => createElement('div', {
    key: l.id, style: { position: 'absolute', display: 'flex', left: l.x * k - c.x, top: l.y * k - c.y, width: l.w * k, height: l.h * k, ...(turned && l.r ? { transform: `rotate(${l.r}deg)` } : {}) },
  }, ...layerNodes({ nodes: l.nodes.map((n) => scaleNode(n, k)) }, src))))
  const res = new ImageResponse(tree, { width: c.w, height: c.h, fonts })
  return Buffer.from(await res.arrayBuffer())
}

/** The colour matrix of a clip: its own tag, otherwise what players assume from its size. */
export function matrixOf(about: string): 'auto' | 'bt709' | 'bt601' {
  const line = about.split('\n').find((l) => l.includes('Video:')) ?? ''
  if (/bt709|smpte170m|bt470bg|bt2020/.test(line)) return 'auto'
  const height = Number(/, \d{2,5}x(\d{2,5})/.exec(line)?.[1] ?? 0)
  return height >= 720 ? 'bt709' : 'bt601'
}

type Img = Extract<KitNode, { t: 'img' }>
/** A cut-out picture with its tint, outline and shadow drawn on it — the browser's filter
 *  (kit-dom.ts → fxFilter) step by step. The result is `room` output px bigger on every side. */
async function effects(bin: string, file: string, out: string, n: Img, k: number): Promise<number | null> {
  const fx = n.fx as NonNullable<Img['fx']>
  const [w, h] = [Math.max(2, Math.round(n.w * k)), Math.max(2, Math.round(n.h * k))]
  const edge = (fx.edge?.w ?? 0) * k
  const blur = (fx.shade?.blur ?? 0) * k
  const dy = (fx.shade?.dy ?? 0) * k
  const room = Math.ceil(edge * 1.6 + blur * 3 + dy) + 2
  const [W, H] = [w + 2 * room, h + 2 * room]
  const flood = (c: string, name: string) => `color=c=${c.replace('#', '0x')}:s=${W}x${H}:d=1:r=1,format=rgba[${name}]`
  const g = [`[0:v]format=rgba,scale=${w}:${h}:flags=lanczos,pad=${W}:${H}:${room}:${room}:color=black@0,format=rgba,split=3[p0][p1][p2]`, '[p1]alphaextract,format=gray,split=2[a0][a1]', `color=c=black@0:s=${W}x${H}:d=1:r=1,format=rgba[z0]`]
  let body = '[a0]'
  let base = 'z0'
  const lay = (name: string, x = 0, y = 0) => { g.push(`[${base}][${name}]overlay=${Math.round(x)}:${Math.round(y)}:format=rgb[${name}z]`); base = `${name}z` }
  const rim: string[] = []
  if (fx.edge) {
    g.push(`[a0]gblur=sigma=${n3(Math.max(0.3, edge * FX.edgeBlur))}:steps=3,lut=y='clip((val/255-${FX.edgeAt})*${FX.edgeGain}*255\\,0\\,255)',split=2[e0][e1]`, flood(fx.edge.c, 'ec'))
    rim.push('[ec][e1]alphamerge[rim]')
    body = '[e0]'
  }
  if (fx.shade) {
    g.push(`${body}${blur > 0.3 ? `gblur=sigma=${n3(blur)}:steps=3,` : ''}lut=y=val*${fx.shade.a}[s0]`, flood(fx.shade.c, 'sc'), '[sc][s0]alphamerge[shade]')
    lay('shade', fx.shade.blur ? 0 : dy, dy)
  } else g.push(`${body}nullsink`)
  if (rim.length) { g.push(...rim); lay('rim') }
  if (fx.tint) { g.push(flood(fx.tint, 'tc'), '[tc][a1]alphamerge[main]', '[p0]nullsink'); lay('main') } else { g.push('[a1]nullsink'); lay('p0') }
  g.push('[p2]nullsink')
  const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-filter_complex', g.join(';'), '-map', `[${base}]`, '-frames:v', '1', '-pix_fmt', 'rgba', out], 30_000)
  if (r.failed) { console.warn('[creator] picture effects failed:', r.stderr.slice(-300)); return null }
  return room
}

export interface CompositeInput {
  bin: string; dir: string
  /** The clean render; `crop` = the part of it that is the format (4:5 out of a 3:4 render). */
  file: string; video: boolean; crop?: { w: number; h: number; x: number; y: number } | null
  kit: DesignKit; assets: SavedAssets; fmt: CreatorFormat
  texts: OverlayText[]; seconds: number; slide?: number
  /** Output width: 720 for a draft, the format's own for a final and for photos. */
  width: number; name: string
  /** What the editor saves. `hold` = a still picture shown for the whole video; `bare` = no picture
   *  under the layers, a see-through PNG; `only` = just these layers; `at` = a photo of a video design
   *  as it looks at that second. */
  hold?: boolean; bare?: boolean; only?: string[]; at?: number
}

const FPS = 30
const TV = 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709'

/** The finished piece, or null when it could not be put together. */
export async function composite(p: CompositeInput): Promise<{ file: string; layers: KitLayer[] } | null> {
  const { bin, dir, kit, assets, fmt } = p
  const W = p.width
  const H = Math.round((W * fmt.height) / fmt.width / 2) * 2
  const k = W / fmt.width
  const S = p.video ? p.seconds : 0
  const drawn = layoutKit(kit, assets, fmt, { texts: p.texts, seconds: p.at === undefined ? S : p.seconds, slide: p.slide })
    .filter((l) => (p.only ? p.only.includes(l.src) : !(p.bare && l.src === VIGNETTE) && (S > 0 || p.at === undefined || (p.at >= l.start && (!l.end || p.at < l.end)))))
  const all = S > 0 ? drawn : drawn.map((l) => ({ ...l, start: 0, end: 0 }))

  // Files: pictures as data addresses for next/og, moving logos as they are for ffmpeg.
  const src = new Map<string, string>()
  const files = new Map<string, string>()
  const motion = new Map<string, string>()
  const data = async (file: string) => `data:image/png;base64,${(await readFile(file)).toString('base64')}`
  for (const id of new Set(all.flatMap((l) => l.nodes.flatMap((n) => (n.t === 'img' ? [n.asset] : []))))) {
    if (STOCK[id]) {
      // A built-in sticker: webp for the browser, which next/og can't read.
      const png = join(dir, `kit-${id}.png`)
      const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', join(process.cwd(), 'public', 'creator', 'stock', `${id}.webp`), '-pix_fmt', 'rgba', png], 20_000)
      if (r.failed) continue
      files.set(id, png)
      src.set(id, await data(png))
      continue
    }
    const a = assets[id]
    if (!a?.path) continue
    let local = await download(KIT_BUCKET, a.path, dir, `kit-${id}.${a.path.split('.').pop()}`)
    if (!local) continue
    if (a.loop) {
      motion.set(id, local)
      if (p.video) continue
      // On a photo the moving logo stands still, as it looks at the end of its movement.
      const still = join(dir, `kit-${id}-still.png`)
      const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-c:v', 'libvpx-vp9', '-ss', n3(Math.max(0, a.loop * 0.75)), '-i', local, '-frames:v', '1', still], 30_000)
      if (r.failed) continue
      local = still
    }
    files.set(id, local)
    src.set(id, await data(local))
  }
  // Tints, outlines and shadows of cut-out pictures are drawn into a copy of the picture.
  for (const l of all) {
    for (let i = 0; i < l.nodes.length; i++) {
      const n = l.nodes[i]
      if (n.t !== 'img' || !n.fx || !files.has(n.asset)) continue
      const key = `${n.asset}-${fxId(n.fx)}-${Math.round(n.w * k)}`
      const out = join(dir, `${p.name}-${l.id}-${i}.png`)
      const room = await effects(bin, files.get(n.asset) as string, out, n, k)
      if (room === null) continue
      src.set(key, await data(out))
      l.nodes[i] = { ...n, asset: key, x: n.x - room / k, y: n.y - room / k, w: n.w + (2 * room) / k, h: n.h + (2 * room) / k, fx: undefined }
    }
  }
  const fonts: Font[] = []
  for (const id of new Set(all.flatMap((l) => l.nodes.flatMap((n) => (n.t === 'text' ? [n.font] : []))))) {
    const bytes = await fontData(id, assets, dir)
    if (!bytes) return null
    fonts.push({ name: fontFamily(id), data: bytes, weight: 400, style: 'normal' })
  }
  const source = (id: string) => src.get(id)
  const logoOf = (l: KitLayer) => l.nodes.find((n): n is Img => n.t === 'img' && motion.has(n.asset) && !src.has(n.asset))

  // Neighbours that never move and share their time are one picture.
  interface Part { layers: KitLayer[]; m: Moves; still: boolean }
  const parts: Part[] = []
  for (const l of all) {
    if (!logoOf(l) && l.nodes.every((n) => n.t === 'img' && !src.has(n.asset))) continue
    const m = movesOf(l, fmt, S)
    const still = !logoOf(l) && l.o === 1 && Object.values(m).every((x) => x === null)
    const last = parts[parts.length - 1]
    if (still && last?.still && last.layers[0].start === l.start && last.layers[0].end === l.end) last.layers.push(l)
    else parts.push({ layers: [l], m, still })
  }

  const inputs: string[] = []
  const graph: string[] = []
  let cur = 'b0'
  let n = 0
  const format = p.video ? 'yuva444p' : 'gbrap'
  for (const { layers, m, still } of parts) {
    const l = layers[0]
    const logo = logoOf(l)
    const chain: string[] = []
    const [cx, cy] = [(l.x + l.w / 2) * k, (l.y + l.h / 2) * k]
    // What ffmpeg turns itself: anything that keeps turning, and a moving logo.
    const spun = !!m.turn || !!(logo && l.r)
    let c: Cut
    n++
    if (logo) {
      const [w, h] = [Math.max(2, Math.round((logo.w * k) / 2) * 2), Math.max(2, Math.round((logo.h * k) / 2) * 2)]
      c = { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h }
      inputs.push('-stream_loop', '-1', '-c:v', 'libvpx-vp9', '-t', n3(S), '-i', motion.get(logo.asset) as string)
      chain.push(`fps=${FPS}`, `scale=${w}:${h}:flags=lanczos`, 'format=rgba', ...(logo.flip ? ['hflip'] : []))
    } else {
      const free = !!(m.dx || m.dy || m.k || spun || m.across || m.up)
      c = cutOf(layers, k, !spun, free ? undefined : { w: W, h: H })
      const f = join(dir, `${p.name}-l${n}.png`)
      await writeFile(f, await draw(layers, c, k, !spun, source, fonts))
      inputs.push('-i', f)
      chain.push('format=rgba')
    }
    if (l.o < 1) chain.push(`colorchannelmixer=aa=${n3(l.o)}`)
    chain.push(...(p.video ? [TV, `format=${format}`] : [`format=${format}`]))
    // One picture repeated; frames of its own only where something but its place changes.
    const frames = !!(m.fadeIn || m.fadeOut || m.k || spun || m.across || m.up)
    if (!logo && frames) chain.push('loop=loop=-1:size=1:start=0', `setpts=N/${FPS}/TB`, `trim=duration=${n3(S)}`)
    let x = `${c.x}`
    let y = `${c.y}`
    if (m.across) { chain.push(`pad=iw*3:ih:iw:0:color=black@0`, `crop=iw/3:ih:'iw/3*(${m.across.s})':0`); x = `${c.x}+w*((${m.across.s})-1)` }
    if (m.up) chain.push(`pad=iw:ih*3:0:ih:color=black@0`, `crop=iw:ih/3:0:'ih/3*(${m.up.s})'`)
    if (spun) chain.push(`rotate=a='(${n3(l.r)}+${m.turn?.s ?? '0'})*PI/180':ow='ceil(hypot(iw,ih)/2)*2':oh=ow:c=black@0`)
    if (m.fadeIn) chain.push(`fade=t=in:st=${n3(m.fadeIn[0])}:d=${n3(m.fadeIn[1])}:alpha=1`)
    if (m.fadeOut) chain.push(`fade=t=out:st=${n3(m.fadeOut[0])}:d=${n3(m.fadeOut[1])}:alpha=1`)
    if (m.k) chain.push(`scale=w='max(2,trunc(iw*(${m.k.s})/2)*2)':h='max(2,trunc(ih*(${m.k.s})/2)*2)':eval=frame`)
    if (spun || m.k) { x = `${n3(cx)}-w/2${m.across ? `+w*((${m.across.s})-1)` : ''}`; y = `${n3(cy)}-h/2` }
    if (m.dx) x = `${x}+${n3(k)}*${m.dx.s}`
    if (m.dy) y = `${y}+${n3(k)}*${m.dy.s}`
    const moving = !still && !!(m.dx || m.dy || m.k || m.across)
    const when = p.video && (l.start > 0 || l.end > 0) ? `:enable='gte(t,${n3(l.start)})${l.end > 0 ? `*lt(t,${n3(l.end)})` : ''}'` : ''
    graph.push(`[${n}:v]${chain.join(',')}[l${n}]`)
    graph.push(`[${cur}][l${n}]overlay=x='${x}':y='${y}':eval=${moving ? 'frame' : 'init'}${when}:format=${p.video ? 'yuv444' : 'gbrp'}[b${n}]`)
    cur = `b${n}`
  }

  const { stderr: about } = p.bare || p.hold ? { stderr: '' } : await run(bin, ['-hide_banner', '-i', p.file], 20_000)
  const cut = p.crop ? `crop=${p.crop.w}:${p.crop.h}:${p.crop.x}:${p.crop.y},` : ''
  const g = gradeOf(kit.look)
  const grade = g ? `,format=gbrp,${['r', 'g', 'b'].map((x, i) => `${i ? '' : 'lutrgb='}${x}='clip(val*${g.slope}+${n3(g.shift * 255)},0,255)'`).join(':')},colorchannelmixer=${['rr', 'rg', 'rb', 'gr', 'gg', 'gb', 'br', 'bg', 'bb'].map((x, i) => `${x}=${g.m[i]}`).join(':')}` : ''
  const out = join(dir, `${p.name}.${p.video ? 'mp4' : p.bare ? 'png' : 'jpg'}`)
  const args = ['-hide_banner', '-loglevel', 'error', '-y']
  if (p.bare) {
    const r = await run(bin, [...args, '-f', 'lavfi', '-i', `color=c=black@0:s=${W}x${H}:d=1:r=1,format=rgba`, ...inputs, '-filter_complex', ['[0:v]format=gbrap[b0]', ...graph, `[${cur}]format=rgba[v]`].join(';'), '-map', '[v]', '-frames:v', '1', out], 60_000)
    if (r.failed) { console.error('[creator] see-through composite failed:', r.stderr.slice(-600)); return null }
    return { file: out, layers: all }
  }
  if (!p.video) {
    const r = await run(bin, [...args, '-i', p.file, ...inputs, '-filter_complex', [`[0:v]${cut}scale=${W}:${H}:flags=lanczos${grade},format=gbrp[b0]`, ...graph, `[${cur}]format=yuvj444p[v]`].join(';'), '-map', '[v]', '-frames:v', '1', '-q:v', '2', out], 60_000)
    if (r.failed) { console.error('[creator] photo composite failed:', r.stderr.slice(-600)); return null }
    return { file: out, layers: all }
  }
  const from = `[0:v]${cut}scale=${W}:${H}:flags=lanczos:in_color_matrix=${matrixOf(about)}`
  const base = g ? `${from},setsar=1${grade},${TV},format=yuv444p[b0]` : `${from}:out_color_matrix=bt709:out_range=tv,setsar=1,format=yuv444p[b0]`
  const length = p.hold ? S : (await probe(bin, p.file))?.duration
  const r = await run(bin, [
    ...args, ...(p.hold ? ['-loop', '1', '-framerate', String(FPS), '-t', n3(S)] : []), '-i', p.file, ...inputs, '-filter_complex', [base, ...graph, `[${cur}]format=yuv420p[v]`].join(';'), '-map', '[v]', '-map', '0:a?',
    ...(length ? ['-t', n3(length)] : []), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', '-c:a', 'copy', out,
  ], 200_000)
  if (r.failed) { console.error('[creator] composite failed:', r.stderr.slice(-600)); return null }
  return { file: out, layers: all }
}
