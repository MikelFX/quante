// Content Creator — a kit layer as elements. The same function draws the live preview in the browser
// and the pictures burned into the finished piece (next/og, composite.ts), so what one sees while
// editing is what one gets. Inline styles only: next/og reads nothing else.
import { createElement, type CSSProperties, type ReactElement } from 'react'
import type { KitLayer, KitNode } from './kit.ts'
import { svgUri } from './kit-svg.ts'

export const fontFamily = (id: string) => `kf-${id}`

const at = (x: number, y: number, w: number, h: number): CSSProperties => ({ position: 'absolute', left: x, top: y, width: w, height: h, display: 'flex' })

function node(n: KitNode, key: number, src: (asset: string) => string | undefined): ReactElement | null {
  if (n.t === 'svg') return createElement('img', { key, src: svgUri(n.svg), alt: '', width: n.w, height: n.h, style: at(n.x, n.y, n.w, n.h) })
  if (n.t === 'rect') return createElement('div', { key, style: { ...at(n.x, n.y, n.w, n.h), backgroundColor: n.color, borderRadius: n.r } })
  if (n.t === 'text') {
    return createElement('div', {
      key,
      style: {
        position: 'absolute', left: n.x, top: n.y, width: n.w, display: 'flex', justifyContent: n.align === 'center' ? 'center' : 'flex-start', whiteSpace: 'pre',
        fontFamily: fontFamily(n.font), fontWeight: 400, fontSize: n.size, lineHeight: `${n.lh * n.size}px`, letterSpacing: 0, color: n.color,
        ...(n.stroke ? { WebkitTextStrokeWidth: n.stroke.w, WebkitTextStrokeColor: n.stroke.color } : {}), ...(n.shadow ? { textShadow: n.shadow } : {}),
      },
    }, n.text)
  }
  const url = src(n.asset)
  if (!url) return null
  const img = (x: number, y: number, k?: number) => createElement('img', { key: k, src: url, alt: '', width: n.w, height: n.h, style: { ...at(x, y, n.w, n.h), objectFit: n.cover ? 'cover' : 'fill' } })
  if (!n.clip) return img(n.x, n.y, key)
  return createElement('div', { key, style: { ...at(n.clip.x, n.clip.y, n.clip.w, n.clip.h), overflow: 'hidden' } }, img(n.x - n.clip.x, n.y - n.clip.y))
}

/** The nodes of a layer; `src` gives the address of an asset's file (undefined = leave it out). */
export const layerNodes = (l: Pick<KitLayer, 'nodes'>, src: (asset: string) => string | undefined) => l.nodes.map((n, i) => node(n, i, src))
