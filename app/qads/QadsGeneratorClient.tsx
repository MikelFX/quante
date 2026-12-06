'use client'

// /qads — ad videos and photos from a product photo. One minimal composer box: a big "Add a product
// photo" target, an optional text box (type @ to pick a product from your Quante store) and the
// Generate button with the exact credit price. Secondary options — output, formats, style, variants,
// video length, ad-copy language — are folded behind one "options" pill.
// Results follow below, then the community wall (QadsCommunityWall.tsx) and the history. Every
// Generate asks whether the finished outputs may go on that public wall (ShareConsent).
//
// Auth flow: the box can be filled in signed out. Adding a photo or Generate saves the draft to
// sessionStorage and goes to /login?redirect_url=/qads; after sign-in the draft is restored and
// the visitor clicks once more. Qgent in the Studio hands over a partial draft the same way
// (product, description, store, language).
//
// A switch above the box picks the mode: "Ad" (this composer), "Character" (QadsTiktoker.tsx —
// an AI character talks about the product) or "Plan" (QadsPlan.tsx — a growth plan for one store:
// personas, competitor research, ad concepts, posting calendar; each concept opens Ad or Character
// prefilled). /qads?mode=character[&c=<traits>] opens Character (the website's launch panel links
// there), /qads?mode=plan[&project=<id>] opens Plan (the Dashboard's store cards link there).

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { ArrowRight, AtSign, ChevronDown, Image as ImageIcon, ImagePlus, Plus, SlidersHorizontal, Video, X } from 'lucide-react'
import { PublicNav } from '@/components/public/PublicNav'
import { SiteFooter } from '@/components/SiteFooter'
import { QADS_STYLES, type QadsStyleId } from '@/lib/qads/styles'
import { computeGeneratorCost, creditsPerItem, videoQualityOfModel, isEditModel, type HiggsfieldOutputKind, type VideoQuality } from '@/lib/qads/pricing'
import { AGENCY_FAIR_USE, CREDIT_COSTS } from '@/lib/config'
import { ParticleMode } from '@ad/ui/particles'
import { QadsCommunityWall } from './QadsCommunityWall'
import { QadsHeroFan, QadsStyleGallery } from './QadsShowcase'
import { QadsTiktoker } from './QadsTiktoker'
import { QadsPlan } from './QadsPlan'
import { traitsFromParam, traitsToParam, type CharacterTraits } from '@/lib/qads/tiktoker'
import { adDraft, characterDraft, type PlanAd, type PlanInput } from '@/lib/qads/plan/model'
import type { MusicBed, VoiceLanguage } from '@/lib/qads/voice/model'
import { useQadsVoices, VoiceOptions, VoicePanel, type VoiceoverView } from './QadsVoice'
import { EditPanel, type EditPoint } from './QadsEditor'
import './qads.css'

// ─── Types ──────────────────────────────────────────────────────────

type Format = '9:16' | '4:5' | '1:1' | '16:9'
type Language = 'cs' | 'en' | 'sk' | 'de'

interface UploadedPhoto {
  storagePath: string
  signedUrl: string
  mimeType: string
  bytes: number
}

interface FormState {
  /** What the ad should show — the text box. */
  brief: string
  /** A product picked with @ (or handed over by Qgent); empty when none. */
  productName: string
  productDescription: string
  photos: UploadedPhoto[]
  outputTypes: HiggsfieldOutputKind[]
  formats: Format[]
  style: QadsStyleId
  variantsPerFormat: number
  videoDurationSeconds: number
  /** Ad video quality: a cheap 720p preview first, the 1080p final for the one you keep. */
  videoQuality: VideoQuality
  language: Language
  projectId: string | null
  /** Narrator on every video: a voice id, null = no voice, 'auto' = the first voice once loaded. */
  voiceId: string | null
  music: MusicBed
  /** With a voice: captions that follow it + the ad's call to action at the end (free). */
  captions: boolean
}

interface StoreProduct { id: string; name: string; description: string; images: string[] }
interface StoreProject { projectId: string; projectName: string; products: StoreProduct[]; brandPhotos?: string[] }

interface GenerationSummary {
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

interface GenerationItem {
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
}

interface AdCopy {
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

interface GenerationDetail {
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

// ─── Options ────────────────────────────────────────────────────────

const DEFAULT_FORM: FormState = {
  brief: '',
  productName: '',
  productDescription: '',
  photos: [],
  outputTypes: ['video', 'image'],
  formats: ['9:16'],
  style: 'lifestyle',
  variantsPerFormat: 1,
  videoDurationSeconds: 5,
  videoQuality: 'preview',
  language: 'cs',
  projectId: null,
  voiceId: 'auto',
  music: 'drive',
  captions: true,
}

const DRAFT_KEY = 'qads:draft:v1'
const SHARE_KEY = 'qads:share-last'

const FORMATS: Array<{ id: Format; note: string }> = [
  { id: '9:16', note: 'Stories, Reels, TikTok' },
  { id: '4:5', note: 'Instagram and Facebook feed' },
  { id: '1:1', note: 'Feed, store listings' },
  { id: '16:9', note: 'YouTube, web banners' },
]
const LANGS: Array<{ id: Language; label: string }> = [
  { id: 'cs', label: 'Czech' },
  { id: 'en', label: 'English' },
  { id: 'sk', label: 'Slovak' },
  { id: 'de', label: 'German' },
]
const DURATIONS = [5, 8, 10, 15, 20, 30] // Seedance 2.5 renders 4–30 s at 1080p
const VARIANTS = [1, 2, 3, 4]

/** Small swatch per style on the Style button — the design palette, not product imagery. */
const SWATCH: Record<QadsStyleId, string> = {
  lifestyle: 'radial-gradient(circle at 75% 20%, rgb(var(--q-acc-rgb) / .7), transparent 70%), var(--q-s2)',
  packshot: 'radial-gradient(circle, rgb(var(--q-ink-rgb) / .28), var(--q-s2) 72%)',
  cinematic: 'linear-gradient(180deg, rgb(var(--q-acc2-rgb) / .65), var(--q-bg))',
  ugc: 'repeating-linear-gradient(0deg, var(--q-line2) 0 1px, transparent 1px 5px), var(--q-s2)',
  minimal: 'radial-gradient(circle at 68% 32%, rgb(var(--q-acc2-rgb) / .75) 0 28%, var(--q-s1) 30%)',
}

const styleLabel = (id: QadsStyleId) => QADS_STYLES.find((s) => s.id === id)?.label ?? id

/** Product name for the ad copy when no product was picked: the first phrase of the brief. */
function nameFromBrief(brief: string): string {
  const first = brief.split('\n')[0].split(/(?<=[.!?])\s|\s[–—-]\s|:\s/)[0].trim()
  if (first.length <= 80) return first
  const cut = first.slice(0, 80)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).trim()
}

type MenuId = 'product'
type Mode = 'ads' | 'tiktoker' | 'plan'

const TIKTOKER_DRAFT_KEY = 'qads:tiktoker:v1'

// ─── Component ──────────────────────────────────────────────────────

export function QadsGeneratorClient() {
  const { isSignedIn, isLoaded } = useUser()
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [activeGenerationId, setActiveGenerationId] = useState<string | null>(null)
  const [detail, setDetail] = useState<GenerationDetail | null>(null)
  // Bumped after a successful per-item regenerate so polling restarts even when the
  // generation itself had already reached a terminal status.
  const [pollNonce, setPollNonce] = useState(0)
  const [history, setHistory] = useState<GenerationSummary[]>([])
  const [projects, setProjects] = useState<StoreProject[]>([])
  const [balance, setBalance] = useState<number | null>(null)
  // Agency plan: Qads included (no credits), behind a daily fair-use cap.
  const [agency, setAgency] = useState(false)
  const [menu, setMenu] = useState<MenuId | null>(null)
  const [showOptions, setShowOptions] = useState(false)
  const [askShare, setAskShare] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [mode, setMode] = useState<Mode>('ads')
  const [initialTraits, setInitialTraits] = useState<CharacterTraits | null>(null)
  // Bumped when Plan hands a draft to Character, so that composer re-mounts and reads it.
  const [tiktokerNonce, setTiktokerNonce] = useState(0)
  const [planProjectId, setPlanProjectId] = useState<string | null>(null)
  // Tiktoker asks the same share question; its answer resolves this promise.
  const [shareAsk, setShareAsk] = useState<((share: boolean | null) => void) | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const textRef = useRef<HTMLTextAreaElement | null>(null)
  const boxRef = useRef<HTMLElement | null>(null)
  const resultsRef = useRef<HTMLElement | null>(null)

  // Restore a draft: the form saved before login, or a partial one handed over by Qgent in the
  // Studio (product name, description, store, language) — merged over the defaults.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (raw) {
      try {
        const draft = JSON.parse(raw) as Partial<FormState>
        setForm({ ...DEFAULT_FORM, ...draft })
      } catch {}
      sessionStorage.removeItem(DRAFT_KEY)
    }
  }, [])

  // Grideet's "Open in Qads history": /qads?g=<generationId> opens that generation in the results
  // (the detail API answers only the owner's generations).
  useEffect(() => {
    if (!isSignedIn) return
    const g = new URLSearchParams(window.location.search).get('g')
    if (!g || !/^[0-9a-f-]{36}$/i.test(g)) return
    const t = setTimeout(() => {
      setActiveGenerationId(g)
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }, 0)
    return () => clearTimeout(t)
  }, [isSignedIn])

  // /qads?mode=character[&c=<traits>] — from the website's launch strip or a sign-in round trip
  // (mode=tiktoker, the working name, still works).
  // /qads?mode=plan[&project=<id>] — from the Dashboard's store cards.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('mode') === 'plan') {
      setMode('plan')
      const project = q.get('project')
      if (project && /^[0-9a-f-]{36}$/i.test(project)) setPlanProjectId(project)
      return
    }
    if (q.get('mode') !== 'character' && q.get('mode') !== 'tiktoker') return
    setMode('tiktoker')
    if (q.get('c')) setInitialTraits(traitsFromParam(q.get('c')))
  }, [])

  const switchMode = (next: Mode) => {
    setMode(next)
    const url = new URL(window.location.href)
    url.searchParams.delete('c')
    url.searchParams.delete('project')
    if (next === 'tiktoker') url.searchParams.set('mode', 'character')
    else if (next === 'plan') url.searchParams.set('mode', 'plan')
    else url.searchParams.delete('mode')
    window.history.replaceState(null, '', url.pathname + url.search)
  }

  // A style picked in the gallery: set it, bring the composer back into view and flash it.
  const pickStyle = (id: QadsStyleId) => {
    setForm(prev => ({ ...prev, style: id }))
    const box = boxRef.current
    if (!box) return
    box.scrollIntoView({ behavior: 'smooth', block: 'center' })
    box.classList.remove('flash')
    requestAnimationFrame(() => box.classList.add('flash'))
  }

  // ─── Plan → composers ──
  const planProduct = (projectId: string, name: string) =>
    projects.find(p => p.projectId === projectId)?.products.find(x => x.name.trim().toLowerCase() === name.trim().toLowerCase()) ?? null

  // "Make this ad": the Ad composer, prefilled; the store's own product photo is attached when it
  // has one in Quante storage (anything else — e.g. a stock photo URL — is left for the owner).
  const makeAdFromPlan = (ad: PlanAd, projectId: string, language: PlanInput['language']) => {
    const product = planProduct(projectId, ad.product)
    setForm({ ...DEFAULT_FORM, ...adDraft(ad, projectId, language, product?.description ?? '') } as FormState)
    setSubmitError(null)
    switchMode('ads')
    requestAnimationFrame(() => boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    const image = product?.images[0]
    if (!image) return
    setUploading(true)
    void fetch('/api/qads/upload/brand', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, url: image }),
    })
      .then(r => (r.ok ? r.json() : null))
      .then((photo: UploadedPhoto | null) => {
        if (photo?.storagePath) setForm(prev => (prev.projectId === projectId && prev.photos.length === 0 ? { ...prev, photos: [photo] } : prev))
      })
      .catch(() => {})
      .finally(() => setUploading(false))
  }

  // "Create a creator" / "Make with a creator": Character with the persona's traits; a concept
  // also hands over the product and the line to say.
  const makeCharacterFromPlan = (traits: CharacterTraits, ad: PlanAd | null, projectId: string) => {
    try {
      if (ad) sessionStorage.setItem(TIKTOKER_DRAFT_KEY, JSON.stringify(characterDraft(ad, planProduct(projectId, ad.product)?.description ?? '')))
    } catch {}
    setInitialTraits(Object.keys(traits).length ? traits : null)
    setTiktokerNonce(n => n + 1)
    setMode('tiktoker')
    const url = new URL(window.location.href)
    url.searchParams.delete('project')
    url.searchParams.set('mode', 'character')
    if (Object.keys(traits).length) url.searchParams.set('c', traitsToParam(traits))
    else url.searchParams.delete('c')
    window.history.replaceState(null, '', url.pathname + url.search)
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  }

  const askTiktokerShare = () => new Promise<boolean | null>(resolve => {
    setShareAsk(() => (share: boolean | null) => {
      setShareAsk(null)
      if (share !== null) { try { localStorage.setItem(SHARE_KEY, share ? '1' : '0') } catch {} }
      resolve(share)
    })
  })

  const onTiktokerStarted = (generationId: string, credits: number) => {
    setActiveGenerationId(generationId)
    setDetail(null)
    setBalance(b => (b === null ? b : Math.max(0, b - credits)))
    void fetch('/api/qads/generations').then(r => (r.ok ? r.json() : null)).then(d => { if (d) setHistory(d.generations ?? []) }).catch(() => {})
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  // Load history, products and the credit balance once signed in
  useEffect(() => {
    if (!isSignedIn) return
    void (async () => {
      try {
        const [genRes, projRes, balRes] = await Promise.all([
          fetch('/api/qads/generations'),
          fetch('/api/qads/products'),
          fetch('/api/credits/balance'),
        ])
        if (genRes.ok) setHistory((await genRes.json()).generations ?? [])
        if (projRes.ok) setProjects((await projRes.json()).projects ?? [])
        if (balRes.ok) {
          const b = (await balRes.json()) as { balance?: number | null; tier?: string }
          if (typeof b.balance === 'number') setBalance(b.balance)
          setAgency(b.tier === 'agency')
        }
      } catch {}
    })()
  }, [isSignedIn])

  // Poll active generation
  useEffect(() => {
    if (!activeGenerationId) return
    let stop = false
    let ticks = 0
    const tick = async () => {
      try {
        const res = await fetch(`/api/qads/generations/${activeGenerationId}`)
        if (!res.ok) return
        const data = (await res.json()) as GenerationDetail
        if (stop) return
        setDetail(data)
        ticks++
        // A regenerated item can be in flight while the generation row is already terminal —
        // keep polling for it, but bounded (~12 min) so a stuck item can't poll forever.
        const itemsPending = data.items.some(i => i.status === 'queued' || i.status === 'generating')
          || (data.voiceovers ?? []).some(v => v.status === 'pending' || v.status === 'working')
        const done = ['completed', 'partial', 'failed'].includes(data.generation.status) && (!itemsPending || ticks > 200)
        if (done) {
          // Refresh history so the row shows as done
          const listRes = await fetch('/api/qads/generations')
          if (listRes.ok) setHistory((await listRes.json()).generations ?? [])
          return
        }
        setTimeout(() => { if (!stop) void tick() }, 3500)
      } catch {}
    }
    void tick()
    return () => { stop = true }
  }, [activeGenerationId, pollNonce])

  // Open menus close on a click outside or Escape.
  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => {
      // Clicks inside an open list or on a menu button are handled there.
      if (!(e.target instanceof Element) || !e.target.closest('.qz-pop, .qz-menu > button')) setMenu(null)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menu])

  // Voices: the narrator is on by default (the first voice) once the list is in.
  const voices = useQadsVoices(!!isSignedIn)
  const voiceId = form.voiceId === 'auto' ? (voices?.configured ? (voices.voices[0]?.id ?? null) : null) : form.voiceId
  const voiceOn = !!voiceId && form.outputTypes.includes('video')

  // ── Derived ──
  const cost = useMemo(() => computeGeneratorCost({
    outputTypes: form.outputTypes,
    formats: form.formats,
    variantsPerFormat: form.variantsPerFormat,
    videoDurationSeconds: form.videoDurationSeconds,
    videoQuality: form.videoQuality,
    voice: voiceOn,
  }), [form.outputTypes, form.formats, form.variantsPerFormat, form.videoDurationSeconds, form.videoQuality, voiceOn])
  // "Your first N credits are free — enough for a video and a photo" only while that is true.
  const starterCovers = useMemo(() => computeGeneratorCost({ outputTypes: ['video', 'image'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: 5 }).totalCredits <= CREDIT_COSTS.welcome_grant, [])
  const wantsVideo = form.outputTypes.includes('video')
  const canSubmit = form.photos.length > 0 && form.formats.length > 0 && form.outputTypes.length > 0 && !uploading
  const pickedProject = form.projectId ? projects.find(p => p.projectId === form.projectId) : undefined

  const toggleMenu = (id: MenuId) => setMenu(m => (m === id ? null : id))

  // ── Handlers ──
  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    if (!isSignedIn) {
      persistDraftAndSignIn(form)
      return
    }
    setUploadError(null)
    setUploading(true)
    const room = 4 - form.photos.length
    const list = Array.from(files).slice(0, Math.max(0, room))
    const newPhotos: UploadedPhoto[] = []
    for (const file of list) {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/qads/upload', { method: 'POST', body: fd })
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'upload_failed' }))
        setUploadError(String(data.error ?? 'Upload failed'))
        break
      }
      newPhotos.push(await res.json())
    }
    setForm(prev => ({ ...prev, photos: [...prev.photos, ...newPhotos].slice(0, 4) }))
    setUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // A photo from the picked store's brand kit: the server copies it into qads-inputs.
  const addBrandPhoto = async (url: string) => {
    if (!form.projectId || form.photos.length >= 4) return
    setUploadError(null)
    setUploading(true)
    try {
      const res = await fetch('/api/qads/upload/brand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: form.projectId, url }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setUploadError(String(data.error ?? 'Upload failed')); return }
      setForm(prev => ({ ...prev, photos: [...prev.photos, data as UploadedPhoto].slice(0, 4) }))
    } catch {
      setUploadError('Upload failed — check your connection.')
    } finally {
      setUploading(false)
    }
  }

  const addPhoto = () => {
    if (isLoaded && !isSignedIn) {
      persistDraftAndSignIn(form)
      return
    }
    fileInputRef.current?.click()
  }

  // Generate asks first whether the results may go on the public community wall.
  const handleSubmit = () => {
    if (!isSignedIn) {
      persistDraftAndSignIn(form)
      return
    }
    if (form.photos.length === 0) {
      setSubmitError('Add at least one photo of the product.')
      return
    }
    if (!submitting) setAskShare(true)
  }

  const startGeneration = async (shareCommunity: boolean) => {
    setAskShare(false)
    try { localStorage.setItem(SHARE_KEY, shareCommunity ? '1' : '0') } catch {}
    // The ad copy needs a product name: the picked product, else the first phrase of the brief.
    const brief = form.brief.trim()
    const picked = form.productName.trim()
    const productName = (picked || nameFromBrief(brief) || 'Product').slice(0, 120)
    const productDescription = (picked ? [form.productDescription.trim(), brief].filter(Boolean).join('\n\n') : brief).slice(0, 2000)
    setSubmitError(null)
    setSubmitting(true)
    try {
      const res = await fetch('/api/qads/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName,
          productDescription,
          // Only storage paths are sent — the server signs them itself and ignores any
          // client-supplied URLs.
          photoStoragePaths: form.photos.map(p => p.storagePath),
          projectId: form.projectId,
          outputTypes: form.outputTypes,
          formats: form.formats,
          style: form.style,
          variantsPerFormat: form.variantsPerFormat,
          videoDurationSeconds: wantsVideo ? form.videoDurationSeconds : null,
          videoQuality: form.videoQuality,
          language: form.language,
          voice: voiceOn ? { voiceId, music: form.music, captions: form.captions } : null,
          shareCommunity,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data.code === 'insufficient_credits') {
          setSubmitError(`Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`)
        } else {
          setSubmitError(String(data.error ?? 'Generation failed. Please try again.'))
        }
        return
      }
      setActiveGenerationId(data.generationId as string)
      setDetail(null)
      setBalance(b => (b === null ? b : Math.max(0, b - cost.totalCredits)))
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  const pickProduct = (product: StoreProduct, projectId: string) => {
    // Name + description carry over; the store's photos live in another bucket, so the
    // visitor adds their own photo of the product.
    setForm(prev => {
      // Drop the "@" that opened the picker, if it is still there.
      const brief = prev.brief.replace(/(^|\s)@(?=\s|$)/, '$1').replace(/\s{2,}/g, ' ')
      return { ...prev, brief, projectId, productName: product.name, productDescription: product.description }
    })
    setMenu(null)
    textRef.current?.focus()
  }

  const clearProduct = () => setForm(prev => ({ ...prev, productName: '', productDescription: '', projectId: null }))

  const removePhoto = (idx: number) => {
    setForm(prev => ({ ...prev, photos: prev.photos.filter((_, i) => i !== idx) }))
  }

  const toggleFormat = (f: Format) => {
    setForm(prev => {
      const has = prev.formats.includes(f)
      const next = has ? prev.formats.filter(x => x !== f) : [...prev.formats, f]
      // At least one format.
      return { ...prev, formats: next.length ? FORMATS.map(x => x.id).filter(x => next.includes(x)) : prev.formats }
    })
  }

  const toggleOutput = (o: HiggsfieldOutputKind) => {
    setForm(prev => {
      const has = prev.outputTypes.includes(o)
      const next = has ? prev.outputTypes.filter(x => x !== o) : [...prev.outputTypes, o]
      // Never let the user empty the array — keep at least one.
      return { ...prev, outputTypes: next.length ? next : prev.outputTypes }
    })
  }

  const onBriefChange = (el: HTMLTextAreaElement) => {
    const v = el.value
    setForm(prev => ({ ...prev, brief: v }))
    // Grow with the text.
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 240) + 'px'
    // "@" at the start or after a space opens the product picker.
    const at = (el.selectionStart ?? v.length) - 1
    if (v[at] === '@' && (at === 0 || /\s/.test(v[at - 1]))) setMenu('product')
  }

  const formatLabel = form.formats.length > 1 ? `${form.formats[0]} +${form.formats.length - 1}` : form.formats[0]
  const optionsSummary = `${formatLabel} · ${styleLabel(form.style)}${wantsVideo ? (form.videoQuality === 'preview' ? ' · Preview' : ' · 1080p') : ''}${voiceOn ? (form.captions ? ' · Voice + captions' : ' · Voice') : ''}`

  // ─── Render ──
  return (
    <div className="qnt-public qp-dark qz" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* The website's dot grid (root ParticleField) behind the page, as on every AssetraDigital page. */}
      <ParticleMode mode="site" />
      <PublicNav />

      <main style={{ flex: 1, padding: '0 1.25rem', width: '100%' }}>
        <header className={'qz-hero' + (mode === 'ads' ? ' with-fan' : '')}>
          {mode === 'ads' && <QadsHeroFan />}
          {mode === 'ads'
            ? <h1 className="qz-h1">An ad from <em>one photo.</em></h1>
            : mode === 'plan'
              ? <h1 className="qz-h1">Your next ads, <em>planned.</em></h1>
              : <h1 className="qz-h1">Your product, <em>told by a creator.</em></h1>}
        </header>

        <div className="qt-switch three" role="tablist" aria-label="What to make">
          <span className="qt-switch-glide" data-mode={mode} aria-hidden="true" />
          <button type="button" role="tab" aria-selected={mode === 'ads'} onClick={() => switchMode('ads')}>Ad</button>
          <button type="button" role="tab" aria-selected={mode === 'tiktoker'} onClick={() => switchMode('tiktoker')}>
            Character
          </button>
          <button type="button" role="tab" aria-selected={mode === 'plan'} onClick={() => switchMode('plan')}>
            Plan <span className="qt-new-badge">New</span>
          </button>
        </div>

        {mode === 'plan' ? (
          <QadsPlan
            signedIn={!!isSignedIn}
            agency={agency}
            stores={projects.map(p => ({ projectId: p.projectId, projectName: p.projectName }))}
            initialProjectId={planProjectId}
            onSignIn={(returnTo) => { window.location.href = `/login?redirect_url=${encodeURIComponent(returnTo)}` }}
            onMakeAd={makeAdFromPlan}
            onMakeCharacter={makeCharacterFromPlan}
            onCharged={(credits) => setBalance(b => (b === null ? b : Math.max(0, b - credits)))}
          />
        ) : mode === 'tiktoker' ? (
          <QadsTiktoker
            key={`${initialTraits ? 'from-link' : 'plain'}-${tiktokerNonce}`}
            signedIn={!!isSignedIn}
            agency={agency}
            initialTraits={initialTraits}
            onSignIn={(returnTo) => { window.location.href = `/login?redirect_url=${encodeURIComponent(returnTo)}` }}
            askShare={askTiktokerShare}
            onStarted={onTiktokerStarted}
          />
        ) : (<>
        {/* ── Composer: one obvious start (the photo), an optional line of text, one button ── */}
        <section
          ref={boxRef}
          className={'qz-box' + (dragOver ? ' drag' : '')}
          aria-label="Create an ad"
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false) }}
          onDrop={e => { e.preventDefault(); setDragOver(false); void handleUpload(e.dataTransfer?.files ?? null) }}
        >
          {form.photos.length === 0 ? (
            <button type="button" className="qz-drop" onClick={addPhoto} disabled={uploading}>
              <span className="qz-drop-ic" aria-hidden="true"><ImagePlus /></span>
              <span className="qz-drop-t">{uploading ? 'Uploading…' : 'Add a product photo'}</span>
              <span className="qz-drop-s">or drag it here</span>
            </button>
          ) : (
            <div className="qz-att">
              {form.photos.map((p, i) => (
                <div key={p.storagePath} className="qz-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.signedUrl} alt={`Product photo ${i + 1}`} />
                  <button type="button" onClick={() => removePhoto(i)} aria-label={`Remove photo ${i + 1}`}><X /></button>
                </div>
              ))}
              {form.photos.length < 4 && (
                <button type="button" className="qz-add" onClick={addPhoto} disabled={uploading} aria-label="Add another photo">
                  <Plus aria-hidden="true" />
                  {uploading && <span className="vh">Uploading…</span>}
                </button>
              )}
            </div>
          )}
          {pickedProject && (pickedProject.brandPhotos?.length ?? 0) > 0 && form.photos.length < 4 && (
            <div className="qz-kit">
              <span className="qz-kit-h">From the {pickedProject.projectName} brand kit</span>
              <div className="qz-kit-row">
                {pickedProject.brandPhotos!.map(url => (
                  <button key={url} type="button" className="qz-kit-ph" disabled={uploading} onClick={() => void addBrandPhoto(url)} aria-label="Use this photo from the brand kit">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={e => void handleUpload(e.target.files)}
          />

          {form.productName && (
            <span className="qz-tag">
              <AtSign aria-hidden="true" />
              <span>{form.productName}</span>
              {pickedProject && <small>· {pickedProject.projectName}</small>}
              <button type="button" onClick={clearProduct} aria-label="Remove the picked product"><X /></button>
            </span>
          )}

          <div className="qz-menu">
            <label htmlFor="qz-brief" className="vh">What should the ad show? Optional. Type @ to pick a product from your store.</label>
            <textarea
              id="qz-brief"
              ref={textRef}
              className="qz-text"
              rows={1}
              maxLength={2000}
              value={form.brief}
              placeholder={form.productName ? 'Anything to add? (optional)' : 'Describe the ad (optional)'}
              onChange={e => onBriefChange(e.currentTarget)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  if (menu === 'product') return
                  void handleSubmit()
                }
              }}
            />
            {menu === 'product' && (
              <ProductMenu
                projects={projects}
                signedIn={!!isSignedIn}
                onPick={pickProduct}
                onSignIn={() => persistDraftAndSignIn(form)}
              />
            )}
          </div>

          <div className="qz-bar">
            <div className="qz-menu">
              <button type="button" className="qz-b ico" aria-label="Pick a product from your store" aria-haspopup="menu" aria-expanded={menu === 'product'} onClick={() => toggleMenu('product')}>
                <AtSign aria-hidden="true" />
              </button>
            </div>
            <div className="qz-seg" role="group" aria-label="Output">
              <button type="button" aria-pressed={wantsVideo} onClick={() => toggleOutput('video')}><Video aria-hidden="true" />Video</button>
              <button type="button" aria-pressed={form.outputTypes.includes('image')} onClick={() => toggleOutput('image')}><ImageIcon aria-hidden="true" />Photo</button>
            </div>
            <button type="button" className="qz-b qz-set" aria-expanded={showOptions} aria-controls="qz-opts" onClick={() => setShowOptions(v => !v)}>
              <SlidersHorizontal aria-hidden="true" />
              <span className="vh">Options: </span>
              {optionsSummary}
              <ChevronDown className="dn" aria-hidden="true" />
            </button>

            <button type="button" className="qz-go" disabled={(isSignedIn && !canSubmit) || submitting} onClick={() => void handleSubmit()} title={isLoaded && !isSignedIn ? 'Sign in and generate' : undefined}>
              {submitting ? 'Starting…' : 'Generate'}
              {isLoaded && !isSignedIn && !submitting && <span className="vh"> (sign in first)</span>}
              <span className="cr">{agency ? 'Included' : `${cost.totalCredits} cr`}</span>
              <span className="ar" aria-hidden="true"><ArrowRight /></span>
            </button>
          </div>

          {/* Secondary options stay folded away; the defaults (video + photo, 9:16, Lifestyle) just work. */}
          {showOptions && (
            <div id="qz-opts" className="qz-opts">
              <OptionRow label="Output">
                <Chip on={wantsVideo} onClick={() => toggleOutput('video')}><Video aria-hidden="true" />Video</Chip>
                <Chip on={form.outputTypes.includes('image')} onClick={() => toggleOutput('image')}><ImageIcon aria-hidden="true" />Photo</Chip>
              </OptionRow>
              <OptionRow label="Format">
                {FORMATS.map(f => (
                  <Chip key={f.id} on={form.formats.includes(f.id)} title={f.note} onClick={() => toggleFormat(f.id)}>{f.id}</Chip>
                ))}
              </OptionRow>
              <OptionRow label="Style">
                {QADS_STYLES.map(s => (
                  <Chip key={s.id} on={form.style === s.id} title={s.description} onClick={() => setForm(prev => ({ ...prev, style: s.id }))}>
                    <span className="qz-sw" style={{ background: SWATCH[s.id] }} aria-hidden="true" />{s.label}
                  </Chip>
                ))}
              </OptionRow>
              <OptionRow label="Variants">
                {VARIANTS.map(n => (
                  <Chip key={n} on={form.variantsPerFormat === n} onClick={() => setForm(prev => ({ ...prev, variantsPerFormat: n }))}>×{n}</Chip>
                ))}
              </OptionRow>
              {wantsVideo && (
                <OptionRow label="Quality">
                  <Chip on={form.videoQuality === 'preview'} title="A cheap 720p preview. Make the 1080p final of the one you like." onClick={() => setForm(prev => ({ ...prev, videoQuality: 'preview' }))}>Preview 720p</Chip>
                  <Chip on={form.videoQuality === 'final'} title="Straight to the 1080p final." onClick={() => setForm(prev => ({ ...prev, videoQuality: 'final' }))}>Final 1080p</Chip>
                </OptionRow>
              )}
              {wantsVideo && (
                <OptionRow label="Length">
                  {DURATIONS.map(s => (
                    <Chip key={s} on={form.videoDurationSeconds === s} onClick={() => setForm(prev => ({ ...prev, videoDurationSeconds: s }))}>{s} s</Chip>
                  ))}
                </OptionRow>
              )}
              <OptionRow label={wantsVideo ? 'Language' : 'Copy language'}>
                {LANGS.map(l => (
                  <Chip key={l.id} on={form.language === l.id} title={l.label} onClick={() => setForm(prev => ({ ...prev, language: l.id }))}>{l.id.toUpperCase()}</Chip>
                ))}
              </OptionRow>
              {wantsVideo && isSignedIn && (
                <OptionRow label="Voice">
                  <VoiceOptions
                    info={voices}
                    language={form.language as VoiceLanguage}
                    voiceId={voiceId}
                    music={form.music}
                    onChange={n => setForm(prev => ({ ...prev, voiceId: n.voiceId, music: n.music }))}
                    captions={form.captions}
                    onCaptions={on => setForm(prev => ({ ...prev, captions: on }))}
                  />
                </OptionRow>
              )}
            </div>
          )}
        </section>

        <p className="qz-under">
          {agency
            ? `Included in Agency · ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s of video, ${AGENCY_FAIR_USE.qadsPhotosPerDay} photos a day`
            : isLoaded && !isSignedIn && starterCovers
              ? `${CREDIT_COSTS.welcome_grant} credits free to start`
              : isSignedIn && balance !== null
                ? <>Balance {balance} cr · <Link href="/billing">Top up</Link></>
                : null}
        </p>
        {(uploadError || submitError) && <p className="qz-err" role="alert">{uploadError ?? submitError}</p>}
        </>)}

        {/* ── Results ── */}
        <section ref={resultsRef} className="qz-results" aria-live="polite">
          {detail
            ? <ResultsPanel
                detail={detail}
                activeGenerationId={activeGenerationId}
                agency={agency}
                onItemRegenerated={() => setPollNonce(n => n + 1)}
                onFinalStarted={(credits) => {
                  if (credits) setBalance(b => (b === null ? b : Math.max(0, b - credits)))
                  setPollNonce(n => n + 1)
                }}
                onVoiced={(credits) => {
                  if (credits) setBalance(b => (b === null ? b : Math.max(0, b - credits)))
                  setPollNonce(n => n + 1)
                }}
              />
            : activeGenerationId
              ? <div style={pendingCard}>Writing the prompts and ad copy, then generating. Results appear here as they finish.</div>
              : null}
        </section>

        {mode === 'ads' && (
          <QadsStyleGallery
            current={form.style}
            onUseStyle={pickStyle}
            onCharacter={() => { switchMode('tiktoker'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
          />
        )}
      </main>

      <QadsCommunityWall />

      {/* History sits under the wall; picking a past generation opens it in the results above. */}
      {isSignedIn && history.length > 0 && (
        <section className="qz-history" aria-label="Your generations">
          <HistoryPanel
            history={history}
            activeGenerationId={activeGenerationId}
            onSelect={(id) => {
              setActiveGenerationId(id)
              requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
            }}
            onShared={(id, share) => setHistory(h => h.map(g => (g.id === id ? { ...g, shareCommunity: share } : g)))}
          />
        </section>
      )}

      {askShare && <ShareConsent onAnswer={(share) => void startGeneration(share)} onCancel={() => setAskShare(false)} />}
      {shareAsk && <ShareConsent onAnswer={(share) => shareAsk(share)} onCancel={() => shareAsk(null)} />}

      <SiteFooter />
    </div>
  )
}

const pendingCard: CSSProperties = {
  padding: 18, borderRadius: 18, border: '1px solid var(--q-glass-border)',
  background: 'linear-gradient(180deg, var(--q-glass1), var(--q-glass2))', color: 'var(--q-fg2)', fontSize: 14,
}

// ─── Sub-components ─────────────────────────────────────────────────

/** One labelled row of choices in the folded options panel. */
function OptionRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="qz-row" role="group" aria-label={label}>
      <span className="qz-row-l" aria-hidden="true">{label}</span>
      <div className="qz-row-c">{children}</div>
    </div>
  )
}

function Chip({ on, onClick, title, children }: { on: boolean; onClick: () => void; title?: string; children: ReactNode }) {
  return <button type="button" className="qz-b" aria-pressed={on} title={title} onClick={onClick}>{children}</button>
}

function ProductMenu({ projects, signedIn, onPick, onSignIn }: { projects: StoreProject[]; signedIn: boolean; onPick: (p: StoreProduct, projectId: string) => void; onSignIn: () => void }) {
  return (
    <div className="qz-pop wide" role="menu" aria-label="Products from your stores" style={{ top: 'calc(100% - 6px)', left: 12 }}>
      {!signedIn ? (
        <div className="qz-pop-note">
          Sign in to pick a product from your Quante store.
          <br />
          <button type="button" className="qz-b" onClick={onSignIn}>Sign in</button>
        </div>
      ) : !projects.some(p => p.products.length > 0) ? (
        <div className="qz-pop-note">No products in your stores yet. Name the product in the text instead.</div>
      ) : (
        projects.filter(proj => proj.products.length > 0).map(proj => (
          <div key={proj.projectId}>
            <p className="qz-pop-h">{proj.projectName}</p>
            {proj.products.map(prod => (
              <button key={prod.id} type="button" role="menuitem" className="qz-opt" onClick={() => onPick(prod, proj.projectId)}>
                <AtSign className="ck" aria-hidden="true" style={{ opacity: 0.6 }} />
                <span>{prod.name}{prod.description && <small>{prod.description.length > 90 ? prod.description.slice(0, 88) + '…' : prod.description}</small>}</span>
              </button>
            ))}
          </div>
        ))
      )}
    </div>
  )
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

function ResultsPanel({ detail, activeGenerationId, agency, onItemRegenerated, onVoiced, onFinalStarted }: { detail: GenerationDetail; activeGenerationId: string | null; agency: boolean; onItemRegenerated: () => void; onVoiced: (credits: number) => void; onFinalStarted: (credits: number) => void }) {
  // Talking Character videos already speak; only Ad videos get a narrator.
  const voiceable = detail.generation.style !== 'tiktoker' && detail.generation.style !== 'character'
  // Everything but a Character sheet can be edited (lib/qads/edit).
  const editable = detail.generation.style !== 'character'
  const completedCount = detail.items.filter(i => i.status === 'completed').length
  const canZip = completedCount > 0
  const zipHref = activeGenerationId ? `/api/qads/generations/${activeGenerationId}/zip` : '#'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{
        padding: 18, borderRadius: 12, border: '1px solid var(--qp-line)',
        background: 'var(--qp-surface)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
      }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--qp-ink)' }}>{detail.generation.productName}</div>
          <div style={{ fontSize: 12, color: 'var(--qp-sub)', marginTop: 4 }}>
            {completedCount} / {detail.items.length} done · {detail.generation.status}
          </div>
        </div>
        <a
          href={canZip ? zipHref : undefined}
          onClick={e => { if (!canZip) e.preventDefault() }}
          style={{
            padding: '9px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700,
            background: canZip ? 'var(--qp-accent)' : 'var(--qp-line)',
            color: canZip ? 'var(--q-acc-ink)' : 'var(--qp-mut)',
            textDecoration: 'none', cursor: canZip ? 'pointer' : 'not-allowed',
          }}
        >
          Download all (ZIP)
        </a>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {bySlot(detail.items).map(item => {
          const edited = isEditModel(item.higgsfieldModel)
          const quality = item.kind === 'video' && !edited ? videoQualityOfModel(item.higgsfieldModel) : null
          // A finished preview offers its 1080p final — unless that final already exists or runs.
          const finalExists = detail.items.some(o => o.kind === 'video' && o.format === item.format && o.variantIdx === item.variantIdx
            && !isEditModel(o.higgsfieldModel) && videoQualityOfModel(o.higgsfieldModel) === 'final' && !['failed', 'nsfw', 'canceled'].includes(o.status))
          const seconds = Number(detail.generation.videoDurationSeconds ?? 0)
          const copy = detail.adCopy.find(c => c.format === item.format && c.variantIdx === item.variantIdx)
          const voiceovers = (detail.voiceovers ?? []).filter(v => v.itemId === item.id)
          return (
            <ItemCard
              key={item.id}
              item={item}
              copy={copy}
              generationId={activeGenerationId}
              onRegenerated={onItemRegenerated}
              quality={voiceable ? quality : null}
              finalOffer={voiceable && quality === 'preview' && item.status === 'completed' && !finalExists
                ? { credits: creditsPerItem('video', seconds, 'final'), agency, onStarted: onFinalStarted }
                : null}
              edited={edited}
              editOffer={editable && activeGenerationId ? { agency, onApplied: onFinalStarted } : null}
              voice={voiceable && !edited && item.kind === 'video' ? {
                voiceovers,
                seconds: Number(detail.generation.videoDurationSeconds ?? 0),
                language: (detail.generation.language ?? 'cs') as VoiceLanguage,
                productName: detail.generation.productName ?? '',
                agency,
                onDone: onVoiced,
              } : null}
            />
          )
        })}
      </div>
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
  onApplied: (credits: number) => void
}

interface FinalOffer {
  credits: number
  agency: boolean
  onStarted: (credits: number) => void
}

function ItemCard({ item, copy, generationId, onRegenerated, voice, quality, finalOffer, edited, editOffer }: { item: GenerationItem; copy?: AdCopy; generationId: string | null; onRegenerated: () => void; voice: ItemVoice | null; quality: VideoQuality | null; finalOffer: FinalOffer | null; edited: boolean; editOffer: EditOffer | null }) {
  // The newest finished voice-over is "the" video; the silent original stays one click away.
  const voiced = voice?.voiceovers.find(v => v.status === 'completed' && v.downloadUrl) ?? null
  const [showSilent, setShowSilent] = useState(false)
  const mediaUrl = voiced && !showSilent ? voiced.downloadUrl : item.downloadUrl
  // Editor: open panel, the spot the user marked on the picture, and the video's current time.
  const [editing, setEditing] = useState(false)
  const [picking, setPicking] = useState(false)
  const [point, setPoint] = useState<EditPoint | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const pickAt = (e: ReactMouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setPoint({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) })
    setPicking(false)
  }
  const [regenerating, setRegenerating] = useState(false)
  const [regenError, setRegenError] = useState<string | null>(null)
  const [copiedText, setCopiedText] = useState<string | null>(null)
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
          setRegenError('Your account is on a billing hold — contact support.')
        } else if (res.status === 402 || data.error === 'insufficient_credits') {
          setRegenError(`Not enough credits (${data.balance ?? '?'} / need ${data.needed ?? '?'}). Top up in Billing.`)
        } else if (res.status === 409) {
          setRegenError(data.error ?? 'This variant is already generating.')
        } else if (res.status === 429) {
          setRegenError(data.error ?? 'Rate limit reached — please try again later.')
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
  const makeFinal = async () => {
    if (!generationId || !finalOffer) return
    if (!finalOffer.agency && !confirm(`Render this ad in 1080p? ${finalOffer.credits} credits will be charged. The preview stays.`)) return
    setFinalizing(true)
    setRegenError(null)
    try {
      const res = await fetch(`/api/qads/generations/${generationId}/finalize-item`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.id }),
      })
      const data = await res.json().catch(() => ({})) as { error?: string; code?: string; balance?: number; needed?: number; credits?: number }
      if (!res.ok) {
        if (data.error === 'billing_hold' || data.code === 'billing_hold') setRegenError('Your account is on a billing hold — contact support.')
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
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedText(text)
      setTimeout(() => setCopiedText(null), 1500)
    } catch {}
  }
  return (
    <div style={{
      padding: 12, borderRadius: 10, border: '1px solid var(--qp-line)', background: 'var(--qp-surface)',
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      <div style={{ position: 'relative', aspectRatio: item.format.replace(':', '/'), background: 'var(--qp-bg-alt)', borderRadius: 6, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {item.status === 'completed' && mediaUrl ? (
          item.kind === 'video'
            ? <video key={mediaUrl} ref={videoRef} src={mediaUrl} controls muted={!voiced || showSilent} playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            /* eslint-disable-next-line @next/next/no-img-element */
            : <img src={mediaUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <StatusPill status={item.status} />
        )}
        {editing && picking && <div className="qz-ed-pick" onClick={pickAt} role="button" aria-label="Tap the spot to change" />}
        {editing && point && <span className="qz-ed-dot" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} aria-hidden="true" />}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--qp-mut)', fontFamily: 'var(--qp-mono)' }}>
        <span>
          {item.kind === 'image' ? 'PHOTO' : 'VIDEO'} · {item.format} · v{item.variantIdx + 1}
          {quality && <span className={'qz-q ' + quality}>{quality === 'preview' ? 'Preview 720p' : 'Final 1080p'}</span>}
          {edited && <span className="qz-q final">Edited</span>}
        </span>
        <span>{item.creditsCharged} cr.</span>
      </div>
      {item.status === 'completed' && item.downloadUrl && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <a href={mediaUrl ?? item.downloadUrl} download style={btnSmallPrimary()}>Download</a>
          {voiced?.plainUrl && !showSilent && (
            <a href={voiced.plainUrl} download style={btnSmallGhost()} title="The same video with the voice, without captions and the end card">No captions</a>
          )}
          {!edited && <button type="button" onClick={regenerate} disabled={regenerating} style={btnSmallGhost()}>{regenerating ? '…' : 'Regenerate'}</button>}
          {editOffer && generationId && (
            <button type="button" onClick={() => setEditing(v => !v)} style={btnSmallGhost()} aria-expanded={editing}>Edit</button>
          )}
          {voiced && (
            <button type="button" onClick={() => setShowSilent(v => !v)} style={btnSmallGhost()} aria-pressed={!showSilent}>
              {showSilent ? 'With voice' : 'Without voice'}
            </button>
          )}
        </div>
      )}
      {finalOffer && (
        <button type="button" className="qz-final" onClick={() => void makeFinal()} disabled={finalizing}>
          {finalizing ? 'Starting…' : 'Make the 1080p final'}
          <span className="cr">{finalOffer.agency ? 'Included' : `${finalOffer.credits} cr`}</span>
        </button>
      )}
      {editing && editOffer && generationId && item.status === 'completed' && (
        <EditPanel
          generationId={generationId}
          itemId={item.id}
          voiceoverId={voiced && !showSilent ? voiced.id : null}
          kind={item.kind === 'video' ? 'video' : 'image'}
          agency={editOffer.agency}
          point={point}
          picking={picking}
          onPick={() => setPicking(true)}
          onClearPoint={() => { setPoint(null); setPicking(false) }}
          currentTime={() => (videoRef.current ? Math.round(videoRef.current.currentTime * 10) / 10 : null)}
          onApplied={(credits) => { editOffer.onApplied(credits); setEditing(false) }}
          onClose={() => { setEditing(false); setPicking(false); setPoint(null) }}
        />
      )}
      {finalOffer && (
        <p className="qz-final-note">Same prompt and photo, rendered again in 1080p. The motion can differ a little from the preview.</p>
      )}
      {voice && generationId && item.status === 'completed' && (
        <VoicePanel
          generationId={generationId}
          itemId={item.id}
          seconds={voice.seconds}
          language={voice.language}
          suggested={copy?.voiceover ?? null}
          suggestedCta={copy?.cta ?? null}
          productName={voice.productName}
          voiceovers={voice.voiceovers}
          agency={voice.agency}
          onDone={voice.onDone}
        />
      )}
      {voice && item.status !== 'completed' && voice.voiceovers[0]?.status === 'pending' && (
        <div className="qv-state work" style={{ alignSelf: 'flex-start' }}>Voice-over follows when the video is ready</div>
      )}
      {(item.status === 'failed' || item.status === 'nsfw') && (
        <div style={{ fontSize: 11, color: 'var(--q-danger-text)' }}>{item.errorMessage ?? 'Failed'}</div>
      )}
      {(item.status === 'failed' || item.status === 'nsfw') && (
        <button type="button" onClick={regenerate} disabled={regenerating} style={btnSmallPrimary()}>{regenerating ? '…' : 'Try again'}</button>
      )}
      {regenError && (
        <div role="alert" style={{ fontSize: 11, color: 'var(--q-danger-text)' }}>{regenError}</div>
      )}
      {copy && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, borderTop: '1px solid var(--qp-line-soft)', paddingTop: 8 }}>
          <CopyRow label="Hook" text={copy.hook} copiedText={copiedText} onCopy={copyText} />
          <CopyRow label="Headline" text={copy.headline} copiedText={copiedText} onCopy={copyText} />
          <CopyRow label="Body" text={copy.primaryText} copiedText={copiedText} onCopy={copyText} />
          <CopyRow label="CTA" text={copy.cta} copiedText={copiedText} onCopy={copyText} />
        </div>
      )}
    </div>
  )
}

function CopyRow({ label, text, copiedText, onCopy }: { label: string; text: string; copiedText: string | null; onCopy: (t: string) => void }) {
  const copied = copiedText === text
  return (
    <button
      type="button"
      onClick={() => onCopy(text)}
      style={{
        display: 'flex', alignItems: 'flex-start', gap: 6, textAlign: 'left',
        padding: '4px 6px', borderRadius: 4, border: '1px solid transparent',
        background: copied ? 'rgb(var(--q-ok-rgb) / 0.10)' : 'transparent',
        color: 'var(--qp-ink)', cursor: 'pointer', fontSize: 11,
      }}
    >
      <span style={{ fontFamily: 'var(--qp-mono)', fontSize: 9.5, color: 'var(--qp-mut)', textTransform: 'uppercase', letterSpacing: '.06em', minWidth: 48 }}>{label}</span>
      <span style={{ flex: 1 }}>{text}</span>
      <span style={{ fontSize: 10, color: copied ? 'var(--q-ok-text)' : 'var(--qp-mut)' }}>{copied ? '✓' : '⧉'}</span>
    </button>
  )
}

function StatusPill({ status }: { status: GenerationItem['status'] }) {
  const label: Record<GenerationItem['status'], string> = {
    queued: 'Queued',
    generating: 'Generating',
    completed: 'Done',
    failed: 'Failed',
    nsfw: 'Rejected',
    canceled: 'Canceled',
  }
  const color: Record<GenerationItem['status'], string> = {
    queued: 'var(--qp-mut)',
    generating: 'var(--q-warn)',
    completed: 'var(--q-ok)',
    failed: 'var(--q-danger)',
    nsfw: 'var(--q-danger)',
    canceled: 'var(--qp-mut)',
  }
  return (
    <div style={{ fontSize: 11, color: color[status], fontFamily: 'var(--qp-mono)', letterSpacing: '.06em' }}>{label[status]}</div>
  )
}

function HistoryPanel({ history, activeGenerationId, onSelect, onShared }: { history: GenerationSummary[]; activeGenerationId: string | null; onSelect: (id: string) => void; onShared: (id: string, share: boolean) => void }) {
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
    <div style={{ padding: 16, borderRadius: 12, border: '1px solid var(--qp-line)', background: 'var(--qp-surface)' }}>
      <div style={{ fontFamily: 'var(--qp-mono)', fontSize: 11, color: 'var(--qp-mut)', textTransform: 'uppercase', letterSpacing: '.10em', marginBottom: 12 }}>
        History
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {history.map(g => {
          const active = g.id === activeGenerationId
          return (
            <div
              key={g.id}
              style={{
                borderRadius: 8,
                border: `1px solid ${active ? 'var(--qp-accent)' : 'var(--qp-line)'}`,
                background: active ? 'rgb(var(--q-acc-rgb) / 0.06)' : 'var(--qp-bg-alt)',
                display: 'flex', alignItems: 'center', gap: 8, paddingRight: 8,
              }}
            >
              <button
                type="button"
                onClick={() => onSelect(g.id)}
                style={{
                  flex: 1, minWidth: 0, padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                  border: 0, background: 'transparent', color: 'var(--qp-ink)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{g.productName}</div>
                  <div style={{ fontSize: 11, color: 'var(--qp-mut)', marginTop: 3 }}>
                    {new Date(g.createdAt).toLocaleDateString('en-US')} · {g.itemCounts.completed}/{g.itemCounts.total} · {g.status}
                  </div>
                </div>
                <span style={{ fontSize: 11, color: 'var(--qp-mut)', fontFamily: 'var(--qp-mono)' }}>{g.totalCredits} cr.</span>
              </button>
              <button
                type="button"
                className="qz-share-toggle"
                aria-pressed={!!g.shareCommunity}
                disabled={busy === g.id}
                onClick={() => void toggleShare(g)}
                title={g.shareCommunity ? 'On the community wall — click to take it down' : 'Private — click to share on the community wall'}
              >
                {g.shareCommunity ? 'Shared' : 'Private'}
              </button>
            </div>
          )
        })}
      </div>
      <p style={{ fontSize: 11, color: 'var(--qp-mut)', margin: '12px 0 0' }}>
        Older campaigns from the Studio (before the new generator) live in the <Link href="/dashboard" style={{ color: 'var(--qp-accent-deep)' }}>Dashboard</Link>.
      </p>
    </div>
  )
}

function btnSmallPrimary(): React.CSSProperties {
  return {
    padding: '6px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700,
    background: 'var(--qp-accent)', color: 'var(--q-acc-ink)', border: 'none', cursor: 'pointer',
    textDecoration: 'none',
  }
}
function btnSmallGhost(): React.CSSProperties {
  return {
    padding: '6px 10px', borderRadius: 6, fontSize: 11, fontWeight: 500,
    background: 'transparent', color: 'var(--qp-sub)', border: '1px solid var(--qp-line)', cursor: 'pointer',
  }
}

/** Asked on every Generate: may the finished photos and videos go on the community wall? */
function ShareConsent({ onAnswer, onCancel }: { onAnswer: (share: boolean) => void; onCancel: () => void }) {
  const firstRef = useRef<HTMLButtonElement | null>(null)
  // The last answer is offered first; the question is still asked every time.
  const [lastShared] = useState(() => {
    try { return localStorage.getItem(SHARE_KEY) === '1' } catch { return false }
  })
  useEffect(() => {
    firstRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCancel])
  const share = <button ref={lastShared ? firstRef : undefined} type="button" className="qz-go qz-consent-yes" onClick={() => onAnswer(true)}>Share to community</button>
  const keep = <button ref={lastShared ? undefined : firstRef} type="button" className="qz-b qz-consent-no" onClick={() => onAnswer(false)}>Keep private</button>
  return (
    <div className="qz-consent" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div className="qz-consent-box" role="dialog" aria-modal="true" aria-labelledby="qz-consent-h" aria-describedby="qz-consent-p">
        <button type="button" className="qz-consent-x" onClick={onCancel} aria-label="Cancel"><X aria-hidden="true" /></button>
        <p className="qz-consent-k">Community library</p>
        <h2 id="qz-consent-h">Share this ad with the Qads community?</h2>
        <p id="qz-consent-p">
          The finished photos and videos from this generation would appear on the public wall on this page.
          Your uploaded product photos are never shown. You can take them down anytime in your history.
        </p>
        <div className="qz-consent-actions">{lastShared ? <>{share}{keep}</> : <>{keep}{share}</>}</div>
      </div>
    </div>
  )
}

// ─── Persistence helpers ────────────────────────────────────────────

function persistDraftAndSignIn(form: FormState) {
  if (typeof window === 'undefined') return
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(form))
  window.location.href = `/login?redirect_url=${encodeURIComponent('/qads')}`
}
