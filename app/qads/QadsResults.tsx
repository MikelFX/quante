'use client'

// /qads results, redesigned 2026-12-06 (owner: „celé UI hnus“): media-first cards — the ad big, its
// badges on the picture, one row of actions under it (Download, Voice, Edit, more) and the 1080p
// final as its own button. Voice + captions and Edit open the studio sheet: the ad big on the left
// (QadsStage, captions and end card drawn live), the controls on the right (QadsVoice / QadsEditor).
// History is a calm list under the community wall. Styles: qads-panels.css (.qr-*, .qy-*).

import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Check, Copy, Download, Film, ImageIcon, Mic, MoreHorizontal, Palette, Repeat, RotateCcw, ShieldCheck, Wand2 } from 'lucide-react'
import {
  videoQualityOfModel, isEditModel, isAiVideoEditModel, aiVideoEditable, creditsPerItem, draftStillFinalizable,
  videoEditFinalCredits, HIGGSFIELD_MODELS, QADS_CREATOR_MODEL, QADS_EDIT_MODEL, type VideoQuality,
} from '@/lib/qads/pricing'
import { jobOfMark, kitAdFormat } from '@/lib/creator/ad'
import type { CaptionPreview } from '@/lib/qads/captions/preview'
import { QADS_VOICE_CREDITS, type VoiceLanguage } from '@/lib/qads/voice/model'
import { Seg, Sheet } from './QadsKit'
import { Stage, type StageFormat } from './QadsStage'
import { useQadsVoices, useVoiceDraft, VoiceStatus, VoiceStudio, type VoiceoverView } from './QadsVoice'
import { EditStudio, type EditPoint } from './QadsEditor'
import { AdLinkRow, AdLinkStudio, salesLine, useAdSales, type SalesView } from './QadsAdLink'

// The Brand kit's drawing engine is only needed once somebody opens it.
const BrandKitStudio = dynamic(() => import('./QadsBrandKit'))

export type Format = '9:16' | '4:5' | '1:1' | '16:9'
export type Language = 'cs' | 'en' | 'sk' | 'de'

export interface GenerationSummary {
  id: string
  productName: string
  outputTypes: string[]
  formats: string[]
  style: string
  variantsPerFormat: number
  totalCredits: number
  status: string
  createdAt: string
  completedAt: string | null
  itemCounts: { total: number; completed: number; failed: number }
  /** Finished outputs are on the public community wall. */
  shareCommunity?: boolean
}

export interface GenerationItem {
  id: string
  kind: 'image' | 'video'
  format: Format
  variantIdx: number
  status: 'queued' | 'generating' | 'completed' | 'failed' | 'nsfw' | 'canceled'
  mimeType: string | null
  errorMessage: string | null
  creditsCharged: number
  downloadUrl: string | null
  /** The model it was rendered with — tells a 720p preview from the 1080p final. */
  higgsfieldModel?: string | null
  createdAt?: string
  /** For edits: the plan JSON (an AI change's 1080p final names its draft in `finalOf`). */
  promptUsed?: string | null
}

/** The draft an AI-change final was made from (its prompt_used JSON), or null. */
function finalOfDraft(i: GenerationItem): string | null {
  if (i.higgsfieldModel !== HIGGSFIELD_MODELS.videoEditFinal.slug || !i.promptUsed?.startsWith('{')) return null
  try {
    const v = (JSON.parse(i.promptUsed) as { finalOf?: unknown }).finalOf
    return typeof v === 'string' ? v : null
  } catch {
    return null
  }
}

export interface AdCopy {
  format: Format
  variantIdx: number
  language: Language
  hook: string
  primaryText: string
  headline: string
  cta: string
  videoScript: string | null
  subtitles: Array<{ startMs: number; endMs: number; text: string }> | null
  /** The narrator line written for this clip. */
  voiceover?: string | null
}

export interface GenerationDetail {
  generation: {
    id: string
    productName: string
    status: string
    totalCredits: number
    createdAt: string
    style?: string
    language?: Language
    videoDurationSeconds?: number | null
  }
  items: GenerationItem[]
  adCopy: AdCopy[]
  voiceovers?: VoiceoverView[]
}

/** Seconds into a clip with a Brand kit where its layers have come in. */
const KIT_STILL = 2

const STYLE_LABEL: Record<string, string> = {
  lifestyle: 'Lifestyle', packshot: 'Studio', cinematic: 'Cinematic', ugc: 'UGC', minimal: 'Minimal',
  tiktoker: 'Character', character: 'Character sheet', 'creator-ad': 'Content Creator',
}

/** Items grouped by slot (kind + format + variant, in first-seen order), each preview before its final. */
function bySlot(items: GenerationItem[]): GenerationItem[] {
  const slot = (i: GenerationItem) => `${i.kind}|${i.format}|${i.variantIdx}`
  const first = new Map<string, number>()
  items.forEach((i, n) => { if (!first.has(slot(i))) first.set(slot(i), n) })
  // Original first, then its 1080p final, then edited versions.
  const rank = (i: GenerationItem) => (isEditModel(i.higgsfieldModel) ? 2 : i.kind === 'video' && videoQualityOfModel(i.higgsfieldModel) === 'final' ? 1 : 0)
  return items
    .map((i, n) => ({ i, n }))
    .sort((a, b) => (first.get(slot(a.i))! - first.get(slot(b.i))!) || (rank(a.i) - rank(b.i)) || (a.n - b.n))
    .map(x => x.i)
}

/** While the first poll is on its way: the cards to come, shimmering. */
export function ResultsPending() {
  return (
    <div className="qr">
      <header className="qr-head">
        <div className="qr-head-t">
          <p className="qr-k">Starting</p>
          <h2>Writing the prompts and the ad copy…</h2>
          <div className="qr-prog run"><span /></div>
          <p className="qr-sub">Results appear here as they finish.</p>
        </div>
      </header>
      <div className="qr-grid">
        {[0, 1, 2].map(i => <div key={i} className="qr-card ghost"><div className="qr-media" style={{ aspectRatio: i === 1 ? '4 / 5' : '9 / 16' }}><div className="qr-wait" /></div></div>)}
      </div>
    </div>
  )
}

export function ResultsPanel({ detail, activeGenerationId, agency, onItemRegenerated, onVoiced, onFinalStarted }: {
  detail: GenerationDetail
  activeGenerationId: string | null
  agency: boolean
  onItemRegenerated: () => void
  onVoiced: (credits: number) => void
  onFinalStarted: (credits: number) => void
}) {
  // Talking Character videos already speak; only Ad videos get a narrator.
  const voiceable = detail.generation.style !== 'tiktoker' && detail.generation.style !== 'character'
  // Everything but a Character sheet can be edited (lib/qads/edit).
  const editable = detail.generation.style !== 'character'
  const completedCount = detail.items.filter(i => i.status === 'completed').length
  const running = detail.items.some(i => i.status === 'queued' || i.status === 'generating')
  const canZip = completedCount > 0
  const zipHref = activeGenerationId ? `/api/qads/generations/${activeGenerationId}/zip` : '#'
  const pct = detail.items.length ? Math.round((completedCount / detail.items.length) * 100) : 0
  const style = STYLE_LABEL[detail.generation.style ?? ''] ?? 'Ad'
  // A Character sheet is not an ad; everything else gets a link that counts its orders (§13zd).
  const linkable = detail.generation.style !== 'character'
  const sales = useAdSales(activeGenerationId, linkable && completedCount > 0)
  const sold = sales?.ready && sales.total.orders > 0 ? sales.total : null
  return (
    <div className="qr">
      <header className="qr-head">
        <div className="qr-head-t">
          <p className="qr-k">{style}{detail.generation.videoDurationSeconds ? `, ${detail.generation.videoDurationSeconds} s` : ''}</p>
          <h2>{detail.generation.productName}</h2>
          <div className={'qr-prog' + (running ? ' run' : '')}><span style={{ width: `${Math.max(running ? 6 : 0, pct)}%` }} /></div>
          <p className="qr-sub">
            {completedCount} of {detail.items.length} ready{running ? ', still generating' : ''}
            {sold && <span className="qr-sold">, {salesLine(sold)} from its ad links</span>}
          </p>
        </div>
        <a
          className={'qz-b qr-zip' + (canZip ? '' : ' off')}
          href={canZip ? zipHref : undefined}
          aria-disabled={!canZip}
          onClick={e => { if (!canZip) e.preventDefault() }}
        >
          <Download aria-hidden="true" /> Download all
        </a>
      </header>

      <div className="qr-grid">
        {bySlot(detail.items).map(item => {
          const edited = isEditModel(item.higgsfieldModel)
          // An AI change inside a video: a 480p draft, or its 1080p final — clean videos that take a voice.
          const aiVideoEdit = isAiVideoEditModel(item.higgsfieldModel)
          const draft = item.higgsfieldModel === HIGGSFIELD_MODELS.videoEdit.slug
          const quality = item.kind === 'video' && !edited ? videoQualityOfModel(item.higgsfieldModel) : null
          const live = (o: GenerationItem) => !['failed', 'nsfw', 'canceled'].includes(o.status)
          // A finished preview offers its 1080p final — unless that final already exists or runs.
          const finalExists = detail.items.some(o => o.kind === 'video' && o.format === item.format && o.variantIdx === item.variantIdx
            && !isEditModel(o.higgsfieldModel) && videoQualityOfModel(o.higgsfieldModel) === 'final' && live(o))
          // A finished draft offers its 1080p final within its window — one per draft.
          const draftFinalExists = draft && detail.items.some(o => finalOfDraft(o) === item.id && live(o))
          const seconds = Number(detail.generation.videoDurationSeconds ?? 0)
          const copy = detail.adCopy.find(c => c.format === item.format && c.variantIdx === item.variantIdx)
          const voiceovers = (detail.voiceovers ?? []).filter(v => v.itemId === item.id)
          const finalOffer: FinalOffer | null = !voiceable || item.status !== 'completed' ? null
            : quality === 'preview' && !finalExists
              ? { kind: 'preview', credits: creditsPerItem('video', seconds, 'final'), agency, onStarted: onFinalStarted }
              : draft && !draftFinalExists && draftStillFinalizable(item.createdAt)
                ? { kind: 'draft', credits: videoEditFinalCredits(seconds), agency, onStarted: onFinalStarted }
                : null
          return (
            <ItemCard
              key={item.id}
              item={item}
              copy={copy}
              generationId={activeGenerationId}
              onRegenerated={onItemRegenerated}
              quality={voiceable ? quality : null}
              editQuality={aiVideoEdit ? (draft ? 'draft' : 'final') : null}
              finalOffer={finalOffer}
              edited={edited}
              seconds={seconds}
              brandKit={editable && !!kitAdFormat(item.format) && item.higgsfieldModel !== QADS_CREATOR_MODEL && item.higgsfieldModel !== QADS_EDIT_MODEL}
              editOffer={editable && activeGenerationId ? {
                agency,
                aiVideo: aiVideoEditable({ kind: item.kind, model: item.higgsfieldModel }, detail.generation.style),
                onApplied: onFinalStarted,
              } : null}
              adLink={linkable && activeGenerationId ? { sales, productName: detail.generation.productName ?? '' } : null}
              voice={voiceable && (!edited || aiVideoEdit) && item.kind === 'video' ? {
                voiceovers,
                seconds,
                language: (detail.generation.language ?? 'cs') as VoiceLanguage,
                productName: detail.generation.productName ?? '',
                agency,
                onDone: onVoiced,
              } : null}
            />
          )
        })}
      </div>
      {/* lib/qads/provenance: every stored photo and video is marked inside the file (AI Act Art. 50(2)). */}
      <p className="qr-ai"><ShieldCheck aria-hidden="true" />We mark the photos and videos as AI-made inside the file (EU AI Act). When you post an ad, label it as AI-generated too.</p>
    </div>
  )
}

interface ItemVoice {
  voiceovers: VoiceoverView[]
  seconds: number
  language: VoiceLanguage
  productName: string
  agency: boolean
  onDone: (credits: number) => void
}

interface EditOffer {
  agency: boolean
  /** An AI change inside this video is possible (a clean ad video, not a Character clip). */
  aiVideo: boolean
  onApplied: (credits: number) => void
}

interface FinalOffer {
  /** 'preview' = rendered again from the photo (motion can differ); 'draft' = the same AI change in 1080p. */
  kind: 'preview' | 'draft'
  credits: number
  agency: boolean
  onStarted: (credits: number) => void
}

type StudioTab = 'voice' | 'edit'

function ItemCard({ item, copy, generationId, onRegenerated, voice, quality, editQuality, finalOffer, edited, editOffer, adLink, seconds, brandKit }: {
  item: GenerationItem
  copy?: AdCopy
  generationId: string | null
  onRegenerated: () => void
  /** The ad link and the orders it brought (lib/qads/ad-link.ts); null for a Character sheet. */
  adLink: { sales: SalesView | null; productName: string } | null
  voice: ItemVoice | null
  quality: VideoQuality | null
  editQuality: 'draft' | 'final' | null
  finalOffer: FinalOffer | null
  edited: boolean
  editOffer: EditOffer | null
  seconds: number
  /** A Brand kit can go over it: a clean 9:16 or 4:5 picture. */
  brandKit: boolean
}) {
  // The newest finished voice-over is "the" video; the silent original stays one click away.
  const voiced = voice?.voiceovers.find(v => v.status === 'completed' && v.downloadUrl) ?? null
  const [showSilent, setShowSilent] = useState(false)
  const mediaUrl = voiced && !showSilent ? voiced.downloadUrl : item.downloadUrl
  const [studio, setStudio] = useState<StudioTab | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [kitOpen, setKitOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [regenError, setRegenError] = useState<string | null>(null)
  const done = item.status === 'completed' && !!item.downloadUrl
  // A piece from Content Creator, or an ad dressed in a Brand kit.
  const kitted = item.higgsfieldModel === QADS_CREATOR_MODEL
  // Its layers come in one by one: the card rests where they are all on, the first Play starts at 0.
  const rest = useRef(0)
  const pieceId = kitted ? jobOfMark(item.promptUsed) : null
  const format = kitAdFormat(item.format)
  const failed = item.status === 'failed' || item.status === 'nsfw'

  const regenerate = async () => {
    if (!generationId) return
    if (!confirm(`Regenerate this variant? ${item.creditsCharged} credits will be charged.`)) return
    setRegenerating(true)
    setRegenError(null)
    try {
      const res = await fetch(`/api/qads/generations/${generationId}/regenerate-item`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.id }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string; code?: string; balance?: number; needed?: number }
        if (data.error === 'billing_hold' || data.code === 'billing_hold') {
          setRegenError('Your account is on a billing hold. Contact support.')
        } else if (res.status === 402 || data.error === 'insufficient_credits') {
          setRegenError(`Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`)
        } else if (res.status === 409) {
          setRegenError(data.error ?? 'This variant is already generating.')
        } else if (res.status === 429) {
          setRegenError(data.error ?? 'Rate limit reached. Please try again later.')
        } else if (data.error === 'reserve_failed') {
          setRegenError('Could not reserve credits. Please try again.')
        } else {
          setRegenError(data.error ?? 'Regenerate failed. Please try again.')
        }
        return
      }
      onRegenerated()
    } catch {
      setRegenError('Could not reach the server. Please try again.')
    } finally {
      setRegenerating(false)
    }
  }
  const [finalizing, setFinalizing] = useState(false)
  // The voice-over the card shows comes along to the final (+ its price; included for Agency).
  const carryVoice = voiced && !showSilent ? voiced : null
  const finalCredits = finalOffer ? finalOffer.credits + (carryVoice ? QADS_VOICE_CREDITS : 0) : 0
  const makeFinal = async () => {
    if (!generationId || !finalOffer) return
    const was = finalOffer.kind === 'draft' ? 'The draft stays.' : 'The preview stays.'
    if (!finalOffer.agency && !confirm(`Render this ad in 1080p? ${finalCredits} credits will be charged${carryVoice ? ' (with the voice-over)' : ''}. ${was}`)) return
    setFinalizing(true)
    setRegenError(null)
    try {
      const res = await fetch(`/api/qads/generations/${generationId}/finalize-item`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.id, ...(carryVoice ? { voiceoverId: carryVoice.id } : {}) }),
      })
      const data = await res.json().catch(() => ({})) as { error?: string; code?: string; balance?: number; needed?: number; credits?: number }
      if (!res.ok) {
        if (data.error === 'billing_hold' || data.code === 'billing_hold') setRegenError('Your account is on a billing hold. Contact support.')
        else if (res.status === 402 || data.error === 'insufficient_credits') setRegenError(`Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`)
        else setRegenError(data.error ?? 'Could not start the final. Please try again.')
        if (res.status === 409) onRegenerated()
        return
      }
      finalOffer.onStarted(data.credits ?? 0)
    } catch {
      setRegenError('Could not reach the server. Please try again.')
    } finally {
      setFinalizing(false)
    }
  }

  const tabs: StudioTab[] = [
    ...(voice && generationId && item.status === 'completed' ? ['voice' as const] : []),
    ...(editOffer && generationId && item.status === 'completed' ? ['edit' as const] : []),
  ]

  return (
    <article className={'qr-card' + (done ? '' : failed ? ' failed' : ' busy')}>
      <div className="qr-media" style={{ aspectRatio: item.format.replace(':', ' / ') }}>
        {done && mediaUrl ? (
          item.kind === 'video'
            ? <video key={mediaUrl} src={mediaUrl} controls muted={!voiced || showSilent} playsInline preload="metadata"
              onLoadedMetadata={kitted ? (e) => { rest.current = Math.min(KIT_STILL, e.currentTarget.duration / 2 || 0); e.currentTarget.currentTime = rest.current } : undefined}
              onPlay={kitted ? (e) => { if (rest.current) { rest.current = 0; e.currentTarget.currentTime = 0 } } : undefined} />
            /* eslint-disable-next-line @next/next/no-img-element */
            : <img src={mediaUrl} alt="" />
        ) : (
          <div className="qr-wait">
            {failed ? (
              <p className="qr-wait-t fail"><b>{item.status === 'nsfw' ? 'Rejected' : 'Failed'}</b><small>{item.errorMessage ?? 'Nothing was charged for it.'}</small></p>
            ) : (
              <p className="qr-wait-t"><span className="qr-spin" aria-hidden="true" /><b>{item.status === 'queued' ? 'Queued' : 'Generating'}</b><small>{item.kind === 'video' ? 'usually 1–3 minutes' : 'about a minute'}</small></p>
            )}
          </div>
        )}
        <span className="qr-badges">
          <span className="qr-badge">{item.kind === 'image' ? <ImageIcon aria-hidden="true" /> : <Film aria-hidden="true" />}{item.format} v{item.variantIdx + 1}</span>
          {quality === 'preview' && <span className="qr-badge q">Preview 720p</span>}
          {quality === 'final' && <span className="qr-badge q final">1080p</span>}
          {edited && <span className="qr-badge q final">{editQuality ? 'AI change' : pieceId ? 'Content Creator' : kitted ? 'Brand kit' : 'Edited'}</span>}
          {editQuality === 'draft' && <span className="qr-badge q">Draft 480p</span>}
          {editQuality === 'final' && <span className="qr-badge q final">1080p</span>}
          {voiced && !showSilent && <span className="qr-badge q final"><Mic aria-hidden="true" />Voice</span>}
        </span>
      </div>

      <div className="qr-body">
        {copy?.hook && <p className="qr-hook">{copy.hook}</p>}
        {voice && <VoiceStatus voiceovers={voice.voiceovers} onOpen={() => setStudio('voice')} />}

        {done && (
          // Two groups that wrap as wholes: making (voice, edit) and keeping (download, more) — a narrow
          // card shows them as two tidy rows, every button with its label.
          <div className="qr-acts">
            {(tabs.length > 0 || brandKit || pieceId) && (
              <div className="qr-make">
                {tabs.includes('voice') && (
                  <button type="button" className="qr-act" onClick={() => setStudio('voice')}>
                    <Mic aria-hidden="true" />{voiced ? 'Voice' : 'Add voice'}
                  </button>
                )}
                {tabs.includes('edit') && (
                  <button type="button" className="qr-act" onClick={() => setStudio('edit')}><Wand2 aria-hidden="true" />Edit</button>
                )}
                {brandKit && generationId && (
                  <button type="button" className="qr-act" onClick={() => setKitOpen(true)}><Palette aria-hidden="true" />Brand kit</button>
                )}
                {pieceId && <a className="qr-act" href={`/creator?make=1&like=${pieceId}`}><Repeat aria-hidden="true" />Another like this</a>}
              </div>
            )}
            <div className="qr-keep">
              <a className="qr-dl" href={mediaUrl ?? item.downloadUrl ?? undefined} download><Download aria-hidden="true" /> Download</a>
              <MoreMenu open={menu} setOpen={setMenu}>
                {!edited && (
                  <button type="button" role="menuitem" onClick={() => { setMenu(false); void regenerate() }} disabled={regenerating}>
                    <RotateCcw aria-hidden="true" /> Regenerate <small>{item.creditsCharged} cr</small>
                  </button>
                )}
                {voiced?.plainUrl && !showSilent && (
                  <a role="menuitem" href={voiced.plainUrl} download onClick={() => setMenu(false)}><Download aria-hidden="true" /> Download without captions</a>
                )}
                {voiced && (
                  <button type="button" role="menuitem" onClick={() => { setShowSilent(v => !v); setMenu(false) }}>
                    <Mic aria-hidden="true" /> {showSilent ? 'Show the voiced video' : 'Show the silent original'}
                  </button>
                )}
              </MoreMenu>
            </div>
          </div>
        )}

        {finalOffer && (
          <button
            type="button"
            className="qr-final"
            onClick={() => void makeFinal()}
            disabled={finalizing}
            title={finalOffer.kind === 'draft'
              ? 'This exact change, with the same motion, rendered in 1080p.'
              : 'Same prompt and photo, rendered again in 1080p. The motion can differ a little from the preview.'}
          >
            <span>
              <b>{finalizing ? 'Starting…' : 'Make the 1080p final'}</b>
              <small>
                {finalOffer.kind === 'draft' ? 'The same change and motion, sharp.' : 'Same prompt and photo, sharper. Motion can differ a little.'}
                {carryVoice ? ' Voice and captions come along.' : ''}
              </small>
            </span>
            <span className="cr">{finalOffer.agency ? 'Included' : `${finalCredits} cr`}</span>
          </button>
        )}

        {failed && !edited && (
          <button type="button" className="qr-final ghost" onClick={() => void regenerate()} disabled={regenerating}>
            <span><b>{regenerating ? 'Starting…' : 'Try again'}</b><small>A new attempt with the same settings.</small></span>
            <span className="cr">{item.creditsCharged} cr</span>
          </button>
        )}
        {regenError && <p className="qr-err" role="alert">{regenError}</p>}

        {done && adLink && generationId && (
          <AdLinkRow tally={adLink.sales?.ready ? adLink.sales.items[item.id] ?? null : null} onOpen={() => setLinkOpen(true)} />
        )}

        {copy && <CopyList copy={copy} />}
      </div>

      {linkOpen && adLink && generationId && (
        <Sheet label="Ad link" onClose={() => setLinkOpen(false)}>
          <AdLinkStudio
            generationId={generationId}
            productName={adLink.productName}
            version={{ id: item.id, kind: item.kind, format: item.format, variantIdx: item.variantIdx }}
            mediaUrl={mediaUrl}
            sales={adLink.sales}
          />
        </Sheet>
      )}

      {kitOpen && generationId && format && item.downloadUrl && (
        <Sheet label="Brand kit" onClose={() => setKitOpen(false)}>
          <BrandKitStudio
            generationId={generationId}
            item={{ id: item.id, kind: item.kind, format, variantIdx: item.variantIdx }}
            copy={copy ?? null}
            voiceoverId={voiced && !showSilent ? voiced.id : null}
            mediaUrl={item.downloadUrl}
            seconds={seconds || 8}
            onDone={() => { setKitOpen(false); onRegenerated() }}
          />
        </Sheet>
      )}

      {studio && generationId && tabs.length > 0 && (
        <Sheet label={studio === 'voice' ? 'Voice and captions' : 'Edit the ad'} onClose={() => setStudio(null)}>
          <ItemStudio
            item={item}
            copy={copy}
            generationId={generationId}
            voice={voice}
            editOffer={editOffer}
            voicedUrl={voiced && !showSilent ? voiced.downloadUrl : null}
            voicedId={voiced && !showSilent ? voiced.id : null}
            tabs={tabs}
            initial={tabs.includes(studio) ? studio : tabs[0]}
            onClose={() => setStudio(null)}
          />
        </Sheet>
      )}
    </article>
  )
}

/** "More": a small menu that closes on a click outside or Escape. */
function MoreMenu({ open, setOpen, children }: { open: boolean; setOpen: (v: boolean) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open, setOpen])
  const items = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : []
  if (!items.length) return null
  return (
    <div className="qr-more" ref={ref}>
      <button type="button" className="qr-act ico" aria-label="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal aria-hidden="true" /></button>
      {open && <div className="qr-menu" role="menu">{children}</div>}
    </div>
  )
}

/** Hook, headline, text and CTA — folded, each one copies with a click. */
function CopyList({ copy }: { copy: AdCopy }) {
  const [copied, setCopied] = useState<string | null>(null)
  const rows: Array<[string, string]> = [['Hook', copy.hook], ['Headline', copy.headline], ['Text', copy.primaryText], ['CTA', copy.cta]]
  const doCopy = async (t: string) => {
    try { await navigator.clipboard.writeText(t); setCopied(t); setTimeout(() => setCopied(null), 1500) } catch {}
  }
  return (
    <details className="qr-copy">
      <summary>Ad copy</summary>
      <div className="qr-copy-l">
        {rows.filter(([, t]) => t).map(([label, text]) => (
          <button key={label} type="button" onClick={() => void doCopy(text)} className={copied === text ? 'done' : undefined}>
            <span className="qr-copy-k">{label}</span>
            <span className="qr-copy-t">{text}</span>
            {copied === text ? <Check aria-label="Copied" /> : <Copy aria-hidden="true" />}
          </button>
        ))}
      </div>
    </details>
  )
}

// ─── The studio: the ad big on the left, voice / edit on the right ─────

function ItemStudio({ item, copy, generationId, voice, editOffer, voicedUrl, voicedId, tabs, initial, onClose }: {
  item: GenerationItem
  copy?: AdCopy
  generationId: string
  voice: ItemVoice | null
  editOffer: EditOffer | null
  /** The voiced video when the card shows it (Edit then works on that version). */
  voicedUrl: string | null
  voicedId: string | null
  tabs: StudioTab[]
  initial: StudioTab
  onClose: () => void
}) {
  const [tab, setTab] = useState<StudioTab>(initial)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const info = useQadsVoices(!!voice)
  const vd = useVoiceDraft({
    info,
    voiceovers: voice?.voiceovers ?? [],
    suggested: copy?.voiceover ?? null,
    suggestedCta: copy?.cta ?? null,
    productName: voice?.productName ?? null,
  })
  const [preview, setPreview] = useState<CaptionPreview | null>(null)
  const [picking, setPicking] = useState(false)
  const [point, setPoint] = useState<EditPoint | null>(null)
  const { text, captions, cta, title, music } = vd.draft
  const language = voice?.language ?? 'cs'
  const overlay = useMemo(() => (tab === 'voice' && voice ? { text, language, captions, cta, title } : null), [tab, voice, text, language, captions, cta, title])

  // The voice tab works on the silent original; Edit on what the card shows.
  const src = tab === 'voice' ? item.downloadUrl! : (voicedUrl ?? item.downloadUrl!)
  const seek = (t: number) => {
    const v = videoRef.current
    if (!v) return
    v.pause()
    v.currentTime = Math.max(0, t)
  }

  return (
    <div className="qy-grid">
      <div className="qy-left">
        <Stage
          kind={item.kind}
          src={src}
          format={item.format as StageFormat}
          clipSeconds={voice?.seconds || 8}
          videoRef={videoRef}
          overlay={overlay}
          music={tab === 'voice' ? music : null}
          hasSound={tab === 'edit' && !!voicedUrl}
          picking={tab === 'edit' && picking}
          point={tab === 'edit' ? point : null}
          onPoint={p => { setPoint(p); setPicking(false) }}
          onPreview={setPreview}
        />
      </div>
      <div className="qy-side">
        <header className="qy-head">
          {tabs.length > 1
            ? <Seg label="Studio" value={tab} onChange={t => { setTab(t); setPicking(false) }} options={[{ id: 'voice', label: <><Mic aria-hidden="true" /> Voice & captions</> }, { id: 'edit', label: <><Wand2 aria-hidden="true" /> Edit</> }]} wide />
            : <h2 className="qy-h">{tab === 'voice' ? 'Voice & captions' : 'Edit'}</h2>}
          <p className="qy-sub">{item.kind === 'video' ? 'Video' : 'Photo'}, {item.format}, version {item.variantIdx + 1}</p>
        </header>
        {tab === 'voice' && voice ? (
          <VoiceStudio
            generationId={generationId}
            itemId={item.id}
            seconds={voice.seconds}
            language={voice.language}
            info={info}
            draft={vd.draft}
            set={vd.set}
            voiceovers={voice.voiceovers}
            agency={voice.agency}
            fits={preview?.fits ?? true}
            onFocusCard={() => { if (preview?.card) seek(preview.card.start + 0.7) }}
            onFocusText={() => { const v = videoRef.current; if (v?.paused && preview?.speech) seek(preview.speech.start + 0.3) }}
            onDone={credits => { voice.onDone(credits); onClose() }}
          />
        ) : editOffer ? (
          <EditStudio
            generationId={generationId}
            itemId={item.id}
            voiceoverId={voicedId}
            kind={item.kind === 'video' ? 'video' : 'image'}
            aiVideo={editOffer.aiVideo}
            agency={editOffer.agency}
            point={point}
            picking={picking}
            onPick={() => setPicking(true)}
            onClearPoint={() => { setPoint(null); setPicking(false) }}
            currentTime={() => (videoRef.current ? Math.round(videoRef.current.currentTime * 10) / 10 : null)}
            onApplied={credits => { editOffer.onApplied(credits); onClose() }}
          />
        ) : null}
      </div>
    </div>
  )
}

// ─── History ────────────────────────────────────────────────────────────

export function HistoryPanel({ history, activeGenerationId, onSelect, onShared, locale = 'en' }: {
  locale?: 'cs' | 'en'
  history: GenerationSummary[]
  activeGenerationId: string | null
  onSelect: (id: string) => void
  onShared: (id: string, share: boolean) => void
}) {
  const cs = locale === 'cs'
  const [busy, setBusy] = useState<string | null>(null)
  const toggleShare = async (g: GenerationSummary) => {
    if (busy) return
    setBusy(g.id)
    const share = !g.shareCommunity
    const res = await fetch(`/api/qads/generations/${g.id}/share`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ share }),
    }).catch(() => null)
    if (res?.ok) onShared(g.id, share)
    setBusy(null)
  }
  return (
    <div className="qr-hist">
      <p className="lbl qr-hist-k"><b>04</b>{cs ? 'Vaše knihovna' : 'Your library'}</p>
      <div className="qr-hist-h">
        <h2>{cs ? 'Vaše reklamy' : 'Your ads'}</h2>
        <span>{history.length}</span>
      </div>
      <ul>
        {history.map(g => {
          const active = g.id === activeGenerationId
          const pct = g.itemCounts.total ? Math.round((g.itemCounts.completed / g.itemCounts.total) * 100) : 0
          return (
            <li key={g.id} className={active ? 'on' : undefined}>
              <button type="button" className="qr-hist-row" onClick={() => onSelect(g.id)} aria-current={active ? 'true' : undefined}>
                <span className="qr-hist-ic" aria-hidden="true">{g.outputTypes.includes('video') ? <Film /> : <ImageIcon />}</span>
                <span className="qr-hist-t">
                  <b>{g.productName}</b>
                  <small>{new Date(g.createdAt).toLocaleDateString(cs ? 'cs-CZ' : 'en-GB', { day: 'numeric', month: 'short' })}, {STYLE_LABEL[g.style] ?? g.style}, {g.formats.join(', ')}</small>
                </span>
                <span className="qr-hist-p" aria-label={cs ? `hotovo ${g.itemCounts.completed} z ${g.itemCounts.total}` : `${g.itemCounts.completed} of ${g.itemCounts.total} ready`}>
                  <span className="qr-ring" style={{ ['--p' as string]: pct }} aria-hidden="true" />
                  {g.itemCounts.completed}/{g.itemCounts.total}
                </span>
                <span className="qr-hist-c">{g.totalCredits} {cs ? 'kr.' : 'cr'}</span>
              </button>
              <button
                type="button"
                className="qz-share-toggle"
                aria-pressed={!!g.shareCommunity}
                disabled={busy === g.id}
                onClick={() => void toggleShare(g)}
                title={cs
                  ? (g.shareCommunity ? 'Na komunitní zdi, kliknutím ji stáhnete' : 'Soukromá, kliknutím ji sdílíte na komunitní zeď')
                  : (g.shareCommunity ? 'On the community wall, click to take it down' : 'Private, click to share on the community wall')}
              >
                {cs ? (g.shareCommunity ? 'Sdíleno' : 'Soukromé') : (g.shareCommunity ? 'Shared' : 'Private')}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="qr-hist-n">
        {cs
          ? <>Starší kampaně ze Studia (před novým generátorem) najdete na <Link href="/dashboard">Dashboardu</Link>.</>
          : <>Older campaigns from the Studio (before the new generator) live in the <Link href="/dashboard">Dashboard</Link>.</>}
      </p>
    </div>
  )
}
