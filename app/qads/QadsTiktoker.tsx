'use client'

// /qads → "Character": an AI character talks about the product to camera (lib/qads/tiktoker.ts).
// Redesigned 2026-12-06 (owner: „všechny panely… jak Character tak i Plan“ — a setting must show
// what it does). One glass box: on the left the clip's stage shows live what goes into the video —
// an example clip before anything is picked, the traits while a new character is built, then the
// character with your product, the length and the language — and on the right three calm steps:
//   1. Who talks — one of your characters, or a new one from a few traits (Higgsfield AI Influencer).
//   2. The product — a photo + its name (+ what to mention).
//   3. The video — length, versions, language. Generate writes the script and renders a 9:16 clip.
// Results go to the shared results grid of the page (onStarted). Arriving from the website's
// launch panel (/qads?mode=character&c=<traits>) opens the builder with those traits picked.
// Styles: .qc-* in qads-panels.css (tokens only; hair swatches are content from lib/qads/tiktoker).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, ImagePlus, Plus, Sparkles, X } from 'lucide-react'
import {
  CHARACTER_TRAITS,
  DEFAULT_TRAITS,
  HAIR_SWATCH,
  traitsToParam,
  type CharacterTraits,
} from '@/lib/qads/tiktoker'
import { TIKTOKER_DURATIONS, TIKTOKER_LAUNCH, characterCredits, computeTiktokerCost, isTiktokerLaunch } from '@/lib/qads/pricing'
import { Field, Seg } from './QadsKit'
import type { PlanConcept } from '@/lib/qads/plan/model'
import { useStill } from './QadsShowcase'

type Language = 'cs' | 'en' | 'sk' | 'de'

interface Character { id: string; summary: string; status: string; imageUrl: string | null; createdAt: string }
interface UploadedPhoto { storagePath: string; signedUrl: string }

const LANGS: Language[] = ['cs', 'en', 'sk', 'de']
const LANG_NAME: Record<Language, string> = { cs: 'Czech', en: 'English', sk: 'Slovak', de: 'German' }
const DRAFT_KEY = 'qads:tiktoker:v1'
// A real Character ad (owner-supplied demo in public/qads/demo), shown until a character is picked.
const EXAMPLE = { src: '/qads/demo/branka-aplikace.mp4', poster: '/qads/demo/branka-aplikace.webp' }

const isReady = (c: Character) => c.status === 'completed' && !!c.imageUrl
const isFailed = (c: Character) => ['failed', 'nsfw', 'canceled'].includes(c.status)

export function QadsTiktoker({
  signedIn,
  agency,
  initialTraits,
  onSignIn,
  askShare,
  onStarted,
}: {
  signedIn: boolean
  agency: boolean
  /** From the website's launch panel; opens the builder when set. */
  initialTraits: CharacterTraits | null
  onSignIn: (returnTo: string) => void
  askShare: () => Promise<boolean | null>
  onStarted: (generationId: string, credits: number) => void
}) {
  const [characters, setCharacters] = useState<Character[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [building, setBuilding] = useState<boolean>(!!initialTraits)
  const [traits, setTraits] = useState<CharacterTraits>(initialTraits && Object.keys(initialTraits).length ? { ...DEFAULT_TRAITS, ...initialTraits } : DEFAULT_TRAITS)
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  const [photo, setPhoto] = useState<UploadedPhoto | null>(null)
  const [uploading, setUploading] = useState(false)
  const [productName, setProductName] = useState('')
  const [productDescription, setProductDescription] = useState('')
  const [seconds, setSeconds] = useState<number>(15)
  const [variants, setVariants] = useState(1)
  const [language, setLanguage] = useState<Language>('cs')
  const [submitting, setSubmitting] = useState(false)
  // Opened from a Plan concept: the video is linked to it so Plan can measure it.
  const [planConcept, setPlanConcept] = useState<PlanConcept | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const launch = isTiktokerLaunch()
  const charCost = characterCredits()
  const cost = useMemo(() => computeTiktokerCost(variants, seconds), [variants, seconds])
  const [daysLeft] = useState(() => Math.max(0, Math.ceil((Date.parse(TIKTOKER_LAUNCH.endsAt) - Date.now()) / 86_400_000)))

  // A draft survives the sign-in round trip (traits travel in the URL, the rest here).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY)
      if (!raw) return
      sessionStorage.removeItem(DRAFT_KEY)
      const d = JSON.parse(raw) as { note?: string; productName?: string; productDescription?: string; planConcept?: PlanConcept | null }
      if (d.note) setNote(d.note)
      if (d.planConcept && typeof d.planConcept.planId === 'string' && Number.isInteger(d.planConcept.index)) setPlanConcept(d.planConcept)
      if (d.productName) setProductName(d.productName)
      if (d.productDescription) setProductDescription(d.productDescription)
    } catch {}
  }, [])

  const loadCharacters = useCallback(async () => {
    const res = await fetch('/api/qads/characters').catch(() => null)
    if (!res?.ok) return [] as Character[]
    const list = ((await res.json()).characters ?? []) as Character[]
    setCharacters(list)
    return list
  }, [])

  useEffect(() => {
    if (!signedIn) return
    void loadCharacters().then(list => {
      const ready = list.find(isReady)
      setSelected(s => s ?? ready?.id ?? null)
      if (!list.length) setBuilding(true)
    })
  }, [signedIn, loadCharacters])

  // While a character is being drawn, check every few seconds; select it when it lands.
  const pending = characters.some(c => c.status === 'queued' || c.status === 'generating')
  useEffect(() => {
    if (!pending) return
    const t = setInterval(() => {
      void loadCharacters().then(list => {
        const fresh = list[0]
        if (fresh?.status === 'completed' && fresh.imageUrl) setSelected(fresh.id)
      })
    }, 4000)
    return () => clearInterval(t)
  }, [pending, loadCharacters])

  const returnTo = () => `/qads?mode=character&c=${traitsToParam(traits)}`
  const requireSignIn = () => {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ note, productName, productDescription, planConcept })) } catch {}
    onSignIn(returnTo())
  }

  const createCharacter = async () => {
    if (!signedIn) return requireSignIn()
    setError(null)
    setCreating(true)
    try {
      const res = await fetch('/api/qads/characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ traits, note, photoStoragePath: photo?.storagePath ?? null }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.code === 'insufficient_credits'
          ? `Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`
          : String(data.error ?? 'Could not create the character.'))
        return
      }
      setBuilding(false)
      await loadCharacters()
    } finally {
      setCreating(false)
    }
  }

  const upload = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    if (!signedIn) return requireSignIn()
    setError(null)
    setUploading(true)
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/qads/upload', { method: 'POST', body: fd }).catch(() => null)
    if (res?.ok) setPhoto(await res.json())
    else setError('Upload failed. Please try another photo.')
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }
  const addPhoto = () => (signedIn ? fileRef.current?.click() : requireSignIn())

  const selectedChar = characters.find(c => c.id === selected && isReady(c))
  // While the builder is open the user is making a new character: the video never goes out with
  // the one that happened to be picked before.
  const activeChar = building ? undefined : selectedChar
  const canGenerate = !!activeChar && !!photo && productName.trim().length > 0 && !submitting && !uploading
  const anyReady = characters.some(isReady)
  const missing = [!activeChar && (building ? 'create the character' : 'a character'), !photo && 'a product photo', !productName.trim() && 'the product name'].filter(Boolean) as string[]
  const stage: StageMode = building ? 'building' : selectedChar ? 'ready' : pending ? 'drawing' : 'example'

  const generate = async () => {
    if (!signedIn) return requireSignIn()
    if (!activeChar) return setError(building ? 'Create the character first, or pick one of yours.' : 'Pick or create a character first.')
    if (!photo) return setError('Add a photo of the product.')
    if (!productName.trim()) return setError('Name the product.')
    const share = await askShare()
    if (share === null) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await fetch('/api/qads/tiktoker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: productName.trim().slice(0, 120),
          productDescription: productDescription.trim().slice(0, 2000),
          photoStoragePaths: [photo.storagePath],
          characterId: activeChar.id,
          durationSeconds: seconds,
          variants,
          language,
          shareCommunity: share,
          planConcept,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.code === 'insufficient_credits'
          ? `Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`
          : String(data.error ?? 'Generation failed. Please try again.'))
        return
      }
      setPlanConcept(null)
      onStarted(data.generationId as string, Number(data.totalCredits ?? 0))
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="qz-box glass qc" aria-label="Character video">
      <div className="qc-grid">
        <CharacterStage
          mode={stage}
          character={selectedChar ?? null}
          traits={traits}
          note={note}
          photo={photo}
          productName={productName}
          mention={productDescription}
          seconds={seconds}
          variants={variants}
          language={language}
          uploading={uploading}
          onAddPhoto={addPhoto}
        />

        <div className="qc-side">
          <p className="qc-collab" aria-hidden="true"><b>Qads</b><i>×</i><span>Higgsfield</span></p>

          {/* ── 1 · who talks ── */}
          <div className="qk-step">
            <h3 className="qk-step-h"><span>1</span>Who talks</h3>
            <div className="qc-cast" role="listbox" aria-label="Your characters">
              {characters.map(c => {
                const ready = isReady(c)
                const failed = isFailed(c)
                const on = selected === c.id && ready && !building
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="option"
                    aria-selected={on}
                    className={'qc-card' + (ready ? '' : failed ? ' failed' : ' busy')}
                    disabled={!ready}
                    onClick={() => { setSelected(c.id); setBuilding(false) }}
                    title={c.summary}
                  >
                    {ready
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={c.imageUrl!} alt={c.summary} />
                      : <span className="qc-card-s">{failed ? 'Failed' : 'Drawing…'}</span>}
                    {on && <span className="qc-tick" aria-hidden="true"><Check /></span>}
                  </button>
                )
              })}
              <button type="button" className={'qc-card qc-new' + (building ? ' on' : '')} aria-expanded={building} aria-controls="qc-builder" onClick={() => setBuilding(b => !b)}>
                <Plus aria-hidden="true" />
                <span>New character</span>
              </button>
              {characters.length === 0 && !building && (
                <p className="qc-cast-hint">Build your own presenter from a few traits. AI draws them in about a minute, and you can reuse them in every video.</p>
              )}
            </div>

            <div id="qc-builder" className="qc-builder" data-open={building ? 'true' : 'false'} inert={!building}>
              <div className="qc-builder-in">
                <div className="qc-traits">
                  {CHARACTER_TRAITS.map(g => (
                    <div key={g.key} className="qc-trait">
                      <span className="qc-trait-l" id={`qc-t-${g.key}`}>{g.en}</span>
                      {g.key === 'hair_colour' ? (
                        <div className="qc-swatches" role="radiogroup" aria-labelledby={`qc-t-${g.key}`}>
                          {g.options.map(o => (
                            <button key={o.id} type="button" role="radio" aria-checked={traits[g.key] === o.id} className="qc-sw" title={o.en} onClick={() => setTraits(t => ({ ...t, [g.key]: o.id }))}>
                              <i style={{ background: HAIR_SWATCH[o.id] }} aria-hidden="true" />
                              <span>{o.en}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <Seg
                          label={g.en}
                          size="sm"
                          value={traits[g.key] ?? ''}
                          options={g.options.map(o => ({ id: o.id, label: o.en }))}
                          onChange={v => setTraits(t => ({ ...t, [g.key]: v }))}
                        />
                      )}
                    </div>
                  ))}
                </div>
                <label className="vh" htmlFor="qc-note">Anything else about the character (optional)</label>
                <input id="qc-note" className="qk-input" maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="Anything else? e.g. freckles, warm smile, glasses (optional)" />
                <div className="qc-builder-go">
                  {anyReady && <button type="button" className="qz-b" onClick={() => setBuilding(false)}>Cancel</button>}
                  <button type="button" className="qz-go" disabled={creating || pending} onClick={() => void createCharacter()}>
                    {creating ? 'Starting…' : pending ? 'Drawing…' : 'Create character'}
                    <span className="cr">{agency ? 'Included' : `${charCost} cr`}</span>
                    <span className="ar" aria-hidden="true"><ArrowRight /></span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ── 2 · the product ── */}
          <div className="qk-step">
            <h3 className="qk-step-h"><span>2</span>The product</h3>
            <div className="qc-product">
              {photo ? (
                <div className="qc-photo has">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.signedUrl} alt="Product photo" />
                  <button type="button" onClick={() => setPhoto(null)} aria-label="Remove the photo"><X /></button>
                </div>
              ) : (
                <button type="button" className="qc-photo" onClick={addPhoto} disabled={uploading} aria-label="Add a product photo">
                  <ImagePlus aria-hidden="true" />
                  <span>{uploading ? 'Uploading…' : 'Photo'}</span>
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={e => void upload(e.target.files)} />
              <div className="qc-fields">
                <label className="vh" htmlFor="qc-name">Product name</label>
                <input id="qc-name" className="qk-input" maxLength={120} value={productName} onChange={e => setProductName(e.target.value)} placeholder="Product name" />
                <label className="vh" htmlFor="qc-desc">What should the character mention? (optional)</label>
                <textarea id="qc-desc" className="qk-input qk-area" rows={2} maxLength={2000} value={productDescription} onChange={e => setProductDescription(e.target.value)} placeholder="What should they mention? e.g. lasts a week on one charge (optional)" />
              </div>
            </div>
          </div>

          {/* ── 3 · the video ── */}
          <div className="qk-step">
            <h3 className="qk-step-h"><span>3</span>The video</h3>
            <div className="qc-video">
              <Field label="Length">
                <Seg label="Length" value={seconds} onChange={setSeconds} options={TIKTOKER_DURATIONS.map(s => ({ id: s, label: `${s} s` }))} wide />
              </Field>
              <Field label="Versions" hint={variants > 1 ? 'two different takes' : undefined}>
                <Seg label="Versions" value={variants} onChange={setVariants} options={[{ id: 1, label: '1 video' }, { id: 2, label: '2 videos' }]} wide />
              </Field>
              <Field label="They speak" hint={LANG_NAME[language]}>
                <Seg label="Spoken language" value={language} onChange={setLanguage} options={LANGS.map(l => ({ id: l, label: l.toUpperCase(), title: LANG_NAME[l] }))} wide />
              </Field>
            </div>
          </div>
        </div>
      </div>

      <div className="qk-foot">
        <div className="qk-foot-t">
          {launch && (
            <p className="qc-offer"><Sparkles aria-hidden="true" />Launch offer · {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left at our cost — we earn nothing on it.</p>
          )}
          {signedIn && missing.length > 0 && !submitting && <p className="qc-need">Still needed: {missing.join(', ')}</p>}
          <p className="qk-fine">The character is AI-generated. Label the video as AI content when you post it (TikTok and Meta require it).</p>
        </div>
        <button type="button" className="qz-go" disabled={(signedIn && !canGenerate) || submitting} onClick={() => void generate()}>
          {submitting ? 'Writing…' : 'Make the video'}
          <span className="cr">{agency ? 'Included' : `${cost.totalCredits} cr`}</span>
          <span className="ar" aria-hidden="true"><ArrowRight /></span>
        </button>
      </div>
      {error && <p className="qz-err" role="alert">{error}</p>}
    </section>
  )
}

type StageMode = 'example' | 'building' | 'drawing' | 'ready'

/** The clip's stage: what goes into the video, live. Never a fake of the result — the example is a
 *  real Character ad, labelled as one; afterwards it shows the inputs (character, product, length,
 *  language), not a made-up frame. */
function CharacterStage({ mode, character, traits, note, photo, productName, mention, seconds, variants, language, uploading, onAddPhoto }: {
  mode: StageMode
  character: Character | null
  traits: CharacterTraits
  note: string
  photo: UploadedPhoto | null
  productName: string
  mention: string
  seconds: number
  variants: number
  language: Language
  uploading: boolean
  onAddPhoto: () => void
}) {
  const still = useStill()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (still) v.pause()
    else void v.play().catch(() => {})
  }, [still, mode])

  const group = (key: string) => CHARACTER_TRAITS.find(g => g.key === key)
  const label = (key: string) => group(key)?.options.find(o => o.id === traits[key as keyof CharacterTraits])?.en ?? ''
  const who = [label('gender'), label('age').toLowerCase()].filter(Boolean).join(', ')
  const looks = [label('aesthetic'), label('hair') && `${label('hair').toLowerCase()} hair`].filter(Boolean).join(' · ')
  const hair = traits.hair_colour ? HAIR_SWATCH[traits.hair_colour] : null
  const say = mention.trim()

  const caption = mode === 'example'
    ? 'Example · a character holds your product and talks about it'
    : mode === 'building'
      ? 'Your new character · drawn by AI in about a minute'
      : mode === 'drawing'
        ? 'Drawing your character…'
        : `${seconds} s · 9:16 · ${variants > 1 ? '2 videos' : '1 video'} · ${LANG_NAME[language]}`

  return (
    <div className="qc-stage" data-mode={mode}>
      <div className="qc-stage-in">
      <div className="qc-frame">
        {variants > 1 && mode !== 'example' && <span className="qc-ghost" aria-hidden="true" />}
        <div className="qc-screen">
          {mode === 'example' && (
            <>
              <video ref={videoRef} src={EXAMPLE.src} poster={EXAMPLE.poster} muted loop playsInline autoPlay={!still} preload="metadata" aria-hidden="true" />
              <span className="qc-badge">Example</span>
            </>
          )}

          {mode === 'ready' && character?.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="qc-face" src={character.imageUrl} alt={character.summary} />
          )}

          {mode === 'drawing' && (
            <div className="qc-draw" role="status">
              <span className="qc-spin" aria-hidden="true" />
              <b>Drawing your character…</b>
              <small>About a minute. It is picked as soon as it lands.</small>
            </div>
          )}

          {mode === 'building' && (
            <div className="qc-spec">
              <span className="qc-spec-k">New character</span>
              <b className="qc-spec-who">{who || 'Your character'}</b>
              {looks && <span className="qc-spec-l">{looks}</span>}
              {hair && <span className="qc-spec-hair"><i style={{ background: hair }} aria-hidden="true" />{label('hair_colour')}</span>}
              {note.trim() && <span className="qc-spec-note">“{note.trim().slice(0, 90)}”</span>}
            </div>
          )}

          {mode !== 'example' && (
            <>
              <span className="qc-rec" aria-hidden="true"><i />REC</span>
              <span className="qc-time" aria-hidden="true">0:{String(seconds).padStart(2, '0')}</span>
              <div className="qc-low">
                {photo ? (
                  <span className="qc-prod">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.signedUrl} alt="" />
                    <b>{productName.trim() || 'Your product'}</b>
                  </span>
                ) : (
                  <button type="button" className="qc-prod add" onClick={onAddPhoto} disabled={uploading}>
                    <ImagePlus aria-hidden="true" />
                    <b>{uploading ? 'Uploading…' : 'Add the product'}</b>
                  </button>
                )}
                <p className="qc-say">
                  <small>Speaks {LANG_NAME[language]}</small>
                  {say ? <>“{say.length > 110 ? say.slice(0, 108).trimEnd() + '…' : say}”</> : 'Claude writes what they say from your photo.'}
                </p>
              </div>
            </>
          )}
        </div>
      </div>
      <p className="qc-stage-n" aria-live="polite">{caption}</p>
      </div>
    </div>
  )
}
