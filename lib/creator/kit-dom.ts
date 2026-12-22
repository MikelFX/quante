// Content Creator — a layer of a design as elements. The same function draws the live preview in the
// browser and the pictures burned into the finished piece (next/og, composite.ts), so what one sees
// while editing is what one gets. Inline styles only: next/og reads nothing else.
import { createElement, type CSSProperties, type ReactElement } from 'react'
import type { Look } from './kit.ts'
import type { ImageFx, KitLayer, KitNode } from './kit-layout.ts'
import { svgUri } from './kit-svg.ts'

export const fontFamily = (id: string) => `kf-${id}`

const at = (x: number, y: number, w: number, h: number): CSSProperties => ({ position: 'absolute', left: x, top: y, width: w, height: h, display: 'flex' })

/** Outline, shadow and tint of a cut-out picture as an SVG filter. The server draws the same thing with
 *  ffmpeg (composite.ts → effects), because next/og has no filters: keep the two in step. */
export const FX = { edgeBlur: 0.62, edgeGain: 14, edgeAt: 0.12 } as const
export const fxId = (fx: ImageFx) => `fx${JSON.stringify(fx).replace(/[^a-z0-9]/gi, '')}`
export function fxFilter(fx: ImageFx): ReactElement {
  const e = createElement
  const steps: ReactElement[] = []
  let main = 'SourceGraphic'
  if (fx.tint) { steps.push(e('feFlood', { key: 'tf', floodColor: fx.tint, result: 'tf' }), e('feComposite', { key: 'tc', in: 'tf', in2: 'SourceAlpha', operator: 'in', result: 'main' })); main = 'main' }
  let body = 'SourceAlpha'
  if (fx.edge) {
    steps.push(
      e('feGaussianBlur', { key: 'eb', in: 'SourceAlpha', stdDeviation: fx.edge.w * FX.edgeBlur, result: 'eb' }),
      e('feComponentTransfer', { key: 'et', in: 'eb', result: 'edge' }, e('feFuncA', { type: 'linear', slope: FX.edgeGain, intercept: -FX.edgeAt * FX.edgeGain })),
      e('feFlood', { key: 'ef', floodColor: fx.edge.c, result: 'ef' }), e('feComposite', { key: 'ec', in: 'ef', in2: 'edge', operator: 'in', result: 'rim' }),
    )
    body = 'edge'
  }
  if (fx.shade) {
    steps.push(
      e('feGaussianBlur', { key: 'sb', in: body, stdDeviation: Math.max(0.01, fx.shade.blur), result: 'sb' }), e('feOffset', { key: 'so', in: 'sb', dy: fx.shade.dy, dx: fx.shade.blur ? 0 : fx.shade.dy, result: 'so' }),
      e('feFlood', { key: 'sf', floodColor: fx.shade.c, floodOpacity: fx.shade.a, result: 'sf' }), e('feComposite', { key: 'sc', in: 'sf', in2: 'so', operator: 'in', result: 'shade' }),
    )
  }
  return e('filter', { id: fxId(fx), x: '-60%', y: '-60%', width: '220%', height: '220%', colorInterpolationFilters: 'sRGB' }, ...steps,
    e('feMerge', { key: 'm' }, ...[fx.shade && 'shade', fx.edge && 'rim', main].filter((x): x is string => !!x).map((x) => e('feMergeNode', { key: x, in: x }))))
}

function node(n: KitNode, key: number, src: (asset: string) => string | undefined): ReactElement | null {
  if (n.t === 'svg') return createElement('img', { key, src: svgUri(n.svg), alt: '', width: n.w, height: n.h, style: { ...at(n.x, n.y, n.w, n.h) } })
  if (n.t === 'rect') return createElement('div', { key, style: { ...at(n.x, n.y, n.w, n.h), backgroundColor: n.color, borderRadius: n.r } })
  if (n.t === 'text') {
    return createElement('div', {
      key,
      style: {
        position: 'absolute', left: n.x, top: n.y, width: n.w, display: 'flex', justifyContent: n.align === 'center' ? 'center' : n.align === 'right' ? 'flex-end' : 'flex-start', whiteSpace: 'pre',
        fontFamily: fontFamily(n.font), fontWeight: 400, fontSize: n.size, lineHeight: `${n.lh * n.size}px`, letterSpacing: n.gap ?? 0, color: n.grad ? 'transparent' : n.color,
        ...(n.grad ? { backgroundImage: n.grad, backgroundClip: 'text', WebkitBackgroundClip: 'text' } : {}),
        ...(n.stroke ? { WebkitTextStrokeWidth: n.stroke.w, WebkitTextStrokeColor: n.stroke.color } : {}), ...(n.shadow ? { textShadow: n.shadow } : {}), ...(n.turn ? { transform: `rotate(${n.turn}deg)` } : {}),
      },
    }, n.text)
  }
  const url = src(n.asset)
  if (!url) return null
  const flip = n.flip ? { transform: 'scaleX(-1)' } : {}
  const img = (x: number, y: number, k?: number, w = n.w, h = n.h) => createElement('img', {
    key: k, src: url, alt: '', width: w, height: h, draggable: false, style: { ...at(x, y, w, h), objectFit: n.cover ? 'cover' : 'fill', ...flip, ...(n.fx ? { filter: `url(#${fxId(n.fx)})` } : {}) },
  })
  if (n.round) {
    // Rim and shadow on the outer piece, the picture in its own rounded window inside it.
    const { r, edge, c, shadow } = n.round
    return createElement('div', { key, style: { ...at(n.x, n.y, n.w, n.h), borderRadius: r, backgroundColor: edge ? c : 'transparent', ...(shadow ? { boxShadow: shadow } : {}) } },
      createElement('div', { style: { ...at(edge, edge, n.w - 2 * edge, n.h - 2 * edge), borderRadius: Math.max(0, r - edge), overflow: 'hidden' } }, img(0, 0, undefined, n.w - 2 * edge, n.h - 2 * edge)))
  }
  if (!n.clip) return img(n.x, n.y, key)
  return createElement('div', { key, style: { ...at(n.clip.x, n.clip.y, n.clip.w, n.clip.h), overflow: 'hidden' } }, img(n.x - n.clip.x, n.y - n.clip.y))
}

/** The nodes of a layer; `src` gives the address of an asset's file (undefined = leave it out). */
export const layerNodes = (l: Pick<KitLayer, 'nodes'>, src: (asset: string) => string | undefined) => l.nodes.map((n, i) => node(n, i, src))
/** The filters a browser needs for these layers. */
export function layerFilters(layers: KitLayer[]): ReactElement[] {
  const seen = new Map<string, ImageFx>()
  for (const l of layers) for (const n of l.nodes) if (n.t === 'img' && n.fx) seen.set(fxId(n.fx), n.fx)
  return [...seen].map(([id, fx]) => createElement('g', { key: id }, fxFilter(fx)))
}

// ─── The look of the picture itself ──────────────────────────────────────────────────────────────
export interface Grade { slope: number; shift: number; m: number[] }
/** Two steps, each cut to 0–1: brightness and contrast per channel, then colour and warmth as a 3 × 3
 *  matrix. null = the picture stays as it is. ffmpeg does the same with lutrgb + colorchannelmixer. */
export function gradeOf(k: Look): Grade | null {
  if (!k.light && !k.contrast && !k.color && !k.warm) return null
  const slope = 1 + k.contrast / 100
  const s = 1 + k.color / 100
  const [r, g, b] = [0.2126, 0.7152, 0.0722]
  const w = [1 + k.warm / 260, 1 + k.warm / 1400, 1 - k.warm / 260]
  const m = [
    [r + (1 - r) * s, g - g * s, b - b * s], [r - r * s, g + (1 - g) * s, b - b * s], [r - r * s, g - g * s, b + (1 - b) * s],
  ].flatMap((row, i) => row.map((v) => Math.round(v * w[i] * 10000) / 10000))
  return { slope: Math.round(slope * 10000) / 10000, shift: Math.round((0.5 - 0.5 * slope + k.light / 125) * 10000) / 10000, m }
}
export function gradeFilter(id: string, g: Grade): ReactElement {
  const e = createElement
  const f = { type: 'linear', slope: g.slope, intercept: g.shift }
  const [a, b, c, d, h, i, j, k, l] = g.m
  return e('filter', { id, x: '0', y: '0', width: '100%', height: '100%', colorInterpolationFilters: 'sRGB' },
    e('feComponentTransfer', null, e('feFuncR', f), e('feFuncG', f), e('feFuncB', f)), e('feColorMatrix', { type: 'matrix', values: `${a} ${b} ${c} 0 0 ${d} ${h} ${i} 0 0 ${j} ${k} ${l} 0 0 0 0 0 1 0` }))
}
