// Content Creator — ready designs to start from and ready parts to add. Plain data in the same model
// the editor writes: everything in them can be moved, restyled and re-timed like one's own. They carry
// no words but the roles (a piece's words are written for it) and no numbers, prices or promises.
import { FRAME, FULL, IMAGE, NO_BACK, NO_LOOK, SHAPE, STILL, TEXT, box, fade, solid, type Anim, type Box, type DesignKit, type FrameLayer, type ImageLayer, type Layer, type Look, type ShapeLayer, type Span, type TextLayer } from './kit.ts'

type P<T> = Partial<Omit<T, 'kind' | 'id' | 'tall' | 'plate' | 'anim'>> & { anim?: Partial<Anim> }
const move = (a?: Partial<Anim>): Anim => ({ ...STILL, ...a })
const text = (id: string, tall: Box, p: P<TextLayer> & { plate?: Partial<TextLayer['plate']> }): TextLayer => ({ ...TEXT, follow: p.role && p.role !== 'own' ? p.role : null, ...p, id, tall, plate: { ...TEXT.plate, ...p.plate }, anim: move(p.anim) })
const shape = (id: string, kind: ShapeLayer['shape'], tall: Box, p: P<ShapeLayer> = {}): ShapeLayer => ({ ...SHAPE, ...p, id, shape: kind, tall, anim: move(p.anim) })
const image = (id: string, tall: Box, p: P<ImageLayer> = {}): ImageLayer => ({ ...IMAGE, ...p, id, tall, anim: move(p.anim) })
const frame = (id: string, p: P<FrameLayer>): FrameLayer => ({ ...FRAME, ...p, id, tall: FULL, anim: move(p.anim) })
const last = (s: number): Span => ({ a: 'end', s, b: 'end', e: 0 })
/** A ready design. Its title font and its second font become the brand's pair, so one change of the
 *  brand kit resets every word. */
function kit(colors: string[], layers: Layer[], look: Partial<Look> = {}): DesignKit {
  const words = layers.filter((l): l is TextLayer => l.kind === 'text')
  const first = words[0]?.font ?? 'archivo'
  const second = words.find((l) => l.font !== first)?.font ?? (first === 'inter' ? 'inter' : words.length ? first : 'inter')
  const ref = (f: string) => (f === first ? '@0' : f === second ? '@1' : f)
  return { v: 2, colors, fonts: [first, second], logo: null, moving: null, look: { ...NO_LOOK, ...look }, back: NO_BACK, layers: layers.map((l) => (l.kind === 'text' ? { ...l, font: ref(l.font) } : l)) }
}
const soft = (size = 45): TextLayer['shadow'] => ({ kind: 'soft', c: '#000000', size })

/** The closing card: a cover over the last seconds, the logo and the call to action on it. */
export const END = 2.2
function closing(cover: ShapeLayer['fill'], cta: P<TextLayer> & { plate?: Partial<TextLayer['plate']> }, p: { cover?: Partial<Anim>; logo?: P<ImageLayer> } = {}): Layer[] {
  return [
    shape('endBg', 'rect', FULL, { on: 'video', fill: cover, time: last(END), anim: { in: 'fade', inD: 0.3, ...p.cover } }),
    image('endLogo', box(50, 41, 46, 26), { logo: true, on: 'video', time: last(END - 0.2), anim: { in: 'pop' }, ...p.logo }),
    text('endCta', box(50, 57, 82, 16), { role: 'cta', on: 'video', cap: 42, rows: 1, align: 'center', valign: 'middle', ...cta, follow: null, time: last(END - 0.35), anim: { in: 'pop', ...cta.anim } }),
  ]
}

export interface KitTemplate { id: string; kit: DesignKit }
export const KIT_TEMPLATES: KitTemplate[] = [
  {
    id: 'clean',
    kit: kit(['#f4efe6', '#1d1b18', '#c8b8a0'], [
      shape('veil', 'rect', box(50, 18, 100, 66), { fill: fade('@0', '@0', 90, 96, 0) }),
      text('title', box(50, 18.5, 84, 24), { role: 'headline', cap: 62, rows: 3, align: 'center', valign: 'middle', spacing: -2, fill: solid('@1'), anim: { in: 'mask', inD: 0.6, out: 'fade' } }),
      text('sub', box(50, 28.5, 76, 9), { role: 'sub', font: 'inter', cap: 28, rows: 2, align: 'center', fill: solid('@1', 78), under: 'title', anim: { in: 'fade', inD: 0.5, out: 'fade' } }),
      text('badge', box(82, 38, 22, 22), { role: 'badge', font: 'inter', cap: 26, rows: 2, plate: { kind: 'circle', fill: solid('@1') }, fill: solid('@0'), align: 'center', valign: 'middle', anim: { in: 'pop', out: 'pop' } }),
      text('cta', box(50, 73.5, 84, 13), { role: 'cta', font: 'inter', cap: 33, rows: 1, align: 'center', valign: 'middle', fill: solid('@0'), plate: { kind: 'pill', fill: solid('@1') }, anim: { in: 'rise', out: 'fade' } }),
      ...closing(solid('@0'), { font: 'inter', fill: solid('@0'), plate: { kind: 'pill', fill: solid('@1') } }),
    ], { light: 3 }),
  },
  {
    id: 'editorial',
    kit: kit(['#faf6ee', '#3b2f25', '#b5654a'], [
      text('title', box(46, 21, 80, 42, -2), { role: 'headline', font: 'newsreader', cap: 66, rows: 3, valign: 'middle', fill: solid('@1'), accent: { mode: 'last', c: '@2' }, plate: { kind: 'torn', fill: solid('@0') }, anim: { in: 'rise', inD: 0.5, out: 'fade' } }),
      text('sub', box(47, 34.5, 78, 10, -2), { role: 'sub', cap: 27, font: 'inter', rows: 2, fill: solid('@0'), shadow: soft(60), under: 'title', anim: { in: 'fade', inD: 0.5, out: 'fade' } }),
      text('badge', box(82, 45, 25, 25, 9), { role: 'badge', font: 'newsreader', cap: 28, rows: 2, fill: solid('@0'), plate: { kind: 'seal', fill: solid('@2') }, align: 'center', valign: 'middle', anim: { in: 'spin', inD: 0.6, out: 'pop', loop: 'sway', amp: 25, every: 4 } }),
      shape('line', 'line', box(30, 71.2, 48, 0.5), { fill: solid('@0'), follow: 'cta', anim: { in: 'wipe', inD: 0.7, out: 'fade' } }),
      text('cta', box(47.5, 74.8, 82, 9), { role: 'cta', font: 'newsreader', cap: 36, rows: 1, fill: solid('@0'), shadow: soft(60), anim: { in: 'rise', out: 'fade' } }),
      ...closing(solid('@0'), { font: 'newsreader', fill: solid('@1'), plate: { kind: 'underline', fill: solid('@2') } }, { cover: { in: 'flyB', inD: 0.5 } }),
    ], { warm: 14, contrast: 6, color: -8, vignette: 28 }),
  },
  {
    id: 'promo',
    kit: kit(['#111111', '#ff3d7f', '#ffe14d'], [
      shape('burst', 'burst', box(86, 13.5, 46, 46, 8), { fill: solid('@1'), detail: 34, follow: 'headline', anim: { in: 'spin', inD: 0.5, out: 'zoom', loop: 'spin', every: 18 } }),
      text('title', box(46, 24, 82, 56, -3), { role: 'headline', font: 'bebas', cap: 108, rows: 4, upper: true, valign: 'middle', line: 98, fill: solid('@0'), plate: { kind: 'lines', fill: solid('@2'), radius: 0 }, anim: { in: 'words', out: 'flyL' } }),
      text('sub', box(46, 40.5, 80, 11, -3), { role: 'sub', cap: 32, rows: 2, fill: solid('@2'), plate: { kind: 'box', fill: solid('@0'), radius: 0 }, under: 'title', anim: { in: 'left', out: 'flyL' } }),
      text('badge', box(82, 50, 28, 28, 10), { role: 'badge', font: 'bebas', cap: 46, rows: 2, upper: true, fill: solid('@0'), plate: { kind: 'seal', fill: solid('@2'), line: { w: 14, c: '@0' } }, align: 'center', valign: 'middle', anim: { in: 'pop', out: 'pop', loop: 'pulse', amp: 60, every: 0.9 } }),
      text('cta', box(50, 73, 86, 15), { role: 'cta', cap: 40, rows: 1, align: 'center', valign: 'middle', plate: { kind: 'key', fill: solid('@1'), radius: 30, line: { w: 14, c: '@0' } }, anim: { in: 'pop', out: 'pop', loop: 'pulse', amp: 30, every: 1.2 } }),
      ...closing(solid('@2'), { cap: 46, plate: { kind: 'key', fill: solid('@1'), radius: 30, line: { w: 14, c: '@0' } } }, { cover: { in: 'flyR', inD: 0.35 } }),
    ], { contrast: 8, color: 16 }),
  },
  {
    id: 'fresh',
    kit: kit(['#eef3ea', '#2e6b45', '#ffc94a'], [
      shape('sun', 'blob', box(14, 9.5, 44, 40), { fill: solid('@2'), detail: 40, anim: { in: 'zoom', loop: 'spin', every: 20 } }),
      text('title', box(48, 23, 86, 42, -2), { role: 'headline', font: 'baloo', cap: 72, rows: 3, valign: 'middle', plate: { kind: 'brush', fill: solid('@1') }, anim: { in: 'words', out: 'fade' } }),
      text('sub', box(48, 36.5, 82, 10, -2), { role: 'sub', font: 'baloo', cap: 32, rows: 2, fill: solid('@1'), plate: { kind: 'pill', fill: solid('@0'), pad: 75 }, under: 'title', anim: { in: 'rise', out: 'fade' } }),
      shape('squiggle', 'scribble', box(82, 47, 22, 7, -8), { fill: solid('@2'), detail: 30, follow: 'badge', anim: { in: 'wipe', out: 'fade' } }),
      text('badge', box(80, 42, 26, 15, -8), { role: 'badge', font: 'caveat', cap: 44, rows: 2, align: 'center', valign: 'bottom', fill: solid('@0'), shadow: soft(55), anim: { in: 'pop', out: 'fade' } }),
      text('cta', box(47.5, 73.5, 82, 13), { role: 'cta', font: 'baloo', cap: 36, rows: 1, valign: 'middle', fill: solid('@1'), plate: { kind: 'pill', fill: solid('@2') }, anim: { in: 'pop', out: 'fade', loop: 'float', amp: 25, every: 2.4 } }),
      ...closing(solid('@0'), { font: 'baloo', fill: solid('@0'), plate: { kind: 'pill', fill: solid('@1') } }),
    ], { light: 4, color: 12, warm: 4 }),
  },
  {
    id: 'tech',
    kit: kit(['#0e0f12', '#e8ecf1', '#5ad1c3'], [
      shape('shade', 'rect', box(50, 78, 100, 80), { fill: fade('@0', '@0', 270, 92, 0) }),
      frame('frame', { frame: 'corners', color: '@2', thick: 70, anim: { in: 'zoom', inD: 0.7 } }),
      shape('mark', 'rect', box(8.5, 50.6, 5, 0.9), { fill: solid('@2'), follow: 'headline', anim: { in: 'wipe', out: 'fade' } }),
      text('title', box(47.5, 58.5, 83, 26), { role: 'headline', font: 'space', cap: 60, rows: 3, valign: 'top', spacing: -3, fill: solid('@1'), accent: { mode: 'last', c: '@2' }, anim: { in: 'type', out: 'fade' } }),
      text('sub', box(47.5, 69, 83, 9), { role: 'sub', font: 'mono', cap: 24, rows: 2, fill: solid('@1', 80), under: 'title', anim: { in: 'fade', inD: 0.5, out: 'fade' } }),
      text('badge', box(76, 14, 34, 10), { role: 'badge', font: 'mono', cap: 24, rows: 1, upper: true, align: 'right', valign: 'middle', fill: solid('@2'), plate: { kind: 'box', fill: solid('@0', 70), radius: 0, line: { w: 6, c: '@2' } }, anim: { in: 'wipe', out: 'wipe' } }),
      text('cta', box(47.5, 75.2, 83, 8), { role: 'cta', font: 'mono', cap: 28, rows: 1, valign: 'bottom', fill: solid('@2'), anim: { in: 'type', out: 'fade' } }),
      ...closing(solid('@0'), { font: 'mono', cap: 34, fill: solid('@0'), plate: { kind: 'box', fill: solid('@2'), radius: 0 } }),
    ], { contrast: 10, color: -14, warm: -10, vignette: 40 }),
  },
  {
    id: 'magazine',
    kit: kit(['#ffffff', '#d8402f', '#14110f'], [
      shape('veil', 'rect', box(50, 16, 100, 60), { fill: fade('@2', '@2', 90, 62, 0) }),
      frame('frame', { frame: 'line', color: '@0', thick: 60 }),
      text('title', box(50, 20.5, 86, 46), { role: 'headline', font: 'playfair', cap: 104, rows: 3, align: 'center', valign: 'middle', line: 86, spacing: -2, anim: { in: 'mask', inD: 0.7, out: 'mask' } }),
      shape('rule', 'rect', box(50, 10.5, 14, 0.6), { fill: solid('@1'), follow: 'headline', anim: { in: 'zoom', out: 'fade' } }),
      text('sub', box(50, 38.5, 72, 10), { role: 'sub', font: 'inter', cap: 25, rows: 2, align: 'center', upper: true, spacing: 16, under: 'title', anim: { in: 'fade', inD: 0.7, out: 'fade' } }),
      text('badge', box(88.5, 56, 40, 6, 90), { role: 'badge', font: 'inter', cap: 23, rows: 1, upper: true, spacing: 30, align: 'center', valign: 'middle', shadow: soft(50), anim: { in: 'fade', out: 'fade' } }),
      text('cta', box(50, 74, 78, 10), { role: 'cta', font: 'playfair', cap: 38, rows: 1, align: 'center', valign: 'middle', fill: solid('@0'), plate: { kind: 'box', fill: solid('@1'), radius: 0, pad: 130 }, anim: { in: 'mask', inD: 0.5, out: 'fade' } }),
      ...closing(solid('@2'), { font: 'playfair', plate: { kind: 'box', fill: solid('@1'), radius: 0, pad: 130 } }),
    ], { contrast: 12, color: -30, vignette: 30 }),
  },
  {
    id: 'roundel',
    kit: kit(['#fff7e8', '#e2502b', '#20314f'], [
      frame('frame', { frame: 'round', color: '@0', thick: 90 }),
      shape('disc', 'ellipse', box(74, 20, 40, 40), { fill: solid('@1'), follow: 'badge', shadow: { kind: 'soft', c: '#000000', size: 30 }, anim: { in: 'spin', out: 'pop' } }),
      text('badge', box(74, 20, 35, 35), { role: 'badge', cap: 34, rows: 1, upper: true, spacing: 14, align: 'center', valign: 'middle', fill: solid('@0'), curve: 78, anim: { in: 'spin', out: 'pop', loop: 'spin', every: 12 } }),
      shape('spark', 'sparkle', box(74, 20, 13, 13), { fill: solid('@0'), detail: 70, follow: 'badge', anim: { in: 'pop', out: 'pop', loop: 'pulse', amp: 80, every: 1.6 } }),
      text('title', box(47, 55, 82, 36), { role: 'headline', cap: 78, font: 'archivo', rows: 3, valign: 'bottom', line: 92, spacing: -3, fill: solid('@0'), shadow: { kind: 'hard', c: '@1', size: 26 }, anim: { in: 'left', out: 'fade' } }),
      text('sub', box(47, 69, 80, 9), { role: 'sub', font: 'archivo', cap: 28, rows: 2, fill: solid('@2'), plate: { kind: 'box', fill: solid('@0'), radius: 40, pad: 90 }, under: 'title', anim: { in: 'rise', out: 'fade' } }),
      text('cta', box(47, 75.2, 80, 10), { role: 'cta', cap: 32, rows: 1, valign: 'middle', fill: solid('@0'), plate: { kind: 'pill', fill: solid('@2') }, anim: { in: 'pop', out: 'fade' } }),
      ...closing(solid('@1'), { fill: solid('@2'), plate: { kind: 'pill', fill: solid('@0') } }, { cover: { in: 'zoom', inD: 0.4 } }),
    ], { warm: 8, contrast: 5 }),
  },
  {
    id: 'pop',
    kit: kit(['#17102e', '#ff4fa3', '#ffb03a', '#7a5cff'], [
      shape('blobA', 'blob', box(6, 8, 76, 66), { fill: fade('@1', '@2', 40), detail: 20, anim: { in: 'zoom', inD: 0.6, loop: 'spin', every: 20 } }),
      shape('blobB', 'blob', box(98, 80, 64, 58), { fill: fade('@3', '@1', 120), detail: 70, anim: { in: 'zoom', inD: 0.6, loop: 'spin', every: 16 } }),
      text('title', box(49, 23.5, 86, 46), { role: 'headline', font: 'unbounded', cap: 78, rows: 4, line: 92, valign: 'middle', shadow: { kind: 'hard', c: '@0', size: 30 }, anim: { in: 'words', out: 'zoom' } }),
      text('sub', box(49, 38.5, 82, 10), { role: 'sub', font: 'space', cap: 30, rows: 2, fill: solid('#ffffff'), plate: { kind: 'pill', fill: solid('@0'), pad: 75 }, under: 'title', anim: { in: 'pop', out: 'fade' } }),
      shape('sparkA', 'sparkle', box(88, 34, 12, 12), { fill: solid('@2'), detail: 80, anim: { in: 'pop', loop: 'pulse', amp: 100, every: 1.8 } }),
      text('badge', box(20, 55, 30, 13, -10), { role: 'badge', font: 'unbounded', cap: 28, rows: 2, fill: solid('@0'), align: 'center', valign: 'middle', plate: { kind: 'box', fill: solid('@2'), radius: 50 }, anim: { in: 'spin', out: 'pop', loop: 'sway', amp: 40, every: 2 } }),
      text('cta', box(48, 73.5, 84, 14), { role: 'cta', font: 'unbounded', cap: 32, rows: 1, valign: 'middle', plate: { kind: 'pill', fill: fade('@1', '@2', 0) }, anim: { in: 'pop', out: 'fade' } }),
      ...closing(fade('@3', '@1', 60), { font: 'unbounded', cap: 34, fill: solid('@0'), plate: { kind: 'pill', fill: solid('@2') } }, { cover: { in: 'flyB', inD: 0.4 } }),
    ], { color: 22, contrast: 6 }),
  },
  {
    id: 'scrapbook',
    kit: kit(['#f6efe0', '#2b2622', '#d9593d', '#f0c65a'], [
      frame('frame', { frame: 'polaroid', color: '@0' }),
      shape('tape', 'tape', box(26, 3.2, 30, 8, -7), { fill: solid('@3', 88), anim: { in: 'drop' } }),
      text('title', box(50, 58, 82, 30, -1.5), { role: 'headline', font: 'caveat', cap: 84, rows: 2, align: 'center', valign: 'middle', line: 78, fill: solid('@1'), plate: { kind: 'torn', fill: solid('@0') }, accent: { mode: 'longest', c: '@2' }, anim: { in: 'type', out: 'fade' } }),
      text('sub', box(50, 68, 80, 8, -1.5), { role: 'sub', font: 'caveat', cap: 42, rows: 1, align: 'center', valign: 'middle', fill: solid('@0'), shadow: soft(70), under: 'title', anim: { in: 'fade', out: 'fade' } }),
      text('badge', box(30, 24, 40, 14, -6), { role: 'badge', font: 'caveat', cap: 58, rows: 2, align: 'center', valign: 'middle', fill: solid('@0'), shadow: soft(60), anim: { in: 'pop', out: 'fade' } }),
      shape('arrow', 'curl', box(56, 32, 22, 20, 8), { fill: solid('@0'), detail: 12, follow: 'badge', shadow: { kind: 'soft', c: '#000000', size: 25 }, anim: { in: 'wipe', inD: 0.7, out: 'fade' } }),
      text('cta', box(50, 74.5, 74, 12, 2), { role: 'cta', font: 'caveat', cap: 50, rows: 1, align: 'center', valign: 'middle', fill: solid('@1'), plate: { kind: 'torn', fill: solid('@3') }, anim: { in: 'rise', out: 'fade' } }),
      ...closing(solid('@0'), { font: 'caveat', cap: 60, fill: solid('@0'), plate: { kind: 'brush', fill: solid('@2') } }),
    ], { warm: 18, contrast: -6, color: -10 }),
  },
  {
    id: 'lower',
    kit: kit(['#ffffff', '#1746d1', '#0b1533'], [
      shape('bar', 'rect', box(40, 66.5, 80, 25), { fill: solid('@0', 96), follow: 'headline', anim: { in: 'flyL', inD: 0.5, out: 'flyL', outD: 0.35 } }),
      shape('edge', 'rect', box(2.5, 66.5, 5, 25), { fill: solid('@1'), follow: 'headline', anim: { in: 'flyL', inD: 0.35, out: 'flyL', outD: 0.45 } }),
      text('title', box(42.5, 64.7, 66, 13), { role: 'headline', cap: 50, rows: 2, valign: 'middle', spacing: -2, fill: solid('@2'), anim: { in: 'mask', inD: 0.6, out: 'flyL', outD: 0.35 } }),
      text('sub', box(42.5, 71, 66, 6), { role: 'sub', font: 'inter', cap: 24, rows: 1, valign: 'middle', fill: solid('@1'), anim: { in: 'fade', inD: 0.7, out: 'flyL', outD: 0.35 } }),
      text('badge', box(24, 57.3, 34, 7), { role: 'badge', font: 'inter', cap: 24, rows: 1, upper: true, spacing: 8, valign: 'bottom', align: 'left', plate: { kind: 'box', fill: solid('@1'), radius: 0 }, anim: { in: 'wipe', out: 'wipe' } }),
      text('cta', box(47.5, 76.5, 83, 10), { role: 'cta', font: 'inter', cap: 32, rows: 1, valign: 'middle', plate: { kind: 'box', fill: solid('@2'), radius: 0 }, anim: { in: 'flyL', inD: 0.5, out: 'fade' } }),
      ...closing(solid('@1'), { font: 'inter', fill: solid('@1'), plate: { kind: 'box', fill: solid('@0'), radius: 0 } }, { cover: { in: 'flyR', inD: 0.4 } }),
    ]),
  },
  {
    id: 'neon',
    kit: kit(['#0b0714', '#ff4fd8', '#38e1ff'], [
      shape('dark', 'rect', FULL, { fill: solid('@0', 45) }),
      shape('ring', 'ring', box(50, 24, 84, 84), { fill: solid('@2'), detail: 0, shadow: { kind: 'glow', c: '@2', size: 55 }, anim: { in: 'zoom', inD: 0.8, loop: 'pulse', amp: 25, every: 3 } }),
      text('title', box(50, 24, 70, 40), { role: 'headline', font: 'oswald', cap: 84, rows: 3, upper: true, align: 'center', valign: 'middle', spacing: 3, fill: solid('#ffffff'), shadow: { kind: 'glow', c: '@1', size: 80 }, anim: { in: 'fade', inD: 0.6, out: 'fade' } }),
      text('sub', box(50, 51.5, 80, 9), { role: 'sub', font: 'oswald', cap: 34, rows: 2, align: 'center', upper: true, spacing: 12, fill: solid('#ffffff', 92), shadow: { kind: 'soft', c: '#000000', size: 60 }, anim: { in: 'fade', inD: 0.6, out: 'fade' } }),
      text('badge', box(50, 61.5, 60, 10), { role: 'badge', font: 'oswald', cap: 40, rows: 1, upper: true, spacing: 6, align: 'center', valign: 'middle', fill: solid('#ffffff'), shadow: { kind: 'glow', c: '@1', size: 70 }, anim: { in: 'fade', out: 'fade', loop: 'float', amp: 25, every: 3 } }),
      text('cta', box(50, 73, 80, 13), { role: 'cta', font: 'oswald', cap: 38, rows: 1, upper: true, spacing: 6, align: 'center', valign: 'middle', fill: solid('@2'), plate: { kind: 'pill', fill: solid('@0', 60), line: { w: 9, c: '@2' } }, anim: { in: 'zoom', out: 'fade' } }),
      ...closing(solid('@0'), { font: 'oswald', upper: true, spacing: 6, fill: solid('@1'), shadow: { kind: 'glow', c: '@1', size: 60 } }),
    ], { light: -8, contrast: 18, color: 24, vignette: 60 }),
  },
  {
    id: 'cinema',
    kit: kit(['#f3efe6', '#c9a35c', '#000000'], [
      shape('top', 'rect', box(50, 4, 100, 14.3), { fill: solid('@2'), anim: { in: 'flyT', inD: 0.9 } }),
      shape('bottom', 'rect', box(50, 96, 100, 14.3), { fill: solid('@2'), anim: { in: 'flyB', inD: 0.9 } }),
      shape('shade', 'rect', box(50, 74, 100, 64), { fill: fade('@2', '@2', 270, 72, 0) }),
      text('title', box(50, 60, 84, 26), { role: 'headline', font: 'dmserif', cap: 70, rows: 3, align: 'center', valign: 'middle', fill: fade('@0', '@1', 90), anim: { in: 'zoom', inD: 0.9, out: 'fade', outD: 0.5 } }),
      text('sub', box(50, 70, 76, 8), { role: 'sub', font: 'inter', cap: 22, rows: 2, align: 'center', upper: true, spacing: 34, fill: solid('@0', 85), under: 'title', anim: { in: 'fade', inD: 1, out: 'fade', outD: 0.5 } }),
      text('badge', box(50, 13.5, 70, 7), { role: 'badge', font: 'inter', cap: 22, rows: 1, align: 'center', valign: 'middle', upper: true, spacing: 40, fill: solid('@1'), shadow: soft(50), anim: { in: 'fade', inD: 1, out: 'fade' } }),
      text('cta', box(50, 76, 80, 8), { role: 'cta', font: 'dmserif', cap: 34, rows: 1, align: 'center', valign: 'middle', fill: solid('@1'), anim: { in: 'fade', inD: 0.8, out: 'fade' } }),
      ...closing(solid('@2'), { font: 'dmserif', cap: 44, fill: fade('@0', '@1', 90), anim: { in: 'fade', inD: 0.8 } }, { cover: { inD: 0.5 }, logo: { anim: { in: 'fade', inD: 0.8 } } }),
    ], { contrast: 14, color: -22, warm: 10, vignette: 55 }),
  },
]
export const templateKit = (id: string): DesignKit => (KIT_TEMPLATES.find((t) => t.id === id) ?? KIT_TEMPLATES[0]).kit
export const BLANK_KIT: DesignKit = kit(['#1d1b18', '#ff5e24', '#faf6ee'], [])

// ─── Parts to add ────────────────────────────────────────────────────────────────────────────────
/** Ready parts of the "Add" panel: one or more layers, in the design's own colours. */
export const PARTS: Record<string, () => Layer[]> = {
  title: () => [text('t', box(47.5, 24, 82, 34), { role: 'headline', cap: 72, rows: 3, shadow: soft(), anim: { in: 'rise', out: 'fade' } })],
  sub: () => [text('t', box(47.5, 40, 82, 12), { role: 'sub', font: 'inter', cap: 31, rows: 3, shadow: soft(), anim: { in: 'fade', out: 'fade' } })],
  badge: () => [text('t', box(80, 40, 25, 25, 8), { role: 'badge', cap: 34, rows: 2, align: 'center', valign: 'middle', plate: { kind: 'seal', fill: solid('@1') }, anim: { in: 'pop', out: 'pop' } })],
  cta: () => [text('t', box(50, 73, 84, 13), { role: 'cta', font: 'inter', cap: 34, rows: 1, align: 'center', valign: 'middle', plate: { kind: 'pill', fill: solid('@1') }, anim: { in: 'pop', out: 'fade' } })],
  own: () => [text('t', box(50, 50, 60, 12), { font: 'inter', cap: 40, rows: 2, align: 'center', valign: 'middle', shadow: soft() })],
  roundText: () => [text('t', box(74, 24, 36, 36), { cap: 34, rows: 1, upper: true, spacing: 14, align: 'center', valign: 'middle', curve: 78, shadow: soft(), anim: { loop: 'spin', every: 12 } })],
  lower: () => [
    shape('a', 'rect', box(40, 66, 80, 22), { fill: solid('@0', 94), follow: 'headline', anim: { in: 'flyL', inD: 0.5, out: 'flyL' } }),
    shape('b', 'rect', box(2, 66, 4, 22), { fill: solid('@1'), follow: 'headline', anim: { in: 'flyL', out: 'flyL' } }),
    text('c', box(42, 66, 68, 17), { role: 'headline', cap: 50, rows: 2, valign: 'middle', anim: { in: 'mask', inD: 0.6, out: 'flyL' } }),
  ],
  stamp: () => [
    shape('a', 'ellipse', box(74, 22, 38, 38), { fill: solid('@1'), follow: 'badge', shadow: { kind: 'soft', c: '#000000', size: 30 }, anim: { in: 'spin', out: 'pop' } }),
    text('b', box(74, 22, 33, 33), { role: 'badge', cap: 32, rows: 1, upper: true, spacing: 14, align: 'center', valign: 'middle', curve: 78, anim: { in: 'spin', out: 'pop', loop: 'spin', every: 12 } }),
    shape('c', 'sparkle', box(74, 22, 12, 12), { fill: solid('#ffffff'), detail: 70, follow: 'badge', anim: { in: 'pop', out: 'pop', loop: 'pulse', amp: 80, every: 1.6 } }),
  ],
  note: () => [
    text('a', box(32, 30, 44, 14, -6), { role: 'badge', font: 'caveat', cap: 58, rows: 2, align: 'center', valign: 'middle', shadow: soft(60), anim: { in: 'pop', out: 'fade' } }),
    shape('b', 'curl', box(58, 38, 22, 20, 8), { fill: solid('#ffffff'), detail: 12, follow: 'badge', shadow: { kind: 'soft', c: '#000000', size: 25 }, anim: { in: 'wipe', inD: 0.7, out: 'fade' } }),
  ],
  closing: () => closing(solid('@0'), { font: 'inter', plate: { kind: 'pill', fill: solid('@1') } }),
  shadeTop: () => [shape('a', 'rect', box(50, 14, 100, 52), { fill: fade('@0', '@0', 90, 80, 0) })],
  shadeBottom: () => [shape('a', 'rect', box(50, 84, 100, 60), { fill: fade('@0', '@0', 270, 85, 0) })],
}
export type PartId = keyof typeof PARTS
