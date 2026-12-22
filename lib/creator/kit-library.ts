// Content Creator — the library of ready things one clicks or drags into a design: styled words,
// stickers, shapes, drawings, photo frames, effects and whole modules. Each is a handful of ordinary
// layers, so everything in it stays editable. They are drawn in four working colours (a dark, an
// accent, a light, a second accent) that become the colours of the user's brand kit on the way in.
// Words are placeholders to write over: never a price, a number or a promise.
import { ART, FRAME, FULL, IMAGE, SHAPE, STILL, TEXT, box, fade, solid, type Anim, type ArtLayer, type ArtPath, type Box, type DesignKit, type FrameLayer, type ImageLayer, type Layer, type Paint, type ShapeLayer, type Span, type TextLayer } from './kit.ts'
import { SHAPES, type ShapeKind } from './kit-svg.ts'
import { STOCK, STOCK_LIST } from './stock.ts'
import { BLANK_KIT, PARTS, END } from './kit-templates.ts'
import { addLayers, brandOf, fitBox, inBrand, workColors } from './kit-edit.ts'
import type { KitAssets } from './kit.ts'

/** @0 dark, @1 accent, @2 light, @3 second accent. */
export const LIB_COLORS = ['#1d1b18', '#ff5e24', '#faf6ee', '#2f5bff']

export type Words = [cs: string, en: string]
type Say = (cs: string, en: string) => string
export interface LibItem { id: string; n: Words; make: (say: Say) => Layer[]; /** Fills the whole picture. */ full?: boolean }
export const SHELVES = ['text', 'stickers', 'shapes', 'lines', 'doodles', 'photos', 'frames', 'effects', 'modules', 'closings'] as const
export type ShelfId = (typeof SHELVES)[number]
/** Which tab of the editor shows a shelf. */
export const SHELF_TAB: Record<ShelfId, 'text' | 'elements' | 'photos' | 'modules'> = { text: 'text', stickers: 'elements', shapes: 'elements', lines: 'elements', doodles: 'elements', frames: 'elements', effects: 'elements', photos: 'photos', modules: 'modules', closings: 'modules' }

// ─── Making them ─────────────────────────────────────────────────────────────────────────────────
type P<T> = Partial<Omit<T, 'kind' | 'id' | 'tall' | 'plate' | 'anim'>> & { anim?: Partial<Anim> }
/** A place measured from the middle of the picture, everything in % of its width. */
const at = (x: number, y: number, w: number, h: number, r = 0): Box => box(50 + x, 50 + (y * 9) / 16, w, h, r)
const move = (a?: Partial<Anim>): Anim => ({ ...STILL, ...a })
let count = 0
const id = (p: string) => `${p}${(count = (count + 1) % 100000)}`
const text = (words: string, tall: Box, p: P<TextLayer> & { plate?: Partial<TextLayer['plate']> } = {}): TextLayer => ({ ...TEXT, align: 'center', valign: 'middle', fill: solid('@2'), font: '@0', ...p, text: words, id: id('t'), tall, plate: { ...TEXT.plate, ...p.plate }, anim: move(p.anim) })
const shape = (kind: ShapeKind, tall: Box, p: P<ShapeLayer> = {}): ShapeLayer => ({ ...SHAPE, ...p, id: id('s'), shape: kind, tall, anim: move(p.anim) })
const image = (tall: Box, p: P<ImageLayer> = {}): ImageLayer => ({ ...IMAGE, ...p, id: id('i'), tall, anim: move(p.anim) })
const sticker = (name: string, x: number, y: number, size: number, r = 0, p: P<ImageLayer> = {}): ImageLayer => image(at(x, y, size, size, r), { asset: `s-${name}`, ...p })
const frame = (p: P<FrameLayer>): FrameLayer => ({ ...FRAME, ...p, id: id('f'), tall: FULL, anim: move(p.anim) })
const soft = (size = 45): TextLayer['shadow'] => ({ kind: 'soft', c: '#000000', size })
const hard = (c: string, size = 30): TextLayer['shadow'] => ({ kind: 'hard', c, size })
const last = (s: number): Span => ({ a: 'end', s, b: 'end', e: 0 })

// ─── Words ───────────────────────────────────────────────────────────────────────────────────────
const TEXTS: LibItem[] = [
  { id: 'plain', n: ['Čistý nadpis', 'Clean title'], make: (s) => [text(s('Váš nadpis', 'Your title'), at(0, 0, 76, 14), { cap: 78, shadow: soft() })] },
  { id: 'neon', n: ['Neon', 'Neon'], make: (s) => [text(s('Dobrý večer', 'Good evening'), at(0, 0, 80, 16), { cap: 74, font: 'oswald', upper: true, spacing: 4, fill: solid('#ffffff'), shadow: { kind: 'glow', c: '@1', size: 85 } })] },
  { id: 'block', n: ['3D písmena', '3D letters'], make: (s) => [text(s('Léto!', 'Summer!'), at(0, 0, 80, 24, -5), { cap: 118, font: 'baloo', shadow: { kind: 'block', c: '@1', size: 58 }, anim: { in: 'pop' } })] },
  { id: 'sticker', n: ['Samolepka', 'Sticker'], make: (s) => [text(s('Ahoj!', 'Hello!'), at(0, 0, 70, 22, -6), { cap: 104, font: 'pacifico', fill: solid('@1'), outline: { w: 62, c: '#ffffff' }, shadow: soft(50), anim: { in: 'pop' } })] },
  { id: 'hollow', n: ['Jen obrys', 'Outline only'], make: (s) => [text(s('Novinky', 'New in'), at(0, 0, 84, 20), { cap: 104, font: 'archivo', upper: true, hollow: true, fill: solid('@2'), outline: { w: 11, c: '@2' } })] },
  { id: 'echo', n: ['Ozvěna', 'Echo'], make: (s) => { const w = s('Víkend', 'Weekend'); return [text(w, at(0, -13, 84, 16), { cap: 90, upper: true, hollow: true, fill: solid('@2'), outline: { w: 8, c: '@2' } }), text(w, at(0, 0, 84, 16), { cap: 90, upper: true, fill: solid('@1') }), text(w, at(0, 13, 84, 16), { cap: 90, upper: true, hollow: true, fill: solid('@2'), outline: { w: 8, c: '@2' } })] } },
  { id: 'retro', n: ['Retro stín', 'Retro shadow'], make: (s) => [text(s('Kavárna', 'Coffee shop'), at(0, 0, 80, 18), { cap: 88, font: 'dmserif', fill: solid('@1'), outline: { w: 26, c: '@2' }, shadow: hard('@0', 42) })] },
  { id: 'gradient', n: ['Přechod barev', 'Gradient'], make: (s) => [text(s('Večer ve městě', 'City at night'), at(0, 0, 78, 30), { cap: 94, rows: 2, font: 'unbounded', line: 92, fill: fade('@1', '@3', 20) })] },
  { id: 'metal', n: ['Kov', 'Metal'], make: (s) => [text(s('Výběr', 'Selected'), at(0, 0, 84, 20), { cap: 110, font: 'dmserif', fill: fade('#fff6dc', '#b98a35', 90), shadow: { kind: 'block', c: '#5e4415', size: 14 } })] },
  { id: 'arc', n: ['Oblouk nahoru', 'Arc'], make: (s) => [text(s('Vítejte u nás', 'Welcome in'), at(0, 0, 76, 30), { cap: 62, font: 'archivo', upper: true, spacing: 8, curve: 34, shadow: soft() })] },
  { id: 'smile', n: ['Oblouk dolů', 'Smile'], make: (s) => [text(s('Dobrou chuť', 'Enjoy it'), at(0, 0, 76, 30), { cap: 70, font: 'baloo', spacing: 5, curve: -30, fill: solid('@1'), outline: { w: 40, c: '@2' } })] },
  { id: 'round', n: ['Text v kruhu', 'Text in a circle'], make: (s) => [text(s('Vaše značka', 'Your brand'), at(0, 0, 44, 44), { cap: 38, upper: true, spacing: 14, curve: 80, shadow: soft(), anim: { loop: 'spin', every: 12 } })] },
  { id: 'marker', n: ['Zvýrazňovač', 'Marker'], make: (s) => [text(s('Tohle si přečtěte', 'Read this first'), at(0, 0, 74, 28), { cap: 62, rows: 2, fill: solid('@0'), plate: { kind: 'lines', fill: solid('@2'), radius: 6 }, anim: { in: 'words' } })] },
  { id: 'brush', n: ['Tah štětce', 'Brush stroke'], make: (s) => [text(s('Malováno', 'Hand painted'), at(0, 0, 80, 24, -4), { cap: 78, font: 'caveat', plate: { kind: 'brush', fill: solid('@1') }, anim: { in: 'wipe' } })] },
  { id: 'torn', n: ['Roztržený papír', 'Torn paper'], make: (s) => [text(s('Z deníku', 'From the diary'), at(0, 0, 76, 24, -2), { cap: 62, font: 'newsreader', fill: solid('@0'), plate: { kind: 'torn', fill: solid('@2') } })] },
  { id: 'tape', n: ['Lepicí páska', 'Tape'], make: (s) => [shape('tape', at(0, 0, 62, 15, -3), { fill: solid('@1', 92) }), text(s('Pozor, novinka', 'Something new'), at(0, 0, 54, 11, -3), { cap: 38, font: 'mono' })] },
  { id: 'ribbon', n: ['Stuha', 'Ribbon'], make: (s) => [text(s('Děkujeme', 'Thank you'), at(0, 0, 82, 20), { cap: 54, font: 'playfair', plate: { kind: 'ribbon', fill: solid('@1') } })] },
  { id: 'pill', n: ['Štítek', 'Label'], make: (s) => [text(s('Tip dne', 'Tip of the day'), at(0, 0, 60, 14), { cap: 36, font: '@1', fill: solid('@0'), plate: { kind: 'pill', fill: solid('@2') } })] },
  { id: 'key', n: ['Tlačítko', 'Button'], make: (s) => [text(s('Prohlédnout', 'Have a look'), at(0, 0, 70, 18), { cap: 42, font: '@1', plate: { kind: 'key', fill: solid('@1'), radius: 34, line: { w: 12, c: '@0' } }, anim: { loop: 'pulse', amp: 30, every: 1.4 } })] },
  { id: 'underline', n: ['Podtržení', 'Underline'], make: (s) => [text(s('Nejradši máme', 'Our favourite'), at(0, 0, 76, 18), { cap: 60, plate: { kind: 'underline', fill: solid('@1') } })] },
  { id: 'accent', n: ['Barevné slovo', 'Coloured word'], make: (s) => [text(s('Ráno začíná kávou', 'Mornings start with coffee'), at(0, 0, 76, 36), { cap: 78, rows: 3, line: 96, spacing: -2, align: 'left', accent: { mode: 'last', c: '@1' }, shadow: soft() })] },
  { id: 'hand', n: ['Rukou psané', 'Handwritten'], make: (s) => [text(s('s láskou, vaše dílna', 'with love, the workshop'), at(0, 0, 74, 18, -4), { cap: 62, font: 'caveat', shadow: soft(), anim: { in: 'type' } })] },
  { id: 'amatic', n: ['Tenké tahy', 'Thin strokes'], make: (s) => [text(s('Čerstvě z pece', 'Fresh from the oven'), at(0, 0, 80, 20), { cap: 88, font: 'amatic', upper: true, spacing: 4, shadow: soft() })] },
  { id: 'mono', n: ['Psací stroj', 'Typewriter'], make: (s) => [text(s('poznámka pro vás', 'a note for you'), at(0, 0, 74, 14), { cap: 36, font: 'mono', plate: { kind: 'box', fill: solid('@0', 88), radius: 0 }, anim: { in: 'type' } })] },
  { id: 'magazine', n: ['Časopis', 'Magazine'], make: (s) => [text(s('Podzim', 'Autumn'), at(0, -3, 88, 26), { cap: 142, font: 'playfair', spacing: -3 }), text(s('nová kolekce', 'the new collection'), at(0, 12, 70, 7), { cap: 24, font: 'inter', upper: true, spacing: 42 })] },
  { id: 'poster', n: ['Plakát', 'Poster'], make: (s) => [text(s('Dnes otevřeno', 'Open today'), at(0, 0, 80, 48), { cap: 176, rows: 2, font: 'bebas', upper: true, line: 84, fill: solid('@2'), shadow: soft(30) })] },
  { id: 'wide', n: ['Široké prostrkání', 'Wide spacing'], make: (s) => [text(s('Ticho', 'Silence'), at(0, 0, 84, 10), { cap: 44, font: 'inter', upper: true, spacing: 60, shadow: soft() })] },
  { id: 'comic', n: ['Komiks', 'Comic'], make: (s) => [shape('burst', at(0, 0, 62, 50, -8), { fill: solid('@1'), line: { w: 18, c: '@0' }, detail: 20 }), text(s('Prásk!', 'Boom!'), at(0, 0, 48, 22, -8), { cap: 82, font: 'baloo', fill: solid('@2'), outline: { w: 46, c: '@0' }, anim: { in: 'pop' } })] },
  { id: 'seal', n: ['Pečeť', 'Seal'], make: (s) => [text(s('Vybráno pro vás', 'Picked for you'), at(0, 0, 36, 36, 8), { cap: 38, rows: 3, plate: { kind: 'seal', fill: solid('@1') }, anim: { in: 'spin', loop: 'sway', amp: 25, every: 4 } })] },
  { id: 'side', n: ['Na boku', 'Sideways'], make: (s) => [text(s('nová kolekce', 'new collection'), at(38, 0, 80, 8, 90), { cap: 34, font: '@1', upper: true, spacing: 30, shadow: soft() })] },
  { id: 'glow', n: ['Záře zezadu', 'Light from behind'], make: (s) => [text(s('Hvězdná noc', 'Starry night'), at(0, 0, 80, 18), { cap: 72, font: '@0', fill: solid('@0'), shadow: { kind: 'glow', c: '#ffd54a', size: 90 } })] },
]

// ─── Shapes and lines ────────────────────────────────────────────────────────────────────────────
const SHAPE_NAMES: Record<ShapeKind, Words> = {
  rect: ['Obdélník', 'Rectangle'], ellipse: ['Kruh', 'Circle'], line: ['Čára', 'Line'], triangle: ['Trojúhelník', 'Triangle'], diamond: ['Kosočtverec', 'Diamond'], star: ['Hvězda', 'Star'], burst: ['Výbuch', 'Burst'], heart: ['Srdce', 'Heart'],
  sparkle: ['Jiskra', 'Sparkle'], bolt: ['Blesk', 'Bolt'], arrow: ['Šipka', 'Arrow'], curl: ['Zahnutá šipka', 'Curved arrow'], blob: ['Kapka barvy', 'Blob'], wave: ['Vlna', 'Wave'], bubble: ['Bublina', 'Speech bubble'], half: ['Půlkruh', 'Half circle'],
  ring: ['Prsten', 'Ring'], check: ['Fajfka', 'Tick'], cross: ['Křížek', 'Cross'], scribble: ['Klikyhák', 'Scribble'], torn: ['Trhaný papír', 'Torn paper'], brush: ['Štětec', 'Brush'], tape: ['Páska', 'Tape'], dots: ['Puntíky', 'Dots'],
  stripes: ['Pruhy', 'Stripes'], rays: ['Paprsky', 'Rays'], grid: ['Mřížka', 'Grid'],
}
const LINES: ShapeKind[] = ['line', 'arrow', 'curl', 'check', 'cross', 'scribble', 'wave']
const SIZE: Partial<Record<ShapeKind, [number, number]>> = { rect: [40, 28], line: [46, 1.4], arrow: [40, 16], curl: [30, 28], wave: [60, 14], bubble: [46, 34], half: [40, 20], check: [24, 18], cross: [20, 20], scribble: [44, 11], torn: [54, 26], brush: [54, 20], tape: [44, 12], stripes: [42, 30], dots: [40, 40], grid: [44, 44] }
const plainShape = (k: ShapeKind): LibItem => ({ id: k, n: SHAPE_NAMES[k], make: () => [shape(k, at(0, 0, ...(SIZE[k] ?? [34, 34])), { fill: solid('@1'), radius: k === 'bubble' ? 40 : 0, detail: k === 'curl' || k === 'scribble' ? 18 : k === 'bubble' ? 10 : 50 })] })
const SHAPES_SHELF: LibItem[] = [
  ...SHAPES.filter((k) => !LINES.includes(k)).map(plainShape),
  { id: 'card', n: ['Karta se stínem', 'Card with a shadow'], make: () => [shape('rect', at(0, 0, 62, 44), { fill: solid('@2'), radius: 18, shadow: { kind: 'soft', c: '#000000', size: 45 } })] },
  { id: 'brick', n: ['Karta s hloubkou', 'Card with depth'], make: () => [shape('rect', at(0, 0, 54, 34), { fill: solid('@1'), radius: 14, line: { w: 10, c: '@0' }, shadow: { kind: 'block', c: '@0', size: 38 } })] },
  { id: 'glass', n: ['Průhledná plocha', 'See-through panel'], make: () => [shape('rect', at(0, 0, 70, 40), { fill: fade('#ffffff', '#ffffff', 60, 42, 12), radius: 22, line: { w: 2, c: '#ffffff' } })] },
  { id: 'outline', n: ['Obrys', 'Outline'], make: () => [shape('rect', at(0, 0, 52, 34), { fill: solid('@2', 0), radius: 10, line: { w: 12, c: '@2' } })] },
  { id: 'glowring', n: ['Svítící prsten', 'Glowing ring'], make: () => [shape('ring', at(0, 0, 46, 46), { fill: solid('@1'), detail: 2, shadow: { kind: 'glow', c: '@1', size: 60 }, anim: { loop: 'pulse', amp: 25, every: 3 } })] },
  { id: 'sun', n: ['Přechodový kruh', 'Gradient circle'], make: () => [shape('ellipse', at(0, 0, 44, 44), { fill: fade('@1', '@3', 60) })] },
]
const LINES_SHELF: LibItem[] = [
  ...LINES.map(plainShape),
  { id: 'dashes', n: ['Tečkovaná čára', 'Dotted line'], make: () => Array.from({ length: 9 }, (_, i) => shape('ellipse', at(-24 + i * 6, 0, 1.6, 1.6), { fill: solid('@2') })) },
  { id: 'double', n: ['Dvojitá čára', 'Double line'], make: () => [shape('line', at(0, -1, 52, 0.5), { fill: solid('@2') }), shape('line', at(0, 1, 52, 1.2), { fill: solid('@2') })] },
  { id: 'divider', n: ['Dělicí čára s jiskrou', 'Divider with a sparkle'], make: () => [shape('line', at(-18, 0, 24, 0.5), { fill: solid('@2') }), shape('sparkle', at(0, 0, 6, 6), { fill: solid('@1'), detail: 80 }), shape('line', at(18, 0, 24, 0.5), { fill: solid('@2') })] },
  { id: 'bigarrow', n: ['Šipka s hloubkou', 'Arrow with depth'], make: () => [shape('arrow', at(0, 0, 44, 24, -8), { fill: solid('@1'), detail: 60, line: { w: 10, c: '@0' }, shadow: { kind: 'block', c: '@0', size: 34 } })] },
]

// ─── Drawings (own, by hand on a 100 × 100 sheet) ────────────────────────────────────────────────
const pen = (d: string, w = 4.5, c = '@2'): ArtPath => ({ d, fill: null, line: { w, c }, round: true })
const area = (d: string, c = '@1', w = 0, lc = '@0'): ArtPath => ({ d, fill: solid(c), line: { w, c: lc }, round: true })
const art = (paths: ArtPath[], w: number, h: number, vw = 100, vh = 100, p: P<ArtLayer> = {}): Layer[] => [{ ...ART, ...p, id: id('d'), tall: at(0, 0, w, h), paths, vw, vh, anim: move({ in: 'wipe', inD: 0.6, ...p.anim }) }]
const doodle = (did: string, n: Words, paths: () => ArtPath[], w = 26, h = 26, vw = 100, vh = 100): LibItem => ({ id: did, n, make: () => art(paths(), w, h, vw, vh) })
const petals = (n: number, r0: number, r1: number, wide: number) => Array.from({ length: n }, (_, i) => {
  const p = (r: number, a: number) => { const q = (i / n) * Math.PI * 2 - Math.PI / 2 + a; return `${(50 + Math.cos(q) * r).toFixed(1)} ${(50 + Math.sin(q) * r).toFixed(1)}` }
  return `M${p(r0, 0)}C${p(r1 * 0.8, -wide)} ${p(r1 * 1.12, -wide * 0.6)} ${p(r1, 0)}C${p(r1 * 1.12, wide * 0.6)} ${p(r1 * 0.8, wide)} ${p(r0, 0)}Z`
}).join('')
const dashes = (n: number, r0: number, r1: number, from = 0, to = Math.PI * 2, cx = 50, cy = 50) => Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / (to - from > 6.2 ? n : n - 1); return `M${(cx + Math.cos(a) * r0).toFixed(1)} ${(cy + Math.sin(a) * r0).toFixed(1)}L${(cx + Math.cos(a) * r1).toFixed(1)} ${(cy + Math.sin(a) * r1).toFixed(1)}` }).join('')
const DOODLES: LibItem[] = [
  doodle('circled', ['Zakroužkování', 'Circled'], () => [pen('M88 20C64 4 20 6 8 24C-4 44 30 60 62 56C92 52 104 34 86 18C74 8 50 4 30 8', 2.6, '@1')], 56, 34, 100, 62),
  doodle('swash', ['Podtržení tahem', 'Swash'], () => [pen('M3 14C30 4 66 2 97 8C70 9 44 13 24 21C46 18 64 18 80 20', 2.8, '@1')], 56, 14, 100, 25),
  doodle('loop', ['Šipka se smyčkou', 'Looped arrow'], () => [pen('M6 18C26 6 56 10 58 34C60 54 34 58 34 40C34 22 70 26 84 78'), pen('M66 68L85 80L94 58')], 30, 27, 100, 88),
  doodle('point', ['Ručně kreslená šipka', 'Hand-drawn arrow'], () => [pen('M6 40C30 30 60 30 90 36'), pen('M72 16C78 26 84 32 93 36C84 42 76 50 72 60')], 32, 22, 100, 68),
  doodle('stars', ['Hvězdičky', 'Little stars'], () => [area('M34 6L42 28L65 30L47 44L53 67L34 54L15 67L21 44L3 30L26 28Z'), area('M78 48L83 61L97 62L86 71L90 85L78 77L66 85L70 71L59 62L73 61Z', '@2')], 26, 24, 100, 92),
  doodle('hearts', ['Srdíčka', 'Hearts'], () => [pen('M36 70C10 48 4 34 10 20C16 8 32 10 36 26C42 10 58 8 63 22C68 36 58 52 36 70Z'), area('M80 92C66 80 62 72 66 64C70 57 78 59 80 67C83 59 92 58 95 66C98 74 92 82 80 92Z')], 26, 25, 100, 98),
  doodle('flower', ['Kytka', 'Flower'], () => [area(petals(6, 8, 44, 0.42), '@1', 3), area('M50 38C58 38 62 44 62 50C62 57 57 62 50 62C43 62 38 57 38 50C38 44 42 38 50 38Z', '@2', 3)]),
  doodle('daisy', ['Kopretina', 'Daisy'], () => [area(petals(11, 12, 46, 0.2), '#ffffff'), area('M50 36C58 36 64 42 64 50C64 58 58 64 50 64C42 64 36 58 36 50C36 42 42 36 50 36Z', '#ffc53d')]),
  doodle('leaf', ['Větvička', 'Twig'], () => [pen('M50 98C50 70 52 40 50 6', 3), area('M50 78C30 76 18 64 14 50C34 48 48 60 50 78Z', '@1'), area('M51 62C70 60 82 48 86 34C66 32 52 44 51 62Z', '@1'), area('M51 42C34 40 24 30 22 16C40 16 50 26 51 42Z', '@1'), area('M50 26C60 24 68 16 70 4C58 4 50 12 50 26Z', '@1')], 22, 24, 100, 102),
  doodle('sunny', ['Sluníčko', 'Sun'], () => [area('M50 28C62 28 72 38 72 50C72 62 62 72 50 72C38 72 28 62 28 50C28 38 38 28 50 28Z', '#ffc53d'), pen(dashes(10, 32, 46), 5, '#ffc53d')]),
  doodle('cloudy', ['Obláček', 'Cloud'], () => [pen('M24 58C8 58 4 40 18 34C16 16 42 8 50 24C62 12 82 20 78 36C96 36 96 58 80 58Z')], 30, 19, 100, 64),
  doodle('spiral', ['Spirála', 'Spiral'], () => [pen('M50 50C54 46 60 50 57 57C53 66 38 62 37 49C36 33 55 26 68 36C84 48 78 74 56 78C32 82 14 62 20 38C26 14 58 6 80 20', 4, '@1')]),
  doodle('zigzag', ['Cik cak', 'Zigzag'], () => [pen('M3 22L18 4L33 22L48 4L63 22L78 4L97 24', 4, '@1')], 46, 13, 100, 28),
  doodle('waves', ['Vlnky', 'Waves'], () => [pen('M3 10C12 0 20 0 28 10C36 20 44 20 52 10C60 0 68 0 76 10C84 20 90 18 97 10', 3.6, '@1'), pen('M3 28C12 18 20 18 28 28C36 38 44 38 52 28C60 18 68 18 76 28C84 38 90 36 97 28', 3.6)], 46, 18, 100, 39),
  doodle('shine', ['Zajiskření', 'Shine'], () => [pen(dashes(5, 30, 62, Math.PI * 1.12, Math.PI * 1.88, 50, 66), 5.5, '@1')], 28, 18, 100, 62),
  doodle('burstline', ['Paprsky kolem', 'Lines around'], () => [pen(dashes(16, 34, 48), 3.4)], 40, 40),
  doodle('spark3', ['Tři jiskry', 'Three sparkles'], () => ['M34 8C37 30 44 37 66 40C44 43 37 50 34 72C31 50 24 43 2 40C24 37 31 30 34 8Z', 'M78 4C80 14 83 17 93 19C83 21 80 24 78 34C76 24 73 21 63 19C73 17 76 14 78 4Z', 'M78 60C80 72 84 76 96 78C84 80 80 84 78 96C76 84 72 80 60 78C72 76 76 72 78 60Z'].map((d, i) => area(d, i === 1 ? '@1' : '@2'))),
  doodle('smiley', ['Smajlík', 'Smiley'], () => [area('M50 6C76 6 94 26 94 50C94 76 74 94 50 94C24 94 6 74 6 50C6 24 26 6 50 6Z', '#ffd23f', 4), pen('M28 58C34 78 66 78 72 58', 5, '@0'), pen('M36 34L36 43', 7, '@0'), pen('M64 34L64 43', 7, '@0')]),
  doodle('cup', ['Hrnek', 'Cup'], () => [area('M16 40L78 40C78 70 72 92 47 92C22 92 16 70 16 40Z', '@1', 3.5), pen('M78 48C98 44 98 74 74 74', 4, '@0'), pen('M34 28C28 20 40 16 34 6'), pen('M56 28C50 20 62 16 56 6')]),
  doodle('crown2', ['Korunka', 'Crown'], () => [area('M8 72L4 18L30 42L50 6L70 42L96 18L92 72Z', '#ffc53d', 4)], 28, 21, 100, 78),
  doodle('bubble2', ['Ručně kreslená bublina', 'Drawn speech bubble'], () => [area('M50 4C80 4 97 18 97 37C97 56 78 69 50 69C46 69 42 69 38 68C32 78 22 84 12 86C18 78 21 71 20 63C9 57 3 48 3 37C3 18 22 4 50 4Z', '@2', 3)], 46, 41, 100, 90),
  doodle('cat', ['Kočka', 'Cat'], () => [area('M20 44L16 10L38 26C46 23 56 23 64 26L86 10L82 44C88 72 72 92 51 92C30 92 14 72 20 44Z', '@0', 0), area('M36 50C40 50 42 54 42 58C42 62 40 64 36 64C32 64 30 62 30 58C30 54 32 50 36 50Z', '@1'), area('M66 50C70 50 72 54 72 58C72 62 70 64 66 64C62 64 60 62 60 58C60 54 62 50 66 50Z', '@1'), area('M47 68L55 68L51 74Z', '@2')], 24, 24),
  doodle('grain', ['Kávové zrno', 'Coffee bean'], () => [area('M74 12C94 30 92 66 68 84C46 98 18 88 10 64C4 38 26 12 50 6C60 4 68 6 74 12Z', '@0'), pen('M70 14C50 26 66 44 46 54C28 62 34 78 24 82', 4.5)], 20, 19, 100, 94),
  doodle('hanger', ['Ramínko', 'Hanger'], () => [pen('M50 34C50 24 60 24 60 15C60 5 44 3 41 14'), pen('M50 34L95 66C99 70 96 75 91 75L9 75C4 75 1 70 5 66Z')], 32, 26, 100, 80),
  doodle('bolt2', ['Blesk tahem', 'Drawn bolt'], () => [area('M58 4L18 56L46 56L36 96L82 40L52 40Z', '#ffc53d', 4)], 22, 24, 100, 100),
  doodle('box2', ['Krabice', 'Box'], () => [area('M50 6L94 26L94 74L50 96L6 74L6 26Z', '@1', 3.5), pen('M6 26L50 47L94 26', 3.5, '@0'), pen('M50 47L50 95', 3.5, '@0'), pen('M28 16L72 37L72 52', 3.5, '@0')]),
]

// ─── Photos ──────────────────────────────────────────────────────────────────────────────────────
/** A place for the user's own photo: empty until they put one there. */
const photo = (x: number, y: number, w: number, h: number, p: P<ImageLayer> = {}, r = 0) => image(at(x, y, w, h, r), { cover: true, ...p })
const PHOTOS: LibItem[] = [
  { id: 'round', n: ['Fotka v kruhu', 'Round photo'], make: () => [photo(0, 0, 50, 50, { mask: 'circle', outline: { w: 14, c: '@2' }, shadow: { kind: 'soft', c: '#000000', size: 40 } })] },
  { id: 'soft', n: ['Zaoblená fotka', 'Rounded photo'], make: () => [photo(0, 0, 60, 70, { mask: 'round', radius: 12, shadow: { kind: 'soft', c: '#000000', size: 40 } })] },
  { id: 'polaroid', n: ['Polaroid', 'Polaroid'], make: (s) => [shape('rect', at(0, 0, 54, 64, -4), { fill: solid('#fffdf8'), shadow: { kind: 'soft', c: '#000000', size: 45 } }), photo(-0.6, -5, 47, 47, {}, -4), text(s('napište sem', 'write here'), at(1.6, 25, 46, 9, -4), { cap: 38, font: 'caveat', fill: solid('@0') })] },
  { id: 'taped', n: ['Přilepená fotka', 'Taped photo'], make: () => [photo(0, 0, 58, 58, { shadow: { kind: 'soft', c: '#000000', size: 40 }, outline: { w: 24, c: '#fffdf8' } }, 3), shape('tape', at(-2, -31, 26, 8, -6), { fill: solid('@1', 85) })] },
  { id: 'phone', n: ['V telefonu', 'In a phone'], make: () => [shape('rect', at(0, 0, 46, 95), { fill: fade('#3a3a40', '#0c0c0e', 60), radius: 30, line: { w: 3, c: '#77777d' }, shadow: { kind: 'soft', c: '#000000', size: 55 } }), photo(0, 0, 42.4, 91.4, { mask: 'round', radius: 13 }), shape('rect', at(0, -41.6, 13, 3.8), { fill: solid('#0c0c0e'), radius: 100 })] },
  { id: 'window', n: ['V okně prohlížeče', 'In a browser window'], make: () => [shape('rect', at(0, 0, 78, 56), { fill: solid('@2'), radius: 9, shadow: { kind: 'soft', c: '#000000', size: 50 } }), ...['#ff5f57', '#febc2e', '#28c840'].map((c, i) => shape('ellipse', at(-35 + i * 3.4, -24.6, 2.1, 2.1), { fill: solid(c) })), shape('rect', at(6, -24.6, 46, 3.6), { fill: solid('@0', 10), radius: 100 }), photo(0, 3.1, 74.4, 46.4, { mask: 'round', radius: 4 })] },
  { id: 'arch', n: ['Vysoká fotka s rámečkem', 'Tall photo with a border'], make: () => [shape('rect', at(2.4, 2.4, 56, 78), { fill: solid('@1'), radius: 100 }), photo(0, 0, 56, 78, { mask: 'round', radius: 50 })] },
  { id: 'duo', n: ['Dvě fotky', 'Two photos'], make: () => [photo(-13, -10, 46, 54, { outline: { w: 14, c: '#fffdf8' }, shadow: soft(35) }, -5), photo(14, 14, 46, 54, { outline: { w: 14, c: '#fffdf8' }, shadow: soft(35) }, 4)] },
  { id: 'grid4', n: ['Čtyři fotky', 'Four photos'], make: () => ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([x, y]) => photo(x * 19.5, y * 19.5, 37.5, 37.5, { mask: 'round', radius: 8 })) },
  { id: 'halo', n: ['Produkt se září', 'Product with a glow'], make: () => [shape('ellipse', at(0, 2, 40, 40), { fill: solid('#ffe08a', 80), shadow: { kind: 'glow', c: '#ffd23f', size: 100 } }), image(at(0, 0, 56, 56), { shadow: { kind: 'soft', c: '#000000', size: 40 } })] },
  { id: 'podium', n: ['Produkt na podstavci', 'Product on a plinth'], make: () => [...art([area('M0 20L0 46C0 64 100 64 100 46L100 20Z'), { ...area('M0 20L0 46C0 64 100 64 100 46L100 20Z'), fill: fade('#000000', '#000000', 0, 6, 52) }, area('M50 6C77.6 6 100 12.5 100 20C100 27.5 77.6 34 50 34C22.4 34 0 27.5 0 20C0 12.5 22.4 6 50 6Z'), { ...area('M50 6C77.6 6 100 12.5 100 20C100 27.5 77.6 34 50 34C22.4 34 0 27.5 0 20C0 12.5 22.4 6 50 6Z'), fill: fade('#ffffff', '#ffffff', 0, 42, 10) }], 56, 34, 100, 60, { shadow: { kind: 'soft', c: '#000000', size: 45 }, anim: { in: 'rise' } }).map((l) => ({ ...l, tall: at(0, 26, 56, 34) })), image(at(0, -3, 46, 46), { shadow: { kind: 'soft', c: '#000000', size: 35 } })] },
  { id: 'logo', n: ['Vaše logo', 'Your logo'], make: () => [image(at(0, 0, 34, 20), { logo: true })] },
]

// ─── Frames and effects over the whole picture ───────────────────────────────────────────────────
const FRAME_NAMES = { line: ['Linka', 'Line'], double: ['Dvojitá linka', 'Double line'], dashed: ['Přerušovaný', 'Dashed'], corners: ['Rohy', 'Corners'], round: ['Zaoblený', 'Rounded'], arch: ['Oblouk', 'Arch'], polaroid: ['Polaroid', 'Polaroid'], film: ['Film', 'Film'], stamp: ['Známka', 'Stamp'] } as const
const FRAMES_SHELF: LibItem[] = (Object.keys(FRAME_NAMES) as (keyof typeof FRAME_NAMES)[]).map((k) => ({ id: k, n: [...FRAME_NAMES[k]] as Words, full: true, make: () => [frame({ frame: k, color: '@2' })] }))
const veil = (fill: Paint, b: Box = FULL) => shape('rect', b, { fill })
const EFFECTS: LibItem[] = [
  { id: 'top', n: ['Ztmavit nahoře', 'Darken the top'], full: true, make: () => [veil(fade('@0', '@0', 90, 82, 0), box(50, 14, 100, 52))] },
  { id: 'bottom', n: ['Ztmavit dole', 'Darken the bottom'], full: true, make: () => [veil(fade('@0', '@0', 270, 86, 0), box(50, 84, 100, 60))] },
  { id: 'dim', n: ['Ztlumit fotku', 'Dim the photo'], full: true, make: () => [veil(solid('@0', 45))] },
  { id: 'tone', n: ['Barevný závoj', 'Colour veil'], full: true, make: () => [veil(fade('@1', '@3', 60, 46, 40))] },
  { id: 'leak', n: ['Světlo ze strany', 'Light leak'], full: true, make: () => [veil(fade('#ffb347', '#ff5e24', 15, 52, 0)), veil(fade('#ffe9a8', '#ffe9a8', 70, 26, 0))] },
  { id: 'rays', n: ['Paprsky v pozadí', 'Rays behind'], full: true, make: () => [shape('rays', at(0, 0, 220, 220), { fill: solid('@2', 22), detail: 40, anim: { loop: 'spin', every: 20 } })] },
  { id: 'dots', n: ['Tisk z novin', 'Newsprint dots'], full: true, make: () => [shape('dots', at(0, 62, 100, 60), { fill: solid('@2', 55), detail: 100 })] },
  { id: 'cinema', n: ['Filmové pruhy', 'Cinema bars'], full: true, make: () => [shape('rect', box(50, 4, 100, 15), { fill: solid('#000000'), anim: { in: 'flyT', inD: 0.8 } }), shape('rect', box(50, 96, 100, 15), { fill: solid('#000000'), anim: { in: 'flyB', inD: 0.8 } })] },
  { id: 'corner', n: ['Barevný roh', 'Coloured corner'], full: true, make: () => [shape('ellipse', box(96, 4, 78, 78), { fill: solid('@1') }), shape('ellipse', box(96, 4, 58, 58), { fill: solid('@3') })] },
  { id: 'wavebar', n: ['Vlna dole', 'Wave at the bottom'], full: true, make: () => [shape('wave', box(50, 91, 104, 40), { fill: solid('@1'), detail: 18 })] },
  { id: 'paper', n: ['Trhaný okraj', 'Torn edge'], full: true, make: () => [shape('torn', box(50, 96, 110, 40), { fill: solid('@2'), detail: 70 })] },
  { id: 'confetti', n: ['Konfety', 'Confetti'], full: true, make: () => ([[-38, -70, 12, 0], [-14, -78, -30, 1], [12, -66, 40, 2], [36, -74, 70, 3], [-30, -52, 60, 3], [2, -48, 15, 1], [28, -50, -20, 0], [-42, -30, -45, 2], [42, -28, 30, 1]] as const).map(([x, y, r, c], i) => shape(i % 3 === 0 ? 'rect' : i % 3 === 1 ? 'ellipse' : 'triangle', at(x, y, 4.4, i % 3 === 0 ? 2.2 : 4, r), { fill: solid(`@${c === 0 ? 1 : c}`), anim: { in: 'flyT', inD: 0.5 + (i % 4) * 0.12, loop: 'sway', amp: 70, every: 2.4 + (i % 3) * 0.5 } })) },
]

// ─── Modules: whole parts of a design ────────────────────────────────────────────────────────────
const card = (w: number, h: number, p: P<ShapeLayer> = {}) => shape('rect', at(0, 0, w, h), { fill: solid('@2'), radius: 14, shadow: { kind: 'soft', c: '#000000', size: 45 }, anim: { in: 'rise', out: 'fade' }, ...p })
const ink = (p: P<TextLayer> & { plate?: Partial<TextLayer['plate']> } = {}): P<TextLayer> & { plate?: Partial<TextLayer['plate']> } => ({ fill: solid('@0'), align: 'left', anim: { in: 'fade', out: 'fade' }, ...p })
const MODULES: LibItem[] = [
  { id: 'title', n: ['Nadpis s podtitulkem', 'Title with a subtitle'], make: (s) => [shape('rect', at(-37, 0, 1.6, 26), { fill: solid('@1'), anim: { in: 'wipe' } }), text(s('Váš nadpis na dva řádky', 'Your title on two lines'), at(4, -5, 72, 20), { cap: 58, rows: 2, align: 'left', shadow: soft(), anim: { in: 'mask', inD: 0.6 } }), text(s('a krátká věta pod ním', 'and a short line under it'), at(4, 10, 72, 7), { cap: 27, font: '@1', align: 'left', shadow: soft(), anim: { in: 'fade', inD: 0.7 } })] },
  { id: 'lower', n: ['Spodní lišta', 'Lower third'], make: (s) => [shape('rect', at(0, 0, 80, 20), { fill: solid('@0', 94), radius: 0, anim: { in: 'flyL', inD: 0.5, out: 'flyL' } }), shape('rect', at(-39, 0, 2.4, 20), { fill: solid('@1'), anim: { in: 'flyL', out: 'flyL' } }), text(s('Jméno nebo název', 'A name or a title'), at(2, -3, 70, 8), { cap: 38, align: 'left', anim: { in: 'mask', inD: 0.6 } }), text(s('krátký popisek', 'a short caption'), at(2, 5, 70, 6), { cap: 24, font: '@1', align: 'left', fill: solid('@2', 78), anim: { in: 'fade', inD: 0.7 } })] },
  { id: 'product', n: ['Karta produktu', 'Product card'], make: (s) => [card(66, 94), photo(0, -16, 58, 54, { mask: 'round', radius: 8, anim: { in: 'fade' } }), text(s('Název produktu', 'Product name'), at(0, 18, 56, 8), ink({ cap: 36 })), text(s('jednou větou, proč ho chtít', 'one line on why to want it'), at(0, 26, 56, 6), ink({ cap: 22, font: '@1', fill: solid('@0', 65) })), text(s('Vaše cena', 'Your price'), at(-13, 37, 30, 9), ink({ cap: 32 })), text(s('Koupit', 'Buy'), at(15, 37, 28, 10), { cap: 26, font: '@1', align: 'right', plate: { kind: 'pill', fill: solid('@1') }, anim: { in: 'pop' } })] },
  { id: 'price', n: ['Cenovka', 'Price tag'], make: (s) => [text(s('Vaše cena', 'Your price'), at(0, 0, 58, 24, -6), { cap: 46, rows: 2, plate: { kind: 'tag', fill: solid('@1') }, shadow: soft(20), anim: { in: 'drop', loop: 'sway', amp: 30, every: 3 } })] },
  { id: 'sale', n: ['Výbuch s nápisem', 'Burst with words'], make: (s) => [shape('burst', at(0, 0, 50, 50, 6), { fill: solid('@1'), detail: 34, shadow: soft(35), anim: { in: 'spin', loop: 'spin', every: 18 } }), text(s('Akce', 'Sale'), at(0, 0, 38, 20, -8), { cap: 82, font: 'bebas', upper: true, anim: { in: 'pop', loop: 'pulse', amp: 40, every: 1.2 } })] },
  { id: 'stamp', n: ['Otočné razítko', 'Turning stamp'], make: (s) => [shape('ellipse', at(0, 0, 42, 42), { fill: solid('@1'), shadow: soft(30), anim: { in: 'spin' } }), text(s('Novinka', 'New in'), at(0, 0, 37, 37), { cap: 33, upper: true, spacing: 14, curve: 78, anim: { loop: 'spin', every: 12 } }), shape('sparkle', at(0, 0, 13, 13), { fill: solid('@2'), detail: 70, anim: { loop: 'pulse', amp: 80, every: 1.6 } })] },
  { id: 'note', n: ['Poznámka se šipkou', 'Note with an arrow'], make: (s) => [text(s('tohle je ono!', 'this is the one!'), at(-6, -9, 50, 14, -6), { cap: 58, font: 'caveat', shadow: soft(60), anim: { in: 'pop' } }), ...art([pen('M6 18C26 6 56 10 58 34C60 54 34 58 34 40C34 22 70 26 84 78'), pen('M66 68L85 80L94 58')], 24, 21, 100, 88, { shadow: { kind: 'soft', c: '#000000', size: 25 } }).map((l) => ({ ...l, tall: at(16, 9, 24, 21) }))] },
  { id: 'quote', n: ['Citát', 'Quote'], make: (s) => [card(78, 50), text('“', at(-28, -15, 18, 18), ink({ cap: 150, font: 'dmserif', fill: solid('@1'), align: 'center' })), text(s('Sem napište větu, kterou vám řekl zákazník.', 'Write here what a customer told you.'), at(2, -1, 62, 24), ink({ cap: 34, rows: 4, font: 'newsreader', line: 105 })), text(s('jméno', 'name'), at(2, 17, 62, 6), ink({ cap: 22, font: '@1', fill: solid('@0', 60) }))] },
  { id: 'list', n: ['Seznam s fajfkami', 'List with ticks'], make: (s) => [card(76, 54), ...[s('První výhoda', 'The first reason'), s('Druhá výhoda', 'The second reason'), s('Třetí výhoda', 'The third reason')].flatMap((w, i): Layer[] => [shape('ellipse', at(-28, -15 + i * 15, 8.4, 8.4), { fill: solid('@1'), anim: { in: 'pop', inD: 0.3 + i * 0.25 } }), shape('check', at(-28, -15 + i * 15, 4, 3), { fill: solid('#ffffff'), detail: 55, anim: { in: 'pop', inD: 0.4 + i * 0.25 } }), text(w, at(6, -15 + i * 15, 54, 9), ink({ cap: 32, font: '@1', anim: { in: 'left', inD: 0.4 + i * 0.25 } }))])] },
  { id: 'steps', n: ['Tři kroky', 'Three steps'], make: (s) => [s('Vyberte si', 'Choose'), s('Objednejte', 'Order'), s('Užijte si to', 'Enjoy')].flatMap((w, i): Layer[] => [shape('rect', at(0, -18 + i * 18, 72, 15), { fill: solid('@2'), radius: 100, anim: { in: 'left', inD: 0.4 + i * 0.25 } }), text(String(i + 1), at(-28.5, -18 + i * 18, 12, 12), { cap: 34, plate: { kind: 'circle', fill: solid('@1') }, anim: { in: 'pop', inD: 0.5 + i * 0.25 } }), text(w, at(6, -18 + i * 18, 50, 9), ink({ cap: 34, font: '@1' }))]) },
  { id: 'compare', n: ['Předtím a potom', 'Before and after'], full: true, make: (s) => [shape('rect', at(0, 0, 1, 178), { fill: solid('@2') }), shape('ellipse', at(0, 0, 13, 13), { fill: solid('@2'), shadow: soft(35) }), shape('arrow', at(0, 0, 7, 5), { fill: solid('@0'), detail: 30 }), text(s('Předtím', 'Before'), at(-25, -58, 40, 11), { cap: 30, font: '@1', plate: { kind: 'pill', fill: solid('@0') } }), text(s('Potom', 'After'), at(25, -58, 40, 11), { cap: 30, font: '@1', plate: { kind: 'pill', fill: solid('@1') } })] },
  { id: 'chat', n: ['Otázka a odpověď', 'Question and answer'], make: (s) => [shape('bubble', at(-9, -13, 62, 22), { fill: solid('@2'), radius: 40, detail: 6, shadow: soft(30), anim: { in: 'pop' } }), text(s('Na co se vás ptají?', 'What do people ask?'), at(-9, -15.2, 52, 12), ink({ cap: 28, font: '@1', rows: 2 })), shape('bubble', at(9, 13, 62, 22), { fill: solid('@1'), radius: 40, detail: 100, shadow: soft(30), anim: { in: 'pop', inD: 0.8 } }), text(s('Sem napište odpověď', 'Write the answer here'), at(9, 10.8, 52, 12), { cap: 28, font: '@1', rows: 2, align: 'left', anim: { in: 'fade', inD: 1 } })] },
  { id: 'web', n: ['Adresa webu', 'Web address'], make: (s) => [shape('rect', at(0, 0, 76, 13), { fill: solid('@2'), radius: 100, shadow: soft(35), anim: { in: 'rise' } }), shape('ring', at(-31, -0.5, 4.6, 4.6), { fill: solid('@0'), detail: 60 }), shape('line', at(-28.6, 2, 2.8, 0.9, 45), { fill: solid('@0') }), text(s('vasobchod.cz', 'yourshop.com'), at(4, 0, 62, 8), ink({ cap: 30, font: '@1', anim: { in: 'type' } }))] },
  { id: 'strip', n: ['Páska přes obrázek', 'Strip across'], full: true, make: (s) => [shape('rect', at(0, 0, 130, 11, -8), { fill: solid('@1'), anim: { in: 'flyL', inD: 0.6 } }), text(Array(4).fill(s('novinka', 'new in')).join('  •  '), at(0, 0, 112, 7, -8), { cap: 32, upper: true, spacing: 6, anim: { in: 'flyR', inD: 0.6 } })] },
  { id: 'delivery', n: ['Doprava', 'Delivery'], make: (s) => [card(78, 24, { radius: 100 }), sticker('truck', -25, -1, 26, 0, { anim: { in: 'flyL', inD: 0.7 } }), text(s('Jak k vám dorazí', 'How it gets to you'), at(12, -4, 46, 8), ink({ cap: 28 })), text(s('napište způsob dopravy', 'write how you deliver'), at(12, 4, 46, 6), ink({ cap: 20, font: '@1', fill: solid('@0', 65) }))] },
  { id: 'gift', n: ['Tip na dárek', 'Gift idea'], make: (s) => [shape('rect', at(0, 6, 60, 40), { fill: solid('@1'), radius: 16, shadow: soft(40), anim: { in: 'rise' } }), sticker('gift', 0, -16, 34, -6, { anim: { in: 'drop', loop: 'float', amp: 30, every: 2.6 } }), text(s('Tip na dárek', 'A gift idea'), at(0, 13, 50, 14), { cap: 42, rows: 2 })] },
  { id: 'place', n: ['Kde nás najdete', 'Where to find us'], make: (s) => [card(76, 30), sticker('pin', -25, -3, 24, 0, { anim: { in: 'drop' } }), text(s('Kde nás najdete', 'Where to find us'), at(12, -5, 44, 8), ink({ cap: 28 })), text(s('ulice a město', 'street and town'), at(12, 4, 44, 6), ink({ cap: 22, font: '@1', fill: solid('@0', 65) }))] },
  { id: 'follow', n: ['Sledujte nás', 'Follow us'], make: (s) => [card(72, 22, { radius: 100 }), sticker('camera', -24, 0, 18, -8), text(s('@vasobchod', '@yourshop'), at(10, 0, 44, 8), ink({ cap: 32 }))] },
  { id: 'menu', n: ['Nabídka', 'Menu'], make: (s) => [card(78, 74, { radius: 6 }), text(s('Dnes vaříme', 'On today'), at(0, -26, 66, 12), ink({ cap: 50, font: 'dmserif', align: 'center' })), shape('line', at(0, -17, 30, 0.5), { fill: solid('@1') }), ...[s('První jídlo', 'First dish'), s('Druhé jídlo', 'Second dish'), s('Něco sladkého', 'Something sweet')].flatMap((w, i): Layer[] => [text(w, at(-9, -6 + i * 13, 46, 7), ink({ cap: 28, font: '@1' })), text(s('cena', 'price'), at(24, -6 + i * 13, 18, 7), ink({ cap: 24, font: '@1', align: 'right', fill: solid('@1') }))])] },
  { id: 'answer', n: ['Hodnota s popiskem', 'Figure with a caption'], make: (s) => [text(s('A', 'A'), at(0, -6, 60, 30), { cap: 190, fill: fade('@1', '@3', 40), shadow: soft(30), anim: { in: 'pop' } }), text(s('co to znamená', 'what it stands for'), at(0, 14, 60, 8), { cap: 28, font: '@1', upper: true, spacing: 12, shadow: soft() })] },
]
const CLOSINGS: LibItem[] = [
  { id: 'plain', n: ['Závěr: čistá karta', 'Closing: plain card'], full: true, make: () => PARTS.closing() },
  { id: 'photo', n: ['Závěr: barva a kruh', 'Closing: colour and circle'], full: true, make: () => [shape('rect', FULL, { fill: solid('@1'), on: 'video', time: last(END), anim: { in: 'flyB', inD: 0.4 } }), shape('ellipse', at(0, -14, 62, 62), { fill: solid('@2'), on: 'video', time: last(END - 0.15), anim: { in: 'pop' } }), image(at(0, -14, 42, 30), { logo: true, on: 'video', time: last(END - 0.25), anim: { in: 'pop' } }), { ...text('', at(0, 34, 80, 14), { role: 'cta', cap: 42, rows: 1, on: 'video', time: last(END - 0.4), anim: { in: 'rise' } }) }] },
  { id: 'gradient', n: ['Závěr: přechod', 'Closing: gradient'], full: true, make: () => [shape('rect', FULL, { fill: fade('@1', '@3', 60), on: 'video', time: last(END), anim: { in: 'fade', inD: 0.35 } }), image(at(0, -12, 46, 28), { logo: true, on: 'video', time: last(END - 0.2), anim: { in: 'zoom' } }), { ...text('', at(0, 18, 80, 15), { role: 'cta', cap: 42, rows: 1, fill: solid('@0'), plate: { kind: 'pill', fill: solid('@2') }, on: 'video', time: last(END - 0.35), anim: { in: 'pop', loop: 'pulse', amp: 25, every: 1.3 } }) }] },
]

const STICKERS: LibItem[] = STOCK_LIST.map((a) => ({ id: a.id, n: a.n, make: () => [image(at(0, 0, 30, (30 * STOCK[a.id].h) / STOCK[a.id].w), { asset: a.id, anim: { in: 'pop' } })] }))

export const LIBRARY: Record<ShelfId, LibItem[]> = { text: TEXTS, stickers: STICKERS, shapes: SHAPES_SHELF, lines: LINES_SHELF, doodles: DOODLES, photos: PHOTOS, frames: FRAMES_SHELF, effects: EFFECTS, modules: MODULES, closings: CLOSINGS }

// ─── Into a design ───────────────────────────────────────────────────────────────────────────────
/** The item's layers in the colours (and, if wished, the fonts) of a design. */
export function itemLayers(it: LibItem, lang: string, k: DesignKit, o: { fonts?: boolean } = {}): { colors: string[]; layers: Layer[] } {
  const made = it.make((cs, en) => (lang === 'cs' ? cs : en)).map((l) => (o.fonts && l.kind === 'text' && l.font !== '@1' ? { ...l, font: '@0' } : l))
  const t = inBrand({ ...BLANK_KIT, colors: LIB_COLORS, layers: made }, { ...brandOf(k), colors: workColors(k.colors) })
  return { colors: t.colors, layers: t.layers }
}
/** Adds an item, its middle at `at` (% of the picture); null when the design is full. */
export function addItem(k: DesignKit, it: LibItem, lang: string, assets: KitAssets, o: { fonts?: boolean; at?: { x: number; y: number } | null } = {}): { kit: DesignKit; ids: string[] } | null {
  const { colors, layers } = itemLayers(it, lang, k, o)
  const base = { ...k, colors }
  const sized = layers.map((l) => (l.kind === 'text' && l.role === 'own' && l.plate.kind === 'none' && !l.curve ? fitBox(base, l, assets) : l))
  return addLayers(base, sized, it.full ? null : o.at ?? null)
}
/** Items whose name has the words, across all shelves. */
export function findItems(q: string): { shelf: ShelfId; item: LibItem }[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const words = fold(q).split(/\s+/).filter(Boolean)
  return words.length ? SHELVES.flatMap((shelf) => LIBRARY[shelf].filter((i) => { const n = fold(`${i.n[0]} ${i.n[1]} ${i.id}`); return words.every((w) => n.includes(w)) }).map((item) => ({ shelf, item }))) : []
}
