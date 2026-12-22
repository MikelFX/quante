'use client'

// Content Creator — picking a design by eye: every design is a small live preview, not a line in a
// list. Own designs first, then those from the library, then our presets.
import { useEffect, useMemo, useRef } from 'react'
import type { DesignKit } from '@/lib/creator/kit'
import { creatorCopy } from './copy'
import { designCopy } from './copy-design'
import { KitPreview, type PreviewAssets } from './KitPreview'
import { SAMPLE_SECONDS, sampleTexts } from './sample-words'
import { backdropFor, canvasOf } from './samples'

export interface PickDesign { key: string; name: string; from: string; kit: DesignKit; assets: PreviewAssets; fee: number }

export function DesignStrip({ lang, list, value, onChange }: { lang: 'cs' | 'en'; list: PickDesign[]; value: string; onChange: (key: string) => void }) {
  const t = creatorCopy(lang)
  const texts = useMemo(() => sampleTexts(designCopy(lang)), [lang])
  const strip = useRef<HTMLDivElement>(null)
  const loaded = list.length > 0

  // A design picked on another page (?design=) may be far to the right: bring it into the strip.
  useEffect(() => {
    const el = strip.current
    const on = el?.querySelector<HTMLElement>('[data-on]')
    if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft - el.offsetLeft - 60)
    // Only when the list arrives, never on a click.
  }, [loaded])

  return (
    <fieldset className="cr-set">
      <legend className="cr-label">{t.design}</legend>
      <div className="cr-strip" ref={strip}>
        <label data-on={value === '' || undefined}>
          <input type="radio" name="cr-design" checked={value === ''} onChange={() => onChange('')} />
          <span className="cr-strip-0" aria-hidden />
          <b>{t.noDesign}</b>
        </label>
        {list.map((x) => (
          <label key={x.key} data-on={value === x.key || undefined}>
            <input type="radio" name="cr-design" checked={value === x.key} onChange={() => onChange(x.key)} />
            <KitPreview kit={x.kit} assets={x.assets} canvas={canvasOf('post')} texts={texts} seconds={SAMPLE_SECONDS} bg={backdropFor(x.key, x.kit)} label="" />
            <b>{x.name}</b>
            <small>{x.from}</small>
          </label>
        ))}
      </div>
      <p className="cr-strip-l"><a className="cr-link" href="/creator?new=1">{t.dNew}</a><a className="cr-link" href="/creator/designs">{t.manageDesigns}</a><a className="cr-link" href="/creator/library">{t.moreDesigns}</a></p>
    </fieldset>
  )
}
