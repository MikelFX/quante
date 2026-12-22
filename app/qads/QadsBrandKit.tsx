'use client'

// Ads → Brand kit: the user's own Brand kit from Content Creator (logo, colours, fonts and layers) over
// a finished ad. On the left the ad exactly as it will be (the same engine draws the file), on the right
// the kits and the words. Free: no model runs, and the original stays (POST /api/creator/dress).
import { useEffect, useMemo, useState } from 'react'
import { api } from '@/app/creator/designs/useAssets'
import type { SavedDesign } from '@/app/creator/drafts'
import { KitPreview } from '@/app/creator/KitPreview'
import type { Listing } from '@/app/creator/library/ListingDialog'
import { SAMPLE_SECONDS } from '@/app/creator/sample-words'
import { backdropFor } from '@/app/creator/samples'
import { KIT_AD_FORMATS, dressTexts, wordsOfCopy, type DressWords, type KitAdFormat } from '@/lib/creator/ad'
import { TEXT_MAX, kitRoles, type TextRole } from '@/lib/creator/kit'
import { CREATOR_FORMATS } from '@/lib/creator/model'
import { appHref } from '@/lib/domains'
import { Field } from './QadsKit'

type Kit = Pick<SavedDesign, 'id' | 'name' | 'kit' | 'assets'>
const ROLE: Record<TextRole, string> = { headline: 'Headline', sub: 'Smaller text', badge: 'Badge', cta: 'Call to action' }

export default function BrandKitStudio({ generationId, item, copy, voiceoverId, mediaUrl, seconds, onDone }: {
  generationId: string
  item: { id: string; kind: 'image' | 'video'; format: KitAdFormat; variantIdx: number }
  copy: { hook: string; headline: string; cta: string } | null
  /** The voice-over the card plays: its voice comes along, its captions do not. */
  voiceoverId: string | null
  mediaUrl: string
  seconds: number
  onDone: () => void
}) {
  const [kits, setKits] = useState<{ own: Kit[]; ours: Kit[] } | null>(null)
  const [picked, setPicked] = useState('')
  const [words, setWords] = useState<DressWords>(() => wordsOfCopy(copy))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([api<{ own: SavedDesign[]; presets: SavedDesign[] }>('/api/creator/designs'), api<{ items: Listing[] }>('/api/creator/library?mine=1')]).then(([mine, lib]) => {
      const bought = lib.ok ? lib.data.items.filter((x) => x.own || x.priceType !== 'per_use').map((x) => ({ id: `lib:${x.id}`, name: x.name, kit: x.kit, assets: x.assets })) : []
      const own = [...(mine.ok ? mine.data.own : []), ...bought]
      const ours = mine.ok ? mine.data.presets : []
      setKits({ own, ours })
      setPicked((own[0] ?? ours[0])?.id ?? '')
    })
  }, [])

  const canvas = CREATOR_FORMATS[KIT_AD_FORMATS[item.format]]
  const clip = item.kind === 'video' ? seconds : 0
  const kit = [...(kits?.own ?? []), ...(kits?.ours ?? [])].find((k) => k.id === picked)
  const texts = useMemo(() => dressTexts(words, clip), [words, clip])
  const bg = useMemo(() => ({ src: mediaUrl, video: item.kind === 'video' }), [mediaUrl, item.kind])
  const roles = kit ? kitRoles(kit.kit) : []

  async function put() {
    setBusy(true); setError(null)
    const r = await api<{ itemId: string }>('/api/creator/dress', 'POST', { generationId, itemId: item.id, designId: picked, words, ...(voiceoverId ? { voiceoverId } : {}) })
    setBusy(false)
    if (!r.ok) { setError(r.error ?? 'It did not work. Please try again.'); return }
    onDone()
  }

  const strip = (title: string, list: Kit[]) => list.length > 0 && (
    <Field label={title}>
      <div className="qbk-list" role="radiogroup" aria-label={title}>
        {list.map((k) => (
          <button key={k.id} type="button" role="radio" aria-checked={k.id === picked} onClick={() => setPicked(k.id)}>
            <KitPreview kit={k.kit} assets={k.assets} canvas={CREATOR_FORMATS.post} texts={dressTexts(words, SAMPLE_SECONDS)} seconds={SAMPLE_SECONDS} bg={backdropFor(k.id, k.kit)} label="" />
            <span>{k.name}</span>
          </button>
        ))}
      </div>
    </Field>
  )
  return (
    <div className="qy-grid">
      <div className="qy-left">
        <div className="qbk-stage" style={{ ['--r' as string]: `${canvas.width} / ${canvas.height}` }}>
          {kit ? <KitPreview kit={kit.kit} assets={kit.assets} canvas={canvas} texts={texts} seconds={clip} bg={bg} play label={`The ad in the Brand kit ${kit.name}`} />
            : item.kind === 'video' ? <video src={mediaUrl} muted loop playsInline autoPlay /> : <img src={mediaUrl} alt="" />}
        </div>
      </div>
      <div className="qy-side">
        <header className="qy-head">
          <h2 className="qy-h">Brand kit</h2>
          <p className="qy-sub">{item.kind === 'video' ? 'Video' : 'Photo'}, {item.format}, version {item.variantIdx + 1}</p>
        </header>
        <div className="qy-body">
          {!kits ? <p className="qy-foot-n" aria-busy="true">Loading your Brand kits…</p> : (
            <>
              {kits.own.length === 0 && <p className="qbk-none">You have no Brand kit of your own yet. <a href={appHref('/creator?new=1')}>Make one from your store’s address</a>, or start with one of ours.</p>}
              {strip('Your Brand kits', kits.own)}
              {strip('Ours', kits.ours)}
              {roles.map((role) => (
                <Field key={role} label={ROLE[role]} htmlFor={`qbk-${role}`}>
                  <input id={`qbk-${role}`} className="qk-input" value={words[role] ?? ''} maxLength={TEXT_MAX[role]} onChange={(e) => setWords((w) => ({ ...w, [role]: e.target.value }))} />
                </Field>
              ))}
            </>
          )}
          {error && <p className="qr-err" role="alert">{error}</p>}
        </div>
        <div className="qy-foot">
          <button type="button" className="qz-go qy-go" onClick={() => void put()} disabled={busy || !kit}>
            {busy ? 'Putting it on…' : 'Put it on the ad'}<span className="cr">free</span>
          </button>
          <p className="qy-foot-n">{voiceoverId ? 'The voice comes along, its captions do not. ' : ''}The original stays next to it.</p>
        </div>
      </div>
    </div>
  )
}
