// Content Creator — the built-in 3D stickers: our own Blender models (project folder
// content-creator/zdroje/nalepky-3d.py), files in public/creator/stock/<id>.webp, transparent.
// They stand in a kit like a picture of the owner's, but belong to everybody.
import type { KitAssets } from './kit.ts'

export interface StockSticker { id: string; n: [cs: string, en: string]; w: number; h: number }
export const STOCK_LIST: StockSticker[] = [
  { id: 's-heart', n: ['Srdce', 'Heart'], w: 580, h: 465 },
  { id: 's-star', n: ['Hvězda', 'Star'], w: 580, h: 572 },
  { id: 's-sparkles', n: ['Jiskry', 'Sparkles'], w: 580, h: 566 },
  { id: 's-fire', n: ['Oheň', 'Fire'], w: 470, h: 580 },
  { id: 's-bolt', n: ['Blesk', 'Bolt'], w: 450, h: 580 },
  { id: 's-smile', n: ['Smajlík', 'Smiley'], w: 576, h: 580 },
  { id: 's-check', n: ['Fajfka', 'Tick'], w: 552, h: 580 },
  { id: 's-bubble', n: ['Zpráva', 'Message'], w: 580, h: 518 },
  { id: 's-percent', n: ['Procento', 'Percent'], w: 579, h: 488 },
  { id: 's-exclaim', n: ['Vykřičník', 'Exclamation mark'], w: 246, h: 579 },
  { id: 's-question', n: ['Otazník', 'Question mark'], w: 446, h: 580 },
  { id: 's-arrow', n: ['Šipka', 'Arrow'], w: 568, h: 579 },
  { id: 's-bag', n: ['Nákupní taška', 'Shopping bag'], w: 402, h: 579 },
  { id: 's-gift', n: ['Dárek', 'Gift'], w: 531, h: 579 },
  { id: 's-parcel', n: ['Balík', 'Parcel'], w: 579, h: 508 },
  { id: 's-truck', n: ['Dodávka', 'Van'], w: 580, h: 424 },
  { id: 's-tag', n: ['Cenovka', 'Tag'], w: 580, h: 492 },
  { id: 's-ribbon', n: ['Mašle', 'Bow'], w: 580, h: 417 },
  { id: 's-balloon', n: ['Balónek', 'Balloon'], w: 358, h: 579 },
  { id: 's-crown', n: ['Koruna', 'Crown'], w: 579, h: 396 },
  { id: 's-trophy', n: ['Pohár', 'Trophy'], w: 579, h: 540 },
  { id: 's-shield', n: ['Štít', 'Shield'], w: 490, h: 580 },
  { id: 's-bell', n: ['Zvonek', 'Bell'], w: 492, h: 580 },
  { id: 's-megaphone', n: ['Megafon', 'Megaphone'], w: 515, h: 578 },
  { id: 's-play', n: ['Přehrát', 'Play'], w: 552, h: 580 },
  { id: 's-camera', n: ['Fotoaparát', 'Camera'], w: 580, h: 472 },
  { id: 's-phone', n: ['Telefon', 'Phone'], w: 286, h: 579 },
  { id: 's-pin', n: ['Špendlík na mapě', 'Map pin'], w: 430, h: 580 },
  { id: 's-clock', n: ['Hodiny', 'Clock'], w: 552, h: 580 },
  { id: 's-magnifier', n: ['Lupa', 'Magnifier'], w: 564, h: 580 },
  { id: 's-mug', n: ['Hrnek', 'Mug'], w: 580, h: 490 },
  { id: 's-flower', n: ['Kytka', 'Flower'], w: 574, h: 579 },
  { id: 's-daisy', n: ['Kopretina', 'Daisy'], w: 569, h: 579 },
  { id: 's-leaf', n: ['Větvička', 'Twig'], w: 346, h: 580 },
  { id: 's-sun', n: ['Sluníčko', 'Sun'], w: 580, h: 562 },
  { id: 's-cloud', n: ['Mrak', 'Cloud'], w: 580, h: 382 },
  { id: 's-eye', n: ['Oko', 'Eye'], w: 580, h: 390 },
  { id: 's-lips', n: ['Rty', 'Lips'], w: 580, h: 406 },
  { id: 's-plus', n: ['Plus', 'Plus'], w: 567, h: 580 },
]
export const STOCK: KitAssets = Object.fromEntries(STOCK_LIST.map((s) => [s.id, { id: s.id, slot: 'photo', name: s.n[0], w: s.w, h: s.h }]))
export const stockUrl = (id: string) => `/creator/stock/${id}.webp`
