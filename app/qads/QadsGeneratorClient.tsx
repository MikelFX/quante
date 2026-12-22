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

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { ArrowRight, AtSign, ChevronDown, Image as ImageIcon, ImagePlus, Plus, SlidersHorizontal, Video, X } from 'lucide-react'
import '@ad/ui/styles/assetra.css'
import '../(site)/site.css'
import { QuanteHeader } from '../(site)/_components/quante/QuanteHeader'
import { LangMemo } from '../(site)/_components/quante/LangMemo'
import type { QuanteLang } from '@/lib/quante-lang'
import type { SiteLang } from '@/lib/site-lang'
import { QuanteFooter } from '../(site)/_components/quante/QuanteFooter'
import { PromoBar } from '../(site)/_components/quante/PromoBar'
import { HranaLight } from '../(site)/_components/HranaLight'
import { isCreditPromoActive } from '@/lib/credit-packs'
import { QADS_STYLES, type QadsStyleId } from '@/lib/qads/styles'
import { computeGeneratorCost, type HiggsfieldOutputKind, type VideoQuality } from '@/lib/qads/pricing'
import { AGENCY_FAIR_USE, CREDIT_COSTS } from '@/lib/config'
import { QadsCommunityWall } from './QadsCommunityWall'
import { QadsStyleGallery, STYLE_THUMB, useStill } from './QadsShowcase'
import { QadsHeroPhoto, QadsHeroSub, QadsHowItWorks, QadsModelStrip } from './QadsHome'
import { QadsTiktoker } from './QadsTiktoker'
import { QadsPlan } from './QadsPlan'
import { traitsFromParam, traitsToParam, type CharacterTraits } from '@/lib/qads/tiktoker'
import { adDraft, characterDraft, type PlanAd, type PlanConcept, type PlanInput } from '@/lib/qads/plan/model'
import type { MusicBed, VoiceLanguage } from '@/lib/qads/voice/model'
import { useQadsVoices, VoiceOptions } from './QadsVoice'
import { HistoryPanel, ResultsPanel, ResultsPending, type Format, type GenerationDetail, type GenerationSummary, type Language } from './QadsResults'
import { Field, Seg } from './QadsKit'
import './qads.css'
import './qads-panels.css'
import './qads-home.css'
import '@ad/ui/styles/hrana.css'
import '@ad/ui/styles/hrana-app.css'
import './qads-hrana.css'

// ─── Types ──────────────────────────────────────────────────────────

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
  /** Opened from a Plan concept: the ad is linked to it so Plan can measure it (lib/qads/plan/results). */
  planConcept?: PlanConcept | null
}

interface StoreProduct { id: string; name: string; description: string; images: string[] }
interface StoreProject { projectId: string; projectName: string; products: StoreProduct[]; brandPhotos?: string[] }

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
// The glide of the page when the mode changes.
const GLIDE_MS = 520
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

const TIKTOKER_DRAFT_KEY = 'qads:tiktoker:v1'

// ─── Component ──────────────────────────────────────────────────────

export function QadsGeneratorClient({ locale = 'en', navLang = locale }: { locale?: QuanteLang; navLang?: SiteLang } = {}) {
  const { isSignedIn, isLoaded } = useUser()
  const cs = locale === 'cs'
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
  // The panels under the switch differ in height, so changing the mode moves what follows. The page
  // glides there instead of jumping (transform only).
  const still = useStill()
  const mainRef = useRef<HTMLElement | null>(null)
  const switchRef = useRef<HTMLDivElement | null>(null)
  const glideFrom = useRef<number | null>(null)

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
    if (next !== mode && !still) {
      glideFrom.current = switchRef.current?.getBoundingClientRect().top ?? null
    }
    setMode(next)
    const url = new URL(window.location.href)
    url.searchParams.delete('c')
    url.searchParams.delete('project')
    if (next === 'tiktoker') url.searchParams.set('mode', 'character')
    else if (next === 'plan') url.searchParams.set('mode', 'plan')
    else url.searchParams.delete('mode')
    window.history.replaceState(null, '', url.pathname + url.search)
  }

  // Before paint: where the switch stood → where it stands now, played back as one glide of the
  // page.
  useBeforePaint(() => {
    const from = glideFrom.current
    glideFrom.current = null
    const main = mainRef.current, sw = switchRef.current
    if (from === null || !main || !sw || typeof main.animate !== 'function') return
    const d = from - sw.getBoundingClientRect().top
    if (Math.abs(d) < 2) return
    const timing = { duration: GLIDE_MS, easing: 'cubic-bezier(.2, .85, .25, 1)' }
    main.animate([{ transform: `translate3d(0, ${d}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }], timing)
  }, [mode])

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
  const makeAdFromPlan = (ad: PlanAd, projectId: string, language: PlanInput['language'], concept: PlanConcept | null) => {
    const product = planProduct(projectId, ad.product)
    setForm({ ...DEFAULT_FORM, ...adDraft(ad, projectId, language, product?.description ?? '', concept) } as FormState)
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
  const makeCharacterFromPlan = (traits: CharacterTraits, ad: PlanAd | null, projectId: string, concept: PlanConcept | null) => {
    try {
      if (ad) sessionStorage.setItem(TIKTOKER_DRAFT_KEY, JSON.stringify(characterDraft(ad, planProduct(projectId, ad.product)?.description ?? '', concept)))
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
          planConcept: form.planConcept ?? null,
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
      // One ad per concept hand-off: a later Generate from the same form is the owner's own ad.
      if (form.planConcept) setForm(prev => ({ ...prev, planConcept: null }))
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
    // „Hrana“ in glass (owner 2026-12-12: „teď do té samé grafiky UI uděláme i Qads“): the look of the
    // Quante pages — .ad.hr is the studio and the glass (packages/ui/styles/hrana.css), .ad-q its green,
    // .qzh the Qads panels in it (qads-hrana.css). CLAUDE.md §13zs.
    <div className="ad hr qz-root" id="top" lang={locale}>
    <div className="ad-q hq qnt-public qp-dark qz qzh" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <HranaLight />
      <PromoBar locale={navLang} initial={isCreditPromoActive()} />
      {/* the Quante overview's own bar, in the visitor's language (lib/quante-lang.ts) */}
      <QuanteHeader locale={navLang} />
      <LangMemo lang={navLang} />

      <main ref={mainRef} style={{ flex: 1, padding: '0 1.25rem', width: '100%' }}>
        {/* The homepage hero (owner 2026-12-09): the presenter of our own Qads ad behind the headline, the
            models under it, the live composer on top of the photo and the models' strip below. */}
        <div className="qh" data-mode={mode}>
        <QadsHeroPhoto locale={locale} />
        <header className="qz-hero">
          {/* Owner 2026-12-16: „čistý a hezký vzhled a ne tolik textu a sekcí na sebe“ — kicker, headline, one
              sentence; no slab, no chips, no ticks. The models are named once, in the strip under the composer. */}
          {/* The product's name as the kicker, the claim as the page's heading — plain text, polished. */}
          <p className="qz-word"><span className="qz-word-px" aria-hidden="true" />Qads<span className="qz-word-by">{locale === 'cs' ? 'reklamy od Quante' : 'ads by Quante'}</span></p>
          {locale === 'cs'
            ? (mode === 'ads'
              ? <h1 className="qz-h1">Reklama z <em>jedné fotky.</em></h1>
              : mode === 'plan'
                ? <h1 className="qz-h1">Další reklamy, <em>naplánované.</em></h1>
                : <h1 className="qz-h1">Váš produkt <em>v podání tvůrce.</em></h1>)
            : (mode === 'ads'
              ? <h1 className="qz-h1">An ad from <em>one photo.</em></h1>
              : mode === 'plan'
                ? <h1 className="qz-h1">Your next ads, <em>planned.</em></h1>
                : <h1 className="qz-h1">Your product, <em>told by a creator.</em></h1>)}
          <QadsHeroSub locale={locale} mode={mode} />
        </header>

        <div ref={switchRef} className="qt-switch three" role="tablist" aria-label={locale === 'cs' ? 'Co vytvořit' : 'What to make'}>
          <span className="qt-switch-glide" data-mode={mode} aria-hidden="true" />
          <button type="button" role="tab" aria-selected={mode === 'ads'} onClick={() => switchMode('ads')}>{locale === 'cs' ? 'Reklama' : 'Ad'}</button>
          <button type="button" role="tab" aria-selected={mode === 'tiktoker'} onClick={() => switchMode('tiktoker')}>
            Character
          </button>
          <button type="button" role="tab" aria-selected={mode === 'plan'} onClick={() => switchMode('plan')}>
            {locale === 'cs' ? 'Plán' : 'Plan'} <span className="qt-new-badge">{locale === 'cs' ? 'Nové' : 'New'}</span>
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
          className={'qz-box glass hr-edge spot' + (dragOver ? ' drag' : '')}
          aria-label="Create an ad"
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false) }}
          onDrop={e => { e.preventDefault(); setDragOver(false); void handleUpload(e.dataTransfer?.files ?? null) }}
        >
          {form.photos.length === 0 ? (
            <button type="button" className="qz-drop" onClick={addPhoto} disabled={uploading}>
              <span className="qz-drop-ic" aria-hidden="true"><ImagePlus /></span>
              <span className="qz-drop-t">{uploading ? (cs ? 'Nahrávám…' : 'Uploading…') : (cs ? 'Přidejte fotku produktu' : 'Add a product photo')}</span>
              <span className="qz-drop-s">{cs ? 'nebo ji sem přetáhněte' : 'or drag it here'}</span>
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
              placeholder={cs
                ? (form.productName ? 'Chcete něco doplnit? (nepovinné)' : 'Popište reklamu (nepovinné)')
                : (form.productName ? 'Anything to add? (optional)' : 'Describe the ad (optional)')}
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
              <button type="button" aria-pressed={form.outputTypes.includes('image')} onClick={() => toggleOutput('image')}><ImageIcon aria-hidden="true" />{cs ? 'Fotka' : 'Photo'}</button>
            </div>
            <button type="button" className="qz-b qz-set" aria-expanded={showOptions} aria-controls="qz-opts" onClick={() => setShowOptions(v => !v)}>
              <SlidersHorizontal aria-hidden="true" />
              <span className="vh">Options: </span>
              <span className="qz-set-t">{optionsSummary}</span>
              <ChevronDown className="dn" aria-hidden="true" />
            </button>

            <button type="button" className="qz-go" disabled={(isSignedIn && !canSubmit) || submitting} onClick={() => void handleSubmit()} title={isLoaded && !isSignedIn ? 'Sign in and generate' : undefined}>
              {submitting ? (cs ? 'Spouštím…' : 'Starting…') : (cs ? 'Vytvořit' : 'Generate')}
              {isLoaded && !isSignedIn && !submitting && <span className="vh"> (sign in first)</span>}
              <span className="cr">{agency ? (cs ? 'V ceně' : 'Included') : cs ? `${cost.totalCredits} kr.` : `${cost.totalCredits} cr`}</span>
              <span className="ar" aria-hidden="true"><ArrowRight /></span>
            </button>
          </div>

          {/* Secondary options stay folded away; the defaults (video + photo, 9:16, Lifestyle) just work.
              Every choice shows what it does: format shapes, style stills, voices you can hear. */}
          {showOptions && (
            <div id="qz-opts" className="qz-opts qk-opts">
              <Field label="Formats" hint="one or more">
                <div className="qk-tiles fmt">
                  {FORMATS.map(f => (
                    <button key={f.id} type="button" className="qk-tile" aria-pressed={form.formats.includes(f.id)} onClick={() => toggleFormat(f.id)}>
                      <span className="qk-shape" aria-hidden="true"><i style={{ aspectRatio: f.id.replace(':', ' / ') }} /></span>
                      <b>{f.id}</b>
                      <small>{f.note}</small>
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Style">
                <div className="qk-tiles sty" role="radiogroup" aria-label="Style">
                  {QADS_STYLES.map(st => (
                    <button key={st.id} type="button" role="radio" className="qk-tile pic" aria-checked={form.style === st.id} title={st.description} onClick={() => setForm(prev => ({ ...prev, style: st.id }))}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span className="qk-pic"><img src={STYLE_THUMB[st.id]} alt="" loading="lazy" decoding="async" /></span>
                      <b>{st.label.split(' / ')[0]}</b>
                    </button>
                  ))}
                </div>
              </Field>
              {wantsVideo && (
                <div className="qk-two">
                  <Field label="Video quality">
                    <div className="qk-tiles q2" role="radiogroup" aria-label="Video quality">
                      <button type="button" role="radio" className="qk-tile row" aria-checked={form.videoQuality === 'preview'} onClick={() => setForm(prev => ({ ...prev, videoQuality: 'preview' }))}>
                        <b>Preview 720p</b><small>Cheap draft first — make the 1080p final of the one you like</small>
                      </button>
                      <button type="button" role="radio" className="qk-tile row" aria-checked={form.videoQuality === 'final'} onClick={() => setForm(prev => ({ ...prev, videoQuality: 'final' }))}>
                        <b>Final 1080p</b><small>Straight to the sharp version</small>
                      </button>
                    </div>
                  </Field>
                  <Field label="Length">
                    <Seg label="Video length" value={form.videoDurationSeconds} onChange={v => setForm(prev => ({ ...prev, videoDurationSeconds: v }))} options={DURATIONS.map(d => ({ id: d, label: `${d} s` }))} wide />
                  </Field>
                </div>
              )}
              <div className="qk-two">
                <Field label="Versions of each format">
                  <Seg label="Versions of each format" value={form.variantsPerFormat} onChange={v => setForm(prev => ({ ...prev, variantsPerFormat: v }))} options={VARIANTS.map(n => ({ id: n, label: `×${n}` }))} wide />
                </Field>
                <Field label={wantsVideo ? 'Language' : 'Copy language'}>
                  <Seg label="Language" value={form.language} onChange={v => setForm(prev => ({ ...prev, language: v }))} options={LANGS.map(l => ({ id: l.id, label: l.id.toUpperCase(), title: l.label }))} wide />
                </Field>
              </div>
              {wantsVideo && isSignedIn && (
                <Field label="Voice-over" hint="tap ▶ to hear">
                  <VoiceOptions
                    info={voices}
                    language={form.language as VoiceLanguage}
                    voiceId={voiceId}
                    music={form.music}
                    onChange={n => setForm(prev => ({ ...prev, voiceId: n.voiceId, music: n.music }))}
                    captions={form.captions}
                    onCaptions={on => setForm(prev => ({ ...prev, captions: on }))}
                    photo={form.photos[0]?.signedUrl ?? null}
                  />
                </Field>
              )}
            </div>
          )}
        </section>

        <p className="qz-under">
          {agency
            ? (cs
              ? `V ceně Agency · ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s videa a ${AGENCY_FAIR_USE.qadsPhotosPerDay} fotek denně`
              : `Included in Agency · ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} s of video, ${AGENCY_FAIR_USE.qadsPhotosPerDay} photos a day`)
            : isLoaded && !isSignedIn && starterCovers
              ? (cs ? `${CREDIT_COSTS.welcome_grant} kreditů zdarma na začátek` : `${CREDIT_COSTS.welcome_grant} credits free to start`)
              : isSignedIn && balance !== null
                ? (cs
                  ? <>Zůstatek {balance} kr. · <Link href="/billing">Dobít</Link></>
                  : <>Balance {balance} cr · <Link href="/billing">Top up</Link></>)
                : null}
        </p>
        {(uploadError || submitError) && <p className="qz-err" role="alert">{uploadError ?? submitError}</p>}
        </>)}
        <QadsModelStrip locale={locale} />
        </div>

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
              ? <ResultsPending />
              : null}
        </section>

        {mode === 'ads' && <QadsHowItWorks locale={locale} />}

        {mode === 'ads' && (
          <QadsStyleGallery
            locale={locale}
            current={form.style}
            onUseStyle={pickStyle}
            onCharacter={() => { switchMode('tiktoker'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
          />
        )}
      </main>

      <QadsCommunityWall locale={locale} />

      {/* History sits under the wall; picking a past generation opens it in the results above. */}
      {isSignedIn && history.length > 0 && (
        <section className="qz-history" aria-label="Your generations">
          <HistoryPanel
            locale={locale}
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

      <QuanteFooter locale={navLang} />
    </div>
    </div>
  )
}

// ─── Sub-components ─────────────────────────────────────────────────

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
      <div className="qz-consent-box glass" role="dialog" aria-modal="true" aria-labelledby="qz-consent-h" aria-describedby="qz-consent-p">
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
