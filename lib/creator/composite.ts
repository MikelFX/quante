// Content Creator — burns a design's words, logo and graphics into a finished video or photo
// (server-only). The layers come from layoutKit (kit.ts), the same ones the preview shows; each is
// drawn as a transparent picture and laid over with ffmpeg, which also moves it. The words are real
// type from the design's font, never drawn by a model.
import 'server-only'
import { createElement } from 'react'
import { ImageResponse } from 'next/og'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { MOTION, fontOf, layoutKit, libraryFont, type DesignKit, type KitLayer, type OverlayText } from './kit'
import { fontFamily, layerNodes } from './kit-dom'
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

/** Draws nodes on a transparent picture of w × h format pixels at `k` output pixels each. */
async function draw(layers: KitLayer[], box: { x: number; y: number; w: number; h: number }, k: number, src: (id: string) => string | undefined, fonts: Font[]): Promise<Buffer> {
  const W = Math.max(2, Math.ceil(box.w * k))
  const H = Math.max(2, Math.ceil(box.h * k))
  // next/og has no transform-origin surprises when the scale is applied to the numbers themselves.
  const s = (n: number) => n * k
  const scaled = layers.map((l) => ({
    ...l,
    nodes: l.nodes.map((n) => {
      const o = { ...n, x: s(n.x + l.x - box.x), y: s(n.y + l.y - box.y), w: s(n.w) }
      if (o.t === 'text') return { ...o, size: s(o.size), ...(o.stroke ? { stroke: { ...o.stroke, w: s(o.stroke.w) } } : {}), ...(o.shadow ? { shadow: o.shadow.replace(/([\d.]+)px/g, (_m, v) => `${s(Number(v)).toFixed(2)}px`) } : {}) }
      if (o.t === 'img' && o.clip) return { ...o, h: s(o.h), clip: { x: s(o.clip.x + l.x - box.x), y: s(o.clip.y + l.y - box.y), w: s(o.clip.w), h: s(o.clip.h) } }
      if (o.t === 'rect') return { ...o, h: s(o.h), r: s(o.r) }
      return { ...o, h: s(o.h) }
    }),
  }))
  const tree = createElement('div', { style: { position: 'relative', display: 'flex', width: W, height: H } }, ...scaled.flatMap((l) => layerNodes(l, src).map((e, i) => e && createElement('div', { key: `${l.id}-${i}`, style: { display: 'flex', position: 'absolute', left: 0, top: 0, width: W, height: H } }, e))))
  const res = new ImageResponse(tree, { width: W, height: H, fonts })
  return Buffer.from(await res.arrayBuffer())
}

/** The colour matrix of a clip: its own tag, otherwise what players assume from its size. */
export function matrixOf(about: string): 'auto' | 'bt709' | 'bt601' {
  const line = about.split('\n').find((l) => l.includes('Video:')) ?? ''
  if (/bt709|smpte170m|bt470bg|bt2020/.test(line)) return 'auto'
  const height = Number(/, \d{2,5}x(\d{2,5})/.exec(line)?.[1] ?? 0)
  return height >= 720 ? 'bt709' : 'bt601'
}

const n3 = (n: number) => String(Math.round(n * 1000) / 1000)

export interface CompositeInput {
  bin: string; dir: string
  /** The clean render; `crop` = the part of it that is the format (4:5 out of a 3:4 render). */
  file: string; video: boolean; crop?: { w: number; h: number; x: number; y: number } | null
  kit: DesignKit; assets: SavedAssets; fmt: CreatorFormat
  texts: OverlayText[]; seconds: number; slide?: number
  /** Output width: 720 for a draft, the format's own for a final and for photos. */
  width: number; name: string
}

/** The finished piece, or null when it could not be put together. */
export async function composite(p: CompositeInput): Promise<{ file: string; layers: KitLayer[] } | null> {
  const { bin, dir, kit, assets, fmt } = p
  const W = p.width
  const H = Math.round((W * fmt.height) / fmt.width / 2) * 2
  const k = W / fmt.width
  const all = layoutKit(kit, assets, fmt, { texts: p.texts, seconds: p.video ? p.seconds : 0, slide: p.slide })

  // Files: pictures as data addresses for next/og, moving logos as they are for ffmpeg.
  const src = new Map<string, string>()
  const motion = new Map<string, string>()
  const used = new Set(all.flatMap((l) => l.nodes.flatMap((n) => (n.t === 'img' ? [n.asset] : []))))
  for (const id of used) {
    const a = assets[id]
    if (!a?.path) continue
    const local = await download(KIT_BUCKET, a.path, dir, `kit-${id}.${a.path.split('.').pop()}`)
    if (!local) continue
    if (a.loop) {
      motion.set(id, local)
      if (p.video) continue
      // On a photo the moving logo stands still, as it looks at the end of its movement.
      const still = join(dir, `kit-${id}-still.png`)
      const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-c:v', 'libvpx-vp9', '-ss', n3(Math.max(0, a.loop * 0.75)), '-i', local, '-frames:v', '1', still], 30_000)
      if (!r.failed) src.set(id, `data:image/png;base64,${(await readFile(still)).toString('base64')}`)
    } else src.set(id, `data:image/png;base64,${(await readFile(local)).toString('base64')}`)
  }
  const fonts: Font[] = []
  for (const id of new Set([fontOf(kit.text.heading, assets).id, fontOf(kit.text.body, assets).id])) {
    const data = await fontData(id, assets, dir)
    if (!data) return null
    fonts.push({ name: fontFamily(id), data, weight: 400, style: 'normal' })
  }
  const source = (id: string) => src.get(id)
  const out = join(dir, `${p.name}.${p.video ? 'mp4' : 'jpg'}`)
  const full = { x: 0, y: 0, w: fmt.width, h: fmt.height }
  const cut = p.crop ? `crop=${p.crop.w}:${p.crop.h}:${p.crop.x}:${p.crop.y},` : ''
  const png = 'format=rgba,scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuva420p'

  if (!p.video) {
    const f = join(dir, `${p.name}-layer.png`)
    await writeFile(f, await draw(all, full, k, source, fonts))
    const r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', p.file, '-i', f, '-filter_complex', `[0:v]${cut}scale=${W}:${H}:flags=lanczos,format=gbrp[b];[b][1:v]overlay=0:0:format=gbrp,format=yuvj444p[v]`, '-map', '[v]', '-frames:v', '1', '-q:v', '2', out], 60_000)
    return r.failed ? null : { file: out, layers: all }
  }

  // Neighbouring layers that never change are one picture.
  type Part = { layers: KitLayer[]; still: boolean }
  const isStill = (l: KitLayer) => l.motion === 'none' && l.start === 0 && l.end === 0 && !l.nodes.some((n) => n.t === 'img' && motion.has(n.asset))
  const parts: Part[] = []
  for (const l of all) {
    const last = parts[parts.length - 1]
    if (isStill(l) && last?.still) last.layers.push(l)
    else parts.push({ layers: [l], still: isStill(l) })
  }

  const { stderr: about } = await run(bin, ['-hide_banner', '-i', p.file], 20_000)
  const inputs: string[] = []
  const graph: string[] = [`[0:v]${cut}scale=${W}:${H}:flags=lanczos:in_color_matrix=${matrixOf(about)}:out_color_matrix=bt709:out_range=tv,setsar=1,format=yuv420p[b0]`]
  let n = 0
  let cur = 'b0'
  const S = p.seconds
  const add = (args: string[], pre: string, l: KitLayer, x: string, y: string) => {
    inputs.push(...args)
    n++
    const start = l.start
    const end = l.end > 0 ? l.end : S + 1
    const fades = l.motion === 'none' ? '' : `,fade=t=in:st=${n3(start)}:d=${n3(l.motion === 'pop' ? MOTION.enter / 2 : MOTION.enter)}:alpha=1`
      + (l.end > 0 ? `,fade=t=out:st=${n3(Math.max(start, l.end - MOTION.leave))}:d=${n3(MOTION.leave)}:alpha=1` : '')
    graph.push(`[${n}:v]${pre}${fades}[l${n}]`)
    graph.push(`[${cur}][l${n}]overlay=x='${x}':y='${y}':eval=${l.motion === 'rise' || l.motion === 'pop' ? 'frame' : 'init'}:enable='between(t,${n3(start)},${n3(end)})':eof_action=pass:format=yuv420[b${n}]`)
    cur = `b${n}`
  }
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    const l = part.layers[0]
    const box = part.still ? full : l
    const moving = l.nodes.find((x) => x.t === 'img' && motion.has(x.asset))
    if (moving && moving.t === 'img') {
      const w = Math.max(2, Math.round((moving.w * k) / 2) * 2)
      const h = Math.max(2, Math.round((moving.h * k) / 2) * 2)
      add(['-stream_loop', '-1', '-c:v', 'libvpx-vp9', '-t', n3(S), '-i', motion.get(moving.asset) as string], `fps=30,scale=${w}:${h}:flags=lanczos,${png}`, l, n3((l.x + moving.x) * k), n3((l.y + moving.y) * k))
      continue
    }
    if (l.nodes.every((x) => x.t === 'img' && !src.has(x.asset))) continue
    const f = join(dir, `${p.name}-l${i}.png`)
    await writeFile(f, await draw(part.layers, box, k, source, fonts))
    const X = box.x * k
    const Y = box.y * k
    const t = `(t-${n3(l.start)})`
    const args = ['-loop', '1', '-framerate', '30', '-t', n3(S), '-i', f]
    if (l.motion === 'pop') {
      // Scale around the middle: grows past its size and settles.
      const e = MOTION.enter
      const z = `if(lt(${t},0),${MOTION.popFrom},if(lt(${t},${n3(e * 0.7)}),${MOTION.popFrom}+${n3(MOTION.popOver - MOTION.popFrom)}*${t}/${n3(e * 0.7)},if(lt(${t},${n3(e)}),${MOTION.popOver}-${n3(MOTION.popOver - 1)}*(${t}-${n3(e * 0.7)})/${n3(e * 0.3)},1)))`
      add(args, `${png},scale=w='trunc(iw*(${z})/2)*2':h='trunc(ih*(${z})/2)*2':eval=frame`, l, `${n3(X + (box.w * k) / 2)}-w/2`, `${n3(Y + (box.h * k) / 2)}-h/2`)
    } else if (l.motion === 'rise') add(args, png, l, n3(X), `${n3(Y)}+${n3(MOTION.rise * k)}*pow(1-min(1,max(0,${t}/${MOTION.enter})),3)`)
    else add(args, png, l, n3(X), n3(Y))
  }
  const info = await probe(bin, p.file)
  const r = await run(bin, [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', p.file, ...inputs, '-filter_complex', graph.join(';'), '-map', `[${cur}]`, '-map', '0:a?',
    ...(info?.duration ? ['-t', n3(info.duration)] : []), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', '-c:a', 'copy', out,
  ], 200_000)
  if (r.failed) { console.error('[creator] composite failed:', r.stderr.slice(-600)); return null }
  return { file: out, layers: all }
}
