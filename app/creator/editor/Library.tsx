'use client'

// Content Creator editor — the shelves on the left: ready designs, elements, texts, modules and
// photos. A click puts a thing into the picture; with a mouse it can also be dragged where it belongs.
import { useDeferredValue, useMemo, useState, type PointerEvent } from 'react'
import { LIBRARY, SHELF_TAB, SHELVES, findItems, itemLayers, type LibItem, type ShelfId } from '@/lib/creator/kit-library'
import { brandOf, inBrand, type Look } from '@/lib/creator/kit-edit'
import { KIT_TEMPLATES } from '@/lib/creator/kit-templates'
import type { DesignKit, KitAsset } from '@/lib/creator/kit'
import { KitPreview, type PreviewAssets } from '../KitPreview'
import type { Item } from '../designs/useAssets'
import { editorTexts } from '../sample-words'
import { backdropFor, canvasOf } from '../samples'
import { designCopy } from '../copy-design'
import { Check, FilePick, Icon } from './controls'
import type { EditorCopy } from './copy-editor'
import { Thumb } from './Thumb'

/** Something that can be put into the picture: from our shelves, one's own module, or a photo. */
export type Take = { lib: LibItem } | { look: Look } | { photo: KitAsset }
export interface Shelf { e: EditorCopy; lang: 'cs' | 'en'; kit: DesignKit; assets: PreviewAssets; onTake: (t: Take) => void; onDrag: (t: Take, ev: PointerEvent<HTMLElement>) => void }
export const PHOTO_TYPES = 'image/png,image/jpeg,image/webp'

/** One tile: press = put it in, pull = carry it there. */
export function Tile({ take, name, shown = false, full, look, assets, onTake, onDrag, children }: { take: Take; name: string; shown?: boolean; full?: boolean; look?: Look; assets: PreviewAssets; children?: React.ReactNode } & Pick<Shelf, 'onTake' | 'onDrag'>) {
  return (
    <button type="button" className="ce-tile" title={name} aria-label={name} onClick={() => onTake(take)} onPointerDown={(ev) => onDrag(take, ev)} onDragStart={(ev) => ev.preventDefault()}>
      {look ? <Thumb look={look} assets={assets} full={full} /> : children}
      {shown && <small>{name}</small>}
    </button>
  )
}

function LibTile({ item, own, ...s }: Shelf & { item: LibItem; own: boolean }) {
  const { lang, kit } = s
  // Only the brand decides how a tile looks, not the whole design: it stays the same while one works.
  const brand = kit.colors.join() + kit.fonts.join()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `brand` stands for the kit
  const look = useMemo<Look>(() => ({ ...itemLayers(item, lang, kit, { fonts: own }), fonts: kit.fonts }), [item, lang, brand, own])
  return <Tile take={{ lib: item }} name={item.n[lang === 'cs' ? 0 : 1]} full={item.full} look={look} assets={s.assets} onTake={s.onTake} onDrag={s.onDrag} />
}

function Grid({ items, wide = false, ...s }: Shelf & { items: LibItem[]; own: boolean; /** Words need room to be read. */ wide?: boolean }) {
  return <div className="ce-grid" data-full={items.every((i) => i.full) || undefined} data-wide={wide || undefined}>{items.map((i) => <LibTile key={i.id} item={i} {...s} />)}</div>
}

export function LibraryTab({ tab, own, setOwn, ...s }: Shelf & { tab: 'text' | 'elements' | 'modules' | 'photos'; own: boolean; setOwn: (v: boolean) => void }) {
  const { e } = s
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<ShelfId | null>(null)
  const find = useDeferredValue(q.trim())
  const found = useMemo(() => (find.length > 1 ? findItems(find) : null), [find])
  const shelves = SHELVES.filter((x) => SHELF_TAB[x] === tab)
  const all = open && shelves.includes(open) ? open : null
  return (
    <>
      <label className="ce-find"><Icon id="search" /><input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder={e.find} aria-label={e.find} /></label>
      {found ? (found.length ? <Grid {...s} own={own} items={found.map((f) => f.item)} /> : <p className="ce-note">{e.nothing}</p>) : (
        shelves.map((id) => (all && all !== id ? null : (
          <section key={id} className="ce-shelf">
            {shelves.length > 1 && <header><h3>{e.shelves[id]}</h3>{LIBRARY[id].length > 6 && <button type="button" className="cr-link" onClick={() => setOpen(all ? null : id)}>{all ? e.back : e.showAll}</button>}</header>}
            <Grid {...s} own={own} wide={tab === 'text'} items={all || shelves.length === 1 ? LIBRARY[id] : LIBRARY[id].slice(0, LIBRARY[id].every((i) => i.full) ? 4 : 6)} />
          </section>
        )))
      )}
      {tab !== 'photos' && <Check label={e.inMyFonts} value={own} onChange={setOwn} />}
    </>
  )
}

export function PhotosTab({ photos, onUpload, signedIn, busy, own, ...s }: Shelf & { photos: Item[]; onUpload: (f: File) => void; signedIn: boolean; busy: boolean; own: boolean }) {
  const { e } = s
  return (
    <>
      <FilePick label={e.uploadPhoto} accept={PHOTO_TYPES} onFile={onUpload} disabled={busy} className="cm-pill sm">{busy ? e.uploading : e.uploadPhoto}</FilePick>
      <p className="ce-note">{signedIn ? `${e.uploadNote} ${e.rights}` : e.uploadSignIn}</p>
      {photos.length > 0 && <section className="ce-shelf"><header><h3>{e.myPhotos}</h3></header><div className="ce-grid">
        {photos.map((p) => <Tile key={p.id} take={{ photo: p }} name={p.name} assets={s.assets} onTake={s.onTake} onDrag={s.onDrag}><span className="ce-thumb">{p.url && <img src={p.url} alt="" loading="lazy" draggable={false} />}</span></Tile>)}
      </div></section>}
      <section className="ce-shelf"><header><h3>{e.shelves.photos}</h3></header><Grid {...s} own={own} items={LIBRARY.photos} /></section>
    </>
  )
}

/** Whole designs. In the brand's own colours and fonts unless one wants to see them as drawn. */
export function TemplatesTab({ e, lang, kit, assets, onUse, mine, setMine }: Omit<Shelf, 'onTake' | 'onDrag'> & { onUse: (k: DesignKit) => void; mine: boolean; setMine: (v: boolean) => void }) {
  const texts = useMemo(() => editorTexts(designCopy(lang)), [lang])
  const brand = JSON.stringify(brandOf(kit))
  const list = useMemo(() => KIT_TEMPLATES.map((t) => ({ id: t.id, kit: mine ? inBrand(t.kit, JSON.parse(brand)) : t.kit })), [mine, brand])
  return (
    <>
      <p className="ce-note">{e.templatesNote}</p>
      <Check label={e.inMyBrand} value={mine} onChange={setMine} />
      <div className="ce-temps">
        {list.map((t) => (
          <button key={t.id} type="button" className="ce-tile" onClick={() => onUse(t.kit)}>
            <KitPreview kit={t.kit} assets={assets} canvas={canvasOf('post')} texts={texts} seconds={9} still={3} bg={backdropFor(t.id, { ...t.kit, back: { ...t.kit.back, kind: 'sample' } })} label="" />
            <small>{e.templates[t.id as keyof EditorCopy['templates']] ?? t.id}</small>
          </button>
        ))}
      </div>
    </>
  )
}
