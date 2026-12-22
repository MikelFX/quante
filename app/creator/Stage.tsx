'use client'

// Content Creator — our own studio scene (a Blender still, public/creator/stage.webp). The phone on
// the stand is live: it plays the picked design on the visitor's own upload, or on a sample shot.
import { useMemo } from 'react'
import { DEFAULT_KIT, type DesignKit } from '@/lib/creator/kit'
import type { FormatId } from '@/lib/creator/model'
import { creatorCopy } from './copy'
import { designCopy } from './copy-design'
import { KitPreview, type Backdrop, type PreviewAssets } from './KitPreview'
import { SAMPLE_SECONDS, sampleTexts } from './sample-words'
import { BACKDROPS, canvasOf } from './samples'

export function Stage({ lang, kit = DEFAULT_KIT, assets = {}, name, format = 'reel', video = true, bg = BACKDROPS[0] }: { lang: 'cs' | 'en'; kit?: DesignKit; assets?: PreviewAssets; name?: string; format?: FormatId; video?: boolean; bg?: Backdrop }) {
  const t = creatorCopy(lang)
  const texts = useMemo(() => sampleTexts(designCopy(lang)), [lang])
  return (
    <figure className="cr-stage">
      <div className="cr-stage-in">
        <img src="/creator/stage.webp" width={1400} height={1568} alt="" fetchPriority="high" />
        <div className="cr-screen" data-tall={format === 'reel' || format === 'story' || undefined}>
          <div className="cr-screen-t" aria-hidden><i /><span>{name || t.title}</span></div>
          <KitPreview kit={kit} assets={assets} canvas={canvasOf(format)} texts={texts} seconds={video ? SAMPLE_SECONDS : 0} bg={bg} play label={t.stageAlt} />
          <div className="cr-screen-b" aria-hidden>
            <svg viewBox="0 0 96 24"><path d="M12 20C5 15 3 12 3 8.5 3 5.5 5 4 7.300 4 9.500 4 11 5.300 12 7c1-1.700 2.500-3 4.700-3C19 4 21 5.500 21 8.500 21 12 19 15 12 20ZM36 20l-1.500-4A8 8 0 1 1 41 19.500ZM60 5h20L68 20l-1.500-8.500Z" /></svg>
            <u /><u />
          </div>
        </div>
      </div>
      <figcaption>{t.stageNote}</figcaption>
    </figure>
  )
}
