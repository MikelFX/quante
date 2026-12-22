// Content Creator — what AI may do to a design, as a patch: layers to add, layers to change, layers to
// take away. A patch and not a whole design, because one goes on working while AI thinks. Pure.
import { LAYER_MAX, type DesignKit, type Layer } from './kit.ts'
import { addLayers, removeLayers } from './kit-edit.ts'

export interface Answer {
  /** One sentence to the person. */
  said: string
  add: Layer[]
  set: Layer[]
  drop: string[]
  colors: string[] | null
  look: DesignKit['look'] | null
}
/** null = there is no room for it. `ids` = what AI touched, so it can be picked on the canvas. */
export function withAnswer(k: DesignKit, a: Answer): { kit: DesignKit; ids: string[] } | null {
  const has = new Set(k.layers.map((l) => l.id))
  const left = a.drop.length ? removeLayers(k, a.drop) : k
  if (left.layers.length + a.add.length > LAYER_MAX) return null
  const set = new Map(a.set.filter((l) => has.has(l.id)).map((l) => [l.id, l]))
  const kit: DesignKit = { ...left, ...(a.colors ? { colors: a.colors } : {}), ...(a.look ? { look: a.look } : {}), layers: left.layers.map((l) => { const n = set.get(l.id); return n ? { ...n, group: l.group, lock: l.lock } : l }) }
  const more = a.add.length ? addLayers(kit, a.add) : { kit, ids: [] }
  return more && { kit: more.kit, ids: a.add.length ? more.ids : [...set.keys()] }
}
