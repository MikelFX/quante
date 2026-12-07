'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { CREDIT_COSTS, MAX_AUTO_FIX_ATTEMPTS } from '@/lib/config'
import { formatHostingBoth } from '@/lib/pricing'
import type { ShopManifest, Section } from '@/types/manifest'
import type { StoreProduct } from '@/types/store-code'
import { validGtin } from '@/lib/feeds/gtin'
import type { StoreHealthResult, HealthCheckItem } from '@/lib/store-health'
import { MerchantPanel } from './MerchantPanel'
import { CodeThemePanel } from './CodeThemePanel'
import { QgentPanel, type QgentApplied } from './QgentPanel'
import { VisualEditor } from './VisualEditor'
import { CatalogPanel } from './CatalogPanel'
import { MarketingPanel } from './MarketingPanel'
import { LanguagesPanel } from './LanguagesPanel'
import { THEME_MESSAGE_SOURCE, type themePreviewPayload } from '@/lib/store-theme-shared'
import {
  MessageCircle, Layers, Package, Paintbrush, Rocket,
  Monitor, Tablet, Smartphone, RotateCcw, ExternalLink, ChevronDown,
  GripVertical, Eye, EyeOff, Trash2, Plus, X,
  LayoutDashboard, ShoppingBag, ClipboardList, Settings2, ArrowLeft, TrendingUp, Share2, Users,
  Terminal, Wrench, CheckCircle, AlertCircle, Sparkles, RefreshCw, ScanSearch,
  MoreHorizontal, PenLine, Download,
} from 'lucide-react'
import { RevenueChart } from '@/components/admin/RevenueChart'
import DomainRegistrantForm from '@/components/public/DomainRegistrantForm'
import type { DomainRegistrant } from '@/lib/domain-registrant'
import {
  decidePollAction,
  phaseToStatusText,
  isJobStuck,
  type JobStatusPayload,
  type GenerationPhase,
} from '@/lib/generation-poll'

// ─── Types ───────────────────────────────────────────────────────────────────

interface ChangeSummary {
  changes: string[]
  prevVersionId: string | null
}

interface BuildError {
  filePath: string
  line: number
  message: string
}

interface LogLine {
  type: string
  text: string
  created: number
}

interface Message {
  role: 'user' | 'assistant'
  content: string
  type?: 'status' | 'error' | 'done'
  changeSummary?: ChangeSummary
}

interface VersionEntry {
  id: string
  version_no: number
  prompt: string
  created_at: string
}

type StreamEvent =
  | { type: 'status'; text: string }
  | { type: 'chunk'; text: string }
  | { type: 'text_chunk'; text: string }
  | { type: 'done'; reply?: string; projectId?: string; versionId?: string; deploymentId?: string; previewUrl?: string; summary?: string; droppedFiles?: unknown; droppedFileDetails?: unknown; warning?: unknown }
  | { type: 'error'; message: string }

interface HostingInfo {
  trialEndsAt: string | null
  subscribed: boolean
  subscriptionEndsAt: string | null
  cancelAtPeriodEnd: boolean
  suspendedAt: string | null
}

interface Props {
  projectId: string
  projectName: string
  storeUrl: string | null
  initialBalance: number
  hostingInfo: HostingInfo
  latestDeployment: { id: string; status: string; url: string | null; target?: string | null } | null
  isAgency?: boolean
  hasCodeVersion: boolean
  // Server-computed from lib/hosting/gate.ts (everLive && !canDeployProduction). When
  // passed it wins over the client-side estimate below.
  hostingPaused?: boolean
  // Server-computed (page.tsx): the store is live, may deploy to production and the
  // draft/publish migration has run — chat edits are staged drafts until Publish.
  draftMode?: boolean
  // Server-computed (page.tsx, hosting_trial_ends_at set = it went on Q-LIVE once). A
  // store that never did has no domain yet: the Studio shows its draft by the draft's
  // own URL (lib/hosting/draft-build.ts), never the not-yet-attached subdomain.
  everLive?: boolean
}

// GET /api/projects/[id]/publish
interface PublishState {
  draftPublishReady: boolean
  everLive: boolean
  canPublish: boolean
  reason?: string
  live: { versionId: string | null; versionNo: number | null; url: string | null } | null
  latest: { versionId: string; versionNo: number; createdAt: string; prompt: string | null } | null
  upToDate: boolean
  staged: { deploymentId: string | null; status: string | null; url: string | null; current: boolean } | null
}

// Mirrors PERIOD_END_GRACE_MS in lib/hosting/gate.ts.
const HOSTING_PERIOD_END_GRACE_MS = 48 * 60 * 60 * 1000

type StudioTab = 'chat' | 'preview' | 'logs' | 'sections' | 'products' | 'theme' | 'qgent' | 'publish'
type DesktopTab = 'chat' | 'sections' | 'products' | 'theme' | 'qgent' | 'publish'
type RightPanelTab = 'preview' | 'logs'
type AdminTab = 'dashboard' | 'products' | 'orders' | 'customers' | 'insights' | 'settings'

interface InsightCard {
  category: 'finance' | 'ux'
  severity: 'good' | 'suggestion' | 'warning'
  title: string
  body: string
}

interface StripeOrder {
  id: string; customerEmail: string; customerName: string
  amount: number; currency: string; status: string
  items: { name: string; qty: number; amount: number }[]
  createdAt: string
}

interface StoreOrder {
  id: string; orderNumber: string
  customerEmail: string; customerName: string; customerPhone: string | null
  amount: number; currency: string
  status: string; paymentStatus: string; paymentMethod: string
  shippingMethod: string | null
  zasilkovnaBranchId: string | null; zasilkovnaBranchCountry: string | null
  shippingCountry: string | null
  shippingAddress: Record<string, string> | null
  trackingCode: string | null; trackingUrl: string | null
  fulfillmentProvider: string | null; fulfillmentRef: string | null; fulfillmentStatus: string | null
  invoiceUrl: string | null; createdAt: string
}

interface CustomerRecord {
  email: string; name: string; phone: string | null
  orderCount: number; totalSpent: number; currency: string
  firstOrderAt: string; lastOrderAt: string
}

interface ProductDraft {
  id: string
  name: string
  description: string
  price: string
  compareAtPrice: string
  slug: string
  tags: string
  images: string[]
  available: boolean
  sku: string
  /** Product feeds: the maker's brand and the EAN barcode (code-gen stores only). */
  brand: string
  gtin: string
}

function toSlug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function emptyProduct(): ProductDraft {
  return { id: crypto.randomUUID(), name: '', description: '', price: '', compareAtPrice: '', slug: '', tags: '', images: [], available: true, sku: '', brand: '', gtin: '' }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function* readNdjsonStream(response: Response): AsyncGenerator<StreamEvent> {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      try { yield JSON.parse(line) as StreamEvent } catch {}
    }
  }
  if (buffer.trim()) {
    try { yield JSON.parse(buffer) as StreamEvent } catch {}
  }
}

// generate / iterate / fix may report AI-written files the server refused to store
// (filterAiStoreFiles). Shape is tolerated loosely: string[] or {path, reason}[]; absent → null.
function droppedFilesNotice(dropped: unknown): string | null {
  if (!Array.isArray(dropped) || dropped.length === 0) return null
  const items = dropped.slice(0, 12).map((d) => {
    if (typeof d === 'string') return d
    if (d && typeof d === 'object') {
      const { path, reason } = d as { path?: unknown; reason?: unknown }
      const p = typeof path === 'string' ? path : '(unknown file)'
      return typeof reason === 'string' && reason ? `${p} (${reason})` : p
    }
    return null
  }).filter((l): l is string => !!l)
  if (items.length === 0) return null
  const more = dropped.length > items.length ? ` …and ${dropped.length - items.length} more` : ''
  return `Some files the AI wrote were not saved because they are outside what a store may contain: ${items.join(', ')}.${more}`
}

// Image types /api/upload accepts (SVG is rejected server-side).
const UPLOAD_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/avif'
// Image types /api/quante/vision accepts.
const VISION_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'

// Account frozen after a payment dispute (users.billing_hold): every credit-spending route
// answers 402 { error, code: 'billing_hold' }. Always show it as the hold, never as a
// generic failure or "insufficient credits".
const BILLING_HOLD_NOTICE = 'Your account is on hold after a payment dispute, so credits can\'t be spent right now — contact support to resolve it.'
function serverErrorText(data: unknown, fallback: string): string {
  const d = (data && typeof data === 'object' ? data : {}) as { error?: unknown; message?: unknown; code?: unknown }
  if (d.code === 'billing_hold' || d.error === 'billing_hold') return BILLING_HOLD_NOTICE
  if (typeof d.error === 'string' && d.error) return d.error
  if (typeof d.message === 'string' && d.message) return d.message
  return fallback
}
function isBillingHoldText(text: string): boolean {
  return /account is on hold/i.test(text)
}

async function uploadErrorText(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => null) as { error?: string } | null
  return data?.error ?? fallback
}

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero', productGrid: 'Product grid', featureRow: 'Feature row',
  testimonials: 'Testimonials', richText: 'Rich text', banner: 'Banner',
  newsletter: 'Newsletter', gallery: 'Gallery', faq: 'FAQ',
  animations: 'Animations', customComponent: 'Custom',
}

function sectionSummary(section: Section): string {
  switch (section.type) {
    case 'hero': return section.props.headline.replace(/\n/g, ' ').slice(0, 48)
    case 'productGrid': return section.props.title || 'Product grid'
    case 'featureRow': return `${section.props.features.length} features${section.props.title ? ` · ${section.props.title}` : ''}`
    case 'testimonials': return `${section.props.items.length} reviews`
    case 'richText': return section.props.content.replace(/\n/g, ' ').slice(0, 48)
    case 'banner': return section.props.text.slice(0, 48)
    case 'newsletter': return section.props.title
    case 'gallery': return `${section.props.images.length} images`
    case 'faq': return `${section.props.items.length} items`
    case 'animations': return `${section.props.variant}${section.props.title ? ` · ${section.props.title}` : ''}`
    case 'customComponent': return `ref: ${section.ref}`
  }
}

function timeAgo(dateStr: string): string {
  const mins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function diffManifest(oldM: ShopManifest, newM: ShopManifest): string[] {
  const changes: string[] = []

  // Palette
  const paletteLabels: [keyof ShopManifest['design']['palette'], string][] = [
    ['bg', 'Background'], ['surface', 'Surface'], ['text', 'Text'],
    ['accent', 'Accent'], ['accentText', 'Accent text'], ['muted', 'Muted'], ['border', 'Border'],
  ]
  for (const [k, label] of paletteLabels) {
    if (oldM.design.palette[k] !== newM.design.palette[k])
      changes.push(`${label} → ${newM.design.palette[k]}`)
  }

  // Typography + shape
  if (oldM.design.typography.scale !== newM.design.typography.scale)
    changes.push(`Type scale → ${newM.design.typography.scale}`)
  if (oldM.design.typography.headingFont !== newM.design.typography.headingFont)
    changes.push(`Heading font → ${newM.design.typography.headingFont}`)
  if (oldM.design.typography.bodyFont !== newM.design.typography.bodyFont)
    changes.push(`Body font → ${newM.design.typography.bodyFont}`)
  if (oldM.design.radius !== newM.design.radius) changes.push(`Radius → ${newM.design.radius}`)
  if (oldM.design.density !== newM.design.density) changes.push(`Density → ${newM.design.density}`)
  if (oldM.design.motion !== newM.design.motion) changes.push(`Motion → ${newM.design.motion}`)

  // Brand
  if (oldM.brand.name !== newM.brand.name) changes.push(`Store name → "${newM.brand.name}"`)
  if (oldM.brand.tagline !== newM.brand.tagline) changes.push(`Tagline → "${newM.brand.tagline}"`)
  if (oldM.brand.voice !== newM.brand.voice) changes.push(`Brand voice → ${newM.brand.voice}`)

  // SEO
  if (oldM.seo.title !== newM.seo.title) changes.push(`SEO title → "${newM.seo.title}"`)

  // Sections (home page)
  const oldH = oldM.pages.home, newH = newM.pages.home
  if (oldH.length < newH.length) {
    const n = newH.length - oldH.length
    changes.push(`${n} section${n > 1 ? 's' : ''} added`)
  } else if (oldH.length > newH.length) {
    const n = oldH.length - newH.length
    changes.push(`${n} section${n > 1 ? 's' : ''} removed`)
  }
  for (let i = 0; i < Math.min(oldH.length, newH.length, 8); i++) {
    if (JSON.stringify(oldH[i]) === JSON.stringify(newH[i])) continue
    const os = oldH[i], ns = newH[i]
    if (os.type !== ns.type) {
      changes.push(`Section ${i + 1} → ${SECTION_LABELS[ns.type] ?? ns.type}`)
    } else if (ns.type === 'hero' && os.type === 'hero') {
      if (os.props.headline !== ns.props.headline)
        changes.push(`Hero headline → "${ns.props.headline.slice(0, 50)}"`)
      else if (os.props.subheadline !== ns.props.subheadline)
        changes.push('Hero subheadline updated')
      else if (os.props.ctaLabel !== ns.props.ctaLabel)
        changes.push(`Hero CTA → "${ns.props.ctaLabel}"`)
      else changes.push('Hero section updated')
    } else {
      changes.push(`${SECTION_LABELS[ns.type as string] ?? ns.type} section updated`)
    }
  }

  // Products
  const oldP = oldM.catalog.products, newP = newM.catalog.products
  const addedP = newP.filter(p => !oldP.find(o => o.id === p.id))
  const removedP = oldP.filter(p => !newP.find(n => n.id === p.id))
  if (addedP.length) changes.push(`${addedP.length} product${addedP.length > 1 ? 's' : ''} added`)
  if (removedP.length) changes.push(`${removedP.length} product${removedP.length > 1 ? 's' : ''} removed`)
  for (const np of newP) {
    const op = oldP.find(p => p.id === np.id)
    if (op && JSON.stringify(op) !== JSON.stringify(np))
      changes.push(`"${np.name}" updated`)
  }

  // Nav / footer
  if (JSON.stringify(oldM.nav) !== JSON.stringify(newM.nav)) changes.push('Navigation updated')
  if (JSON.stringify(oldM.footer) !== JSON.stringify(newM.footer)) changes.push('Footer updated')

  return changes.slice(0, 8)
}

const QUICK_CHIPS = [
  { label: 'Privacy policy', prompt: 'Create a complete Privacy Policy page for this store, using its actual business details and written appropriately for its target market.' },
  { label: 'Terms of service', prompt: 'Create a Terms of Service page covering returns, refunds, and seller identification, appropriate for this store\'s target market and applicable consumer protection laws.' },
  { label: 'Rewrite copy', prompt: 'Rewrite all the text on the site — hero, products, and sections — so it sounds confident and sales-ready.' },
  { label: 'Add product', prompt: 'Add a new product: ' },
  { label: 'New section', prompt: 'Add a section to the homepage: ' },
  { label: 'Change design', prompt: 'Change the entire visual style to ' },
]

// ─── Main component ───────────────────────────────────────────────────────────

export function StudioClient({ projectId, projectName, storeUrl, initialBalance, hostingInfo, latestDeployment, hasCodeVersion, isAgency = false, hostingPaused: hostingPausedProp, draftMode = false, everLive = true }: Props) {
  const searchParams = useSearchParams()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [balance, setBalance] = useState(initialBalance)
  const [hasGeneratedOnce, setHasGeneratedOnce] = useState(hasCodeVersion || !!latestDeployment)
  const [activeTab, setActiveTab] = useState<StudioTab>('chat')
  // Hosting paused (suspended, or trial over without a subscription; Agency is never
  // gated): the server then builds chat edits / fixes / rebuilds as drafts (*.vercel.app,
  // see app/api/quante/iterate/deploy.ts + lib/hosting/draft-build.ts), while the store
  // subdomain keeps serving the maintenance page. In that state the returned draft URL
  // must be shown as-is instead of being mapped to the subdomain.
  // Client-side estimate (used when the page doesn't pass the server-computed flag): an
  // active/trialing subscription only counts until its period end + 48h grace, as in the gate.
  const subscriptionCountsNow = hostingInfo.subscribed && (
    !hostingInfo.subscriptionEndsAt
    || !Number.isFinite(Date.parse(hostingInfo.subscriptionEndsAt))
    || Date.parse(hostingInfo.subscriptionEndsAt) + HOSTING_PERIOD_END_GRACE_MS > Date.now()
  )
  const hostingPaused = hostingPausedProp ?? (!subscriptionCountsNow && !isAgency && (
    hostingInfo.suspendedAt !== null
    || (hostingInfo.trialEndsAt !== null && new Date(hostingInfo.trialEndsAt).getTime() <= Date.now())
  ))
  // Every build that is not on Q-LIVE is a draft that only exists at its own *.vercel.app
  // URL: a live store's unpublished edits (the store domain keeps serving the published
  // build), a paused store's edits (the domain shows the paused page) and every build of
  // a store that is not on Q-LIVE yet (it has no domain at all). The Studio must show
  // that URL as-is instead of the store domain.
  const keepRawPreview = hostingPaused || draftMode || !everLive
  // The store's own address, only once it has one (Q-LIVE attaches it).
  const liveStoreUrl = everLive ? storeUrl : null
  // Preview + logs state (new code-gen approach)
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    (() => {
      const u = latestDeployment?.url ?? null
      const safe = (u && !u.includes('://null') && u !== 'null') ? u : null
      // A live store's published build: show it on the store domain. Drafts (a live
      // store's staged build, a paused store, a store not on Q-LIVE yet) keep their own URL.
      if (safe?.includes('vercel.app') && liveStoreUrl && !hostingPaused && latestDeployment?.target !== 'staged') return liveStoreUrl
      return safe ?? liveStoreUrl ?? null
    })()
  )
  const [rightPanel, setRightPanel] = useState<RightPanelTab>('preview')
  const [deployLogs, setDeployLogs] = useState<LogLine[]>([])
  const [buildError, setBuildError] = useState<BuildError | null>(null)
  const [isFixing, setIsFixing] = useState(false)
  const [previewReady, setPreviewReady] = useState<boolean>(
    // If we have a latestDeployment that's already 'ready', the preview is already live
    latestDeployment?.status === 'ready'
  )
  const [autoFixAttempts, setAutoFixAttempts] = useState(0)
  const MAX_AUTO_FIX = MAX_AUTO_FIX_ATTEMPTS
  // Version whose generate/iterate debit gets refunded if the auto-fix loop gives up
  const lastPaidVersionIdRef = useRef<string | null>(null)
  const refundRequestedRef = useRef(false)
  // Returns the best available preview URL — prefers canonical domain URL over raw vercel.app URLs,
  // except while hosting is paused: then the vercel.app URL IS the only place the new version runs.
  const resolveUrl = (url: string | null | undefined) =>
    (url && url.includes('vercel.app') && liveStoreUrl && !keepRawPreview) ? liveStoreUrl : (url ?? liveStoreUrl ?? null)
  // One-line chat notice after a paused store gets a draft build.
  const hostingPausedNotice = 'Hosting for this store is paused, so this change was built as a draft only — you see it here, while your public store address keeps showing the paused page until you subscribe.'
  // Auto-fix stops for good (until the user sends a new message) once the server refuses
  // with 402/403/413/429 or a "describe it in chat" 409 — retrying can't succeed and only
  // burns attempt budget. (A "not failed yet" 409 is transient and does not block.)
  const autoFixBlockedRef = useRef(false)
  // Auto-fix gave up because a server cap / size limit / safety rejection stopped it (not
  // billing) → the refund-on-give-up path runs as if all attempts had been used.
  const [autoFixGaveUp, setAutoFixGaveUp] = useState(false)
  // Outcome of the refund-on-give-up request — the banner only claims a refund when
  // /api/credits/refund actually returned one (it can refuse: daily cap, not exhausted …).
  const [autoFixRefund, setAutoFixRefund] = useState<
    | { status: 'pending' }
    | { status: 'refunded'; credits: number }
    | { status: 'not_refunded'; message: string }
    | null
  >(null)
  // Bumped on every reset so a late refund answer from an earlier change is ignored.
  const refundSeqRef = useRef(0)
  // New paid change → fresh auto-fix budget and refund state.
  function resetAutoFixState() {
    setAutoFixAttempts(0)
    autoFixBlockedRef.current = false
    setAutoFixGaveUp(false)
    refundRequestedRef.current = false
    refundSeqRef.current += 1
    setAutoFixRefund(null)
  }
  // Synchronous guard so two fixes can never be in flight at once (isFixing is async state).
  const fixInFlightRef = useRef(false)
  const logsEndRef = useRef<HTMLDivElement>(null)
  const logEventSourceRef = useRef<EventSource | null>(null)
  // Legacy compatibility stubs — keep panels from crashing during transition
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const currentManifest = null as unknown as ShopManifest | null
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const setCurrentManifest = (_m: ShopManifest | null) => { /* noop — manifest editing replaced by code-gen */ }
  const [iframeKey, setIframeKey] = useState(0)
  const [versions, setVersions] = useState<VersionEntry[]>([])
  const [showVersions, setShowVersions] = useState(false)
  const [expandedSection, setExpandedSection] = useState<number | null>(null)
  const [sectionInput, setSectionInput] = useState('')
  const [regeneratingSection, setRegeneratingSection] = useState<number | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [isExportingAdmin, setIsExportingAdmin] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [isDesktop, setIsDesktop] = useState(false)
  const [desktopTab, setDesktopTab] = useState<DesktopTab>('chat')
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop')
  const [showPushToLive, setShowPushToLive] = useState(false)
  // Draft/publish (GET /api/projects/[id]/publish) + theme live preview
  const [publishState, setPublishState] = useState<PublishState | null>(null)
  const [isPublishing, setIsPublishing] = useState(false)
  // Visual editor v1 (sandboxed live preview with click-to-edit, VisualEditor.tsx)
  const [visualEdit, setVisualEdit] = useState(false)
  // Phone: the top bar's actions (Export, Logs, Publish, Q-LIVE …) live in a "More" menu.
  const [showMobileMenu, setShowMobileMenu] = useState(false)
  // ?tab=edit: open the editor as soon as the desktop layout and a built store are known.
  const [wantVisualEdit, setWantVisualEdit] = useState(false)
  useEffect(() => {
    if (!wantVisualEdit || !hasGeneratedOnce) return
    const t = setTimeout(() => { setWantVisualEdit(false); setVisualEdit(true) }, 0)
    return () => clearTimeout(t)
  }, [wantVisualEdit, hasGeneratedOnce])
  const previewFrameRef = useRef<HTMLIFrameElement | null>(null)
  // Last theme sent to the preview — re-sent when the store page (re)loads, dropped when
  // a new build replaces the preview (that build already contains the saved theme).
  const themePreviewRef = useRef<ReturnType<typeof themePreviewPayload> | null>(null)
  const [isDeploying, setIsDeploying] = useState(false)
  const [deployStatus, setDeployStatus] = useState<'idle' | 'building' | 'ready' | 'error'>('idle')
  const [deployUrl, setDeployUrl] = useState<string | null>(null)
  const [deployDomain, setDeployDomain] = useState<string | null>(null)
  const deployPollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const previewBuildPollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  // Top-level watchdog on the "Building…" preview flow. Started when startLogStreaming
  // fires, cleared on any terminal event (ready / error / user retry). If it fires with
  // neither having happened, we surface a retryable error to the user instead of leaving
  // the checklist spinner up forever (root-cause fix for the 2026-08-18 stall bug).
  const logStreamWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [logStreamStage, setLogStreamStage] = useState<'idle' | 'pushed' | 'building' | 'ready' | 'error' | 'timeout'>('idle')
  const [isSubscribing, setIsSubscribing] = useState(false)
  // Platform scaffold update for a live store (/api/projects/[id]/scaffold-status|update).
  const [storeUpdateAvailable, setStoreUpdateAvailable] = useState(false)
  const [storeUpdateDismissed, setStoreUpdateDismissed] = useState(false)
  const [isUpdatingStore, setIsUpdatingStore] = useState(false)
  const [storeUpdateError, setStoreUpdateError] = useState<string | null>(null)
  // Vercel id of the store-update build being polled (its outcome copy differs from Push to Live).
  const storeUpdateDeployRef = useRef<string | null>(null)
  // Admin mode
  const [adminMode, setAdminMode] = useState(false)
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard')
  // Admin -> Settings sub-tabs (Studio IA wave 2, step 3): the old single long
  // scroll (carrier keys + domain) is now one pill-tabbed section that also
  // absorbs MerchantPanel's content and the Earnings/Payout + Hosting blocks
  // that used to live stacked under Builder -> Publish.
  const [settingsTab, setSettingsTab] = useState<'business' | 'payments' | 'shipping' | 'domain' | 'market' | 'emails' | 'tracking' | 'payout'>('business')
  const [orders, setOrders] = useState<StripeOrder[]>([])
  const [orderRevenue, setOrderRevenue] = useState(0)
  const [isLoadingOrders, setIsLoadingOrders] = useState(false)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  // Supabase store_orders (Comgate / Zásilkovna / bank)
  const [storeOrders, setStoreOrders] = useState<StoreOrder[]>([])
  const [storeOrderRevenue, setStoreOrderRevenue] = useState(0)
  const [isLoadingStoreOrders, setIsLoadingStoreOrders] = useState(false)
  const [ordersTab, setOrdersTab] = useState<'stripe' | 'store'>('store')
  // Customers
  const [customers, setCustomers] = useState<CustomerRecord[]>([])
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false)
  // Zásilkovna shipment creation
  const [creatingShipment, setCreatingShipment] = useState<string | null>(null)
  const [shipmentResults, setShipmentResults] = useState<Record<string, { barcode?: string; error?: string }>>({})
  const [shipmentWeights, setShipmentWeights] = useState<Record<string, string>>({})
  const [isSavingSettings, setIsSavingSettings] = useState(false)
  // Zásilkovna settings
  const [zasilkovnaKey, setZasilkovnaKey] = useState('')
  const [zasilkovnaPassword, setZasilkovnaPassword] = useState('')
  const [hasZasilkovnaKey, setHasZasilkovnaKey] = useState(false)
  const [hasZasilkovnaPassword, setHasZasilkovnaPassword] = useState(false)
  const [isSavingZasilkovna, setIsSavingZasilkovna] = useState(false)
  // DHL settings
  const [dhlApiKey, setDhlApiKey] = useState('')
  const [dhlApiSecret, setDhlApiSecret] = useState('')
  const [dhlAccountNumber, setDhlAccountNumber] = useState('')
  const [hasDhlApiKey, setHasDhlApiKey] = useState(false)
  const [hasDhlApiSecret, setHasDhlApiSecret] = useState(false)
  const [hasDhlAccount, setHasDhlAccount] = useState(false)
  const [isSavingDhl, setIsSavingDhl] = useState(false)
  // DHL shipment results (tracking + label)
  const [dhlResults, setDhlResults] = useState<Record<string, { trackingNumber?: string; trackingUrl?: string; labelBase64?: string; error?: string }>>({})
  const [creatingDhlShipment, setCreatingDhlShipment] = useState<string | null>(null)
  // GLS settings
  const [glsUsername, setGlsUsername] = useState('')
  const [glsPassword, setGlsPassword] = useState('')
  const [glsClientNumber, setGlsClientNumber] = useState('')
  const [glsCountry, setGlsCountry] = useState('cz')
  const [hasGlsUsername, setHasGlsUsername] = useState(false)
  const [hasGlsPassword, setHasGlsPassword] = useState(false)
  const [hasGlsClientNumber, setHasGlsClientNumber] = useState(false)
  const [isSavingGls, setIsSavingGls] = useState(false)
  // GLS shipment results
  const [glsResults, setGlsResults] = useState<Record<string, { parcelNumber?: string; trackingUrl?: string; labelBase64?: string; error?: string }>>({})
  const [creatingGlsShipment, setCreatingGlsShipment] = useState<string | null>(null)
  // byrd fulfillment settings
  const [byrdApiKey, setByrdApiKey] = useState('')
  const [byrdApiSecret, setByrdApiSecret] = useState('')
  const [hasByrdApiKey, setHasByrdApiKey] = useState(false)
  const [hasByrdApiSecret, setHasByrdApiSecret] = useState(false)
  const [isSavingByrd, setIsSavingByrd] = useState(false)
  // byrd fulfillment per-order results
  const [byrdResults, setByrdResults] = useState<Record<string, { byrdId?: string; status?: string; trackingNumber?: string; trackingUrl?: string; error?: string }>>({})
  const [sendingToByrd, setSendingToByrd] = useState<string | null>(null)
  const [refreshingByrd, setRefreshingByrd] = useState<string | null>(null)
  // Unified per-order carrier choice (Create shipment dropdown)
  const [shipmentCarrier, setShipmentCarrier] = useState<Record<string, 'packeta' | 'dhl' | 'gls' | 'byrd'>>({})
  // Earnings + payout
  const [earnings, setEarnings] = useState<{
    available: number; netTotal: number; saleCount: number; currency: string
    // Additive fields from /api/earnings (per-currency balances + hold period)
    heldCents?: number; holdDays?: number
    byCurrency?: Array<{ currency: string; availableCents: number; heldCents: number; pendingPayoutCents: number; saleCount: number }>
  } | null>(null)
  const [payoutAccount, setPayoutAccount] = useState<{
    iban: string | null; account_holder_name: string | null
    identity_verified?: boolean; payouts_available_from?: string | null
  } | null>(null)
  const [ibanInput, setIbanInput] = useState('')
  const [holderInput, setHolderInput] = useState('')
  const [isSavingIban, setIsSavingIban] = useState(false)
  const [isRequestingPayout, setIsRequestingPayout] = useState(false)
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null)
  const [payoutMsgIsError, setPayoutMsgIsError] = useState(false)
  // Currency the merchant picked to pay out (null = auto: the largest payable balance)
  const [payoutCurrency, setPayoutCurrency] = useState<string | null>(null)
  // Hosting panel
  const [customDomainInput, setCustomDomainInput] = useState('')
  const [isAddingDomain, setIsAddingDomain] = useState(false)
  const [domainResult, setDomainResult] = useState<{ domain: string; verified: boolean; dnsInstructions?: string } | null>(null)
  // Domain search/purchase
  const [domainQuery, setDomainQuery] = useState('')
  const [domainSearching, setDomainSearching] = useState(false)
  const [domainResults, setDomainResults] = useState<Array<{ domain: string; available: boolean; price: number; currency: string }>>([])
  // Separate "has the user run a search yet" and "did the last search
  // fail" from the results array — the empty [] result is ambiguous
  // (either the search hasn't run OR it returned zero available TLDs
  // OR the Namecheap API is misconfigured), so without these two the
  // UI shows nothing on failure and the Search button reads as broken.
  const [domainSearched, setDomainSearched] = useState(false)
  const [domainSearchError, setDomainSearchError] = useState<string | null>(null)
  const [ownedDomains, setOwnedDomains] = useState<Array<{ id: string; domain: string; status: string; dns_verified: boolean; project_id: string | null }>>([])
  const [domainConnectInput, setDomainConnectInput] = useState('')
  const [domainConnecting, setDomainConnecting] = useState(false)
  // id of the owned-but-unassigned domain currently being attached to this project,
  // or null when none is in flight — drives the per-row "Connect" button spinner.
  const [domainAssigning, setDomainAssigning] = useState<string | null>(null)
  const [domainConnectResult, setDomainConnectResult] = useState<{ instructions: string; dnsValue: string } | null>(null)
  const [domainPurchasing, setDomainPurchasing] = useState(false)
  // Registrant contact must be collected before we charge anything — this
  // holds the domain/price the user clicked "Buy" on, which opens the
  // registrant form modal. Null = modal closed.
  const [pendingBuyDomain, setPendingBuyDomain] = useState<{ domain: string; price: number } | null>(null)
  const [liveDeployment, setLiveDeployment] = useState<{
    vercelDeploymentId: string | null; status: string; url: string | null
    domain: string | null; customDomain: string | null; customDomainVerified: boolean
  } | null>(null)

  // Products + section direct edit
  const [productDraft, setProductDraft] = useState<ProductDraft | null>(null)
  const [isSavingManifest, setIsSavingManifest] = useState(false)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [editingSection, setEditingSection] = useState<number | null>(null)
  const [sectionDraft, setSectionDraft] = useState<unknown>(null)
  const [sectionEditMode, setSectionEditMode] = useState<'ai' | 'direct' | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const [showSectionPicker, setShowSectionPicker] = useState(false)
  const [hiddenSections, setHiddenSections] = useState<Set<number>>(new Set())
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set())
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const sectionImageInputRef = useRef<HTMLInputElement>(null)
  const visionInputRef = useRef<HTMLInputElement>(null)
  const [pendingImageTarget, setPendingImageTarget] = useState<((url: string) => void) | null>(null)
  // Chat image attach — lets the merchant drop a photo straight into an
  // iteration prompt ("use this as the hero image for the candle product")
  // instead of going through the separate Builder image-replace flow.
  // Reuses the existing /api/upload endpoint (same one handleUploadImage
  // already calls) purely for storage; placement itself is left to Claude
  // via a [Attached image: URL] marker prepended to the instruction text
  // (see handleSend) rather than any new backend contract.
  const chatImageInputRef = useRef<HTMLInputElement>(null)
  const [chatAttachedImage, setChatAttachedImage] = useState<{ name: string; previewUrl: string; uploadedUrl: string | null; uploading: boolean } | null>(null)
  // Vision (IMAGE→BRAND)
  const [isVisionAnalyzing, setIsVisionAnalyzing] = useState(false)
  const [visionResult, setVisionResult] = useState<{ palette: Record<string, string>; typography: { headingFont: string; bodyFont: string; scale: string }; radius: string; density: string; motion: string; voice: string; reasoning: string } | null>(null)
  // Image suggest (product photo finder)
  const [isSuggestingImages, setIsSuggestingImages] = useState(false)
  const [suggestedImages, setSuggestedImages] = useState<Array<{ url: string; thumb: string; alt: string; credit: string; creditUrl: string }> | null>(null)
  // Code-gen store products (parsed from data/products.ts of the latest version)
  const [codeProducts, setCodeProducts] = useState<StoreProduct[] | null>(null)
  const [codeProductsEditable, setCodeProductsEditable] = useState(false)
  const [codeCurrency, setCodeCurrency] = useState('CZK')
  const [codeProductsLoaded, setCodeProductsLoaded] = useState(false)
  const [isSavingProducts, setIsSavingProducts] = useState(false)
  const [productsSavedNote, setProductsSavedNote] = useState(false)
  // Supplier catalog (CLAUDE.md §13r): dropship products the merchant can add
  const [catalogOpen, setCatalogOpen] = useState(false)
  // AI Store Analyzer (Insights admin tab)
  const [insightCards, setInsightCards] = useState<InsightCard[] | null>(null)
  const [insightsUpdatedAt, setInsightsUpdatedAt] = useState<string | null>(null)
  const [insightsLoaded, setInsightsLoaded] = useState(false)
  const [insightsRefreshing, setInsightsRefreshing] = useState(false)
  const [insightsError, setInsightsError] = useState<string | null>(null)
  // Store Health Score (Dashboard admin tab)
  const [healthData, setHealthData] = useState<StoreHealthResult | null>(null)
  const [healthLoaded, setHealthLoaded] = useState(false)
  const [isGeneratingLegal, setIsGeneratingLegal] = useState(false)
  const [healthActionError, setHealthActionError] = useState<string | null>(null)

  // Hosting trial helpers
  // The free hosting trial is once per user. POST /api/deploy answers 402
  // SUBSCRIPTION_REQUIRED for a never-live store whose owner already used it; remember
  // that so the Subscribe UI shows even when the page loaded with no trial stamp.
  const [trialUsedOnDeploy, setTrialUsedOnDeploy] = useState(false)
  // page.tsx reports a never-live store whose owner used the trial elsewhere as an
  // epoch trialEndsAt (real stamps are never the epoch).
  const trialUsedElsewhere = !hostingInfo.subscribed && hostingInfo.suspendedAt === null && (
    (hostingInfo.trialEndsAt !== null && new Date(hostingInfo.trialEndsAt).getTime() === 0)
    || trialUsedOnDeploy
  )
  const trialDaysLeft = hostingInfo.trialEndsAt
    ? Math.max(0, Math.ceil((new Date(hostingInfo.trialEndsAt).getTime() - Date.now()) / 86400000))
    : null
  const trialExpired = hostingInfo.trialEndsAt !== null && trialDaysLeft === 0 && !trialUsedElsewhere
  // Subscribe buttons: a trial stamp exists (running / ended / suspended) or no trial is left.
  const showSubscribeOptions = !hostingInfo.subscribed && (hostingInfo.trialEndsAt !== null || trialUsedElsewhere)
  const showHostingBanner = trialUsedElsewhere || (hostingInfo.trialEndsAt !== null && !hostingInfo.subscribed
    && (hostingInfo.suspendedAt !== null || trialExpired || (trialDaysLeft !== null && trialDaysLeft <= 7)))
  const trialUsedText = 'Your free trial was already used on another store — subscribe to go live.'

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  // Load products parsed from the generated code (code-gen stores have no manifest).
  // Also triggered by the Admin dashboard (not just the Products panel) — 2026-08-22:
  // the dashboard's revenue stats used a hardcoded 'CZK' fallback via
  // currentManifest?.catalog.currency (always null for code-gen stores) until this
  // effect had loaded codeCurrency, which previously only happened once the Products
  // tab was opened. A USD (or any non-CZK) store visiting the dashboard first would
  // see "Revenue (CZK)" even after real sales existed, purely because this hadn't run yet.
  useEffect(() => {
    const productsOpen = (adminMode && (adminTab === 'products' || adminTab === 'dashboard')) || desktopTab === 'products' || activeTab === 'products'
    if (!productsOpen || currentManifest || !hasGeneratedOnce || codeProductsLoaded) return
    setCodeProductsLoaded(true)
    fetch(`/api/projects/${projectId}/products`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d) { setCodeProducts([]); return }
        setCodeProducts(d.products ?? [])
        setCodeProductsEditable(!!d.editable)
        setCodeCurrency(d.currency ?? 'CZK')
      })
      .catch(() => setCodeProducts([]))
  }, [adminMode, adminTab, desktopTab, activeTab, currentManifest, hasGeneratedOnce, codeProductsLoaded, projectId])

  // Load cached AI insights when the admin Insights tab opens
  useEffect(() => {
    if (!adminMode || adminTab !== 'insights' || insightsLoaded) return
    setInsightsLoaded(true)
    fetch(`/api/projects/${projectId}/insights`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d) return
        setInsightCards(d.insights ?? null)
        setInsightsUpdatedAt(d.updatedAt ?? null)
      })
      .catch(() => {})
  }, [adminMode, adminTab, insightsLoaded, projectId])

  // Load Store Health Score when the admin Dashboard tab opens — free, no credit cost
  const loadHealth = useCallback(() => {
    fetch(`/api/projects/${projectId}/health`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d) setHealthData(d) })
      .catch(() => {})
  }, [projectId])

  useEffect(() => {
    if (!adminMode || adminTab !== 'dashboard' || healthLoaded) return
    setHealthLoaded(true)
    loadHealth()
  }, [adminMode, adminTab, healthLoaded, loadHealth])

  // "Fix it" action for the legal-pages checklist item — calls the deterministic
  // generator directly (no AI credit cost), then refreshes the score.
  async function handleGenerateLegalPages() {
    setIsGeneratingLegal(true)
    setHealthActionError(null)
    try {
      const res = await fetch('/api/quante/legal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      })
      if (res.ok) {
        loadHealth()
      } else {
        const d = await res.json().catch(() => ({} as { error?: string }))
        setHealthActionError(d.error ?? 'Failed to generate legal pages.')
      }
    } catch {
      setHealthActionError('Failed to generate legal pages.')
    } finally {
      setIsGeneratingLegal(false)
    }
  }

  function handleHealthAction(item: HealthCheckItem) {
    if (item.id === 'legal_pages') { handleGenerateLegalPages(); return }
    if (item.actionTarget === 'settings' || item.actionTarget === 'products') {
      setAdminTab(item.actionTarget)
    } else if (item.actionTarget === 'theme' || item.actionTarget === 'publish') {
      // Was: setAdminMode(false) alone, which just exits Admin into whatever Builder
      // tab happened to be active last — not necessarily the one the checklist item
      // is actually about. Now also selects the matching Builder side panel directly
      // (StudioTab/DesktopTab already have 'theme' and 'publish' variants for exactly
      // this). Desktop and mobile layouts are driven by separate tab state
      // (desktopTab vs. activeTab — see the `{desktopTab === 'publish' && ...}`
      // render branches below), so both need setting.
      setAdminMode(false)
      setActiveTab(item.actionTarget)
      setDesktopTab(item.actionTarget)
    }
  }

  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 900)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ⌘K / Ctrl+K shortcut
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setShowCommandPalette(p => !p)
      }
      if (e.key === 'Escape') setShowCommandPalette(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const fetchVersions = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/versions`)
      if (res.ok) setVersions(await res.json())
    } catch {}
  }, [projectId])

  const refreshBalance = useCallback(() => {
    fetch('/api/credits/balance')
      .then((r) => r.json())
      .then((d) => { if (typeof d.balance === 'number') setBalance(d.balance) })
      .catch(() => {})
  }, [])

  useEffect(() => { fetchVersions() }, [fetchVersions])

  const fetchPublishState = useCallback(() => {
    if (!hasCodeVersion) return
    fetch(`/api/projects/${projectId}/publish`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PublishState | null) => { if (d) setPublishState(d) })
      .catch(() => {})
  }, [projectId, hasCodeVersion])

  useEffect(() => { fetchPublishState() }, [fetchPublishState])

  // "Publish when ready" (2026-10-05): Publish clicked while the draft of the latest
  // version is still building (editor Done + Publish, or the top-bar button) — follow the
  // draft build and promote it the moment it is ready.
  const [pendingPublish, setPendingPublish] = useState(false)
  const handlePublishRef = useRef<(() => Promise<void>) | null>(null)
  useEffect(() => { handlePublishRef.current = handlePublish })
  useEffect(() => {
    if (!pendingPublish) return
    const started = Date.now()
    const t = window.setInterval(() => {
      if (Date.now() - started > 10 * 60 * 1000) {
        setPendingPublish(false)
        setMessages((prev) => [...prev, { role: 'assistant', content: 'The draft is taking unusually long — click **Publish** once the build is ready.', type: 'status' }])
        return
      }
      fetch(`/api/projects/${projectId}/publish`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: PublishState | null) => {
          if (!d) return
          setPublishState(d)
          if (d.upToDate) { setPendingPublish(false); return }
          if (d.staged?.status === 'ready') {
            setPendingPublish(false)
            void handlePublishRef.current?.()
          } else if (!d.staged) {
            setPendingPublish(false)
            setMessages((prev) => [...prev, { role: 'assistant', content: 'The build of your latest changes failed, so nothing was published — check the Logs tab.', type: 'error' }])
          }
        })
        .catch(() => {})
    }, 8000)
    return () => window.clearInterval(t)
  }, [pendingPublish, projectId])

  // ── Theme live preview (store ThemeBridge, postMessage) ─────────────────────
  const postThemePreview = useCallback((payload: ReturnType<typeof themePreviewPayload>) => {
    themePreviewRef.current = payload
    const win = previewFrameRef.current?.contentWindow
    if (!win || !previewUrl) return
    let origin: string
    try { origin = new URL(previewUrl).origin } catch { return }
    win.postMessage({ source: THEME_MESSAGE_SOURCE, type: 'theme', ...payload }, origin)
  }, [previewUrl])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const win = previewFrameRef.current?.contentWindow
      if (!win || event.source !== win) return
      const data = event.data as { source?: unknown; type?: unknown } | null
      if (!data || data.source !== THEME_MESSAGE_SOURCE || data.type !== 'theme-bridge-ready') return
      if (themePreviewRef.current) postThemePreview(themePreviewRef.current)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [postThemePreview])

  // A new build is in the preview → it already has the saved theme.
  useEffect(() => { themePreviewRef.current = null }, [previewUrl])

  useEffect(() => {
    fetch(`/api/projects/${projectId}/settings`)
      .then((r) => r.json())
      .then((d) => {
        if (d.hasZasilkovnaKey) setHasZasilkovnaKey(true)
        if (d.hasZasilkovnaPassword) setHasZasilkovnaPassword(true)
        if (d.hasDhlApiKey) setHasDhlApiKey(true)
        if (d.hasDhlApiSecret) setHasDhlApiSecret(true)
        if (d.hasDhlAccount) setHasDhlAccount(true)
        if (d.hasGlsUsername) setHasGlsUsername(true)
        if (d.hasGlsPassword) setHasGlsPassword(true)
        if (d.hasGlsClientNumber) setHasGlsClientNumber(true)
        if (typeof d.glsCountry === 'string') setGlsCountry(d.glsCountry)
        if (d.hasByrdApiKey) setHasByrdApiKey(true)
        if (d.hasByrdApiSecret) setHasByrdApiSecret(true)
      })
      .catch(() => {})
  }, [projectId])

  useEffect(() => {
    fetch(`/api/earnings?project_id=${projectId}`)
      .then((r) => r.json())
      .then((d) => { if (!d.error) setEarnings(d) })
      .catch(() => {})
    fetch(`/api/payout/account?project_id=${projectId}`)
      .then((r) => r.json())
      .then((d) => {
        setPayoutAccount(d)
        if (d.iban) setIbanInput(d.iban)
        if (d.account_holder_name) setHolderInput(d.account_holder_name)
      })
      .catch(() => {})
  }, [projectId])

  useEffect(() => {
    fetch('/api/domains/list')
      .then(r => r.json())
      .then(d => { if (d.domains) setOwnedDomains(d.domains) })
      .catch(() => {})
  }, [])

  // Grideet links straight to a panel: /project/<id>?tab=qgent | publish | theme | orders | tracking.
  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'orders') {
      const t = setTimeout(() => { setAdminMode(true); setAdminTab('orders'); void handleLoadOrders() }, 0)
      return () => clearTimeout(t)
    }
    // Ad pixels (Qads ad links, Dashboard): Admin → Settings → Ads & tracking.
    if (tab === 'tracking') {
      const t = setTimeout(() => { setAdminMode(true); setAdminTab('settings'); setSettingsTab('tracking') }, 0)
      return () => clearTimeout(t)
    }
    // Onboarding's "Change how my store looks" (Qdit): open the visual editor once the Studio knows it can.
    if (tab === 'edit') {
      const t = setTimeout(() => setWantVisualEdit(true), 0)
      return () => clearTimeout(t)
    }
    if (tab !== 'qgent' && tab !== 'publish' && tab !== 'theme') return
    const t = setTimeout(() => { setDesktopTab(tab); setActiveTab(tab) }, 0)
    return () => clearTimeout(t)
    // handleLoadOrders is a plain function re-created every render; the deep link reacts to the URL only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  useEffect(() => {
    if (searchParams.get('did')) return
    async function fetchLatestDeploy() {
      try {
        const res = await fetch(`/api/projects/${projectId}/deployments`)
        if (!res.ok) return
        const data = await res.json()
        if (!data.latest) return
        const d = data.latest
        // The published build (draft/publish: usually not the newest row).
        const live = data.live ?? null
        setLiveDeployment(live ?? d)
        if (live && live.id !== d.id) {
          setDeployStatus('ready')
          setDeployUrl(live.url ?? null)
          setDeployDomain(live.domain ?? null)
        }
        if ((live ?? d).customDomain) setCustomDomainInput((live ?? d).customDomain)
        const isLiveDeploy = !!d.domain  // preview deployments have no domain
        if (d.status === 'ready') {
          if (isLiveDeploy) {
            setDeployStatus('ready')
            setDeployUrl((d.url && !d.url.includes('://null')) ? d.url : null)
            setDeployDomain(d.domain)
          } else {
            // Auto-deploy ready — always use canonical domain URL, not raw Vercel URL
            // (hosting paused → the preview deployment's own URL; the subdomain shows the paused page)
            const pausedUrl = keepRawPreview && d.url && !d.url.includes('://null') ? d.url : null
            const readyUrl = pausedUrl ?? liveStoreUrl ?? ((d.url && !d.url.includes('://null') && !d.url.includes('vercel.app')) ? d.url : null)
            if (readyUrl) setPreviewUrl(readyUrl)
            setPreviewReady(true)
          }
        } else if (d.status === 'building' && d.vercelDeploymentId) {
          // Show canonical URL immediately (iframe will load when build finishes)
          if (keepRawPreview && !isLiveDeploy && d.url && !d.url.includes('://null')) {
            setPreviewUrl(d.url)
          } else if (liveStoreUrl) {
            setPreviewUrl(liveStoreUrl)
          } else if (d.url && !d.url.includes('://null') && !d.url.includes('vercel.app')) {
            setPreviewUrl(d.url)
          }
          if (isLiveDeploy) {
            // Live deployment still building — resume polling
            setIsDeploying(true)
            setDeployStatus('building')
            setDeployDomain(d.domain)
            deployPollRef.current = setInterval(() => pollDeployStatus(d.vercelDeploymentId), 12000)
          } else {
            // Preview deployment: poll Vercel status directly first to avoid triggering
            // auto-fix for errors that happened before this page load.
            if (!logEventSourceRef.current) {
              fetch(`/api/deploy?id=${encodeURIComponent(d.vercelDeploymentId)}`)
                .then(r => r.json())
                .then(s => {
                  if (s.status === 'ready') {
                    const safeUrl = (s.url && !s.url.includes('://null')) ? s.url : null
                    if (safeUrl) setPreviewUrl(safeUrl)
                    setPreviewReady(true)
                  } else if (s.status === 'error' || s.status === 'canceled') {
                    const msg = (s.errorMessage ?? 'Build failed — check Vercel logs.').slice(0, 800)
                    const fileMatch = msg.match(/(?:\.\/)?([^:>\n\s'"]+\.(?:ts|tsx|js|jsx)):(\d+)/)
                    setBuildError({
                      filePath: fileMatch?.[1] ?? 'store',
                      line: fileMatch ? parseInt(fileMatch[2]) : 0,
                      message: msg,
                    })
                    setMessages(prev => [...prev, {
                      role: 'assistant',
                      content: `Previous build failed:\n\`\`\`\n${msg.slice(0, 600)}\n\`\`\`\nAttempting auto-fix…`,
                      type: 'error' as const,
                    }])
                  } else {
                    // Genuinely still building — stream logs live
                    startLogStreaming(d.vercelDeploymentId)
                  }
                })
                .catch(() => {})
            }
          }
        } else if ((d.status === 'error' || d.status === 'canceled') && d.vercelDeploymentId && !isLiveDeploy) {
          // Preview build failed — surface error and trigger auto-fix
          fetch(`/api/deploy?id=${encodeURIComponent(d.vercelDeploymentId)}`)
            .then(r => r.json())
            .then((err: { errorMessage?: string }) => {
              const msg = (err.errorMessage ?? 'Build failed — check Vercel logs.').slice(0, 800)
              const fileMatch = msg.match(/(?:\.\/)?([^:>\n\s'"]+\.(?:ts|tsx|js|jsx)):(\d+)/)
              setBuildError({
                filePath: fileMatch?.[1] ?? 'store',
                line: fileMatch ? parseInt(fileMatch[2]) : 0,
                message: msg,
              })
              setMessages(prev => [...prev, {
                role: 'assistant',
                content: `Previous build failed:\n\`\`\`\n${msg.slice(0, 600)}\n\`\`\`\nAttempting auto-fix…`,
                type: 'error' as const,
              }])
            })
            .catch(() => {})
        }
      } catch {}
    }
    fetchLatestDeploy()
  }, [projectId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Live store running an older platform scaffold → offer the free store update.
  useEffect(() => {
    if (hostingInfo.trialEndsAt === null) return // never went live — nothing to update
    fetch(`/api/projects/${projectId}/scaffold-status`)
      .then(r => (r.ok ? r.json() : null))
      .then((s: { outdated?: boolean; canUpdate?: boolean } | null) => {
        if (s?.outdated && s.canUpdate) setStoreUpdateAvailable(true)
      })
      .catch(() => {})
  }, [projectId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stopDeployPoll(), []) // eslint-disable-line react-hooks/exhaustive-deps

  // Reset iframe if it ever navigates away from the /preview/ prefix
  const handleIframeLoad = useCallback(() => {
    try {
      const pathname = iframeRef.current?.contentWindow?.location.pathname ?? ''
      if (pathname && !pathname.startsWith('/preview/')) {
        setIframeKey((k) => k + 1)
      }
    } catch {}
  }, [])

  // ─── Log streaming ───────────────────────────────────────────────────────────

  const startLogStreaming = useCallback((deploymentId: string) => {
    if (logEventSourceRef.current) {
      logEventSourceRef.current.close()
      logEventSourceRef.current = null
    }
    if (previewBuildPollRef.current) {
      clearInterval(previewBuildPollRef.current)
      previewBuildPollRef.current = null
    }
    if (logStreamWatchdogRef.current) {
      clearTimeout(logStreamWatchdogRef.current)
      logStreamWatchdogRef.current = null
    }
    setDeployLogs([])
    setBuildError(null)
    setRightPanel('logs')
    setLogStreamStage('pushed')

    // Watchdog: if 6 minutes pass with no terminal ready/error/build_error event, force
    // the UI out of the spinner state so the user isn't stuck staring at "Building…"
    // forever (root-cause fix for the 2026-08-18 stall). Vercel builds usually complete
    // in 1–3 minutes; 6 gives generous headroom without abandoning slow-but-alive builds.
    logStreamWatchdogRef.current = setTimeout(() => {
      logStreamWatchdogRef.current = null
      if (logEventSourceRef.current) {
        logEventSourceRef.current.close()
        logEventSourceRef.current = null
      }
      if (previewBuildPollRef.current) {
        clearInterval(previewBuildPollRef.current)
        previewBuildPollRef.current = null
      }
      setLogStreamStage('timeout')
      setBuildError({
        filePath: 'store',
        line: 0,
        message: 'The build has not returned in 6 minutes. Vercel may have never registered this deployment. Rebuild or regenerate to retry.',
      })
    }, 6 * 60 * 1000)

    let receivedAnyLog = false

    const es = new EventSource(`/api/deploy/logs?deploymentId=${encodeURIComponent(deploymentId)}`)
    logEventSourceRef.current = es

    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data) as LogLine & { filePath?: string; line?: number; message?: string; state?: string }

        if (data.type === 'build_error' && data.filePath) {
          setBuildError({ filePath: data.filePath, line: data.line ?? 0, message: data.message ?? data.text })
          setLogStreamStage('error')
          if (logStreamWatchdogRef.current) { clearTimeout(logStreamWatchdogRef.current); logStreamWatchdogRef.current = null }
          return
        }

        if (data.type === 'stream_end' || data.type === 'ready' || data.type === 'error') {
          es.close()
          logEventSourceRef.current = null
          if (logStreamWatchdogRef.current) { clearTimeout(logStreamWatchdogRef.current); logStreamWatchdogRef.current = null }
          if (data.state === 'ready' || data.type === 'ready') {
            setLogStreamStage('ready')
          } else if (data.state === 'error' || data.type === 'error') {
            setLogStreamStage('error')
          }
          if (data.state === 'ready' || data.type === 'ready') {
            // Always point the iframe at the canonical domain URL (not a raw vercel.app URL) —
            // unless hosting is paused: then the subdomain shows the paused page and the
            // preview URL already set from the iterate/fix/redeploy response is the right one.
            if (keepRawPreview) {
              // keep the current preview URL (paused store / unpublished draft)
            } else if (liveStoreUrl) {
              setPreviewUrl(liveStoreUrl)
            } else {
              fetch(`/api/projects/${projectId}/deployments`)
                .then(r => r.json())
                .then((d: { latest?: { url?: string } }) => {
                  const url = d.latest?.url
                  if (url && !url.includes('://null') && !url.includes('vercel.app')) setPreviewUrl(url)
                })
                .catch(() => {})
            }
            setPreviewReady(true)
            setRightPanel('preview')
            setMessages((prev) => [...prev, {
              role: 'assistant',
              content: draftMode ? 'Draft ready — your live store stays unchanged until you click **Publish**.' : everLive ? 'Build ready.' : 'Draft ready — click **Q-LIVE** to put your store live.',
              type: 'done',
            }])
            fetchPublishState()
          } else if ((data.state === 'error' || data.type === 'error') && !buildError) {
            // Stream ended with a build error but no build_error event was received —
            // fetch the error details directly so auto-fix can trigger
            fetch(`/api/deploy?id=${encodeURIComponent(deploymentId)}`)
              .then(r => r.json())
              .then((d: { status?: string; errorMessage?: string }) => {
                const msg = d.errorMessage ?? 'Build failed — check Vercel logs for details.'
                const fileMatch = msg.match(/(?:\.\/)?([^:>\n\s'"]+\.(?:ts|tsx|js|jsx)):(\d+)/)
                setBuildError({
                  filePath: fileMatch?.[1] ?? 'store',
                  line: fileMatch ? parseInt(fileMatch[2]) : 0,
                  message: msg.slice(0, 800),
                })
              })
              .catch(() => {})
          }
          return
        }

        if (data.text) {
          receivedAnyLog = true
          setLogStreamStage((prev) => (prev === 'pushed' ? 'building' : prev))
          setDeployLogs((prev) => [...prev.slice(-500), { type: data.type, text: data.text, created: data.created }])
          logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        }
      } catch {}
    }

    es.onerror = () => {
      es.close()
      logEventSourceRef.current = null

      const pollOnce = () => fetch(`/api/deploy?id=${encodeURIComponent(deploymentId)}`)
        .then(r => r.json())
        .then((d: { status?: string; url?: string; errorMessage?: string }) => {
          if (d.status === 'ready') {
            if (previewBuildPollRef.current) { clearInterval(previewBuildPollRef.current); previewBuildPollRef.current = null }
            if (logStreamWatchdogRef.current) { clearTimeout(logStreamWatchdogRef.current); logStreamWatchdogRef.current = null }
            setLogStreamStage('ready')
            const safeUrl = d.url && !d.url.includes('://null') ? resolveUrl(d.url) : (liveStoreUrl ?? null)
            if (safeUrl) setPreviewUrl(safeUrl)
            setPreviewReady(true)
            setRightPanel('preview')
            if (!receivedAnyLog) {
              setMessages(prev => [...prev, { role: 'assistant', content: everLive ? 'Build ready.' : 'Draft ready — click **Q-LIVE** to put your store live.', type: 'done' as const }])
            }
          } else if (d.status === 'error' || d.status === 'canceled') {
            if (previewBuildPollRef.current) { clearInterval(previewBuildPollRef.current); previewBuildPollRef.current = null }
            if (logStreamWatchdogRef.current) { clearTimeout(logStreamWatchdogRef.current); logStreamWatchdogRef.current = null }
            setLogStreamStage('error')
            const msg = (d.errorMessage ?? 'Build failed — check Vercel logs.').slice(0, 800)
            const fileMatch = msg.match(/(?:\.\/)?([^:>\n\s'"]+\.(?:ts|tsx|js|jsx)):(\d+)/)
            setBuildError({
              filePath: fileMatch?.[1] ?? 'store',
              line: fileMatch ? parseInt(fileMatch[2]) : 0,
              message: msg,
            })
            setMessages(prev => [...prev, {
              role: 'assistant',
              content: `Build failed:\n\`\`\`\n${msg.slice(0, 600)}\n\`\`\`\nAttempting auto-fix…`,
              type: 'error' as const,
            }])
          }
          // else: still building/queued — keep polling
        })
        .catch(() => {})

      // Poll immediately, then every 5s until resolved or 5-minute timeout
      void pollOnce()
      const pollStart = Date.now()
      previewBuildPollRef.current = setInterval(() => {
        if (Date.now() - pollStart > 5 * 60 * 1000) {
          clearInterval(previewBuildPollRef.current!)
          previewBuildPollRef.current = null
          if (logStreamWatchdogRef.current) { clearTimeout(logStreamWatchdogRef.current); logStreamWatchdogRef.current = null }
          setLogStreamStage('timeout')
          setBuildError({
            filePath: 'store',
            line: 0,
            message: 'Build is taking longer than expected (>5 min). Vercel may have never registered this deployment. Try regenerating or pushing again.',
          })
          setMessages(prev => [...prev, {
            role: 'assistant',
            content: 'Build is taking longer than expected (>5 min). Check the Vercel dashboard, or try generating again.',
            type: 'error' as const,
          }])
          return
        }
        void pollOnce()
      }, 5000)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => () => {
    // Stops pending refund retries / stale fix bookkeeping from acting after unmount.
    refundSeqRef.current += 1
    logEventSourceRef.current?.close()
    if (previewBuildPollRef.current) clearInterval(previewBuildPollRef.current)
    if (logStreamWatchdogRef.current) clearTimeout(logStreamWatchdogRef.current)
  }, [])

  // Auto-fix loop: trigger handleFix automatically when a build error is detected
  useEffect(() => {
    if (!buildError || isFixing || autoFixAttempts >= MAX_AUTO_FIX) return
    if (autoFixBlockedRef.current || fixInFlightRef.current) return
    // handleFix counts the attempt itself, and only when the fix actually ran — a
    // transient refusal (409 "not failed yet", 429 "already running", 503) must not burn
    // the client's budget: the server's refund check counts real (saved) fixes only.
    const timer = setTimeout(() => { void handleFix() }, 1500)
    return () => clearTimeout(timer)
  }, [buildError]) // eslint-disable-line react-hooks/exhaustive-deps

  // Refund path: all fix attempts exhausted (or auto-fix stopped by a server cap) and the
  // build is still broken → refund the generate/iterate debit (server validates +
  // idempotent per version). Retries a few times because Vercel may still be flipping
  // the deployment to 'error'.
  useEffect(() => {
    if (!buildError || isFixing || (autoFixAttempts < MAX_AUTO_FIX && !autoFixGaveUp)) return
    if (refundRequestedRef.current || !lastPaidVersionIdRef.current) return
    refundRequestedRef.current = true
    const versionId = lastPaidVersionIdRef.current
    const seq = refundSeqRef.current
    // Auto-fix stopped early (server cap / size limit / safety rejection) before
    // MAX_AUTO_FIX fixes were saved: /api/credits/refund would refuse ("not exhausted"),
    // so don't spend a refund-rate-limit slot on it — say plainly why there's no refund.
    if (autoFixAttempts < MAX_AUTO_FIX) {
      const message = `Credits are refunded only after ${MAX_AUTO_FIX} automatic fix attempts have failed, so this change was not refunded.`
      setAutoFixRefund({ status: 'not_refunded', message })
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `The build couldn't be repaired automatically. ${message} Try rephrasing your request, or describe the fix in chat.`,
        type: 'error' as const,
      }])
      return
    }
    setAutoFixRefund({ status: 'pending' })

    // Record the outcome even if this effect re-ran meanwhile (the server already acted);
    // only a reset for a newer change (seq bump) discards it.
    const settle = (outcome: { status: 'refunded'; credits: number } | { status: 'not_refunded'; message: string }) => {
      if (refundSeqRef.current !== seq) return
      setAutoFixRefund(outcome)
      refreshBalance()
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: outcome.status === 'refunded'
          ? `The build couldn't be repaired automatically, so your ${outcome.credits} credit${outcome.credits > 1 ? 's were' : ' was'} refunded. Try rephrasing your request, or describe the fix in chat.`
          : `The build couldn't be repaired automatically. ${outcome.message} Try rephrasing your request, or describe the fix in chat.`,
        type: 'error' as const,
      }])
    }

    const attempt = async (triesLeft: number) => {
      try {
        const res = await fetch('/api/credits/refund', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ versionId }),
        })
        // Retries are tied to the change (seq), not to this effect run: buildError can be
        // set a second time by the log-stream end handler, which re-runs the effect, and
        // that must not cut a pending "not failed yet" retry short.
        if (res.status === 409 && triesLeft > 0) {
          if (refundSeqRef.current !== seq) return
          setTimeout(() => { if (refundSeqRef.current === seq) void attempt(triesLeft - 1) }, 12_000)
          return
        }
        const data = await res.json().catch(() => null) as
          { ok?: boolean; refunded?: number; no_debit?: boolean; error?: string } | null
        const refunded = typeof data?.refunded === 'number' ? data.refunded : 0
        if (res.ok && data?.ok === true && refunded > 0) {
          settle({ status: 'refunded', credits: refunded })
        } else if (res.ok && data?.ok === true) {
          settle({
            status: 'not_refunded',
            message: data.no_debit
              ? 'No credits were charged for this change, so there was nothing to refund.'
              : 'No refund was issued for this change.',
          })
        } else {
          // 403 not refundable (auto-fix not exhausted, too old …), 429 daily refund
          // limit reached, 409 build not failed, 500 — show the server's reason.
          const raw = data?.error ?? `Refund request failed (${res.status}).`
          const reason = res.status === 403 && /not been exhausted/i.test(raw)
            ? `refunds apply only after ${MAX_AUTO_FIX} automatic fix attempts have failed`
            : raw
          settle({ status: 'not_refunded', message: `Your credits were not refunded: ${reason.replace(/\.?$/, '.')}` })
        }
      } catch {
        settle({ status: 'not_refunded', message: 'The refund request failed, so your credits were not refunded.' })
      }
    }
    void attempt(3)
  }, [buildError, isFixing, autoFixAttempts, autoFixGaveUp]) // eslint-disable-line react-hooks/exhaustive-deps

  // Bootstrap from URL params set by /new redirect (deploymentId + previewUrl + versionId).
  //
  // Fix (2026-08-18): this effect used to only wire up the preview URL and start log
  // streaming — it never set hasGeneratedOnce/showPushToLive. Meanwhile handleSend()'s
  // post-generation branch DOES set both. Net effect: users arriving via the /new
  // redirect always sank into the `!previewReady` render branch (checklist spinner)
  // instead of seeing the "Push to Live" card, and if the preview build never
  // announced ready they were stuck forever. Mirror handleSend() here so the two
  // entry points behave identically.
  //
  // Fix (2026-08-19): also handle the `de` (deploy error) param — set when generation
  // succeeded but the follow-up preview deploy call was rejected by Vercel. Without an
  // explicit signal, this path used to arrive with no `did`, no `pu`, no log stream —
  // and the 6-min watchdog never even started because startLogStreaming() was skipped.
  // The user was left with an empty preview panel and no explanation. Now the failure
  // is surfaced immediately as `logStreamStage='error'` + a `buildError`, so the same
  // "Rebuild preview" retry UI the SSE-error branch already renders kicks in on mount.
  useEffect(() => {
    const did = searchParams.get('did')
    const pu = searchParams.get('pu')
    const vid = searchParams.get('vid')
    const de = searchParams.get('de')
    if (pu) {
      setPreviewUrl(decodeURIComponent(pu))
      setHasGeneratedOnce(true)
      setShowPushToLive(true)
      setPreviewReady(false)
    }
    if (vid) lastPaidVersionIdRef.current = vid
    if (did) {
      startLogStreaming(did)
    } else if (de) {
      // No deployment was ever created — go straight to the terminal "error" state so
      // the checklist stops spinning and the "Rebuild preview" button appears.
      setHasGeneratedOnce(true)
      setShowPushToLive(true)
      setPreviewReady(false)
      setLogStreamStage('error')
      setBuildError({
        filePath: 'deploy',
        line: 0,
        message: `Build failed to start: ${decodeURIComponent(de)}`,
      })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function consumeStream(
    endpoint: string,
    body: object,
    onDone: (reply?: string, deploymentId?: string, previewUrl?: string, versionId?: string) => void,
    onError?: (msg: string) => void
  ) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    // Rejections before the stream starts (402 / 429 / billing hold …) come back as plain
    // JSON { error } — show the server's text instead of "Stream ended unexpectedly".
    if (!response.ok) {
      const data = await response.json().catch(() => null) as { error?: string; message?: string; code?: string } | null
      const msg = serverErrorText(data, `Request failed (${response.status}). Please try again.`)
      setStreamingText('')
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: msg, type: 'error' }
        return updated
      })
      onError?.(msg)
      return
    }
    if (!response.body) throw new Error('No stream')

    for await (const event of readNdjsonStream(response)) {
      if (event.type === 'status') {
        setMessages((prev) => {
          const updated = [...prev]
          // Only show status if no text_chunk has arrived yet
          if (updated[updated.length - 1]?.content === '…') {
            updated[updated.length - 1] = { role: 'assistant', content: event.text, type: 'status' }
          }
          return updated
        })
      } else if (event.type === 'text_chunk') {
        // Stream the AI's conversational reply in real time
        setMessages((prev) => {
          const updated = [...prev]
          const last = updated[updated.length - 1]
          if (last?.role === 'assistant' && (last.type === 'status' || last.type === undefined)) {
            updated[updated.length - 1] = {
              role: 'assistant',
              content: (last.type === 'status' ? '' : last.content) + event.text,
              type: undefined,
            }
          }
          return updated
        })
      } else if (event.type === 'chunk') {
        setStreamingText((prev) => (prev + event.text).slice(-400))
      } else if (event.type === 'error') {
        setStreamingText('')
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: event.message, type: 'error' }
          return updated
        })
        onError?.(event.message)
        return
      } else if (event.type === 'done') {
        setStreamingText('')
        onDone(event.reply, event.deploymentId, event.previewUrl, event.versionId)
        // Partial safety rejection: those files kept their previous version (server text).
        const partialWarning = typeof event.warning === 'string' && event.warning ? event.warning : null
        if (partialWarning) setMessages(prev => [...prev, { role: 'assistant', content: partialWarning, type: 'status' }])
        const droppedNote = droppedFilesNotice(event.droppedFileDetails ?? event.droppedFiles)
        if (droppedNote) setMessages(prev => [...prev, { role: 'assistant', content: droppedNote, type: 'status' }])
        return
      }
    }
    // Stream ended without a 'done' or 'error' event — surface as an error
    setStreamingText('')
    throw new Error('Stream ended unexpectedly. Please try again.')
  }

  // Level 3 — /api/quante/generate now returns 202 { jobId } immediately and runs the
  // actual generation via Next.js after(), decoupled from this fetch. We poll
  // /api/quante/generate/status until terminal, translating phase → status text and
  // rawOutputTail → streaming preview, so the chat UI behaves the same as it did under
  // the old NDJSON stream. See app/(app)/new/page.tsx handleGenerate() — same shape.
  async function consumeGenerationJob(
    brief: string,
    onDone: (reply?: string, deploymentId?: string, previewUrl?: string, versionId?: string) => void,
    onError?: (msg: string) => void
  ) {
    const response = await fetch('/api/quante/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief, projectId }),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok || !data?.jobId) {
      const msg = serverErrorText(data, 'Could not start generation. Please try again.')
      setStreamingText('')
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: msg, type: 'error' }
        return updated
      })
      onError?.(msg)
      return
    }

    const jobId: string = data.jobId
    const startedAt = Date.now()
    let lastPhase: GenerationPhase | undefined = undefined

    while (true) {
      await new Promise(r => setTimeout(r, 2500))

      let payload: JobStatusPayload
      try {
        const r = await fetch(`/api/quante/generate/status?jobId=${encodeURIComponent(jobId)}`)
        if (!r.ok) continue // transient — retry next tick
        payload = await r.json()
      } catch {
        continue // network hiccup — retry next tick
      }

      // Update chat status text on phase transitions — only if the last assistant message
      // is still a status placeholder, so we don't clobber real content.
      if (payload.phase !== lastPhase) {
        lastPhase = payload.phase
        const statusText = phaseToStatusText(payload.phase)
        setMessages((prev) => {
          const updated = [...prev]
          const last = updated[updated.length - 1]
          if (last?.role === 'assistant' && (last.type === 'status' || last.content === '…')) {
            updated[updated.length - 1] = { role: 'assistant', content: statusText, type: 'status' }
          }
          return updated
        })
      }

      // Mirror the old 'chunk' events — feed the tail of the raw output to the streaming
      // preview so the little code terminal keeps moving while Claude writes.
      if (payload.rawOutputTail) {
        setStreamingText(payload.rawOutputTail.slice(-400))
      }

      const decision = decidePollAction(payload)
      if (decision.action === 'navigate') {
        setStreamingText('')
        onDone(
          payload.summary ?? undefined,
          decision.deploymentId ?? undefined,
          payload.previewUrl ?? undefined,
          decision.codeVersionId ?? undefined,
        )
        const droppedPayload = payload as { droppedFiles?: unknown; droppedFileDetails?: unknown }
        const droppedNote = droppedFilesNotice(droppedPayload.droppedFileDetails ?? droppedPayload.droppedFiles)
        if (droppedNote) setMessages(prev => [...prev, { role: 'assistant', content: droppedNote, type: 'status' }])
        return
      }
      if (decision.action === 'error') {
        setStreamingText('')
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: decision.message, type: 'error' }
          return updated
        })
        onError?.(decision.message)
        return
      }
      if (isJobStuck(startedAt, Date.now())) {
        const msg = 'Generation timed out. Check your dashboard — your store may have been saved there.'
        setStreamingText('')
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: msg, type: 'error' }
          return updated
        })
        onError?.(msg)
        return
      }
    }
  }

  async function handleFix() {
    if (!buildError || isFixing || fixInFlightRef.current) return
    fixInFlightRef.current = true
    setIsFixing(true)
    // The change this fix belongs to. A fix can take minutes and chat stays usable meanwhile;
    // if the user sends a new change first (resetAutoFixState bumps the seq), this fix's
    // outcome must not touch the new change's auto-fix budget, block flag or refund path.
    const fixSeq = refundSeqRef.current
    const isStale = () => refundSeqRef.current !== fixSeq
    const statusMsg: Message = {
      role: 'assistant',
      content: `Fixing build error in \`${buildError.filePath}\` at line ${buildError.line}…`,
      type: 'status',
    }
    setMessages((prev) => [...prev, statusMsg])
    // Replace this fix's own status line (append if it is gone) — never whatever
    // message happens to be last by the time the fix answers.
    const replaceStatus = (msg: Message) => setMessages((prev) => {
      const idx = prev.lastIndexOf(statusMsg)
      if (idx === -1) return [...prev, msg]
      const updated = [...prev]
      updated[idx] = msg
      return updated
    })
    try {
      const res = await fetch('/api/quante/fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, errorMessage: buildError.message, filePath: buildError.filePath }),
      })
      const data = await res.json().catch(() => ({} as { error?: string }))
      // Count toward MAX_AUTO_FIX only when a fix version was actually saved (2xx with a
      // versionId) — /api/credits/refund counts exactly those. Failures that saved nothing
      // (500 AI / parse / save error) and refusals (409, 429, 503, 413 …) are not attempts.
      const savedFix = res.ok && typeof (data as { versionId?: unknown }).versionId === 'string'
      if (savedFix && !isStale()) setAutoFixAttempts(prev => prev + 1)
      if (!res.ok) {
        const base: string = serverErrorText(data, 'Fix failed.')
        const saysUseChat = /in chat/i.test(base)
        // "A fix is already running" is temporary: not terminal, no block, no give-up.
        const alreadyRunning = res.status === 429 && /already running/i.test(base)
        // Caps reached (429), no credits or billing hold (402), not allowed (403), store
        // too large (413), fix rejected by safety checks or aimed at an unknown file (409
        // "… in chat instead"): retrying can't help, so stop the auto-fix loop and point
        // the user at the chat instead. The other 409s ("has not failed" while Vercel is
        // still building / status check failed, "no failed build of the current version")
        // are transient — a later build error may auto-fix again.
        const terminal = !alreadyRunning &&
          ([402, 403, 413, 429].includes(res.status) || (res.status === 409 && saysUseChat))
        if (terminal && !isStale()) {
          autoFixBlockedRef.current = true
          // Gave up for good on this paid change (not billing / permission) → let the
          // refund-on-give-up path explain the outcome.
          if (res.status !== 402 && res.status !== 403) setAutoFixGaveUp(true)
        }
        // 402 (billing hold) / 403: the server's message is the whole story — chat edits
        // would be refused too, so don't point the user there.
        const content = terminal && !saysUseChat && res.status !== 402 && res.status !== 403
          ? `${base} Auto-fix is paused — describe the fix in chat instead (e.g. "Fix the build error in ${buildError.filePath}").`
          : base
        replaceStatus({ role: 'assistant', content, type: 'error' })
        // A fix rejected by safety checks carries droppedFiles — list them unless the
        // server's error text already names them.
        const rejected = (data as { droppedFiles?: unknown }).droppedFiles
        const firstRejected = Array.isArray(rejected) && typeof rejected[0] === 'string' ? rejected[0] : null
        const rejectedNote = firstRejected && base.includes(firstRejected) ? null : droppedFilesNotice(rejected)
        if (rejectedNote) setMessages(prev => [...prev, { role: 'assistant', content: rejectedNote, type: 'status' }])
        return
      }
      fetchVersions()
      refreshBalance()
      replaceStatus({
        role: 'assistant',
        content: data.explanation ?? 'Fix applied — rebuilding…',
        type: 'done',
      })
      const fixDroppedNote = droppedFilesNotice(data.droppedFileDetails ?? data.droppedFiles)
      if (fixDroppedNote) setMessages(prev => [...prev, { role: 'assistant', content: fixDroppedNote, type: 'status' }])
      // A newer change was sent while this fix ran: its own build / preview / log stream
      // owns the UI now, so don't clear its build error or switch the preview to this fix.
      if (isStale()) return
      setBuildError(null)
      const fixUrl = resolveUrl(data.previewUrl)
      if (fixUrl) { setPreviewUrl(fixUrl); setPreviewReady(false) }
      if (hostingPaused && typeof data.previewUrl === 'string' && data.previewUrl.includes('vercel.app')) {
        setMessages(prev => [...prev, { role: 'assistant', content: hostingPausedNotice, type: 'status' }])
      }
      if (data.deploymentId) {
        setMessages(prev => [...prev, { role: 'assistant', content: 'Redeploying with the fix — watch the Logs tab on the right.', type: 'status' }])
        startLogStreaming(data.deploymentId)
      }
    } catch {
      replaceStatus({ role: 'assistant', content: 'Fix request failed.', type: 'error' })
    } finally {
      fixInFlightRef.current = false
      setIsFixing(false)
    }
  }

  async function handleSend(overrideText?: string) {
    const text = (overrideText ?? input).trim()
    // An attached chat image can carry a message on its own ("just drop the
    // photo in, AI figures out where it goes") — only block sending when
    // there's neither text nor a (fully uploaded) image.
    const attachedImage = !overrideText ? chatAttachedImage : null
    const hasUsableAttachment = !!attachedImage?.uploadedUrl && !attachedImage.uploading
    if ((!text && !hasUsableAttachment) || isGenerating) return

    if (!overrideText) {
      setInput('')
      if (attachedImage) clearChatAttachedImage()
    }
    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        content: hasUsableAttachment
          ? `${text || 'Use this image.'}\n📎 ${attachedImage!.name}`
          : text,
      },
      { role: 'assistant', content: '…', type: 'status' },
    ])
    setIsGenerating(true)
    resetAutoFixState()

    if (!hasGeneratedOnce) {
      // Generation flow — first time. Uses the 202+polling path (consumeGenerationJob) instead
      // of consumeStream, because /api/quante/generate no longer streams NDJSON — the actual
      // generation runs decoupled from this fetch via Next.js after().
      try {
        await consumeGenerationJob(text, (reply, deploymentId, newPreviewUrl, versionId) => {
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1] = {
              role: 'assistant',
              content: reply ?? 'Store generated — building a draft…',
              type: 'done',
            }
            return updated
          })
          setHasGeneratedOnce(true)
          if (versionId) lastPaidVersionIdRef.current = versionId
          refreshBalance()
          fetchVersions()
          const genUrl = resolveUrl(newPreviewUrl)
          if (genUrl) setPreviewUrl(genUrl)
          // The draft builds and shows below the Q-LIVE bar; Q-LIVE (Push to Live) is what
          // puts it on the store's address.
          setPreviewReady(false)
          setShowPushToLive(true)
          // Stream build logs so failures surface and the auto-fix loop can engage
          if (deploymentId) startLogStreaming(deploymentId)
        }, () => refreshBalance())
      } catch {
        refreshBalance()
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: 'Something went wrong. Try again.', type: 'error' }
          return updated
        })
      } finally {
        setIsGenerating(false)
        setTimeout(() => textareaRef.current?.focus(), 50)
      }
      return
    }

    // Iteration flow.
    // When a chat image is attached, prepend a [Attached image: URL] marker
    // the instruction — SYSTEM_PROMPT_CODE_ITERATION (lib/claude.ts) tells
    // Claude to treat that URL as a real, already-hosted asset and use it
    // verbatim at the described location, instead of inventing a placeholder.
    const instruction = hasUsableAttachment
      ? `[Attached image: ${attachedImage!.uploadedUrl}]\n${text || 'Place this image wherever it best fits based on the current store content.'}`
      : text
    try {
      await consumeStream(
        '/api/quante/iterate',
        { projectId, instruction },
        (reply, deploymentId, newPreviewUrl, versionId) => {
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1] = {
              role: 'assistant',
              content: reply ?? updated[updated.length - 1].content,
              type: 'done',
            }
            return updated
          })
          if (versionId) lastPaidVersionIdRef.current = versionId
          refreshBalance()
          fetchVersions()
          const iterUrl = resolveUrl(newPreviewUrl)
          if (iterUrl) { setPreviewUrl(iterUrl); setPreviewReady(false) }
          if (hostingPaused && newPreviewUrl?.includes('vercel.app')) {
            setMessages(prev => [...prev, { role: 'assistant', content: hostingPausedNotice, type: 'status' }])
          }
          if (deploymentId) {
            setMessages(prev => [...prev, {
              role: 'assistant',
              content: draftMode
                ? 'Building a draft — your live store stays unchanged until you click Publish. Watch the Logs tab on the right (~1–2 min).'
                : 'Building a draft in the background — watch the Logs tab on the right (~2 min).',
              type: 'status',
            }])
            startLogStreaming(deploymentId)
          }
        },
        // The server's error text says whether the credit was refunded (it may not be —
        // e.g. daily refund limit), so it is shown as-is; the balance is re-read either way.
        () => refreshBalance(),
      )
    } catch {
      refreshBalance()
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: 'Something went wrong. Try again.', type: 'error' }
        return updated
      })
    } finally {
      setIsGenerating(false)
      setTimeout(() => textareaRef.current?.focus(), 50)
    }
  }

  async function handleSectionRegenerate(sectionIndex: number, instruction: string) {
    if (isGenerating) return
    setIsGenerating(true)
    resetAutoFixState()
    setRegeneratingSection(sectionIndex)
    setExpandedSection(null)
    // Section regeneration is now handled via iteration in the new code-gen approach
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: instruction || `Improve section ${sectionIndex + 1}` },
      { role: 'assistant', content: 'Regenerating section…', type: 'status' },
    ])

    try {
      await consumeStream(
        '/api/quante/iterate',
        { projectId, instruction: instruction || `Improve section ${sectionIndex + 1}` },
        (reply, deploymentId, newPreviewUrl, versionId) => {
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1] = {
              role: 'assistant',
              content: reply ?? 'Section updated.',
              type: 'done',
            }
            return updated
          })
          setSectionInput('')
          if (versionId) lastPaidVersionIdRef.current = versionId
          refreshBalance()
          fetchVersions()
          const secUrl = resolveUrl(newPreviewUrl)
          if (secUrl) setPreviewUrl(secUrl)
          if (hostingPaused && newPreviewUrl?.includes('vercel.app')) {
            setMessages(prev => [...prev, { role: 'assistant', content: hostingPausedNotice, type: 'status' }])
          }
          if (deploymentId) startLogStreaming(deploymentId)
        },
        () => refreshBalance(),
      )
    } catch {
      refreshBalance()
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: 'Section update failed.', type: 'error' }
        return updated
      })
    } finally {
      setIsGenerating(false)
      setRegeneratingSection(null)
    }
  }

  async function triggerRedeploy() {
    try {
      const res = await fetch(`/api/projects/${projectId}/redeploy`, { method: 'POST' })
      if (!res.ok) {
        const err = await res.json().catch(() => null) as { error?: string } | null
        if (err?.error) setMessages(prev => [...prev, { role: 'assistant', content: err.error!, type: 'error' }])
        return
      }
      const data = await res.json() as { deploymentId?: string; previewUrl?: string }
      const redeployUrl = resolveUrl(data.previewUrl)
      if (redeployUrl) { setPreviewUrl(redeployUrl); setPreviewReady(false) }
      // Paused hosting → the server built a preview only, not the production redeploy.
      if (hostingPaused && data.previewUrl?.includes('vercel.app')) {
        setMessages(prev => [...prev, { role: 'assistant', content: hostingPausedNotice, type: 'status' }])
      }
      if (data.deploymentId) startLogStreaming(data.deploymentId)
    } catch {}
  }

  async function handleRestore(versionId: string) {
    setShowVersions(false)
    try {
      const res = await fetch(`/api/projects/${projectId}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionId }),
      })
      if (res.ok) {
        fetchVersions()
        setMessages((prev) => [...prev, { role: 'assistant', content: 'Version restored — rebuilding…', type: 'done' }])
        await triggerRedeploy()
      } else {
        // 429 too many restores, 503 temporarily unavailable, 404 version gone …
        const err = await res.json().catch(() => null) as { error?: string } | null
        setMessages(prev => [...prev, { role: 'assistant', content: err?.error ?? `Could not restore this version (${res.status}).`, type: 'error' }])
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Could not restore this version. Please try again.', type: 'error' }])
    }
  }

  async function handleExport(includeAdmin = false) {
    if (!hasGeneratedOnce) return
    if (includeAdmin ? isExportingAdmin : isExporting) return
    includeAdmin ? setIsExportingAdmin(true) : setIsExporting(true)
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, includeAdmin }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        alert(serverErrorText(data, 'Export failed.'))
        return
      }
      const blob = await res.blob()
      const disposition = res.headers.get('Content-Disposition') ?? ''
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? 'store.zip'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = filename; a.click()
      URL.revokeObjectURL(url)
      refreshBalance()
    } catch {
      alert('Export failed.')
    } finally {
      includeAdmin ? setIsExportingAdmin(false) : setIsExporting(false)
    }
  }

  function stopDeployPoll() {
    if (deployPollRef.current) {
      clearInterval(deployPollRef.current)
      deployPollRef.current = null
    }
  }

  async function pollDeployStatus(deploymentId: string) {
    try {
      const res = await fetch(`/api/deploy?id=${encodeURIComponent(deploymentId)}`)
      if (!res.ok) return
      const data = await res.json()

      if (data.status === 'ready') {
        stopDeployPoll()
        setIsDeploying(false)
        setShowPushToLive(false)
        setDeployStatus('ready')
        const safeUrl = (data.url && !data.url.includes('://null')) ? data.url : null
        setDeployUrl(safeUrl)
        setDeployDomain(data.domain ?? null)
        setLiveDeployment((prev) => prev ? { ...prev, status: 'ready', url: safeUrl ?? prev.url, domain: data.domain ?? prev.domain } : null)
        const liveUrl = resolveUrl(data.url)
        if (liveUrl) setPreviewUrl(liveUrl)
        setPreviewReady(true)
        setRightPanel('preview')
        refreshBalance()
        fetchPublishState()
        const wasStoreUpdate = storeUpdateDeployRef.current === deploymentId
        if (wasStoreUpdate) storeUpdateDeployRef.current = null
        setMessages((prev) => [
          ...prev,
          wasStoreUpdate
            ? { role: 'assistant', content: `Store updated — **${data.domain ?? data.url}** now runs the latest platform version.`, type: 'done' }
            : { role: 'assistant', content: `Your store is on Q-LIVE at **${data.domain ?? data.url}** — open the Hosting tab to manage your domain.`, type: 'done' },
        ])
      } else if (data.status === 'error' || data.status === 'canceled') {
        stopDeployPoll()
        setIsDeploying(false)
        setDeployStatus('error')
        const detail = data.errorMessage ? `\n\`\`\`\n${data.errorMessage}\n\`\`\`` : ''
        if (storeUpdateDeployRef.current === deploymentId) {
          // Free platform store update: nothing was charged and the previous build stays live.
          storeUpdateDeployRef.current = null
          setStoreUpdateError('The store update failed — your current store is still live and unchanged.')
          setMessages((prev) => [
            ...prev,
            { role: 'assistant', content: `The store update failed. Your current store is still live and unchanged — nothing was charged.${detail}`, type: 'error' },
          ])
        } else {
          setMessages((prev) => [
            ...prev,
            { role: 'assistant', content: `Deployment failed. Your credits were not charged.${detail}`, type: 'error' },
          ])
        }
      }
    } catch {}
  }

  // Draft/publish: promote the latest draft build (instant, no rebuild) — or, when there
  // is no promotable build of the latest version (theme-only change, older scaffold, first
  // go-live), fall back to Push to Live's full production build.
  async function handlePublish() {
    if (isPublishing || isDeploying) return
    setIsPublishing(true)
    try {
      const res = await fetch(`/api/projects/${projectId}/publish`, { method: 'POST' })
      const data = await res.json().catch(() => ({} as Record<string, unknown>)) as {
        mode?: string; url?: string | null; versionNo?: number; error?: string; code?: string; reason?: string
      }
      if (res.status === 409 && data.code === 'draft_building') {
        setPendingPublish(true)
        setMessages((prev) => [...prev, { role: 'assistant', content: 'Your latest changes are still building — they go live automatically as soon as the build is ready (~1 min).', type: 'status' }])
        return
      }
      if (!res.ok) {
        setMessages((prev) => [...prev, { role: 'assistant', content: data.error ?? `Publish failed (${res.status}).`, type: 'error' }])
        return
      }
      if (data.mode === 'promoted') {
        const url = data.url ?? storeUrl
        setDeployStatus('ready')
        if (url) { setDeployUrl(url); setPreviewUrl(url); setPreviewReady(true) }
        setMessages((prev) => [...prev, { role: 'assistant', content: `Published v${data.versionNo} — it's live at **${(url ?? '').replace('https://', '')}**.`, type: 'done' }])
        fetchPublishState()
        return
      }
      if (data.mode === 'up_to_date') {
        setMessages((prev) => [...prev, { role: 'assistant', content: 'Your live store already has the latest version.', type: 'done' }])
        fetchPublishState()
        return
      }
      // 'rebuild' — a full production build of the latest version.
      await handleDeploy()
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Publish request failed. Try again.', type: 'error' }])
    } finally {
      setIsPublishing(false)
    }
  }

  // Visual editor closed (Done / Publish). Its edits were already built as a draft by the
  // editor (build_draft) — show that build like a chat edit's, and with Publish go live as
  // soon as it is ready.
  function handleEditorExit(build: { deploymentId: string | null; previewUrl: string | null } | null, publish: boolean) {
    setVisualEdit(false)
    fetchVersions()
    fetchPublishState()
    if (build?.deploymentId) {
      const url = resolveUrl(build.previewUrl)
      if (url) { setPreviewUrl(url); setPreviewReady(false) }
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: publish
          ? 'Building your visual edits (~1 min) — they go live automatically as soon as the build is ready.'
          : draftMode
            ? 'Building a draft of your visual edits (~1 min) — your live store stays unchanged until you click **Publish**.'
            : 'Building a draft of your visual edits (~1 min).',
        type: 'status',
      }])
      startLogStreaming(build.deploymentId)
      if (publish) setPendingPublish(true)
    } else if (publish) {
      void handlePublish()
    }
  }

  async function handleDeploy() {
    if (!hasGeneratedOnce || isDeploying) return
    setShowPushToLive(false)
    setIsDeploying(true)
    setDeployStatus('building')
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', content: 'Putting your store on Q-LIVE…', type: 'status' },
    ])

    try {
      const res = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      })
      const data = await res.json().catch(() => ({} as { error?: string; code?: string }))
      if (!res.ok) {
        setIsDeploying(false)
        setDeployStatus('error')
        // 402 SUBSCRIPTION_REQUIRED covers both an ended trial and a suspended store — use
        // the server's wording; 429 (deploy throttle) / 503 (plan check) show their text too.
        // A never-live store with no trial stamp can only be refused because the owner's
        // one free trial was used on another store — switch to the "trial used" state so
        // the Subscribe buttons render without a reload.
        if (data.code === 'SUBSCRIPTION_REQUIRED' && !hostingInfo.suspendedAt
          && (/already used/i.test(data.error ?? '') || hostingInfo.trialEndsAt === null)) {
          setTrialUsedOnDeploy(true)
        }
        const msg = data.code === 'SUBSCRIPTION_REQUIRED'
          ? `${data.error ?? 'Trial ended — subscribe to keep hosting.'} (${formatHostingBoth()}). Click **Subscribe** below.`
          : serverErrorText(data, `Deployment failed (${res.status}).`)
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: msg, type: 'error' }
          return updated
        })
        return
      }

      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: 'Building store… this takes 2–3 minutes.', type: 'status' }
        return updated
      })

      // Poll for status every 12 seconds
      deployPollRef.current = setInterval(() => pollDeployStatus(data.deploymentId), 12000)
    } catch {
      setIsDeploying(false)
      setDeployStatus('error')
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: 'Deployment request failed. Try again.', type: 'error' }
        return updated
      })
    }
  }

  // Free platform scaffold update: rebuilds the version that is live right now (never
  // unpublished edits) and follows the build with the same polling as Push to Live.
  async function handleStoreUpdate() {
    if (isUpdatingStore || isDeploying) return
    setIsUpdatingStore(true)
    setStoreUpdateError(null)
    try {
      const res = await fetch(`/api/projects/${projectId}/scaffold-update`, { method: 'POST' })
      const data = await res.json().catch(() => ({} as { error?: string; deploymentId?: string; reason?: string }))
      const deploymentId = typeof data.deploymentId === 'string' ? data.deploymentId : null
      if (!res.ok && !(data.reason === 'already_building' && deploymentId)) {
        const msg = serverErrorText(data, `Store update failed (${res.status}).`)
        setStoreUpdateError(msg)
        setMessages((prev) => [...prev, { role: 'assistant', content: msg, type: 'error' }])
        if (data.reason === 'up_to_date') setStoreUpdateAvailable(false)
        return
      }
      setStoreUpdateAvailable(false)
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: 'Updating your store… this takes 2–3 minutes. Your content stays the same, and if the update fails your current store stays live.',
        type: 'status',
      }])
      if (deploymentId) {
        stopDeployPoll()
        storeUpdateDeployRef.current = deploymentId
        setIsDeploying(true)
        setDeployStatus('building')
        deployPollRef.current = setInterval(() => pollDeployStatus(deploymentId), 12000)
      }
    } catch {
      const msg = 'Store update request failed. Try again.'
      setStoreUpdateError(msg)
      setMessages((prev) => [...prev, { role: 'assistant', content: msg, type: 'error' }])
    } finally {
      setIsUpdatingStore(false)
    }
  }

  // Show success message after Stripe redirect
  useEffect(() => {
    if (searchParams.get('hosting') === 'subscribed') {
      setMessages((prev) => [...prev, { role: 'assistant', content: '🎉 Hosting subscription activated! Your store will stay live.', type: 'done' }])
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleHostingSubscribe(interval: 'month' | 'year' = 'year') {
    if (isSubscribing) return
    setIsSubscribing(true)
    try {
      const res = await fetch('/api/hosting/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, interval }),
      })
      const data = await res.json()
      if (!res.ok) {
        alert(data.error ?? 'Failed to start checkout.')
        return
      }
      window.location.href = data.url
    } catch {
      alert('Something went wrong.')
    } finally {
      setIsSubscribing(false)
    }
  }

  // /api/projects/[id]/orders now serves PAID store_orders (with line items) in the legacy
  // shape — it no longer touches merchant Stripe keys, so 'NO_STRIPE_KEY' can't happen.
  // It stays the source here (not /store-orders) because this panel lists line items,
  // which /store-orders doesn't return; the "All orders" tab uses /store-orders.
  async function handleLoadOrders() {
    setIsLoadingOrders(true)
    setOrdersError(null)
    try {
      const res = await fetch(`/api/projects/${projectId}/orders`)
      const data = await res.json()
      if (!res.ok) {
        setOrdersError(data.error === 'NO_STRIPE_KEY' ? 'no_key' : (data.error ?? 'Failed to load orders.'))
        return
      }
      setOrders(data.orders ?? [])
      setOrderRevenue(data.revenue ?? 0)
    } catch {
      setOrdersError('Something went wrong.')
    } finally {
      setIsLoadingOrders(false)
    }
  }

  async function handleLoadStoreOrders() {
    setIsLoadingStoreOrders(true)
    try {
      const res = await fetch(`/api/projects/${projectId}/store-orders`)
      const data = await res.json()
      if (!res.ok) return
      setStoreOrders(data.orders ?? [])
      setStoreOrderRevenue(data.revenue ?? 0)
    } catch {
      // non-fatal
    } finally {
      setIsLoadingStoreOrders(false)
    }
  }

  async function handleLoadCustomers() {
    setIsLoadingCustomers(true)
    try {
      const res = await fetch(`/api/projects/${projectId}/customers`)
      const data = await res.json()
      if (!res.ok) return
      setCustomers(data.customers ?? [])
    } catch {
      // non-fatal
    } finally {
      setIsLoadingCustomers(false)
    }
  }

  function exportCustomersCsv() {
    const header = 'Email,Name,Phone,Orders,Total Spent,Currency,First Order,Last Order'
    const rows = customers.map(c =>
      [c.email, c.name, c.phone ?? '', c.orderCount, c.totalSpent.toFixed(2), c.currency,
        new Date(c.firstOrderAt).toLocaleDateString('en-GB'),
        new Date(c.lastOrderAt).toLocaleDateString('en-GB'),
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')
    )
    const csv = [header, ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'customers.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  async function handleCreateShipment(orderId: string, weight = 1) {
    setCreatingShipment(orderId)
    try {
      const res = await fetch(`/api/projects/${projectId}/store-orders/${orderId}/zasilkovna-shipment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weight }),
      })
      const data = await res.json()
      if (!res.ok) {
        setShipmentResults(p => ({ ...p, [orderId]: { error: data.error ?? 'Failed to create shipment.' } }))
      } else {
        setShipmentResults(p => ({ ...p, [orderId]: { barcode: data.barcode } }))
        // refresh orders so status updates
        handleLoadStoreOrders()
      }
    } catch {
      setShipmentResults(p => ({ ...p, [orderId]: { error: 'Network error.' } }))
    } finally {
      setCreatingShipment(null)
    }
  }

  async function handleSaveZasilkovna() {
    if (!zasilkovnaKey && !zasilkovnaPassword) return
    setIsSavingZasilkovna(true)
    try {
      const body: Record<string, string> = {}
      if (zasilkovnaKey) body.zasilkovnaApiKey = zasilkovnaKey
      if (zasilkovnaPassword) body.zasilkovnaApiPassword = zasilkovnaPassword
      const res = await fetch(`/api/projects/${projectId}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) { alert('Failed to save.'); return }
      if (zasilkovnaKey) setHasZasilkovnaKey(true)
      if (zasilkovnaPassword) setHasZasilkovnaPassword(true)
      setZasilkovnaKey('')
      setZasilkovnaPassword('')
    } catch {
      alert('Something went wrong.')
    } finally {
      setIsSavingZasilkovna(false)
    }
  }

  async function handleSaveDhl() {
    if (!dhlApiKey && !dhlApiSecret && !dhlAccountNumber) return
    setIsSavingDhl(true)
    try {
      const body: Record<string, string> = {}
      if (dhlApiKey) body.dhlApiKey = dhlApiKey
      if (dhlApiSecret) body.dhlApiSecret = dhlApiSecret
      if (dhlAccountNumber) body.dhlAccountNumber = dhlAccountNumber
      const res = await fetch(`/api/projects/${projectId}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) { alert('Failed to save.'); return }
      if (dhlApiKey) setHasDhlApiKey(true)
      if (dhlApiSecret) setHasDhlApiSecret(true)
      if (dhlAccountNumber) setHasDhlAccount(true)
      setDhlApiKey(''); setDhlApiSecret(''); setDhlAccountNumber('')
    } catch {
      alert('Something went wrong.')
    } finally {
      setIsSavingDhl(false)
    }
  }

  async function handleCreateDhlShipment(orderId: string, opts: { weight?: number; length?: number; width?: number; height?: number; description?: string } = {}) {
    setCreatingDhlShipment(orderId)
    try {
      const res = await fetch(`/api/projects/${projectId}/store-orders/${orderId}/dhl-shipment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weight: opts.weight ?? 1, ...opts }),
      })
      const data = await res.json()
      if (!res.ok) {
        setDhlResults(p => ({ ...p, [orderId]: { error: data.error ?? 'DHL API error.' } }))
      } else {
        setDhlResults(p => ({ ...p, [orderId]: { trackingNumber: data.trackingNumber, trackingUrl: data.trackingUrl, labelBase64: data.labelBase64 } }))
        handleLoadStoreOrders()
      }
    } catch {
      setDhlResults(p => ({ ...p, [orderId]: { error: 'Network error.' } }))
    } finally {
      setCreatingDhlShipment(null)
    }
  }

  function downloadLabelPdf(fileName: string, base64: string) {
    const byteArray = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    const blob = new Blob([byteArray], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = fileName; a.click()
    URL.revokeObjectURL(url)
  }

  async function handleSaveGls() {
    if (!glsUsername && !glsPassword && !glsClientNumber) return
    setIsSavingGls(true)
    try {
      const body: Record<string, string> = { glsCountry }
      if (glsUsername) body.glsUsername = glsUsername
      if (glsPassword) body.glsPassword = glsPassword
      if (glsClientNumber) body.glsClientNumber = glsClientNumber
      const res = await fetch(`/api/projects/${projectId}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) { alert('Failed to save.'); return }
      if (glsUsername) setHasGlsUsername(true)
      if (glsPassword) setHasGlsPassword(true)
      if (glsClientNumber) setHasGlsClientNumber(true)
      setGlsUsername(''); setGlsPassword(''); setGlsClientNumber('')
    } catch {
      alert('Something went wrong.')
    } finally {
      setIsSavingGls(false)
    }
  }

  async function handleCreateGlsShipment(orderId: string) {
    setCreatingGlsShipment(orderId)
    try {
      const res = await fetch(`/api/projects/${projectId}/store-orders/${orderId}/gls-shipment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) {
        setGlsResults(p => ({ ...p, [orderId]: { error: data.error ?? 'GLS API error.' } }))
      } else {
        setGlsResults(p => ({ ...p, [orderId]: { parcelNumber: data.parcelNumber, trackingUrl: data.trackingUrl, labelBase64: data.labelBase64 } }))
        handleLoadStoreOrders()
      }
    } catch {
      setGlsResults(p => ({ ...p, [orderId]: { error: 'Network error.' } }))
    } finally {
      setCreatingGlsShipment(null)
    }
  }

  async function handleSaveByrd() {
    if (!byrdApiKey && !byrdApiSecret) return
    setIsSavingByrd(true)
    try {
      const body: Record<string, string> = {}
      if (byrdApiKey) body.byrdApiKey = byrdApiKey
      if (byrdApiSecret) body.byrdApiSecret = byrdApiSecret
      const res = await fetch(`/api/projects/${projectId}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) { alert('Failed to save.'); return }
      if (byrdApiKey) setHasByrdApiKey(true)
      if (byrdApiSecret) setHasByrdApiSecret(true)
      setByrdApiKey(''); setByrdApiSecret('')
    } catch {
      alert('Something went wrong.')
    } finally {
      setIsSavingByrd(false)
    }
  }

  async function handleSendToByrd(orderId: string) {
    setSendingToByrd(orderId)
    try {
      const res = await fetch(`/api/projects/${projectId}/store-orders/${orderId}/fulfillment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) {
        setByrdResults(p => ({ ...p, [orderId]: { error: data.error ?? 'byrd API error.' } }))
      } else {
        setByrdResults(p => ({ ...p, [orderId]: { byrdId: data.byrdId, status: data.status } }))
        handleLoadStoreOrders()
      }
    } catch {
      setByrdResults(p => ({ ...p, [orderId]: { error: 'Network error.' } }))
    } finally {
      setSendingToByrd(null)
    }
  }

  async function handleRefreshByrd(orderId: string) {
    setRefreshingByrd(orderId)
    try {
      const res = await fetch(`/api/projects/${projectId}/store-orders/${orderId}/fulfillment`)
      const data = await res.json()
      if (!res.ok) {
        setByrdResults(p => ({ ...p, [orderId]: { ...p[orderId], error: data.error ?? 'byrd API error.' } }))
      } else {
        setByrdResults(p => ({ ...p, [orderId]: { byrdId: data.byrdId, status: data.status, trackingNumber: data.trackingNumber ?? undefined, trackingUrl: data.trackingUrl ?? undefined } }))
        if (data.orderShipped) handleLoadStoreOrders()
      }
    } catch {
      setByrdResults(p => ({ ...p, [orderId]: { ...p[orderId], error: 'Network error.' } }))
    } finally {
      setRefreshingByrd(null)
    }
  }

  async function handleAddDomain() {
    const domain = customDomainInput.trim()
    if (!domain || isAddingDomain) return
    setIsAddingDomain(true)
    setDomainResult(null)
    try {
      const res = await fetch('/api/hosting/domain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, domain }),
      })
      const data = await res.json()
      if (!res.ok) { alert(data.error ?? 'Failed to add domain.'); return }
      setDomainResult({ domain: data.domain, verified: data.verified, dnsInstructions: data.dnsInstructions })
      setLiveDeployment((prev) => prev ? { ...prev, customDomain: data.domain, customDomainVerified: data.verified } : null)
    } catch {
      alert('Something went wrong.')
    } finally {
      setIsAddingDomain(false)
    }
  }

  async function handleDomainSearch() {
    if (!domainQuery.trim() || domainSearching) return
    setDomainSearching(true)
    setDomainResults([])
    setDomainSearched(true)
    setDomainSearchError(null)
    try {
      const res = await fetch(`/api/domains/search?q=${encodeURIComponent(domainQuery.trim())}`)
      // The API may return 200 with an error field (bad query, unauthorized),
      // or a network-level failure. Either way — surface a message the user
      // can act on instead of leaving the panel silent.
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setDomainSearchError(
          res.status === 401
            ? 'Sign in to search domains.'
            : (data?.error as string | undefined) ?? 'Domain search failed. Please try again.',
        )
      } else {
        setDomainResults(data.results ?? [])
      }
    } catch {
      setDomainSearchError('Domain search failed. Please check your connection and try again.')
    } finally {
      setDomainSearching(false)
    }
  }

  function handleDomainBuy(domain: string, price: number) {
    // Registrant data (WHOIS record) is required before we can charge for
    // this — open the contact form instead of hitting checkout directly.
    setPendingBuyDomain({ domain, price })
  }

  async function handleConfirmDomainPurchase(registrant: DomainRegistrant) {
    if (!pendingBuyDomain) return
    setDomainPurchasing(true)
    try {
      const res = await fetch('/api/domains/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: pendingBuyDomain.domain,
          projectId,
          price: pendingBuyDomain.price,
          includeProtection: true,
          registrant,
        }),
      })
      const data = await res.json()
      if (data.url) {
        window.open(data.url, '_blank')
        setPendingBuyDomain(null)
      } else {
        alert(data.error ?? 'Could not start checkout. Please try again.')
      }
    } catch {
      alert('Something went wrong. Please try again.')
    }
    setDomainPurchasing(false)
  }

  async function handleDomainConnect() {
    if (!domainConnectInput.trim() || domainConnecting) return
    setDomainConnecting(true)
    setDomainConnectResult(null)
    try {
      const res = await fetch('/api/domains/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: domainConnectInput.trim(), projectId }),
      })
      const data = await res.json().catch(() => ({} as { error?: string }))
      if (data.instructions) setDomainConnectResult({ instructions: data.instructions, dnsValue: data.dnsValue })
      // 400 not registered / platform domain, 409 held or being bought elsewhere, 429 rate limit
      else if (!res.ok) alert(data.error ?? 'Could not connect this domain.')
    } catch { alert('Something went wrong. Please try again.') }
    setDomainConnecting(false)
  }

  // Attaches a domain the user already owns (bought via /domains without picking a
  // store, so it's sitting with project_id = null) to this project. Pairs with the
  // "Your domains" / "Available to connect" split below — see StudioClient render
  // and app/api/domains/[id]/route.ts PATCH handler (added 2026-08-21).
  async function handleDomainAssign(domainId: string) {
    if (domainAssigning) return
    setDomainAssigning(domainId)
    try {
      const res = await fetch(`/api/domains/${domainId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      })
      if (res.ok) {
        setOwnedDomains(prev => prev.map(d => (d.id === domainId ? { ...d, project_id: projectId } : d)))
      } else {
        // 409 inactive / already assigned, 502 Vercel attach failed
        const data = await res.json().catch(() => null) as { error?: string } | null
        alert(data?.error ?? 'Could not connect this domain.')
      }
    } catch { alert('Something went wrong. Please try again.') }
    setDomainAssigning(null)
  }

  // Payable balances per currency (from /api/earnings byCurrency; older responses only
  // carry the single display currency).
  const payableBalances = (earnings?.byCurrency
    ?? (earnings ? [{ currency: earnings.currency, availableCents: Math.round(earnings.available * 100), heldCents: earnings.heldCents ?? 0, pendingPayoutCents: 0, saleCount: earnings.saleCount }] : [])
  ).filter((b) => b.availableCents > 0).sort((a, b) => b.availableCents - a.availableCents)
  const selectedPayoutCurrency = (payoutCurrency && payableBalances.some((b) => b.currency === payoutCurrency))
    ? payoutCurrency
    : (payableBalances[0]?.currency ?? null)
  // Changing IBAN / holder pauses payouts and clears identity verification server-side.
  const normIban = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, '').toUpperCase()
  const payoutAccountWillChange = !!payoutAccount?.iban && (
    normIban(ibanInput) !== normIban(payoutAccount.iban)
    || holderInput.trim() !== (payoutAccount.account_holder_name ?? '').trim()
  )
  const payoutsPausedUntil = payoutAccount?.payouts_available_from && Date.parse(payoutAccount.payouts_available_from) > Date.now()
    ? payoutAccount.payouts_available_from
    : null

  function reloadPayoutAccount() {
    fetch(`/api/payout/account?project_id=${projectId}`)
      .then((r) => r.json())
      .then((d) => { if (!d.error) setPayoutAccount(d) })
      .catch(() => {})
  }

  async function handleSaveIban() {
    if (!ibanInput.trim() || !holderInput.trim()) return
    const changing = payoutAccountWillChange
    const isFirstAccount = !payoutAccount?.iban
    setIsSavingIban(true)
    setPayoutMsg(null)
    try {
      const res = await fetch('/api/payout/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, iban: ibanInput.trim(), accountHolderName: holderInput.trim() }),
      })
      const data = await res.json().catch(() => ({} as { ok?: boolean; error?: string }))
      if (data.ok) {
        setPayoutAccount((prev) => ({ ...prev, iban: ibanInput.trim(), account_holder_name: holderInput.trim() }))
        setPayoutMsgIsError(false)
        // The server starts the 7-day waiting period on the first save too (not only on a change).
        setPayoutMsg(changing
          ? 'Payout account updated. For your security, payouts are paused for 7 days and the new account must be re-verified before the next payout.'
          : isFirstAccount
            ? 'Payout account saved. For your security, payouts become available 7 days after an account is added, once we have verified the account holder.'
            : 'Payout account saved.')
        reloadPayoutAccount()
      } else {
        setPayoutMsgIsError(true)
        setPayoutMsg(data.error ?? 'Failed to save payout account.')
      }
    } catch {
      setPayoutMsgIsError(true)
      setPayoutMsg('Something went wrong.')
    }
    setIsSavingIban(false)
  }

  async function handleRequestPayout() {
    if (!selectedPayoutCurrency) return
    setIsRequestingPayout(true)
    setPayoutMsg(null)
    try {
      const res = await fetch('/api/payout/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, currency: selectedPayoutCurrency }),
      })
      const data = await res.json().catch(() => ({} as { ok?: boolean; error?: string }))
      if (data.ok) {
        const cur = typeof data.currency === 'string' ? data.currency.toUpperCase() : selectedPayoutCurrency
        setPayoutMsgIsError(false)
        setPayoutMsg(`Payout of ${(data.amountCents / 100).toFixed(2)} ${cur} requested. We'll process it within 2 business days.`)
        // Refresh earnings
        fetch(`/api/earnings?project_id=${projectId}`)
          .then((r) => r.json())
          .then((d) => { if (!d.error) setEarnings(d) })
          .catch(() => {})
      } else {
        // 403 awaiting identity verification, 409 paused after an account change or a
        // request already in progress, 400 below the minimum — the server says which.
        setPayoutMsgIsError(true)
        setPayoutMsg(data.error ?? 'Request failed.')
      }
    } catch {
      setPayoutMsgIsError(true)
      setPayoutMsg('Something went wrong.')
    }
    setIsRequestingPayout(false)
  }

  async function handleSaveManifest(_updatedManifest: ShopManifest, _prompt: string): Promise<boolean> {
    // Manifest editing is no longer supported in the code-gen approach.
    // Direct edits should be done via chat (iterate).
    return false
  }

  async function handleUploadImage(file: File, onDone: (url: string) => void) {
    setIsUploadingImage(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('projectId', projectId)
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      // 413 too large / 415 wrong type / 429 rate limit all carry a readable { error }
      if (!res.ok) { alert(await uploadErrorText(res, 'Upload failed.')); return }
      const { url } = await res.json()
      onDone(url)
    } catch { alert('Upload failed.') }
    finally { setIsUploadingImage(false) }
  }

  async function handleChatImageSelect(file: File) {
    const previewUrl = URL.createObjectURL(file)
    setChatAttachedImage({ name: file.name, previewUrl, uploadedUrl: null, uploading: true })
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('projectId', projectId)
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      if (!res.ok) {
        alert(await uploadErrorText(res, 'Image upload failed.'))
        setChatAttachedImage(null)
        return
      }
      const { url } = await res.json()
      setChatAttachedImage((prev) => (prev ? { ...prev, uploadedUrl: url, uploading: false } : prev))
    } catch {
      alert('Image upload failed.')
      setChatAttachedImage(null)
    }
  }

  function clearChatAttachedImage() {
    if (chatAttachedImage) URL.revokeObjectURL(chatAttachedImage.previewUrl)
    setChatAttachedImage(null)
  }

  function openImagePicker(onDone: (url: string) => void, ref: React.RefObject<HTMLInputElement | null>) {
    setPendingImageTarget(() => onDone)
    ref.current?.click()
  }

  async function handleVisionAnalyze(file: File) {
    // Works for both manifest stores (applies directly to design tokens) and
    // code-gen stores (translated into a chat instruction in handleApplyVision below)
    // — the /api/quante/vision endpoint itself is manifest-agnostic.
    setIsVisionAnalyzing(true)
    setVisionResult(null)
    try {
      // Convert to base64
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve((reader.result as string).split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const mimeType = file.type || 'image/jpeg'
      const res = await fetch('/api/quante/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType, projectId }),
      })
      const data = await res.json().catch(() => ({} as { error?: string }))
      // 402 (credits / billing hold) and 429 (rate limit) carry the reason in `error`
      if (!res.ok) { alert(serverErrorText(data, `Vision analysis failed (${res.status}).`)); return }
      setVisionResult(data.vision)
      if (data.balanceAfter !== undefined) setBalance(data.balanceAfter)
    } catch { alert('Vision analysis failed.') }
    finally { setIsVisionAnalyzing(false) }
  }

  async function handleApplyVision() {
    if (!visionResult) return
    const v = visionResult

    // Code-gen stores have no manifest to patch directly — translate the
    // extracted design system into a chat instruction and send it through
    // the normal iterate flow instead.
    if (!currentManifest) {
      const paletteDesc = Object.entries(v.palette).map(([k, hex]) => `${k}: ${hex}`).join(', ')
      const instruction = `Apply this design system extracted from a reference image — palette (${paletteDesc}), heading font "${v.typography.headingFont}", body font "${v.typography.bodyFont}", ${v.radius} corner radius, ${v.density} density, ${v.motion} motion, ${v.voice} voice. ${v.reasoning}`
      setVisionResult(null)
      await handleSend(instruction)
      return
    }

    const updated: ShopManifest = {
      ...currentManifest,
      brand: { ...currentManifest.brand, voice: (v.voice as ShopManifest['brand']['voice']) ?? currentManifest.brand.voice },
      design: {
        ...currentManifest.design,
        palette: { ...currentManifest.design.palette, ...(v.palette as ShopManifest['design']['palette']) },
        typography: {
          ...currentManifest.design.typography,
          headingFont: v.typography.headingFont || currentManifest.design.typography.headingFont,
          bodyFont: v.typography.bodyFont || currentManifest.design.typography.bodyFont,
          scale: (v.typography.scale as ShopManifest['design']['typography']['scale']) || currentManifest.design.typography.scale,
        },
        radius: (v.radius as ShopManifest['design']['radius']) || currentManifest.design.radius,
        density: (v.density as ShopManifest['design']['density']) || currentManifest.design.density,
        motion: (v.motion as ShopManifest['design']['motion']) || currentManifest.design.motion,
      },
    }
    const ok = await handleSaveManifest(updated, 'Vision: applied image brand extraction')
    if (ok) setVisionResult(null)
  }

  async function handleImageSuggest() {
    if (!productDraft) return
    setIsSuggestingImages(true)
    setSuggestedImages(null)
    try {
      const res = await fetch('/api/quante/image-suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productName: productDraft.name, productDescription: productDraft.description, projectId }),
      })
      const data = await res.json().catch(() => ({} as { error?: string }))
      if (!res.ok) { alert(serverErrorText(data, `Image suggestion failed (${res.status}).`)); return }
      setSuggestedImages(data.images ?? [])
      if (data.balanceAfter !== undefined) setBalance(data.balanceAfter)
    } catch { alert('Image suggestion failed.') }
    finally { setIsSuggestingImages(false) }
  }

  // ── Code-gen product editing (data/products.ts in code_versions) ────────────
  function draftToStoreProduct(d: ProductDraft): StoreProduct {
    const p: StoreProduct = {
      id: d.id,
      name: d.name.trim(),
      description: d.description,
      price: parseFloat(d.price) || 0,
      images: d.images,
      slug: d.slug || toSlug(d.name),
      available: d.available,
    }
    const compareAt = parseFloat(d.compareAtPrice)
    if (Number.isFinite(compareAt) && compareAt > 0) p.compareAtPrice = compareAt
    if (d.sku.trim()) p.sku = d.sku.trim()
    const tags = d.tags.split(',').map(t => t.trim()).filter(Boolean)
    if (tags.length) p.tags = tags
    if (d.brand.trim()) p.brand = d.brand.trim()
    const gtin = validGtin(d.gtin)
    if (gtin) p.gtin = gtin
    return p
  }

  async function saveCodeProducts(next: StoreProduct[]) {
    setIsSavingProducts(true)
    try {
      const res = await fetch(`/api/projects/${projectId}/products`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ products: next }),
      })
      const data = await res.json()
      if (!res.ok) { alert(data.error ?? 'Failed to save products.'); return false }
      setCodeProducts(data.products ?? next)
      setProductsSavedNote(true)
      setTimeout(() => setProductsSavedNote(false), 6000)
      return true
    } catch { alert('Failed to save products.'); return false }
    finally { setIsSavingProducts(false) }
  }

  async function handleCodeProductSave() {
    if (!productDraft) return
    if (productDraft.gtin.trim() && !validGtin(productDraft.gtin)) {
      alert('This barcode is not valid. Check the digits (EAN has 8 or 13), or leave the field empty.')
      return
    }
    const list = codeProducts ?? []
    const existing = list.find(p => p.id === productDraft.id)
    const product = draftToStoreProduct(productDraft)
    // Preserve fields the form doesn't expose
    if (existing?.variants) product.variants = existing.variants
    if (existing?.lowStockThreshold !== undefined) product.lowStockThreshold = existing.lowStockThreshold
    const next = existing ? list.map(p => (p.id === product.id ? product : p)) : [...list, product]
    const ok = await saveCodeProducts(next)
    if (ok) setProductDraft(null)
  }

  async function handleCodeProductDelete(productId: string) {
    if (!codeProducts || !confirm('Delete this product?')) return
    await saveCodeProducts(codeProducts.filter(p => p.id !== productId))
  }

  async function handleCodeBulkDelete() {
    if (!codeProducts || selectedProductIds.size === 0) return
    const count = selectedProductIds.size
    if (!confirm(`Delete ${count} product${count > 1 ? 's' : ''}?`)) return
    const next = codeProducts.filter(p => !selectedProductIds.has(p.id))
    setSelectedProductIds(new Set())
    await saveCodeProducts(next)
  }

  function editProductWithQuante(name: string) {
    setAdminMode(false)
    setDesktopTab('chat')
    setActiveTab('chat')
    setInput(`Edit product "${name}": `)
    setTimeout(() => textareaRef.current?.focus(), 100)
  }

  async function handleInsightsRefresh() {
    setInsightsRefreshing(true)
    setInsightsError(null)
    try {
      const res = await fetch(`/api/projects/${projectId}/insights`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) { setInsightsError(data.error ?? 'Analysis failed.'); return }
      setInsightCards(data.insights ?? [])
      setInsightsUpdatedAt(data.updatedAt ?? null)
      if (typeof data.balance === 'number') setBalance(data.balance)
    } catch { setInsightsError('Analysis failed. Please try again.') }
    finally { setInsightsRefreshing(false) }
  }

  async function handleProductSave() {
    if (!productDraft) return
    if (!currentManifest) { await handleCodeProductSave(); return }
    const updated: ShopManifest = {
      ...currentManifest,
      catalog: {
        ...currentManifest.catalog,
        products: productDraft.id && currentManifest.catalog.products.find(p => p.id === productDraft.id)
          ? currentManifest.catalog.products.map(p =>
              p.id === productDraft.id
                ? { id: productDraft.id, name: productDraft.name, description: productDraft.description, price: parseFloat(productDraft.price) || 0, compareAtPrice: parseFloat(productDraft.compareAtPrice) || undefined, slug: productDraft.slug || toSlug(productDraft.name), images: productDraft.images, available: productDraft.available, tags: productDraft.tags ? productDraft.tags.split(',').map(t => t.trim()).filter(Boolean) : [] }
                : p
            )
          : [
              ...currentManifest.catalog.products,
              { id: productDraft.id, name: productDraft.name, description: productDraft.description, price: parseFloat(productDraft.price) || 0, compareAtPrice: parseFloat(productDraft.compareAtPrice) || undefined, slug: productDraft.slug || toSlug(productDraft.name), images: productDraft.images, available: productDraft.available, tags: productDraft.tags ? productDraft.tags.split(',').map(t => t.trim()).filter(Boolean) : [] },
            ],
      },
    }
    const ok = await handleSaveManifest(updated, `Product: ${productDraft.name}`)
    if (ok) setProductDraft(null)
  }

  async function handleProductDelete(productId: string) {
    if (!currentManifest || !confirm('Delete this product?')) return
    const updated: ShopManifest = {
      ...currentManifest,
      catalog: { ...currentManifest.catalog, products: currentManifest.catalog.products.filter(p => p.id !== productId) },
    }
    await handleSaveManifest(updated, 'Delete product')
  }

  async function handleSectionDirectSave() {
    if (!currentManifest || editingSection === null || !sectionDraft) return
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newSections = currentManifest.pages.home.map((s, i) => i === editingSection ? sectionDraft as any : s)
    const updated: ShopManifest = { ...currentManifest, pages: { ...currentManifest.pages, home: newSections } }
    const ok = await handleSaveManifest(updated, `Edit section ${editingSection + 1}`)
    if (ok) { setEditingSection(null); setSectionDraft(null); setSectionEditMode(null) }
  }

  async function handleReorderSections(fromIndex: number, toIndex: number) {
    if (!currentManifest || fromIndex === toIndex) return
    const sections = [...currentManifest.pages.home]
    const [moved] = sections.splice(fromIndex, 1)
    sections.splice(toIndex, 0, moved)
    const updated: ShopManifest = { ...currentManifest, pages: { ...currentManifest.pages, home: sections } }
    setCurrentManifest(updated)
    // shift hiddenSections indices
    setHiddenSections(prev => {
      const next = new Set<number>()
      prev.forEach(idx => {
        if (idx === fromIndex) { next.add(toIndex) }
        else if (fromIndex < toIndex && idx > fromIndex && idx <= toIndex) { next.add(idx - 1) }
        else if (fromIndex > toIndex && idx >= toIndex && idx < fromIndex) { next.add(idx + 1) }
        else { next.add(idx) }
      })
      return next
    })
    await handleSaveManifest(updated, 'Reordered sections')
  }

  async function handleAddSection(type: string) {
    if (!currentManifest) return
    const defaults: Record<string, object> = {
      hero:         { heading: 'New Hero', subheading: 'Your tagline here', ctaLabel: 'Shop now', ctaHref: '/products', layout: 'center' },
      productGrid:  { title: 'Products', count: 4 },
      featureRow:   { title: 'Why choose us', features: [{ icon: 'star', title: 'Feature', description: 'Description' }], layout: 'grid' },
      testimonials: { heading: 'What customers say', items: [{ quote: 'Great product!', author: 'Happy customer' }] },
      richText:     { content: 'Write your story here.' },
      banner:       { text: 'New arrivals are here', ctaLabel: 'Shop now', ctaHref: '/products' },
      newsletter:   { heading: 'Stay in touch', subheading: 'Get updates on new products and offers.', placeholder: 'your@email.com', ctaLabel: 'Subscribe' },
      gallery:      { heading: 'Gallery', images: [] },
      faq:          { heading: 'FAQ', items: [{ question: 'Question?', answer: 'Answer.' }] },
    }
    const newSection = { type, props: defaults[type] ?? {} } as Section
    const updated: ShopManifest = { ...currentManifest, pages: { ...currentManifest.pages, home: [...currentManifest.pages.home, newSection] } }
    setShowSectionPicker(false)
    setCurrentManifest(updated)
    await handleSaveManifest(updated, `Added ${type} section`)
  }

  async function handleDeleteSection(index: number) {
    if (!currentManifest) return
    const sections = currentManifest.pages.home.filter((_, i) => i !== index)
    const updated: ShopManifest = { ...currentManifest, pages: { ...currentManifest.pages, home: sections } }
    setCurrentManifest(updated)
    setEditingSection(null); setSectionDraft(null); setSectionEditMode(null)
    await handleSaveManifest(updated, `Removed section ${index + 1}`)
  }

  async function handleBulkDeleteProducts() {
    if (!currentManifest || selectedProductIds.size === 0) return
    const count = selectedProductIds.size
    if (!confirm(`Delete ${count} product${count > 1 ? 's' : ''}?`)) return
    const updated: ShopManifest = {
      ...currentManifest,
      catalog: { ...currentManifest.catalog, products: currentManifest.catalog.products.filter(p => !selectedProductIds.has(p.id)) },
    }
    setSelectedProductIds(new Set())
    await handleSaveManifest(updated, `Deleted ${count} products`)
  }

  const homeSections = currentManifest?.pages.home ?? []
  const latestVersion = versions[0]

  // Deployment derived state — used in TopBar and panels
  const liveDomain = liveDeployment?.customDomain || deployDomain || liveDeployment?.domain
  const liveUrlRaw = liveDeployment?.customDomain
    ? `https://${liveDeployment.customDomain}`
    : deployUrl || liveDeployment?.url
  const liveUrl = (liveUrlRaw && !liveUrlRaw.includes('://null')) ? liveUrlRaw : null

  // Publish readiness checklist
  const publishChecklist = currentManifest ? [
    { id: 'merchant', label: 'Business info (IČO, address, contact)', ok: !!(currentManifest.merchant?.ico && currentManifest.merchant?.obchodni_nazev && currentManifest.merchant?.kontakt?.email) },
    { id: 'legal', label: '4 legal pages in footer', ok: ['obchodni-podminky', 'ochrana-osobnich-udaju', 'cookies', 'kontakt'].every(slug => currentManifest.customPages?.some(p => p.slug === slug)) },
    { id: 'payment', label: 'At least 1 payment method', ok: !!(currentManifest.payments?.providers?.length || currentManifest.payments?.dobirka?.enabled || currentManifest.payments?.prevod?.enabled) },
    { id: 'shipping', label: 'At least 1 shipping method', ok: !!(currentManifest.shipping?.methods?.length) },
    { id: 'products', label: 'At least 1 product with price', ok: currentManifest.catalog.products.length > 0 && currentManifest.catalog.products.every(p => p.price > 0) },
    { id: 'product_images', label: 'Every product has at least 1 image', ok: currentManifest.catalog.products.length > 0 && currentManifest.catalog.products.every(p => (p.images?.length ?? 0) > 0) },
  ] : []
  const checklistAllOk = publishChecklist.every(c => c.ok)

  // ── Section direct-edit fields ────────────────────────────────────────────────
  function SectionEditFields() {
    if (!sectionDraft) return null
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = sectionDraft as any
    const set = (key: string, val: unknown) => setSectionDraft((prev: unknown) => ({ ...(prev as object), props: { ...(prev as any).props, [key]: val } }))
    const inputStyle = { width: '100%', fontSize: 12, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--secondary)', color: 'var(--foreground)', padding: '6px 8px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' as const }
    const taStyle = { ...inputStyle, resize: 'none' as const }
    const label = (t: string) => <p style={{ fontSize: 10, color: 'var(--muted-foreground)', marginBottom: 3, marginTop: 8 }}>{t}</p>

    if (d.type === 'hero') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Headline')}<textarea rows={2} style={taStyle} value={d.props.headline ?? ''} onChange={e => set('headline', e.target.value)} />
        {label('Subheadline')}<input style={inputStyle} value={d.props.subheadline ?? ''} onChange={e => set('subheadline', e.target.value)} />
        {label('CTA text')}<input style={inputStyle} value={d.props.ctaLabel ?? ''} onChange={e => set('ctaLabel', e.target.value)} />
        {label('CTA link')}<input style={inputStyle} value={d.props.ctaHref ?? ''} onChange={e => set('ctaHref', e.target.value)} />
        {label('Image URL')}
        <div style={{ display: 'flex', gap: 6 }}>
          <input style={{ ...inputStyle, flex: 1 }} value={d.props.imageSrc ?? ''} onChange={e => set('imageSrc', e.target.value)} placeholder="https://..." />
          <button onClick={() => openImagePicker(url => set('imageSrc', url), sectionImageInputRef)} style={{ fontSize: 11, padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--secondary)', color: 'var(--foreground)', cursor: 'pointer', flexShrink: 0 }}>
            {isUploadingImage ? '…' : '↑'}
          </button>
        </div>
      </div>
    )

    if (d.type === 'banner') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Text')}<input style={inputStyle} value={d.props.text ?? ''} onChange={e => set('text', e.target.value)} />
        {label('CTA text')}<input style={inputStyle} value={d.props.ctaLabel ?? ''} onChange={e => set('ctaLabel', e.target.value)} />
        {label('CTA link')}<input style={inputStyle} value={d.props.ctaHref ?? ''} onChange={e => set('ctaHref', e.target.value)} />
      </div>
    )

    if (d.type === 'newsletter') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title')}<input style={inputStyle} value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Description')}<input style={inputStyle} value={d.props.description ?? ''} onChange={e => set('description', e.target.value)} />
        {label('Button text')}<input style={inputStyle} value={d.props.buttonLabel ?? ''} onChange={e => set('buttonLabel', e.target.value)} />
      </div>
    )

    if (d.type === 'richText') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Content')}<textarea rows={5} style={taStyle} value={d.props.content ?? ''} onChange={e => set('content', e.target.value)} />
      </div>
    )

    if (d.type === 'faq') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title (optional)')}<input style={inputStyle} value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Items')}
        {(d.props.items as Array<{ question: string; answer: string }>).map((item, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 6, border: '1px solid var(--border)', background: 'rgb(var(--q-ink-rgb) / .03)' }}>
            <input style={{ ...inputStyle, marginBottom: 4 }} placeholder="Question" value={item.question} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], question: e.target.value }; set('items', items) }} />
            <textarea rows={2} style={taStyle} placeholder="Answer" value={item.answer} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], answer: e.target.value }; set('items', items) }} />
            <button onClick={() => { const items = d.props.items.filter((_: unknown, j: number) => j !== i); set('items', items) }} style={{ fontSize: 10, color: 'var(--q-danger-text)', background: 'none', border: 'none', cursor: 'pointer', marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('items', [...d.props.items, { question: '', answer: '' }])} style={{ fontSize: 11, padding: '5px', borderRadius: 6, border: '1px dashed var(--border)', background: 'none', color: 'var(--muted-foreground)', cursor: 'pointer' }}>+ Add item</button>
      </div>
    )

    if (d.type === 'featureRow') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title (optional)')}<input style={inputStyle} value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Features')}
        {(d.props.features as Array<{ title: string; description: string; icon?: string }>).map((f, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 6, border: '1px solid var(--border)', background: 'rgb(var(--q-ink-rgb) / .03)' }}>
            <input style={{ ...inputStyle, marginBottom: 4 }} placeholder="Title" value={f.title} onChange={e => { const items = [...d.props.features]; items[i] = { ...items[i], title: e.target.value }; set('features', items) }} />
            <textarea rows={2} style={taStyle} placeholder="Description" value={f.description} onChange={e => { const items = [...d.props.features]; items[i] = { ...items[i], description: e.target.value }; set('features', items) }} />
            <button onClick={() => set('features', d.props.features.filter((_: unknown, j: number) => j !== i))} style={{ fontSize: 10, color: 'var(--q-danger-text)', background: 'none', border: 'none', cursor: 'pointer', marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('features', [...d.props.features, { title: '', description: '' }])} style={{ fontSize: 11, padding: '5px', borderRadius: 6, border: '1px dashed var(--border)', background: 'none', color: 'var(--muted-foreground)', cursor: 'pointer' }}>+ Add feature</button>
      </div>
    )

    if (d.type === 'testimonials') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title (optional)')}<input style={inputStyle} value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Reviews')}
        {(d.props.items as Array<{ quote: string; author: string; role?: string }>).map((item, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 6, border: '1px solid var(--border)', background: 'rgb(var(--q-ink-rgb) / .03)' }}>
            <input style={{ ...inputStyle, marginBottom: 4 }} placeholder="Author name" value={item.author} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], author: e.target.value }; set('items', items) }} />
            <input style={{ ...inputStyle, marginBottom: 4 }} placeholder="Role (optional)" value={item.role ?? ''} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], role: e.target.value }; set('items', items) }} />
            <textarea rows={2} style={taStyle} placeholder="Quote" value={item.quote} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], quote: e.target.value }; set('items', items) }} />
            <button onClick={() => set('items', d.props.items.filter((_: unknown, j: number) => j !== i))} style={{ fontSize: 10, color: 'var(--q-danger-text)', background: 'none', border: 'none', cursor: 'pointer', marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('items', [...d.props.items, { quote: '', author: '' }])} style={{ fontSize: 11, padding: '5px', borderRadius: 6, border: '1px dashed var(--border)', background: 'none', color: 'var(--muted-foreground)', cursor: 'pointer' }}>+ Add review</button>
      </div>
    )

    if (d.type === 'gallery') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Images')}
        {(d.props.images as Array<{ src: string; alt: string }>).map((img, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 6, border: '1px solid var(--border)', background: 'rgb(var(--q-ink-rgb) / .03)' }}>
            <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
              <input style={{ ...inputStyle, flex: 1 }} placeholder="Image URL" value={img.src} onChange={e => { const items = [...d.props.images]; items[i] = { ...items[i], src: e.target.value }; set('images', items) }} />
              <button onClick={() => openImagePicker(url => { const items = [...d.props.images]; items[i] = { ...items[i], src: url }; set('images', items) }, sectionImageInputRef)} style={{ fontSize: 11, padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--secondary)', color: 'var(--foreground)', cursor: 'pointer', flexShrink: 0 }}>
                {isUploadingImage ? '…' : '↑'}
              </button>
            </div>
            <input style={inputStyle} placeholder="Alt text" value={img.alt} onChange={e => { const items = [...d.props.images]; items[i] = { ...items[i], alt: e.target.value }; set('images', items) }} />
            <button onClick={() => set('images', d.props.images.filter((_: unknown, j: number) => j !== i))} style={{ fontSize: 10, color: 'var(--q-danger-text)', background: 'none', border: 'none', cursor: 'pointer', marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('images', [...d.props.images, { src: '', alt: '' }])} style={{ fontSize: 11, padding: '5px', borderRadius: 6, border: '1px dashed var(--border)', background: 'none', color: 'var(--muted-foreground)', cursor: 'pointer' }}>+ Add image</button>
      </div>
    )

    return <p style={{ fontSize: 12, color: 'var(--muted-foreground)', padding: '8px 0' }}>Use AI to edit this section type.</p>
  }

  // ── Products panel ────────────────────────────────────────────────────────────
  const inputSt = { width: '100%', fontSize: 12, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--secondary)', color: 'var(--foreground)', padding: '6px 8px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' as const }
  const taSt = { ...inputSt, resize: 'none' as const }
  const fldLabel = (t: string) => <p style={{ fontSize: 10, color: 'var(--muted-foreground)', marginBottom: 3, marginTop: 8 }}>{t}</p>

  // Shared eyebrow label style (used in Publish + Theme panels)
  const eyebrowSt: React.CSSProperties = {
    fontSize: 10, fontWeight: 600, fontFamily: 'var(--q-mono)',
    textTransform: 'uppercase', letterSpacing: '.07em',
    color: 'var(--q-fg4)', marginBottom: 8,
  }

  const ProductsPanel = (
    <div style={{ flex: 1, overflowY: 'auto' }}>
      {/* hidden file input for product images */}
      <input ref={imageInputRef} type="file" accept={UPLOAD_IMAGE_ACCEPT} style={{ display: 'none' }} onChange={async e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file || !pendingImageTarget) return
        await handleUploadImage(file, pendingImageTarget)
        setPendingImageTarget(null)
      }} />
      <input ref={sectionImageInputRef} type="file" accept={UPLOAD_IMAGE_ACCEPT} style={{ display: 'none' }} onChange={async e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file || !pendingImageTarget) return
        await handleUploadImage(file, pendingImageTarget)
        setPendingImageTarget(null)
      }} />

      {!hasGeneratedOnce ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <p style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>Generate a store first.</p>
        </div>
      ) : productDraft ? (
        // ── Product form ──
        <div style={{ padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <p style={{ fontSize: 13, fontWeight: 600 }}>{(currentManifest ? currentManifest.catalog.products.some(p => p.id === productDraft.id) : (codeProducts ?? []).some(p => p.id === productDraft.id)) ? 'Edit product' : 'New product'}</p>
            <button onClick={() => setProductDraft(null)} style={{ fontSize: 11, color: 'var(--muted-foreground)', background: 'none', border: 'none', cursor: 'pointer' }}>✕ Cancel</button>
          </div>

          {/* Image */}
          <div style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {productDraft.images.map((img, i) => (
                <div key={i} style={{ position: 'relative' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
                  <button onClick={() => setProductDraft(d => d ? { ...d, images: d.images.filter((_, j) => j !== i) } : d)} style={{ position: 'absolute', top: -4, right: -4, width: 16, height: 16, borderRadius: '50%', background: 'var(--q-danger)', border: 'none', color: 'var(--q-on-danger)', fontSize: 9, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>✕</button>
                </div>
              ))}
              <button
                onClick={() => openImagePicker(url => setProductDraft(d => d ? { ...d, images: [...d.images, url] } : d), imageInputRef)}
                disabled={isUploadingImage}
                style={{ width: 64, height: 64, borderRadius: 8, border: '1px dashed var(--border)', background: 'none', color: 'var(--muted-foreground)', fontSize: 20, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                {isUploadingImage ? '…' : '+'}
              </button>
            </div>
            {/* AI image suggest */}
            <button
              onClick={handleImageSuggest}
              disabled={isSuggestingImages || !productDraft.name.trim()}
              style={{ marginTop: 8, width: '100%', fontSize: 11, padding: '5px', borderRadius: 7, border: '1px dashed rgb(var(--q-acc-rgb) / .35)', background: 'rgb(var(--q-acc-rgb) / .05)', color: isSuggestingImages ? 'var(--q-fg3)' : 'var(--q-acc-hi)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
            >
              {isSuggestingImages ? '✦ Finding images…' : '✦ Find product images · 1 credit'}
            </button>
            {/* Suggested images grid */}
            {suggestedImages && suggestedImages.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <p style={{ fontSize: 10, color: 'var(--q-fg3)' }}>Click to add</p>
                  <button onClick={() => setSuggestedImages(null)} style={{ fontSize: 10, color: 'var(--q-fg4)', background: 'none', border: 'none', cursor: 'pointer' }}>✕ Close</button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  {suggestedImages.slice(0, 9).map((img, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        setProductDraft(d => d ? { ...d, images: d.images.includes(img.url) ? d.images : [...d.images, img.url] } : d)
                      }}
                      title={`Photo by ${img.credit} on Unsplash`}
                      style={{ padding: 0, border: '2px solid transparent', borderRadius: 6, overflow: 'hidden', cursor: 'pointer', background: 'none', aspectRatio: '1', transition: 'border-color 0.1s' }}
                      onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--q-acc)')}
                      onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.thumb} alt={img.alt} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    </button>
                  ))}
                </div>
                <p style={{ fontSize: 9, color: 'var(--q-fg4)', marginTop: 4, textAlign: 'center' }}>Photos via Unsplash</p>
              </div>
            )}
          </div>

          {fldLabel('Name *')}
          <input style={inputSt} value={productDraft.name} onChange={e => setProductDraft(d => d ? { ...d, name: e.target.value, slug: toSlug(e.target.value) } : d)} />
          {fldLabel('Price')}
          <input style={inputSt} type="number" min="0" step="0.01" value={productDraft.price} onChange={e => setProductDraft(d => d ? { ...d, price: e.target.value } : d)} placeholder={`${currentManifest?.catalog.currency ?? codeCurrency} 0.00`} />
          {fldLabel('Compare-at price (original / sale)')}
          <input style={inputSt} type="number" min="0" step="0.01" value={productDraft.compareAtPrice} onChange={e => setProductDraft(d => d ? { ...d, compareAtPrice: e.target.value } : d)} placeholder="Leave empty if not on sale" />
          {fldLabel('Description')}
          <textarea rows={3} style={taSt} value={productDraft.description} onChange={e => setProductDraft(d => d ? { ...d, description: e.target.value } : d)} />
          {fldLabel('Slug')}
          <input style={inputSt} value={productDraft.slug} onChange={e => setProductDraft(d => d ? { ...d, slug: toSlug(e.target.value) } : d)} />
          {fldLabel('Tags (comma-separated)')}
          <input style={inputSt} value={productDraft.tags} onChange={e => setProductDraft(d => d ? { ...d, tags: e.target.value } : d)} placeholder="skincare, serum, bestseller" />
          {!currentManifest && (
            <>
              {fldLabel('SKU (optional)')}
              <input style={inputSt} value={productDraft.sku} onChange={e => setProductDraft(d => d ? { ...d, sku: e.target.value } : d)} placeholder="e.g. TSHIRT-BLK-M" />
              {fldLabel('Brand (optional)')}
              <input style={inputSt} value={productDraft.brand} maxLength={70} onChange={e => setProductDraft(d => d ? { ...d, brand: e.target.value } : d)} placeholder={`Who makes it (empty = ${projectName || 'your store'})`} />
              {fldLabel('EAN barcode (optional)')}
              <input style={inputSt} inputMode="numeric" value={productDraft.gtin} onChange={e => setProductDraft(d => d ? { ...d, gtin: e.target.value } : d)} placeholder="e.g. 8594001021499" />
              <p style={{ fontSize: 11, lineHeight: 1.4, marginTop: 4, color: productDraft.gtin.trim() && !validGtin(productDraft.gtin) ? 'var(--q-danger-text)' : 'var(--q-fg3)' }}>
                {productDraft.gtin.trim() && !validGtin(productDraft.gtin)
                  ? 'Not a valid barcode — check the digits.'
                  : 'Google Shopping, Heureka and Zboží.cz match products by brand and barcode.'}
              </p>
            </>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <input type="checkbox" id="avail" checked={productDraft.available} onChange={e => setProductDraft(d => d ? { ...d, available: e.target.checked } : d)} />
            <label htmlFor="avail" style={{ fontSize: 12, color: 'var(--foreground)', cursor: 'pointer' }}>Available for purchase</label>
          </div>
          <button
            onClick={handleProductSave}
            disabled={isSavingManifest || isSavingProducts || !productDraft.name.trim()}
            style={{ marginTop: 14, width: '100%', padding: '9px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: isSavingManifest || isSavingProducts || !productDraft.name.trim() ? 'not-allowed' : 'pointer', background: 'var(--primary)', color: 'var(--primary-foreground)', opacity: isSavingManifest || isSavingProducts || !productDraft.name.trim() ? 0.4 : 1 }}
          >
            {isSavingManifest || isSavingProducts ? 'Saving…' : 'Save product'}
          </button>
          {!currentManifest && (
            <p style={{ fontSize: 10, color: 'var(--q-fg4)', marginTop: 8, textAlign: 'center' }}>Changes go live with your next deploy.</p>
          )}
        </div>
      ) : currentManifest ? (
        // ── Product list (manifest) ──
        <>
          {/* Header */}
          <div style={{ padding: '10px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
            <span style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)' }}>
              {currentManifest.catalog.products.length} products · {currentManifest.catalog.currency}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              {selectedProductIds.size > 0 && (
                <button
                  onClick={handleBulkDeleteProducts}
                  style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-danger-rgb) / .4)', background: 'rgb(var(--q-danger-rgb) / .1)', color: 'var(--q-danger-text)', cursor: 'pointer' }}
                >
                  <Trash2 size={11} /> Delete {selectedProductIds.size}
                </button>
              )}
              <button
                onClick={() => setProductDraft(emptyProduct())}
                style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-acc-rgb) / .4)', background: 'rgb(var(--q-acc-rgb) / .1)', color: 'var(--q-acc-text)', cursor: 'pointer' }}
              >
                <Plus size={11} /> Add product
              </button>
            </div>
          </div>

          {/* List */}
          {currentManifest.catalog.products.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '3rem 1.5rem', gap: 8 }}>
              <Package size={28} style={{ color: 'var(--q-fg4)' }} />
              <p style={{ fontSize: 13, color: 'var(--q-fg3)', textAlign: 'center' }}>No products yet.</p>
              <button onClick={() => setProductDraft(emptyProduct())} style={{ fontSize: 12, color: 'var(--q-acc-text)', background: 'none', border: 'none', cursor: 'pointer' }}>Add your first product →</button>
            </div>
          ) : currentManifest.catalog.products.map(p => {
            const isSelected = selectedProductIds.has(p.id)
            return (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)', background: isSelected ? 'rgb(var(--q-acc-rgb) / .05)' : 'transparent', transition: 'background 0.1s' }}>
                {/* Checkbox */}
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => setSelectedProductIds(prev => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  style={{ width: 14, height: 14, accentColor: 'var(--q-acc)', flexShrink: 0, cursor: 'pointer' }}
                />

                {/* Thumbnail */}
                {p.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0]} alt={p.name} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 7, flexShrink: 0, border: '1px solid rgb(var(--q-ink-rgb) / .07)' }} />
                ) : (
                  <div style={{ width: 40, height: 40, borderRadius: 7, background: 'rgb(var(--q-ink-rgb) / .05)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
                    <Package size={16} style={{ color: 'var(--q-fg4)' }} />
                  </div>
                )}

                {/* Name + price */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--q-fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>{p.name}</p>
                  <p style={{ fontSize: 11, color: 'var(--q-fg3)', marginTop: 2 }}>
                    {currentManifest.catalog.currency} {p.price}
                    {p.compareAtPrice && p.compareAtPrice > p.price && (
                      <span style={{ marginLeft: 6, textDecoration: 'line-through', opacity: 0.5 }}>{p.compareAtPrice}</span>
                    )}
                    {p.compareAtPrice && p.compareAtPrice > p.price && (
                      <span style={{ marginLeft: 6, color: 'var(--q-acc-text)', fontWeight: 600 }}>SALE</span>
                    )}
                    {!p.available && <span style={{ marginLeft: 6, color: 'var(--q-danger-text)' }}>· unavailable</span>}
                  </p>
                </div>

                {/* Edit */}
                <button
                  onClick={() => setProductDraft({ id: p.id, name: p.name, description: p.description, price: String(p.price), compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : '', slug: p.slug, tags: (p.tags ?? []).join(', '), images: p.images, available: p.available, sku: '', brand: '', gtin: '' })}
                  style={{ fontSize: 11, padding: '5px 9px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent', color: 'var(--q-fg3)', cursor: 'pointer', flexShrink: 0 }}
                >
                  Edit
                </button>

                {/* Delete */}
                <button
                  onClick={() => handleProductDelete(p.id)}
                  title="Delete product"
                  style={{ padding: '5px 6px', borderRadius: 5, border: 'none', background: 'none', color: 'var(--q-fg4)', cursor: 'pointer', display: 'flex', alignItems: 'center', flexShrink: 0, transition: 'color 0.12s' }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--q-danger-text)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--q-fg4)')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          })}
        </>
      ) : codeProducts === null ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>Loading products…</p>
        </div>
      ) : !codeProductsEditable ? (
        <div style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
          <p style={{ fontSize: 13, color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
            This store&apos;s product file can&apos;t be edited directly.<br />
            Use the chat to add or edit products — e.g. &quot;change the price of X to 499&quot;.
          </p>
        </div>
      ) : (
        // ── Product list (code-gen store — edits create a new version) ──
        <>
          {/* Header */}
          <div style={{ padding: '10px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
            <span style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)' }}>
              {codeProducts.length} products · {codeCurrency}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              {selectedProductIds.size > 0 && (
                <button
                  onClick={handleCodeBulkDelete}
                  disabled={isSavingProducts}
                  style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-danger-rgb) / .4)', background: 'rgb(var(--q-danger-rgb) / .1)', color: 'var(--q-danger-text)', cursor: 'pointer', opacity: isSavingProducts ? 0.5 : 1 }}
                >
                  <Trash2 size={11} /> Delete {selectedProductIds.size}
                </button>
              )}
              <button
                onClick={() => setCatalogOpen(true)}
                title="Products from suppliers who ship to your customers for you"
                style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .12)', background: 'transparent', color: 'var(--q-fg2)', cursor: 'pointer' }}
              >
                <Package size={11} /> Catalog
              </button>
              <button
                onClick={() => setProductDraft(emptyProduct())}
                style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-acc-rgb) / .4)', background: 'rgb(var(--q-acc-rgb) / .1)', color: 'var(--q-acc-text)', cursor: 'pointer' }}
              >
                <Plus size={11} /> Add product
              </button>
            </div>
          </div>

          {catalogOpen && (
            <CatalogPanel
              projectId={projectId}
              currency={codeCurrency}
              onClose={() => setCatalogOpen(false)}
              onAdded={(product) => { setCodeProducts(prev => [...(prev ?? []), product]); setProductsSavedNote(true) }}
            />
          )}

          {/* Saved note */}
          {productsSavedNote && (
            <div style={{ padding: '8px 14px', borderBottom: '1px solid rgb(var(--q-ok-rgb) / .2)', background: 'rgb(var(--q-ok-rgb) / .06)' }}>
              <p style={{ fontSize: 11, color: 'var(--q-ok-text)', margin: 0 }}>✓ Saved — changes go live with your next deploy.</p>
            </div>
          )}

          {/* List */}
          {codeProducts.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '3rem 1.5rem', gap: 8 }}>
              <Package size={28} style={{ color: 'var(--q-fg4)' }} />
              <p style={{ fontSize: 13, color: 'var(--q-fg3)', textAlign: 'center' }}>No products yet.</p>
              <button onClick={() => setProductDraft(emptyProduct())} style={{ fontSize: 12, color: 'var(--q-acc-text)', background: 'none', border: 'none', cursor: 'pointer' }}>Add your first product →</button>
            </div>
          ) : codeProducts.map(p => {
            const isSelected = selectedProductIds.has(p.id)
            return (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)', background: isSelected ? 'rgb(var(--q-acc-rgb) / .05)' : 'transparent', transition: 'background 0.1s' }}>
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => setSelectedProductIds(prev => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  style={{ width: 14, height: 14, accentColor: 'var(--q-acc)', flexShrink: 0, cursor: 'pointer' }}
                />
                {p.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0]} alt={p.name} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 7, flexShrink: 0, border: '1px solid rgb(var(--q-ink-rgb) / .07)' }} />
                ) : (
                  <div style={{ width: 40, height: 40, borderRadius: 7, background: 'rgb(var(--q-ink-rgb) / .05)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
                    <Package size={16} style={{ color: 'var(--q-fg4)' }} />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--q-fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>{p.name}</p>
                  <p style={{ fontSize: 11, color: 'var(--q-fg3)', marginTop: 2 }}>
                    {codeCurrency} {p.price}
                    {p.compareAtPrice && p.compareAtPrice > p.price && (
                      <span style={{ marginLeft: 6, textDecoration: 'line-through', opacity: 0.5 }}>{p.compareAtPrice}</span>
                    )}
                    {p.compareAtPrice && p.compareAtPrice > p.price && (
                      <span style={{ marginLeft: 6, color: 'var(--q-acc-text)', fontWeight: 600 }}>SALE</span>
                    )}
                    {p.sku && <span style={{ marginLeft: 6, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)' }}>{p.sku}</span>}
                    {p.available === false && <span style={{ marginLeft: 6, color: 'var(--q-danger-text)' }}>· unavailable</span>}
                    {p.id.startsWith('sup-') && <span style={{ marginLeft: 6, color: 'var(--q-fg4)' }} title="From the catalog: the supplier ships it">· supplier</span>}
                  </p>
                </div>
                <button
                  onClick={() => setProductDraft({ id: p.id, name: p.name, description: p.description ?? '', price: String(p.price), compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : '', slug: p.slug, tags: (p.tags ?? []).join(', '), images: p.images, available: p.available !== false, sku: p.sku ?? '', brand: p.brand ?? '', gtin: p.gtin ?? '' })}
                  style={{ fontSize: 11, padding: '5px 9px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent', color: 'var(--q-fg3)', cursor: 'pointer', flexShrink: 0 }}
                >
                  Edit
                </button>
                <button
                  onClick={() => editProductWithQuante(p.name)}
                  title="Edit with Quante (AI chat)"
                  style={{ fontSize: 11, padding: '5px 9px', borderRadius: 6, border: '1px solid rgb(var(--q-acc-rgb) / .3)', background: 'rgb(var(--q-acc-rgb) / .06)', color: 'var(--q-acc-hi)', cursor: 'pointer', flexShrink: 0 }}
                >
                  ✦ Quante
                </button>
                <button
                  onClick={() => handleCodeProductDelete(p.id)}
                  title="Delete product"
                  style={{ padding: '5px 6px', borderRadius: 5, border: 'none', background: 'none', color: 'var(--q-fg4)', cursor: 'pointer', display: 'flex', alignItems: 'center', flexShrink: 0, transition: 'color 0.12s' }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--q-danger-text)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--q-fg4)')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          })}
        </>
      )}
    </div>
  )

  // ── Studio modes (desktop rail) ──────────────────────────────────────────────
  const STUDIO_MODES: { id: DesktopTab; icon: React.ElementType; label: string }[] = [
    { id: 'chat',     icon: MessageCircle, label: 'Chat'     },
    { id: 'sections', icon: Layers,        label: 'Sections' },
    { id: 'products', icon: Package,       label: 'Products' },
    { id: 'theme',    icon: Paintbrush,    label: 'Theme'    },
    { id: 'qgent',    icon: ScanSearch,    label: 'Qgent'    },
    { id: 'publish',  icon: Rocket,        label: 'Publish'  },
  ]

  // Slim countdown / suspension banner under the TopBar (trial ≤7 days, expired, or suspended)
  const HostingBanner = showHostingBanner ? (
    <div style={{
      flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
      padding: '6px 12px', fontSize: 12, fontWeight: 500,
      background: hostingInfo.suspendedAt || trialExpired ? 'rgb(var(--q-danger-rgb) / .1)' : 'rgb(var(--q-warn-rgb) / .08)',
      borderBottom: `1px solid ${hostingInfo.suspendedAt || trialExpired ? 'rgb(var(--q-danger-rgb) / .25)' : 'rgb(var(--q-warn-rgb) / .2)'}`,
      color: hostingInfo.suspendedAt || trialExpired ? 'var(--q-danger-text)' : 'var(--q-warn-text)',
    }}>
      <span>
        {hostingInfo.suspendedAt
          ? 'Store paused — visitors see a maintenance page. Your data is safe.'
          : trialUsedElsewhere
            ? trialUsedText
            : trialExpired
              ? 'Free hosting trial ended — subscribe to keep your store live.'
              : `Free hosting trial: ${trialDaysLeft} day${trialDaysLeft !== 1 ? 's' : ''} left`}
      </span>
      <button
        onClick={() => handleHostingSubscribe('year')}
        disabled={isSubscribing}
        style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 5, border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: 'pointer', opacity: isSubscribing ? 0.6 : 1 }}
      >
        {isSubscribing ? '…' : '$99/year'}
      </button>
      <button
        onClick={() => handleHostingSubscribe('month')}
        disabled={isSubscribing}
        style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 5, border: '1px solid rgb(var(--q-ink-rgb) / .15)', background: 'transparent', color: 'var(--q-fg)', cursor: 'pointer', opacity: isSubscribing ? 0.6 : 1 }}
      >
        {isSubscribing ? '…' : '$9.99/mo'}
      </button>
    </div>
  ) : null

  // Dismissible "store update available" strip (platform scaffold rollout).
  const StoreUpdateBanner = (storeUpdateAvailable || storeUpdateError) && !storeUpdateDismissed ? (
    <div style={{
      flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10,
      padding: '6px 12px', fontSize: 12, fontWeight: 500,
      background: storeUpdateError ? 'rgb(var(--q-danger-rgb) / .1)' : 'rgb(var(--q-acc-rgb) / .06)',
      borderBottom: `1px solid ${storeUpdateError ? 'rgb(var(--q-danger-rgb) / .25)' : 'rgb(var(--q-acc-rgb) / .18)'}`,
      color: storeUpdateError ? 'var(--q-danger-text)' : 'var(--q-fg)',
    }}>
      <span>
        {storeUpdateError
          ? storeUpdateError
          : 'A store update is available (security & checkout improvements). Update now — free, your content stays the same.'}
      </span>
      {storeUpdateAvailable && (
        <button
          onClick={() => void handleStoreUpdate()}
          disabled={isUpdatingStore || isDeploying}
          style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 5, border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: 'pointer', opacity: isUpdatingStore || isDeploying ? 0.6 : 1 }}
        >
          {isUpdatingStore ? '…' : 'Update now'}
        </button>
      )}
      <button
        onClick={() => setStoreUpdateDismissed(true)}
        aria-label="Dismiss"
        style={{ fontSize: 13, lineHeight: 1, padding: '2px 6px', borderRadius: 5, border: 'none', background: 'transparent', color: 'var(--q-fg3)', cursor: 'pointer' }}
      >
        ×
      </button>
    </div>
  ) : null

  const TopBar = (
    // Own stacking layer above the tabs and the store frame: its menus (versions, phone
    // "More") open downwards over them (backdrop-filter alone makes a layer at level 0).
    <header style={{
      flexShrink: 0, height: '3rem', position: 'relative', zIndex: 20,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '0 0.875rem', gap: 8,
      borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)',
      background: 'rgb(var(--q-bg-rgb) / .95)',
      backdropFilter: 'blur(12px)',
    }}>
      {/* Left: breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 0, minWidth: 0, flex: 1 }}>
        <Link href="/dashboard" style={{
          fontSize: 12, color: 'var(--q-fg3)', textDecoration: 'none',
          display: 'flex', alignItems: 'center', gap: 4,
          flexShrink: 0,
          transition: 'color 0.12s',
        }}
          onMouseEnter={e => (e.currentTarget as HTMLAnchorElement).style.color = 'var(--q-fg)'}
          onMouseLeave={e => (e.currentTarget as HTMLAnchorElement).style.color = 'var(--q-fg3)'}
        >
          {isDesktop ? '◀ Projects' : '◀'}
        </Link>
        <span style={{ fontSize: 12, color: 'var(--q-fg4)', padding: '0 6px' }}>/</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {projectName}
        </span>
      </div>

      {/* Right: controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        {/* Version picker */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => { const next = !showVersions; setShowVersions(next); if (next) fetchVersions() }}
            style={{
              fontFamily: 'var(--q-mono)', fontSize: 11,
              padding: '4px 8px', borderRadius: 6,
              border: '1px solid rgb(var(--q-ink-rgb) / .1)',
              color: 'var(--q-fg3)', background: 'transparent',
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
            }}
          >
            {latestVersion ? `v${latestVersion.version_no}` : 'v—'}
            <ChevronDown size={10} />
          </button>

          {showVersions && (
            <>
              <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setShowVersions(false)} />
              <div style={{
                position: 'absolute', right: 0, top: '100%', marginTop: 4,
                width: 290, background: 'var(--q-s1)',
                border: '1px solid rgb(var(--q-ink-rgb) / .1)', borderRadius: 10,
                boxShadow: '0 8px 40px rgba(0,0,0,.6)', zIndex: 50, overflow: 'hidden',
              }}>
                <div style={{ padding: '8px 12px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
                  <p style={{ fontSize: 10, color: 'var(--q-fg3)', textTransform: 'uppercase', letterSpacing: '.05em', fontFamily: 'var(--q-mono)' }}>
                    Version history
                  </p>
                </div>
                <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                  {versions.length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--q-fg3)', padding: '12px 14px' }}>No versions yet.</p>
                  ) : versions.map((v) => (
                    <div key={v.id} style={{
                      display: 'flex', alignItems: 'flex-start', gap: 10,
                      padding: '10px 12px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .04)',
                    }}>
                      <span style={{ fontFamily: 'var(--q-mono)', fontSize: 10, color: 'var(--q-acc-text)', flexShrink: 0, marginTop: 2 }}>v{v.version_no}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 12, color: 'var(--q-fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {v.prompt || 'Generated'}
                        </p>
                        <p style={{ fontSize: 10, color: 'var(--q-fg3)', marginTop: 2 }}>{timeAgo(v.created_at)}</p>
                      </div>
                      {versions[0]?.id !== v.id ? (
                        <button onClick={() => handleRestore(v.id)} style={{ fontSize: 11, color: 'var(--q-acc-text)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0, padding: '2px 0' }}>
                          Restore
                        </button>
                      ) : (
                        <span style={{ fontSize: 10, color: 'var(--q-fg4)', flexShrink: 0 }}>current</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Builder / Admin segmented toggle */}
        <div style={{
          display: 'flex', borderRadius: 7,
          border: '1px solid rgb(var(--q-ink-rgb) / .1)',
          background: 'rgb(var(--q-ink-rgb) / .04)',
          overflow: 'hidden',
        }}>
          <button
            onClick={() => setAdminMode(false)}
            style={{
              fontSize: 11, fontWeight: 500, padding: '4px 10px',
              border: 'none', cursor: 'pointer', transition: 'all 0.12s',
              background: !adminMode ? 'rgb(var(--q-acc-rgb) / .18)' : 'transparent',
              color: !adminMode ? 'var(--q-acc2-text)' : 'var(--q-fg3)',
            }}
          >
            Builder
          </button>
          <button
            onClick={() => { setAdminMode(true); handleLoadStoreOrders() }}
            style={{
              fontSize: 11, fontWeight: 500, padding: '4px 10px',
              border: 'none', borderLeft: '1px solid rgb(var(--q-ink-rgb) / .08)',
              cursor: 'pointer', transition: 'all 0.12s',
              background: adminMode ? 'rgb(var(--q-acc-rgb) / .18)' : 'transparent',
              color: adminMode ? 'var(--q-acc2-text)' : 'var(--q-fg3)',
            }}
          >
            Admin
          </button>
        </div>

        {/* Ads (formerly /project/[id]/ads) moved out of the Studio entirely — Qads
            is now a standalone generator at /qads that doesn't tie to a project. Link
            preserved as an external link so a merchant already deep in the Studio
            still has a one-click path to the generator. */}
        {isDesktop && <a
          href="/qads"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            fontSize: 11, fontWeight: 500, padding: '4px 10px', borderRadius: 7,
            border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .04)',
            color: 'var(--q-fg3)', textDecoration: 'none', whiteSpace: 'nowrap',
          }}
        >
          Ads ↗
        </a>}

        {/* Credit balance / Agency indicator */}
        {isAgency ? (
          <span style={{
            fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600,
            textTransform: 'uppercase', letterSpacing: '.05em',
            padding: '2px 8px', borderRadius: 99,
            background: 'rgb(var(--q-ok-rgb) / .08)',
            color: 'var(--q-ok-text)', border: '1px solid rgb(var(--q-ok-rgb) / .2)',
          }}>
            Agency
          </span>
        ) : (
          <span style={{ fontFamily: 'var(--q-mono)', fontSize: 11, color: 'var(--q-fg3)' }}>
            {balance} cr
          </span>
        )}

        {/* Phone: every top-bar action the desktop shows, in one menu */}
        {!isDesktop && (() => {
          const liveHref = (deployStatus === 'ready' || draftMode) ? (liveUrl ?? (draftMode ? storeUrl : null)) : null
          const pendingChanges = !!(draftMode && publishState && !publishState.upToDate)
          const busyLive = isDeploying || deployStatus === 'building'
          const item: React.CSSProperties = {
            width: '100%', display: 'flex', alignItems: 'center', gap: 10, minHeight: 44,
            padding: '0 14px', fontSize: 13, color: 'var(--q-fg)', background: 'none', border: 'none',
            borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)', cursor: 'pointer', textAlign: 'left',
            textDecoration: 'none',
          }
          const off = (dis: boolean): React.CSSProperties => (dis ? { opacity: 0.4, cursor: 'not-allowed' } : {})
          const close = () => setShowMobileMenu(false)
          return (
            <div style={{ position: 'relative' }}>
              <button
                data-mobile-more
                onClick={() => setShowMobileMenu(v => !v)}
                aria-label="More actions"
                aria-expanded={showMobileMenu}
                style={{
                  width: 32, height: 28, borderRadius: 7, cursor: 'pointer', position: 'relative',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: `1px solid ${pendingChanges ? 'rgb(var(--q-acc-rgb) / .45)' : 'rgb(var(--q-ink-rgb) / .12)'}`,
                  background: showMobileMenu ? 'rgb(var(--q-ink-rgb) / .1)' : 'rgb(var(--q-ink-rgb) / .04)',
                  color: 'var(--q-fg)',
                }}
              >
                <MoreHorizontal size={15} />
                {(pendingChanges || buildError) && (
                  <span style={{ position: 'absolute', top: -3, right: -3, width: 7, height: 7, borderRadius: '50%', background: buildError ? 'var(--q-danger)' : 'var(--q-acc)' }} />
                )}
              </button>
              {showMobileMenu && (
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={close} />
                  <div data-mobile-menu style={{
                    position: 'absolute', right: 0, top: '100%', marginTop: 6, width: 236, zIndex: 50,
                    background: 'var(--q-s1)', border: '1px solid rgb(var(--q-ink-rgb) / .1)', borderRadius: 12,
                    boxShadow: '0 12px 40px rgba(0,0,0,.55)', overflow: 'hidden',
                  }}>
                    <button
                      style={{ ...item, ...off(!hasGeneratedOnce) }} disabled={!hasGeneratedOnce}
                      onClick={() => { close(); setAdminMode(false); setVisualEdit(true) }}
                    >
                      <PenLine size={14} style={{ color: 'var(--q-acc-text)' }} /> Edit visually
                    </button>
                    {pendingChanges && (
                      <button
                        style={{ ...item, color: 'var(--q-acc-text)', fontWeight: 600, ...off(isPublishing || busyLive || pendingPublish) }}
                        disabled={isPublishing || busyLive || pendingPublish}
                        onClick={() => { close(); void handlePublish() }}
                      >
                        <Rocket size={14} /> {pendingPublish ? 'Publishing when ready' : isPublishing || busyLive ? 'Publishing…' : 'Publish changes'}
                      </button>
                    )}
                    {liveHref ? (
                      <a href={liveHref} target="_blank" rel="noopener noreferrer" onClick={close} style={{ ...item, color: 'var(--q-ok-text)', fontWeight: 600 }}>
                        <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--q-ok)', margin: '0 3px' }} /> Open Q-LIVE store ↗
                      </a>
                    ) : (
                      <button
                        style={{ ...item, color: 'var(--q-ok-text)', fontWeight: 600, ...off(!hasGeneratedOnce || busyLive) }}
                        disabled={!hasGeneratedOnce || busyLive}
                        onClick={() => { close(); setAdminMode(false); setActiveTab('logs'); void handleDeploy() }}
                      >
                        <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--q-ok)', margin: '0 3px' }} /> {busyLive ? 'Q-LIVE…' : 'Put on Q-LIVE'}
                      </button>
                    )}
                    <button
                      style={{ ...item, ...off(!hasGeneratedOnce) }} disabled={!hasGeneratedOnce}
                      onClick={() => { close(); setAdminMode(false); setActiveTab('logs') }}
                    >
                      <Terminal size={14} style={{ color: 'var(--q-fg3)' }} /> Build logs
                      {buildError && <span style={{ marginLeft: 'auto', width: 7, height: 7, borderRadius: '50%', background: 'var(--q-danger)' }} />}
                    </button>
                    <button
                      style={{ ...item, ...off(!hasGeneratedOnce || isExporting) }} disabled={!hasGeneratedOnce || isExporting}
                      onClick={() => { close(); void handleExport(false) }}
                    >
                      <Download size={14} style={{ color: 'var(--q-fg3)' }} /> {isExporting ? 'Exporting…' : 'Export code (ZIP)'}
                    </button>
                    <a href="/qads" target="_blank" rel="noopener noreferrer" onClick={close} style={{ ...item, borderBottom: 'none' }}>
                      <Sparkles size={14} style={{ color: 'var(--q-fg3)' }} /> Ads ↗
                    </a>
                  </div>
                </>
              )}
            </div>
          )
        })()}

        {/* Preview / Logs toggle (desktop only) */}
        {isDesktop && hasGeneratedOnce && (
          <div style={{
            display: 'flex', borderRadius: 7,
            border: '1px solid rgb(var(--q-ink-rgb) / .1)',
            background: 'rgb(var(--q-ink-rgb) / .04)',
            overflow: 'hidden',
          }}>
            <button
              onClick={() => setRightPanel('preview')}
              style={{
                fontSize: 11, fontWeight: 500, padding: '4px 9px',
                border: 'none', cursor: 'pointer', transition: 'all 0.12s',
                background: rightPanel === 'preview' ? 'rgb(var(--q-acc-rgb) / .18)' : 'transparent',
                color: rightPanel === 'preview' ? 'var(--q-acc2-text)' : 'var(--q-fg3)',
                display: 'flex', alignItems: 'center', gap: 4,
              }}
            >
              <Monitor size={11} /> Store
            </button>
            <button
              onClick={() => setRightPanel('logs')}
              style={{
                fontSize: 11, fontWeight: 500, padding: '4px 9px',
                border: 'none', borderLeft: '1px solid rgb(var(--q-ink-rgb) / .08)',
                cursor: 'pointer', transition: 'all 0.12s',
                background: rightPanel === 'logs' ? 'rgb(var(--q-acc-rgb) / .18)' : 'transparent',
                color: rightPanel === 'logs' ? 'var(--q-acc2-text)' : 'var(--q-fg3)',
                display: 'flex', alignItems: 'center', gap: 4,
              }}
            >
              <Terminal size={11} /> Logs
              {buildError && (
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--q-danger)', marginLeft: 2 }} />
              )}
            </button>
          </div>
        )}

        {/* Export + Live (desktop only) */}
        {isDesktop && (
          <>
            <div style={{ position: 'relative', display: 'flex' }}>
              <button
                onClick={() => handleExport(false)}
                disabled={!hasGeneratedOnce || isExporting || isExportingAdmin}
                style={{
                  fontSize: 11, fontWeight: 500,
                  padding: '4px 10px', borderRadius: 6,
                  border: '1px solid rgb(var(--q-ink-rgb) / .12)',
                  background: 'rgb(var(--q-ink-rgb) / .04)',
                  color: hasGeneratedOnce ? 'var(--q-fg)' : 'var(--q-fg3)',
                  cursor: hasGeneratedOnce && !isExporting ? 'pointer' : 'not-allowed',
                  opacity: hasGeneratedOnce ? 1 : 0.4,
                  transition: 'background 0.12s',
                }}
              >
                {isExporting ? '…' : 'Export'}
              </button>
            </div>

            {draftMode && publishState && !publishState.upToDate && (
              <button
                onClick={handlePublish}
                disabled={isPublishing || isDeploying || pendingPublish || deployStatus === 'building'}
                title="Make your latest changes live"
                style={{
                  fontSize: 11, fontWeight: 600, padding: '4px 12px', borderRadius: 6,
                  border: '1px solid rgb(var(--q-acc-rgb) / .45)',
                  background: isPublishing || isDeploying ? 'transparent' : 'rgb(var(--q-acc-rgb) / .14)',
                  color: 'var(--q-acc-text)', cursor: isPublishing || isDeploying ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 5,
                }}
              >
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--q-acc)' }} />
                {pendingPublish ? '⟳ Publishing when ready' : isPublishing || isDeploying || deployStatus === 'building' ? '⟳ Publishing' : 'Publish'}
              </button>
            )}
            {(deployStatus === 'ready' || draftMode) && (liveUrl ?? (draftMode ? storeUrl : null)) ? (
              <a
                href={(liveUrl ?? storeUrl) as string}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6,
                  border: '1px solid rgb(var(--q-ok-rgb) / .35)',
                  background: 'rgb(var(--q-ok-rgb) / .1)', color: 'var(--q-ok-text)',
                  textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4,
                }}
              >
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--q-ok)', boxShadow: '0 0 6px rgb(var(--q-ok-rgb) / .7)' }} />
                Q-LIVE ↗
              </a>
            ) : (
              <button
                onClick={handleDeploy}
                disabled={!hasGeneratedOnce || isDeploying || deployStatus === 'building'}
                style={{
                  fontSize: 11, fontWeight: 500, padding: '4px 10px', borderRadius: 6,
                  border: '1px solid rgb(var(--q-ok-rgb) / .25)',
                  background: hasGeneratedOnce && !isDeploying ? 'rgb(var(--q-ok-rgb) / .08)' : 'transparent',
                  color: hasGeneratedOnce && !isDeploying ? 'var(--q-ok-text)' : 'var(--q-fg3)',
                  cursor: hasGeneratedOnce && !isDeploying ? 'pointer' : 'not-allowed',
                  opacity: hasGeneratedOnce ? 1 : 0.4,
                }}
              >
                {isDeploying || deployStatus === 'building' ? '⟳ Q-LIVE…' : 'Q-LIVE'}
              </button>
            )}
          </>
        )}
      </div>
    </header>
  )

  const ChatPanel = (
    <>
      {/* ── Messages ─────────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 14px 6px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgb(var(--q-acc-rgb) / .15)', border: '1px solid rgb(var(--q-acc-rgb) / .25)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <MessageCircle size={15} style={{ color: 'var(--q-acc-text)' }} />
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--q-fg)', marginBottom: 4 }}>
              {hasGeneratedOnce ? 'Store ready — iterate freely' : 'Describe your store'}
            </p>
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', lineHeight: 1.5 }}>
              {hasGeneratedOnce
                ? 'Tell Quante what to change — copy, colors, products, new pages, anything.'
                : 'Brand, products, vibe, currency. Quante generates the full code.'}
            </p>
          </div>
        )}
        {messages.map((msg, i) => (
          <ChatMessage
            key={i}
            message={msg}
            onUndo={msg.changeSummary?.prevVersionId ? () => handleRestore(msg.changeSummary!.prevVersionId!) : undefined}
          />
        ))}
        {isGenerating && streamingText && <StreamingView text={streamingText} />}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Input area ───────────────────────────────────────────────── */}
      <div style={{ flexShrink: 0, padding: '10px 12px 12px', borderTop: '1px solid rgb(var(--q-ink-rgb) / .06)' }}>

        {/* Design quick actions — the one useful piece of the old manifest-only
            Theme panel (Image → Brand), folded into Chat for code-gen stores since
            that's where all their other design changes already happen. */}
        {hasGeneratedOnce && !currentManifest && !isGenerating && (
          <div style={{
            marginBottom: 10, padding: '8px 10px', borderRadius: 8,
            border: '1px solid rgb(var(--q-acc-rgb) / .18)', background: 'rgb(var(--q-acc-rgb) / .05)',
          }}>
            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--q-acc-hi)', margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 4 }}>
              ✦ Design quick actions
            </p>
            <input
              ref={visionInputRef}
              type="file"
              accept={VISION_IMAGE_ACCEPT}
              style={{ display: 'none' }}
              onChange={e => {
                const file = e.target.files?.[0]
                if (file) handleVisionAnalyze(file)
                e.target.value = ''
              }}
            />
            {!visionResult ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  onClick={() => visionInputRef.current?.click()}
                  disabled={isVisionAnalyzing}
                  style={{
                    fontSize: 11, padding: '3px 9px', borderRadius: 20,
                    border: '1px solid rgb(var(--q-acc-rgb) / .3)',
                    background: 'rgb(var(--q-acc-rgb) / .08)',
                    color: isVisionAnalyzing ? 'var(--q-fg3)' : 'var(--q-acc-hi)',
                    cursor: isVisionAnalyzing ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
                  }}
                >
                  {isVisionAnalyzing ? '✦ Analysing…' : '↑ Image → Brand · 1 cr'}
                </button>
                <button
                  onClick={() => { setInput('Change the accent color to '); setTimeout(() => textareaRef.current?.focus(), 10) }}
                  style={{
                    fontSize: 11, padding: '3px 9px', borderRadius: 20,
                    border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .04)',
                    color: 'var(--q-fg3)', cursor: 'pointer', whiteSpace: 'nowrap',
                  }}
                >
                  Change accent
                </button>
                <button
                  onClick={() => { setInput('Change the fonts to '); setTimeout(() => textareaRef.current?.focus(), 10) }}
                  style={{
                    fontSize: 11, padding: '3px 9px', borderRadius: 20,
                    border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .04)',
                    color: 'var(--q-fg3)', cursor: 'pointer', whiteSpace: 'nowrap',
                  }}
                >
                  Change fonts
                </button>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                  {Object.entries(visionResult.palette).map(([k, v]) => (
                    <div key={k} title={k} style={{ width: 16, height: 16, borderRadius: 4, background: v as string, border: '1px solid rgb(var(--q-ink-rgb) / .15)' }} />
                  ))}
                </div>
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '0 0 6px', lineHeight: 1.5 }}>{visionResult.reasoning}</p>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    onClick={handleApplyVision}
                    style={{
                      fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6,
                      border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: 'pointer',
                    }}
                  >
                    Apply to store
                  </button>
                  <button
                    onClick={() => setVisionResult(null)}
                    style={{
                      fontSize: 11, padding: '4px 10px', borderRadius: 6,
                      border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'transparent', color: 'var(--q-fg3)', cursor: 'pointer',
                    }}
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quick suggestion chips */}
        {hasGeneratedOnce && !isGenerating && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {QUICK_CHIPS.map(({ label, prompt }) => (
              <button
                key={label}
                onClick={() => { setInput(prompt); setTimeout(() => textareaRef.current?.focus(), 10) }}
                style={{
                  fontSize: 11, padding: '3px 9px', borderRadius: 20,
                  border: '1px solid rgb(var(--q-ink-rgb) / .1)',
                  background: 'rgb(var(--q-ink-rgb) / .04)',
                  color: 'var(--q-fg3)', cursor: 'pointer',
                  transition: 'border-color 0.12s, color 0.12s',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgb(var(--q-ink-rgb) / .2)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg3)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgb(var(--q-ink-rgb) / .1)' }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Attached chat image preview — only meaningful once there's a store
            to iterate on; drop the photo, tell the AI where it goes, send. */}
        {hasGeneratedOnce && chatAttachedImage && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
            padding: '6px 8px', borderRadius: 8, border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .03)',
          }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={chatAttachedImage.previewUrl} alt="" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }} />
            <span style={{ fontSize: 11.5, color: 'var(--q-fg2)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {chatAttachedImage.uploading ? `Uploading ${chatAttachedImage.name}…` : chatAttachedImage.name}
            </span>
            <button
              onClick={clearChatAttachedImage}
              title="Remove attached image"
              style={{ background: 'none', border: 'none', color: 'var(--q-fg3)', cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: 2 }}
            >
              ×
            </button>
          </div>
        )}

        {/* Textarea + send */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          {hasGeneratedOnce && (
            <>
              <input
                ref={chatImageInputRef}
                type="file"
                accept={UPLOAD_IMAGE_ACCEPT}
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) await handleChatImageSelect(file)
                }}
              />
              <button
                onClick={() => chatImageInputRef.current?.click()}
                disabled={isGenerating}
                title="Attach an image — the AI will place it where the prompt describes"
                style={{
                  flexShrink: 0, width: 36, height: 36, borderRadius: 8,
                  border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .04)',
                  color: 'var(--q-fg3)', cursor: isGenerating ? 'not-allowed' : 'pointer', fontSize: 15,
                }}
              >
                📎
              </button>
            </>
          )}
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }}
            disabled={isGenerating}
            placeholder={
              !hasGeneratedOnce
                ? 'Describe your store — we\'ll build the whole thing…'
                : chatAttachedImage
                  ? 'Say where this image goes — e.g. "use as the hero image for the candle product"…'
                  : 'Anything — new page, different design, rewrite copy, add products…'
            }
            rows={3}
            style={{
              flex: 1, resize: 'none', fontSize: 13, borderRadius: 8,
              border: '1px solid rgb(var(--q-ink-rgb) / .1)',
              background: 'var(--q-s2)',
              color: 'var(--q-fg)', padding: '8px 10px',
              outline: 'none', fontFamily: 'inherit', lineHeight: 1.5,
              opacity: isGenerating ? 0.5 : 1,
              transition: 'border-color 0.12s',
            }}
            onFocus={e => (e.target.style.borderColor = 'rgb(var(--q-acc-rgb) / .4)')}
            onBlur={e => (e.target.style.borderColor = 'rgb(var(--q-ink-rgb) / .1)')}
          />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
            <button
              onClick={() => handleSend()}
              disabled={isGenerating || (!input.trim() && !(chatAttachedImage?.uploadedUrl && !chatAttachedImage.uploading))}
              style={{
                padding: '8px 14px', fontSize: 13, fontWeight: 600,
                borderRadius: 8, border: 'none',
                cursor: isGenerating || (!input.trim() && !chatAttachedImage?.uploadedUrl) ? 'not-allowed' : 'pointer',
                background: isGenerating || (!input.trim() && !chatAttachedImage?.uploadedUrl) ? 'rgb(var(--q-ink-rgb) / .06)' : 'var(--q-acc)',
                color: isGenerating || (!input.trim() && !chatAttachedImage?.uploadedUrl) ? 'var(--q-fg3)' : 'var(--q-acc-ink)',
                transition: 'background 0.12s',
              }}
            >
              {isGenerating ? '…' : '→'}
            </button>
            <span style={{ fontSize: 9, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', whiteSpace: 'nowrap' }}>
              {!hasGeneratedOnce ? '10 cr' : '1 cr'}
            </span>
          </div>
        </div>
        <p style={{ fontSize: 10, color: 'var(--q-fg4)', marginTop: 5 }}>
          ↵ send · shift+↵ newline{hasGeneratedOnce ? ' · 📎 attach a photo for the AI to place' : ''}
        </p>
      </div>
    </>
  )

  const SectionsPanel = (
    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      {!hasGeneratedOnce ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '3rem 1.5rem', gap: 8 }}>
          <Layers size={28} style={{ color: 'var(--q-fg4)' }} />
          <p style={{ fontSize: 14, color: 'var(--q-fg3)', textAlign: 'center' }}>Generate a store first to manage sections.</p>
        </div>
      ) : !currentManifest ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '3rem 1.5rem', gap: 8 }}>
          <Layers size={28} style={{ color: 'var(--q-fg4)' }} />
          <p style={{ fontSize: 14, color: 'var(--q-fg3)', textAlign: 'center' }}>Use the chat to add or rearrange sections — e.g. &quot;add a testimonials section&quot;.</p>
        </div>
      ) : (
        <>
          {/* Header */}
          <div style={{ padding: '10px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
            <span style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)' }}>
              {homeSections.length} sections
            </span>
            <button
              onClick={() => setShowSectionPicker(true)}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 6,
                border: '1px solid rgb(var(--q-acc-rgb) / .4)',
                background: 'rgb(var(--q-acc-rgb) / .1)', color: 'var(--q-acc-text)', cursor: 'pointer',
              }}
            >
              <Plus size={11} /> Add section
            </button>
          </div>

          {/* Section list */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {homeSections.length === 0 ? (
              <div style={{ padding: '2rem 1.5rem', textAlign: 'center' }}>
                <p style={{ fontSize: 13, color: 'var(--q-fg3)' }}>No sections yet.</p>
                <button onClick={() => setShowSectionPicker(true)} style={{ marginTop: 8, fontSize: 12, color: 'var(--q-acc-text)', background: 'none', border: 'none', cursor: 'pointer' }}>
                  Add your first section →
                </button>
              </div>
            ) : homeSections.map((section, i) => {
              const isHidden = hiddenSections.has(i)
              const isEditingDirect = editingSection === i && sectionEditMode === 'direct'
              const isEditingAI = expandedSection === i && sectionEditMode === 'ai'
              const isDraggingThis = dragIndex === i
              const isDragOver = dragOverIndex === i && dragIndex !== null && dragIndex !== i

              return (
                <div
                  key={i}
                  draggable
                  onDragStart={() => setDragIndex(i)}
                  onDragEnd={() => { if (dragIndex !== null && dragOverIndex !== null) handleReorderSections(dragIndex, dragOverIndex); setDragIndex(null); setDragOverIndex(null) }}
                  onDragOver={e => { e.preventDefault(); setDragOverIndex(i) }}
                  onDragLeave={() => setDragOverIndex(null)}
                  style={{
                    borderBottom: isDragOver ? '2px solid var(--q-acc)' : '1px solid rgb(var(--q-ink-rgb) / .05)',
                    opacity: isDraggingThis ? 0.4 : isHidden ? 0.45 : 1,
                    background: isDragOver ? 'rgb(var(--q-acc-rgb) / .04)' : 'transparent',
                    transition: 'opacity 0.12s, background 0.12s',
                  }}
                >
                  {/* Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 12px 10px 8px' }}>
                    {/* Drag handle */}
                    <span
                      style={{ color: 'var(--q-fg4)', cursor: 'grab', flexShrink: 0, display: 'flex', alignItems: 'center', padding: '0 2px' }}
                      title="Drag to reorder"
                    >
                      <GripVertical size={14} />
                    </span>

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 500, color: isHidden ? 'var(--q-fg4)' : 'var(--q-fg)', margin: 0 }}>
                        {SECTION_LABELS[section.type] ?? section.type}
                      </p>
                      <p style={{ fontSize: 11, color: 'var(--q-fg3)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {sectionSummary(section)}
                      </p>
                    </div>

                    {/* Controls */}
                    <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                      {/* Visibility toggle */}
                      <button
                        onClick={() => setHiddenSections(prev => { const next = new Set(prev); if (next.has(i)) next.delete(i); else next.add(i); return next })}
                        title={isHidden ? 'Show section' : 'Hide section'}
                        style={{ padding: '5px 6px', borderRadius: 5, border: 'none', background: 'none', color: isHidden ? 'var(--q-fg4)' : 'var(--q-fg3)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                      >
                        {isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>

                      {/* Edit */}
                      <button
                        onClick={() => {
                          if (isEditingDirect) { setEditingSection(null); setSectionDraft(null); setSectionEditMode(null) }
                          else { setEditingSection(i); setSectionDraft(JSON.parse(JSON.stringify(homeSections[i]))); setSectionEditMode('direct'); setExpandedSection(null); setSectionInput('') }
                        }}
                        style={{ fontSize: 11, padding: '5px 8px', borderRadius: 6, border: `1px solid ${isEditingDirect ? 'rgb(var(--q-acc-rgb) / .4)' : 'rgb(var(--q-ink-rgb) / .09)'}`, background: isEditingDirect ? 'rgb(var(--q-acc-rgb) / .12)' : 'transparent', color: isEditingDirect ? 'var(--q-acc-text)' : 'var(--q-fg3)', cursor: 'pointer' }}
                      >
                        Edit
                      </button>

                      {/* AI */}
                      <button
                        onClick={() => {
                          if (isEditingAI) { setExpandedSection(null); setSectionInput(''); setSectionEditMode(null) }
                          else { setExpandedSection(i); setSectionInput(''); setSectionEditMode('ai'); setEditingSection(null); setSectionDraft(null) }
                        }}
                        disabled={isGenerating}
                        style={{ fontSize: 11, padding: '5px 8px', borderRadius: 6, border: `1px solid ${isEditingAI ? 'rgb(var(--q-acc-rgb) / .4)' : 'rgb(var(--q-ink-rgb) / .09)'}`, background: isEditingAI ? 'rgb(var(--q-acc-rgb) / .12)' : 'transparent', color: isEditingAI ? 'var(--q-acc-text)' : 'var(--q-fg3)', cursor: isGenerating ? 'not-allowed' : 'pointer', opacity: regeneratingSection === i ? 0.5 : isGenerating ? 0.4 : 1 }}
                      >
                        {regeneratingSection === i ? '…' : 'AI'}
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => { if (confirm(`Remove ${SECTION_LABELS[section.type] ?? section.type}?`)) handleDeleteSection(i) }}
                        title="Remove section"
                        style={{ padding: '5px 6px', borderRadius: 5, border: 'none', background: 'none', color: 'var(--q-fg4)', cursor: 'pointer', display: 'flex', alignItems: 'center', transition: 'color 0.12s' }}
                        onMouseEnter={e => (e.currentTarget.style.color = 'var(--q-danger-text)')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--q-fg4)')}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Direct edit form */}
                  {isEditingDirect && (
                    <div style={{ padding: '0 12px 12px 32px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {SectionEditFields()}
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <button onClick={handleSectionDirectSave} disabled={isSavingManifest} style={{ flex: 1, fontSize: 12, fontWeight: 600, padding: '7px', borderRadius: 6, border: 'none', cursor: isSavingManifest ? 'not-allowed' : 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isSavingManifest ? 0.4 : 1 }}>
                          {isSavingManifest ? 'Saving…' : 'Save'}
                        </button>
                        <button onClick={() => { setEditingSection(null); setSectionDraft(null); setSectionEditMode(null) }} style={{ fontSize: 12, padding: '7px 14px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'none', color: 'var(--q-fg3)', cursor: 'pointer' }}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* AI improve form */}
                  {isEditingAI && (
                    <div style={{ padding: '0 12px 12px 32px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <textarea
                        value={sectionInput}
                        onChange={e => setSectionInput(e.target.value)}
                        placeholder="Describe what to change, or leave blank for auto-improvement"
                        rows={2}
                        autoFocus
                        style={{ width: '100%', resize: 'none', fontSize: 12, borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'var(--q-s2)', color: 'var(--q-fg)', padding: '7px 10px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}
                      />
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button onClick={() => handleSectionRegenerate(i, sectionInput)} disabled={isGenerating} style={{ flex: 1, fontSize: 12, fontWeight: 600, padding: '7px', borderRadius: 6, border: 'none', cursor: isGenerating ? 'not-allowed' : 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isGenerating ? 0.4 : 1 }}>
                          Regenerate
                        </button>
                        <button onClick={() => { setExpandedSection(null); setSectionInput(''); setSectionEditMode(null) }} style={{ fontSize: 12, padding: '7px 14px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'none', color: 'var(--q-fg3)', cursor: 'pointer' }}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* Section picker modal */}
      {showSectionPicker && (
        <SectionPickerModal
          onPick={handleAddSection}
          onClose={() => setShowSectionPicker(false)}
        />
      )}
    </div>
  )


  // ── Theme mode — direct manifest design-token controls ───────────────────────
  const CodeThemePanelEl = hasGeneratedOnce ? (
    <CodeThemePanel
      projectId={projectId}
      onPreview={postThemePreview}
      onSaved={() => { fetchVersions(); fetchPublishState() }}
      publishHint={draftMode
        ? 'Changes show instantly in the Studio and are saved as a draft. Click Publish to make them live.'
        : 'Changes show instantly in the Studio and are saved to your store. They go live with Q-LIVE.'}
    />
  ) : null

  // ── Qgent mode — store review with confirmed, logged, undoable fixes ──────────
  // A confirmed fix is a new draft version: same follow-up as a chat edit (balance, version
  // history, preview, build logs and the free auto-fix loop if the build fails).
  function handleQgentApplied(r: QgentApplied) {
    resetAutoFixState()
    refreshBalance()
    fetchVersions()
    fetchPublishState()
    const url = resolveUrl(r.previewUrl)
    if (url) { setPreviewUrl(url); setPreviewReady(false) }
    setMessages(prev => [...prev, {
      role: 'assistant',
      content: `Qgent ${r.undo ? 'undid' : 'applied'} “${r.title}” — saved as draft v${r.versionNo}.${r.deploymentId ? (draftMode ? ' Building a draft; your live store stays unchanged until you click Publish.' : ' Building a draft (~1–2 min).') : ''}`,
      type: 'status',
    }])
    if (r.deploymentId) startLogStreaming(r.deploymentId)
  }

  const QgentPanelEl = hasGeneratedOnce ? (
    <QgentPanel
      projectId={projectId}
      draftMode={draftMode}
      onApplied={handleQgentApplied}
      onBalanceRefresh={refreshBalance}
    />
  ) : null

  const ThemePanel = currentManifest ? (
    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* IMAGE→BRAND vision */}
      <section>
        <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)', marginBottom: 8 }}>Image → Brand</p>
        <input ref={visionInputRef} type="file" accept={VISION_IMAGE_ACCEPT} style={{ display: 'none' }} onChange={e => {
          const file = e.target.files?.[0]
          if (file) handleVisionAnalyze(file)
          e.target.value = ''
        }} />
        {!visionResult ? (
          <button
            onClick={() => visionInputRef.current?.click()}
            disabled={isVisionAnalyzing}
            style={{
              width: '100%', padding: '10px', borderRadius: 8, border: '1px dashed rgb(var(--q-acc-rgb) / .4)',
              background: 'rgb(var(--q-acc-rgb) / .05)', color: isVisionAnalyzing ? 'var(--q-fg3)' : 'var(--q-acc-hi)',
              fontSize: 12, cursor: isVisionAnalyzing ? 'not-allowed' : 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', gap: 6,
            }}
          >
            {isVisionAnalyzing ? '✦ Analysing…' : '↑ Upload inspiration photo · 1 credit'}
          </button>
        ) : (
          <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ok-rgb) / .25)', background: 'rgb(var(--q-ok-rgb) / .04)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {Object.entries(visionResult.palette).map(([k, v]) => (
                <div key={k} title={`${k}: ${v}`} style={{ width: 22, height: 22, borderRadius: 4, background: v as string, border: '1px solid rgb(var(--q-ink-rgb) / .1)', flexShrink: 0 }} />
              ))}
            </div>
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.5 }}>{visionResult.reasoning}</p>
            <p style={{ fontSize: 11, color: 'var(--q-acc-hi)', margin: 0 }}>
              {visionResult.typography.headingFont} + {visionResult.typography.bodyFont} · {visionResult.voice} · {visionResult.radius} radius
            </p>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={handleApplyVision}
                disabled={isSavingManifest}
                style={{ flex: 1, padding: '7px', borderRadius: 7, border: 'none', background: 'var(--live)', color: 'var(--q-acc-ink)', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
              >
                Apply to store
              </button>
              <button
                onClick={() => setVisionResult(null)}
                style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent', color: 'var(--q-fg3)', fontSize: 11, cursor: 'pointer' }}
              >
                Discard
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Palette */}
      <section>
        <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)', marginBottom: 10 }}>Palette</p>
        {([
          { key: 'bg',         label: 'Background'  },
          { key: 'surface',    label: 'Surface'     },
          { key: 'text',       label: 'Text'        },
          { key: 'accent',     label: 'Accent'      },
          { key: 'accentText', label: 'Accent text' },
          { key: 'muted',      label: 'Muted'       },
          { key: 'border',     label: 'Border'      },
        ] as { key: keyof ShopManifest['design']['palette']; label: string }[]).map(({ key, label }) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <input
              type="color"
              value={currentManifest.design.palette[key].startsWith('#') ? currentManifest.design.palette[key] : '#888888'}
              onChange={(e) => {
                const updated: ShopManifest = {
                  ...currentManifest,
                  design: { ...currentManifest.design, palette: { ...currentManifest.design.palette, [key]: e.target.value } },
                }
                setCurrentManifest(updated)
              }}
              onBlur={() => {
                if (currentManifest) handleSaveManifest(currentManifest, `Theme: ${key}`)
              }}
              style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .12)', cursor: 'pointer', padding: 2, background: 'transparent', flexShrink: 0 }}
            />
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 12, color: 'var(--q-fg)' }}>{label}</p>
              <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)' }}>{currentManifest.design.palette[key]}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Typography scale */}
      <section>
        <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)', marginBottom: 10 }}>Typography</p>
        <label style={{ fontSize: 12, color: 'var(--q-fg3)', display: 'block', marginBottom: 4 }}>Scale</label>
        <select
          value={currentManifest.design.typography.scale}
          onChange={async (e) => {
            const updated: ShopManifest = { ...currentManifest, design: { ...currentManifest.design, typography: { ...currentManifest.design.typography, scale: e.target.value as ShopManifest['design']['typography']['scale'] } } }
            setCurrentManifest(updated)
            await handleSaveManifest(updated, 'Theme: scale')
          }}
          style={{ width: '100%', fontSize: 12, padding: '7px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'var(--q-s2)', color: 'var(--q-fg)', outline: 'none' }}
        >
          {['compact', 'comfortable', 'spacious'].map(v => <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>)}
        </select>
      </section>

      {/* Shape & feel */}
      <section>
        <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)', marginBottom: 10 }}>Shape & Feel</p>
        {([
          { key: 'radius',  label: 'Radius',  opts: ['none', 'sm', 'md', 'lg', 'full'] },
          { key: 'density', label: 'Density', opts: ['tight', 'normal', 'airy'] },
          { key: 'motion',  label: 'Motion',  opts: ['none', 'subtle', 'expressive'] },
        ] as { key: 'radius' | 'density' | 'motion'; label: string; opts: string[] }[]).map(({ key, label, opts }) => (
          <div key={key} style={{ marginBottom: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--q-fg3)', display: 'block', marginBottom: 4 }}>{label}</label>
            <select
              value={currentManifest.design[key]}
              onChange={async (e) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const updated: ShopManifest = { ...currentManifest, design: { ...currentManifest.design, [key]: e.target.value as any } }
                setCurrentManifest(updated)
                await handleSaveManifest(updated, `Theme: ${key}`)
              }}
              style={{ width: '100%', fontSize: 12, padding: '7px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'var(--q-s2)', color: 'var(--q-fg)', outline: 'none' }}
            >
              {opts.map(v => <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>)}
            </select>
          </div>
        ))}
      </section>

      {isSavingManifest && (
        <p style={{ fontSize: 11, color: 'var(--q-fg3)', textAlign: 'center', fontFamily: 'var(--q-mono)', marginTop: 4 }}>Saving…</p>
      )}
    </div>
  ) : hasGeneratedOnce ? (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 1.5rem' }}>
      <p style={{ fontSize: 12, color: 'var(--q-fg3)' }}>Use the chat to change design — e.g. &ldquo;change accent to blue&rdquo; or &ldquo;use a minimal font&rdquo;.</p>
    </div>
  ) : (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <p style={{ fontSize: 12, color: 'var(--q-fg3)' }}>Generate a store to unlock Theme controls.</p>
    </div>
  )

  const PublishPanel = (
    <>
    <div style={{ padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── 0. Domain section ────────────────────────────────────────────────── */}
      <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .08)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .06)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 16 }}>🌐</span>
          <div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--q-fg)' }}>Your Domain</p>
            <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--q-fg4)' }}>Buy a domain or connect one you already own</p>
          </div>
        </div>
        <div style={{ padding: '16px' }}>
          {/* Search */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input
              value={domainQuery}
              onChange={e => setDomainQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleDomainSearch() }}
              placeholder="mystorename"
              style={{
                flex: 1, padding: '9px 12px', borderRadius: 8, fontSize: 13,
                border: '1px solid rgb(var(--q-ink-rgb) / .08)', background: 'rgb(var(--q-ink-rgb) / .04)',
                color: 'var(--q-fg)', outline: 'none',
              }}
            />
            <button
              onClick={handleDomainSearch}
              disabled={domainSearching || !domainQuery.trim()}
              style={{
                padding: '9px 16px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                border: '1px solid rgb(var(--q-acc-rgb) / .3)', background: 'rgb(var(--q-acc-rgb) / .12)',
                color: 'var(--q-acc-text)', cursor: domainSearching || !domainQuery.trim() ? 'not-allowed' : 'pointer',
                opacity: domainSearching || !domainQuery.trim() ? 0.5 : 1,
                flexShrink: 0,
              }}
            >
              {domainSearching ? '…' : 'Search'}
            </button>
          </div>

          {/* Search feedback — error, empty state, or results. Without
              at least one branch here the Search button reads as broken
              because nothing visible changes when the query returns
              zero available TLDs or when Namecheap credentials fail. */}
          {domainSearchError ? (
            <div style={{
              padding: '10px 12px', borderRadius: 8, marginBottom: 16,
              background: 'rgb(var(--q-danger-rgb) / 0.08)',
              border: '1px solid rgb(var(--q-danger-rgb) / 0.30)',
            }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--q-danger-text)' }}>{domainSearchError}</p>
            </div>
          ) : domainSearched && !domainSearching && domainResults.length === 0 ? (
            <div style={{
              padding: '10px 12px', borderRadius: 8, marginBottom: 16,
              background: 'rgb(var(--q-ink-rgb) / 0.03)',
              border: '1px solid rgb(var(--q-ink-rgb) / 0.06)',
            }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--q-fg3)' }}>
                No available domains for <span style={{ fontFamily: 'var(--q-mono)', color: 'var(--q-fg2)' }}>{domainQuery}</span>. Try a different name.
              </p>
            </div>
          ) : null}

          {/* Search results */}
          {domainResults.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
              {domainResults.map(r => (
                <div key={r.domain} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '9px 12px', borderRadius: 8,
                  border: `1px solid ${r.available ? 'rgb(var(--q-ok-rgb) / .2)' : 'rgb(var(--q-ink-rgb) / .05)'}`,
                  background: r.available ? 'rgb(var(--q-ok-rgb) / .04)' : 'rgb(var(--q-ink-rgb) / .02)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: r.available ? 'var(--q-ok)' : 'var(--q-dim)', flexShrink: 0 }} />
                    <span style={{ fontSize: 13, fontFamily: 'var(--q-mono)', color: r.available ? 'var(--q-fg)' : 'var(--q-fg4)' }}>{r.domain}</span>
                  </div>
                  {r.available ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 12, color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)' }}>${r.price.toFixed(2)}/yr</span>
                      <button
                        onClick={() => handleDomainBuy(r.domain, r.price)}
                        disabled={domainPurchasing}
                        style={{
                          padding: '5px 12px', borderRadius: 6, fontSize: 11, fontWeight: 600,
                          border: 'none', background: 'var(--q-ok)', color: 'var(--q-acc-ink)',
                          cursor: domainPurchasing ? 'not-allowed' : 'pointer', opacity: domainPurchasing ? 0.6 : 1,
                        }}
                      >
                        Buy
                      </button>
                    </div>
                  ) : (
                    <span style={{ fontSize: 11, color: 'var(--q-fg4)' }}>taken</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Domains connected to THIS project only — was previously merged with
              unassigned domains from every other project on the account (any domain
              with project_id === null matched every project's filter), which made an
              owned-but-unclaimed domain look like it had leaked in from somewhere else.
              Fixed 2026-08-21: split into this section (already connected) and the
              "Available to connect" section below (yours, but not attached anywhere
              yet) with an explicit action to attach one, instead of passively listing
              it as if it already belonged here. */}
          {ownedDomains.filter(d => d.project_id === projectId).length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.08em', margin: '0 0 8px' }}>Your domains</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {ownedDomains.filter(d => d.project_id === projectId).map(d => (
                  <div key={d.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '8px 12px', borderRadius: 8, border: '1px solid rgb(var(--q-ink-rgb) / .07)',
                    background: 'rgb(var(--q-ink-rgb) / .02)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: d.status === 'active' ? 'var(--q-ok)' : d.status === 'pending' ? 'var(--q-warn)' : 'var(--q-danger)' }} />
                      <span style={{ fontSize: 12, fontFamily: 'var(--q-mono)', color: 'var(--q-fg2)' }}>{d.domain}</span>
                    </div>
                    <span style={{ fontSize: 10, color: 'var(--q-fg4)', textTransform: 'uppercase' }}>
                      {d.dns_verified ? 'verified' : d.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Domains this account owns but hasn't attached to any store yet (bought via
              the general /domains page without picking a project). Shown separately,
              clearly labeled, with an explicit "Connect" action — not silently merged
              into the list above. */}
          {ownedDomains.filter(d => !d.project_id).length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.08em', margin: '0 0 8px' }}>Available to connect</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {ownedDomains.filter(d => !d.project_id).map(d => (
                  <div key={d.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '8px 12px', borderRadius: 8, border: '1px solid rgb(var(--q-ink-rgb) / .07)',
                    background: 'rgb(var(--q-ink-rgb) / .02)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--q-fg4)' }} />
                      <span style={{ fontSize: 12, fontFamily: 'var(--q-mono)', color: 'var(--q-fg2)' }}>{d.domain}</span>
                    </div>
                    <button
                      onClick={() => handleDomainAssign(d.id)}
                      disabled={domainAssigning === d.id}
                      style={{
                        padding: '3px 10px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                        border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .06)',
                        color: 'var(--q-fg2)', cursor: domainAssigning === d.id ? 'not-allowed' : 'pointer',
                        opacity: domainAssigning === d.id ? 0.5 : 1, textTransform: 'uppercase',
                      }}
                    >
                      {domainAssigning === d.id ? '…' : 'Connect'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Connect own domain */}
          <div>
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.08em', margin: '0 0 8px' }}>Connect existing domain</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={domainConnectInput}
                onChange={e => setDomainConnectInput(e.target.value)}
                placeholder="yourstore.com"
                style={{
                  flex: 1, padding: '9px 12px', borderRadius: 8, fontSize: 13,
                  border: '1px solid rgb(var(--q-ink-rgb) / .08)', background: 'rgb(var(--q-ink-rgb) / .04)',
                  color: 'var(--q-fg)', outline: 'none',
                }}
              />
              <button
                onClick={handleDomainConnect}
                disabled={domainConnecting || !domainConnectInput.trim()}
                style={{
                  padding: '9px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                  border: '1px solid rgb(var(--q-ink-rgb) / .1)', background: 'rgb(var(--q-ink-rgb) / .06)',
                  color: 'var(--q-fg2)', cursor: domainConnecting || !domainConnectInput.trim() ? 'not-allowed' : 'pointer',
                  opacity: domainConnecting || !domainConnectInput.trim() ? 0.5 : 1, flexShrink: 0,
                }}
              >
                {domainConnecting ? '…' : 'Connect'}
              </button>
            </div>
            {domainConnectResult && (
              <div style={{ marginTop: 12, padding: '12px 14px', borderRadius: 8, background: 'rgb(var(--q-acc-rgb) / .06)', border: '1px solid rgb(var(--q-acc-rgb) / .15)' }}>
                <p style={{ margin: '0 0 8px', fontSize: 11, color: 'var(--q-acc-text)', fontFamily: 'var(--q-mono)', fontWeight: 600 }}>Add this DNS record:</p>
                <pre style={{ margin: 0, fontSize: 11, color: 'var(--q-fg2)', fontFamily: 'var(--q-mono)', whiteSpace: 'pre-wrap' }}>{domainConnectResult.instructions}</pre>
                <button
                  onClick={() => navigator.clipboard.writeText(domainConnectResult!.dnsValue)}
                  style={{ marginTop: 8, fontSize: 11, color: 'var(--q-acc-text)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                >
                  Copy DNS value
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── 1. Checklist ─────────────────────────────────────────────────────── */}
      {publishChecklist.length > 0 && (
        <section>
          <p style={eyebrowSt}>{checklistAllOk ? 'Ready to publish' : 'Complete before publishing'}</p>
          <div style={{
            borderRadius: 10,
            border: `1px solid ${checklistAllOk ? 'rgb(var(--q-ok-rgb) / .25)' : 'rgb(var(--q-warn-rgb) / .25)'}`,
            background: checklistAllOk ? 'rgb(var(--q-ok-rgb) / .04)' : 'rgb(var(--q-warn-rgb) / .04)',
            padding: '12px 14px',
            display: 'flex', flexDirection: 'column', gap: 7,
          }}>
            {publishChecklist.map((item) => {
              // Builder-tab items jump within the Builder rail; the rest now live
              // in Admin -> Settings (moved there in the IA restructure), so those
              // open Admin mode straight to the right sub-tab instead of a Builder
              // tab that no longer has this content.
              const builderFix: Record<string, DesktopTab | undefined> = {
                products: 'products',
                product_images: 'products',
              }
              const settingsFix: Record<string, typeof settingsTab | undefined> = {
                merchant: 'business',
                legal: 'business',
                payment: 'payments',
                shipping: 'shipping',
              }
              const builderMode = builderFix[item.id]
              const settingsMode = settingsFix[item.id]
              return (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ flexShrink: 0, fontSize: 13, lineHeight: 1, color: item.ok ? 'var(--q-ok-text)' : 'var(--q-danger-text)' }}>
                    {item.ok ? '✓' : '✗'}
                  </span>
                  <span style={{ flex: 1, fontSize: 12, color: item.ok ? 'var(--q-fg)' : 'var(--q-fg3)', lineHeight: 1.4 }}>
                    {item.label}
                  </span>
                  {!item.ok && builderMode && (
                    <button
                      onClick={() => { setDesktopTab(builderMode); setActiveTab(builderMode) }}
                      style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-acc-text)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0 }}
                    >
                      Fix →
                    </button>
                  )}
                  {!item.ok && settingsMode && (
                    <button
                      onClick={() => { setSettingsTab(settingsMode); setAdminTab('settings'); setAdminMode(true) }}
                      style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-acc-text)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0 }}
                    >
                      Fix →
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* ── 2. Deploy / Live status ──────────────────────────────────────────── */}
      <section>
        <p style={eyebrowSt}>Deploy</p>
        {(deployStatus === 'ready' || (liveDeployment?.domain && liveDeployment?.status === 'ready')) && liveUrl ? (
          /* Live card */
          <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ok-rgb) / .25)', background: 'rgb(var(--q-ok-rgb) / .05)', padding: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--live)', boxShadow: '0 0 8px rgb(var(--q-ok-rgb) / .6)', flexShrink: 0 }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--q-ok-text)' }}>Q-LIVE</span>
            </div>
            <p style={{ fontSize: 13, fontFamily: 'var(--q-mono)', color: 'var(--q-fg)', wordBreak: 'break-all', marginBottom: 12 }}>
              {liveDomain ?? liveUrl}
            </p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <a
                href={liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ flex: 1, minWidth: 80, fontSize: 12, fontWeight: 600, padding: '8px', borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--live)', color: 'var(--q-acc-ink)', textDecoration: 'none', textAlign: 'center' }}
              >
                Visit ↗
              </a>
              <button
                onClick={() => navigator.clipboard.writeText(liveUrl ?? '')}
                style={{ fontSize: 12, padding: '8px 10px', borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent', color: 'var(--q-fg3)', cursor: 'pointer' }}
              >
                Copy
              </button>
              <button
                onClick={handleDeploy}
                disabled={isDeploying}
                title="Rebuild your store on Q-LIVE — included in your hosting plan"
                style={{ fontSize: 12, padding: '8px 10px', borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent', color: 'var(--q-fg3)', cursor: isDeploying ? 'not-allowed' : 'pointer', opacity: isDeploying ? 0.5 : 1 }}
              >
                {isDeploying ? '…' : '⟳ Q-LIVE'}
              </button>
            </div>
          </div>
        ) : deployStatus === 'building' || (liveDeployment?.domain && liveDeployment?.status === 'building') ? (
          /* Building card */
          <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-warn-rgb) / .2)', background: 'rgb(var(--q-warn-rgb) / .05)', padding: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', border: '2px solid rgb(var(--q-warn-rgb) / .35)', borderTopColor: 'var(--q-warn)', animation: 'spin 0.9s linear infinite', flexShrink: 0 }} />
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--q-warn-text)' }}>Building — check back in a minute</span>
            </div>
            {liveDeployment?.domain && (
              <p style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', marginTop: 4 }}>
                Will be live at: {liveDeployment.domain}
              </p>
            )}
          </div>
        ) : (
          /* Not deployed yet */
          <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>Put your store on Q-LIVE</p>
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', lineHeight: 1.5, margin: 0 }}>
              <strong style={{ color: 'var(--q-fg)' }}>Q-LIVE</strong> puts your store live on your <span style={{ fontFamily: 'var(--q-mono)' }}>.stores.quantecode.com</span> address (no credits — included with hosting). Until then you see your store here in the Studio.
            </p>
            {!hostingInfo.subscribed && !hostingInfo.trialEndsAt && !trialUsedElsewhere && (
              <p style={{ fontSize: 11, color: 'var(--q-warn-text)', margin: 0 }}>Your first Q-LIVE starts your 30-day free hosting trial.</p>
            )}
            {trialUsedElsewhere && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 8, border: '1px solid rgb(var(--q-warn-rgb) / .25)', background: 'rgb(var(--q-warn-rgb) / .06)' }}>
                <p style={{ fontSize: 11, color: 'var(--q-warn-text)', margin: 0, lineHeight: 1.5 }}>{trialUsedText}</p>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => handleHostingSubscribe('year')} disabled={isSubscribing} style={{ fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 6, border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: 'pointer', opacity: isSubscribing ? 0.6 : 1 }}>
                    {isSubscribing ? '…' : 'Subscribe · $99/year'}
                  </button>
                  <button onClick={() => handleHostingSubscribe('month')} disabled={isSubscribing} style={{ fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .12)', background: 'transparent', color: 'var(--q-fg)', cursor: 'pointer', opacity: isSubscribing ? 0.6 : 1 }}>
                    {isSubscribing ? '…' : '$9.99/mo'}
                  </button>
                </div>
              </div>
            )}
            {!hasGeneratedOnce ? (
              <p style={{ fontSize: 12, color: 'var(--q-fg4)', margin: 0, textAlign: 'center' }}>Generate a store first</p>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={handleDeploy}
                  disabled={isDeploying || !checklistAllOk}
                  style={{
                    flex: 1, padding: '9px', fontSize: 12, fontWeight: 700, letterSpacing: '.02em', borderRadius: 7, border: 'none',
                    cursor: isDeploying || !checklistAllOk ? 'not-allowed' : 'pointer',
                    background: checklistAllOk ? 'var(--live)' : 'rgb(var(--q-ink-rgb) / .06)',
                    color: checklistAllOk ? 'var(--q-acc-ink)' : 'var(--q-fg4)',
                    transition: 'background 0.15s, color 0.15s',
                  }}
                >
                  {isDeploying ? '⟳ …' : !checklistAllOk ? 'Complete checklist' : 'Q-LIVE'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── 3. Export (custom-domain reconnect + Earnings/Payout + Hosting now
             live in Admin -> Settings, since "Your Domain" above already covers
             first-time buy/connect) ───────────────────────────────────────── */}
      <section>
        <p style={eyebrowSt}>Export</p>
        <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontSize: 12, color: 'var(--q-fg3)', lineHeight: 1.5, margin: 0 }}>
            Download your store as a standalone Next.js project. Runs with <span style={{ fontFamily: 'var(--q-mono)', color: 'var(--q-fg)' }}>npm install && npm run dev</span> — deploy anywhere.
          </p>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={() => handleExport(false)}
              disabled={!hasGeneratedOnce || isExporting}
              style={{
                flex: 1, fontSize: 12, fontWeight: 600, padding: '8px', borderRadius: 7,
                border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent',
                color: hasGeneratedOnce && !isExporting ? 'var(--q-fg)' : 'var(--q-fg4)',
                cursor: hasGeneratedOnce && !isExporting ? 'pointer' : 'not-allowed',
                transition: 'background 0.12s',
              }}
              onMouseEnter={e => { if (hasGeneratedOnce && !isExporting) (e.currentTarget as HTMLButtonElement).style.background = 'rgb(var(--q-ink-rgb) / .06)' }}
              onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}
            >
              {isExporting ? '…' : '↓ ZIP'} <span style={{ fontSize: 10, color: 'var(--q-fg4)', marginLeft: 4, fontFamily: 'var(--q-mono)' }}>{CREDIT_COSTS.export} cr · once</span>
            </button>
            <button
              onClick={() => handleExport(true)}
              disabled={!hasGeneratedOnce || isExportingAdmin}
              style={{
                flex: 1, fontSize: 12, fontWeight: 600, padding: '8px', borderRadius: 7,
                border: '1px solid rgb(var(--q-acc-rgb) / .3)', background: 'rgb(var(--q-acc-rgb) / .07)',
                color: hasGeneratedOnce && !isExportingAdmin ? 'var(--q-acc-text)' : 'var(--q-fg4)',
                cursor: hasGeneratedOnce && !isExportingAdmin ? 'pointer' : 'not-allowed',
                transition: 'background 0.12s',
              }}
              onMouseEnter={e => { if (hasGeneratedOnce && !isExportingAdmin) (e.currentTarget as HTMLButtonElement).style.background = 'rgb(var(--q-acc-rgb) / .13)' }}
              onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'rgb(var(--q-acc-rgb) / .07)'}
            >
              {isExportingAdmin ? '…' : '↓ ZIP + Admin'}
            </button>
          </div>
        </div>
      </section>

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>

    {/* Registrant contact modal — gates every domain purchase behind real
        WHOIS data. Backdrop click cancels rather than dismissing silently,
        since we haven't charged anything yet at this point. */}
    {pendingBuyDomain && (
      <>
        <div
          onClick={() => !domainPurchasing && setPendingBuyDomain(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(3px)' }}
        />
        <div style={{
          position: 'fixed', inset: 0, zIndex: 101,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem', pointerEvents: 'none',
        }}>
          <div style={{
            pointerEvents: 'all',
            width: '100%', maxWidth: 460,
            background: 'var(--q-s1)',
            border: '1px solid rgb(var(--q-ink-rgb) / .1)',
            borderRadius: 14,
            boxShadow: '0 24px 80px rgba(0,0,0,.8)',
            padding: '18px',
            maxHeight: '85vh', overflowY: 'auto',
          }}>
            <DomainRegistrantForm
              domain={pendingBuyDomain.domain}
              price={pendingBuyDomain.price}
              submitting={domainPurchasing}
              theme="dark"
              onCancel={() => setPendingBuyDomain(null)}
              onSubmit={handleConfirmDomainPurchase}
            />
          </div>
        </div>
      </>
    )}
    </>
  )


  const DEVICE_WIDTHS: Record<'desktop' | 'tablet' | 'mobile', number | null> = {
    desktop: null, tablet: 768, mobile: 390,
  }

  // ── Logs Panel ────────────────────────────────────────────────────────────────
  const LogsPane = (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--q-bg)', overflow: 'hidden', minWidth: 0 }}>
      {/* Toolbar */}
      <div style={{ flexShrink: 0, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .06)', background: 'var(--q-s1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Terminal size={13} style={{ color: 'var(--q-fg3)' }} />
          <span style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)' }}>Build logs</span>
          {logEventSourceRef.current && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--q-acc-text)' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--q-acc)', animation: 'blink 1s ease-in-out infinite' }} />
              live
            </span>
          )}
        </div>
        <button
          onClick={() => setDeployLogs([])}
          style={{ fontSize: 10, color: 'var(--q-fg4)', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          Clear
        </button>
      </div>

      {/* Log lines */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px', fontFamily: 'var(--q-mono)', fontSize: 11, lineHeight: 1.7 }}>
        {deployLogs.length === 0 ? (
          <p style={{ color: 'var(--q-fg4)', margin: 0 }}>No logs yet. Generate or iterate to start a build.</p>
        ) : (
          deployLogs.map((line, i) => (
            <div key={i} style={{ color: line.type === 'stderr' || line.text.includes('Error') || line.text.includes('error') ? 'var(--q-danger-text)' : 'var(--q-fg2)' }}>
              {line.text}
            </div>
          ))
        )}
        <div ref={logsEndRef} />
      </div>

      {/* Build error card */}
      {buildError && (
        <div style={{ flexShrink: 0, margin: '0 12px 12px', padding: '12px', borderRadius: 10, border: '1px solid rgb(var(--q-danger-rgb) / .3)', background: 'rgb(var(--q-danger-rgb) / .06)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <AlertCircle size={16} style={{ marginTop: 1, flexShrink: 0, color: 'var(--q-danger-text)' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--q-danger-text)', margin: '0 0 4px' }}>Build error</p>
              <p style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg)', margin: '0 0 2px', wordBreak: 'break-all' }}>
                {buildError.filePath}{buildError.line ? `:${buildError.line}` : ''}
              </p>
              <p style={{ fontSize: 11, color: 'var(--q-fg2)', margin: '0 0 10px', lineHeight: 1.5 }}>
                {buildError.message}
              </p>
              <button
                onClick={handleFix}
                disabled={isFixing}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  fontSize: 12, fontWeight: 600,
                  padding: '6px 14px', borderRadius: 7,
                  border: '1px solid rgb(var(--q-acc-rgb) / .4)',
                  background: isFixing ? 'transparent' : 'rgb(var(--q-acc-rgb) / .12)',
                  color: isFixing ? 'var(--q-fg4)' : 'var(--q-acc2-text)',
                  cursor: isFixing ? 'not-allowed' : 'pointer',
                }}
              >
                <Wrench size={12} />
                {isFixing ? 'Fixing…' : 'Fix this error · free'}
              </button>
            </div>
          </div>
        </div>
      )}
      {isFixing && (
        <div style={{ padding: '8px 14px', borderTop: '1px solid rgb(var(--q-ink-rgb) / .05)', fontSize: 11, color: 'var(--q-acc-text)', fontFamily: 'var(--q-mono)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', border: '1.5px solid rgb(var(--q-acc-rgb) / .3)', borderTopColor: 'var(--q-acc)', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />
          Auto-fixing error (attempt {Math.min(autoFixAttempts + 1, MAX_AUTO_FIX)}/{MAX_AUTO_FIX})…
        </div>
      )}
      {!isFixing && (autoFixAttempts >= MAX_AUTO_FIX || autoFixGaveUp) && buildError && (
        <div style={{ padding: '8px 14px', borderTop: '1px solid rgb(var(--q-ink-rgb) / .05)', fontSize: 11, color: 'var(--q-danger-text)', fontFamily: 'var(--q-mono)' }}>
          {autoFixAttempts >= MAX_AUTO_FIX ? `Auto-fix failed after ${MAX_AUTO_FIX} attempts` : 'Auto-fix stopped'}
          {autoFixRefund?.status === 'pending'
            ? ' — checking whether your credits can be refunded…'
            : autoFixRefund?.status === 'refunded'
              ? ` — your ${autoFixRefund.credits} credit${autoFixRefund.credits > 1 ? 's were' : ' was'} refunded.`
              : autoFixRefund?.status === 'not_refunded'
                ? ` — ${autoFixRefund.message}`
                : '.'}
          {' '}Try describing the fix in chat.
        </div>
      )}
    </div>
  )

  // ── Preview Pane ──────────────────────────────────────────────────────────────
  const PreviewPane = (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--q-bg)', overflow: 'hidden', minWidth: 0 }}>
      {/* Toolbar */}
      <div style={{
        flexShrink: 0, height: 40,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 10px',
        borderBottom: '1px solid rgb(var(--q-ink-rgb) / .06)',
        background: 'var(--q-s1)',
      }}>
        {/* Device selector */}
        <div style={{ display: 'flex', gap: 2 }}>
          {([
            { id: 'desktop', icon: Monitor  },
            { id: 'tablet',  icon: Tablet   },
            { id: 'mobile',  icon: Smartphone },
          ] as { id: typeof previewDevice; icon: React.ElementType }[]).map(({ id, icon: Icon }) => (
            <button key={id} onClick={() => setPreviewDevice(id)} style={{
              width: 28, height: 28, borderRadius: 6, border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: previewDevice === id ? 'rgb(var(--q-ink-rgb) / .1)' : 'transparent',
              color: previewDevice === id ? 'var(--q-fg)' : 'var(--q-fg4)',
              transition: 'background 0.12s, color 0.12s',
            }}>
              <Icon size={13} />
            </button>
          ))}
        </div>

        {/* URL + controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {hasGeneratedOnce && (
            <button
              data-edit-visually
              onClick={() => setVisualEdit(true)}
              title="Click elements in your store to edit text, classes and order"
              style={{
                fontSize: isDesktop ? 11 : 12, fontWeight: 600, padding: isDesktop ? '3px 9px' : '5px 11px', borderRadius: 6, cursor: 'pointer',
                border: '1px solid rgb(var(--q-acc-rgb) / .35)', background: 'rgb(var(--q-acc-rgb) / .08)', color: 'var(--q-acc-text)',
              }}
            >
              {isDesktop ? '✎ Edit visually' : '✎ Edit'}
            </button>
          )}
          {draftMode && publishState && previewUrl && (
            <span
              title={publishState.upToDate ? 'The Studio shows what shoppers see.' : 'Unpublished changes — shoppers still see the published version.'}
              style={{
                fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em',
                padding: '2px 7px', borderRadius: 99,
                color: publishState.upToDate ? 'var(--q-ok-text)' : 'var(--q-acc-text)',
                background: publishState.upToDate ? 'rgb(var(--q-ok-rgb) / .08)' : 'rgb(var(--q-acc-rgb) / .08)',
                border: `1px solid ${publishState.upToDate ? 'rgb(var(--q-ok-rgb) / .25)' : 'rgb(var(--q-acc-rgb) / .25)'}`,
              }}
            >
              {publishState.upToDate ? 'Q-LIVE' : 'Draft'}
            </span>
          )}
          {previewUrl && isDesktop && (
            <span style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {previewUrl.replace('https://', '')}
            </span>
          )}
          {latestVersion && (
            <span style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)' }}>
              v{latestVersion.version_no}
            </span>
          )}
          {previewUrl && (
            <a href={previewUrl} target="_blank" rel="noopener noreferrer" title="Open in a new tab" style={{ width: 24, height: 24, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--q-fg4)', textDecoration: 'none' }}>
              <ExternalLink size={11} />
            </a>
          )}
        </div>
      </div>

      {/* Q-LIVE bar — a store that is not live yet: its draft shows below, one click puts it live */}
      {hasGeneratedOnce && !isDeploying && deployStatus !== 'ready' && deployStatus !== 'building' && (showPushToLive || !everLive) && (
        <div data-qlive-bar style={{
          flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
          padding: '8px 12px', borderBottom: '1px solid rgb(var(--q-ok-rgb) / .2)',
          background: 'rgb(var(--q-ok-rgb) / .06)',
        }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'rgb(var(--q-ok-rgb) / .5)', flexShrink: 0 }} />
          <p style={{ flex: '1 1 180px', minWidth: 0, fontSize: 12, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.45 }}>
            <strong style={{ color: 'var(--q-fg)' }}>Draft</strong> — only you see it. Q-LIVE puts it on{' '}
            <span style={{ color: 'var(--q-fg)', fontFamily: 'var(--q-mono)', fontSize: 11 }}>
              {storeUrl?.replace('https://', '') ?? 'your address'}
            </span>
          </p>
          <button
            onClick={handleDeploy}
            disabled={isDeploying}
            title="Put your store live — about 2 minutes"
            style={{
              flexShrink: 0, fontSize: 12, fontWeight: 700, letterSpacing: '.02em', padding: '7px 18px',
              borderRadius: 8, border: 'none', cursor: 'pointer',
              background: 'rgb(var(--q-ok-rgb) / 1)', color: 'var(--q-acc-ink)',
              boxShadow: '0 0 18px rgb(var(--q-ok-rgb) / .3)',
            }}
          >
            Q-LIVE
          </button>
        </div>
      )}

      {/* Store area */}
      <div style={{
        flex: 1, position: 'relative', overflow: 'hidden',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
      }}>
        {!previewUrl ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center' }}>
            <div>
              <p style={{ color: 'rgb(var(--q-ink-rgb) / .18)', fontSize: 13, fontFamily: 'var(--q-mono)', marginBottom: 6 }}>no build yet</p>
              {hasGeneratedOnce ? (
                <button
                  onClick={() => triggerRedeploy()}
                  style={{
                    marginTop: 12, fontSize: 12, fontWeight: 600, padding: '7px 16px',
                    borderRadius: 7, border: '1px solid rgb(var(--q-acc-rgb) / .3)',
                    background: 'rgb(var(--q-acc-rgb) / .08)', color: 'var(--q-acc-text)', cursor: 'pointer',
                  }}
                >
                  ⟳ Rebuild
                </button>
              ) : (
                <p style={{ color: 'rgb(var(--q-ink-rgb) / .1)', fontSize: 11 }}>Describe a store to generate it</p>
              )}
            </div>
          </div>
        ) : !previewReady ? (
          (() => {
            // Real state, not hardcoded (fix 2026-08-18): drive each checklist step
            // from actual client state so the UI can't lie about progress the way it
            // used to when Vercel silently rejected the deployment.
            const stage = logStreamStage
            const isTimeout = stage === 'timeout' || stage === 'error'
            const steps = [
              { label: 'Store generated', done: hasGeneratedOnce, active: false },
              { label: 'Pushed to Vercel', done: stage === 'building' || stage === 'ready', active: stage === 'pushed' },
              { label: isTimeout ? 'Build failed' : 'Building…', done: stage === 'ready', active: stage === 'building', failed: isTimeout },
            ] as { label: string; done: boolean; active: boolean; failed?: boolean }[]
            return (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 16, padding: '0 24px', textAlign: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {steps.map(({ label, done, active, failed }) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {failed ? (
                        <span style={{ width: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--q-danger-text)', fontSize: 13, flexShrink: 0 }}>×</span>
                      ) : done ? (
                        <span style={{ width: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--q-ok-text)', fontSize: 13, flexShrink: 0 }}>✓</span>
                      ) : active ? (
                        <div style={{ width: 16, height: 16, borderRadius: '50%', border: '1.5px solid rgb(var(--q-ink-rgb) / .08)', borderTopColor: 'var(--q-acc)', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 16, height: 16, borderRadius: '50%', border: '1.5px solid rgb(var(--q-ink-rgb) / .08)', flexShrink: 0 }} />
                      )}
                      <p style={{ fontSize: 12, color: failed ? 'var(--q-danger-text)' : done ? 'var(--q-fg4)' : active ? 'var(--q-fg)' : 'var(--q-fg4)', fontFamily: 'var(--q-mono)', margin: 0 }}>{label}</p>
                    </div>
                  ))}
                </div>
                {isTimeout ? (
                  <>
                    <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0, maxWidth: 320, lineHeight: 1.5 }}>
                      {stage === 'timeout'
                        ? 'The build never returned. This usually means Vercel didn’t register the deployment.'
                        : 'The build failed. Chat with Quante to fix, or try again.'}
                    </p>
                    <button
                      onClick={() => triggerRedeploy()}
                      style={{
                        marginTop: 4, fontSize: 12, fontWeight: 600, padding: '7px 16px',
                        borderRadius: 7, border: '1px solid rgb(var(--q-acc-rgb) / .3)',
                        background: 'rgb(var(--q-acc-rgb) / .08)', color: 'var(--q-acc-text)', cursor: 'pointer',
                      }}
                    >
                      ⟳ Rebuild
                    </button>
                  </>
                ) : (
                  <p style={{ fontSize: 11, color: 'var(--q-fg4)', margin: 0 }}>Usually takes 1–2 minutes</p>
                )}
              </div>
            )
          })()
        ) : previewDevice === 'desktop' ? (
          <iframe
            ref={previewFrameRef}
            src={previewUrl}
            style={{ width: '100%', height: '100%', border: 'none' }}
            title="Your store"
          />
        ) : (
          <div style={{
            marginTop: 16,
            width: DEVICE_WIDTHS[previewDevice]!,
            height: previewDevice === 'tablet' ? 900 : 780,
            flexShrink: 0,
            borderRadius: previewDevice === 'tablet' ? 14 : 20,
            overflow: 'hidden',
            border: '1px solid rgb(var(--q-ink-rgb) / .12)',
            boxShadow: '0 4px 40px rgba(0,0,0,.6)',
            transform: previewDevice === 'tablet' ? 'scale(0.55)' : 'scale(0.72)',
            transformOrigin: 'top center',
          }}>
            <iframe
              ref={previewFrameRef}
              src={previewUrl}
              style={{ width: '100%', height: '100%', border: 'none' }}
              title="Your store"
            />
          </div>
        )}

        {isDeploying && (
          <div style={{
            position: 'absolute', inset: 0, background: 'rgba(0,0,0,.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            backdropFilter: 'blur(6px)',
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 30, height: 30, borderRadius: '50%',
                border: '2px solid rgb(var(--q-ink-rgb) / .1)', borderTopColor: 'var(--q-acc)',
                animation: 'spin 0.7s linear infinite', margin: '0 auto 10px',
              }} />
              <p style={{ fontSize: 11, color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)' }}>
                deploying…
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  // ── Admin panel ──────────────────────────────────────────────────────────────
  const productCount = currentManifest?.catalog.products.length ?? 0
  const sectionCount = currentManifest?.pages.home.length ?? 0
  const currency = currentManifest?.catalog.currency ?? codeCurrency

  const ADMIN_TABS: { id: AdminTab; label: string; icon: React.ElementType }[] = [
    { id: 'dashboard',  label: 'Dashboard',  icon: LayoutDashboard },
    { id: 'orders',     label: 'Orders',     icon: ClipboardList   },
    { id: 'products',   label: 'Products',   icon: ShoppingBag     },
    { id: 'customers',  label: 'Customers',  icon: Users           },
    { id: 'insights',   label: 'Insights',   icon: Sparkles        },
    { id: 'settings',   label: 'Settings',   icon: Settings2       },
  ]

  const INSIGHT_SEVERITY: Record<InsightCard['severity'], { border: string; bg: string; color: string; label: string }> = {
    good:       { border: 'rgb(var(--q-ok-rgb) / .3)',  bg: 'rgb(var(--q-ok-rgb) / .05)',  color: 'var(--q-ok-text)', label: 'Good'       },
    suggestion: { border: 'rgb(var(--q-acc-rgb) / .3)', bg: 'rgb(var(--q-acc-rgb) / .05)', color: 'var(--q-acc-hi)', label: 'Suggestion' },
    warning:    { border: 'rgb(var(--q-warn-rgb) / .3)',  bg: 'rgb(var(--q-warn-rgb) / .05)',  color: 'var(--q-warn-text)', label: 'Warning'    },
  }

  const AdminInsights = (
    <div style={{ flex: 1, overflowY: 'auto', padding: '24px 20px', maxWidth: 680 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={16} style={{ color: 'var(--q-acc-hi)' }} /> AI Insights
        </h2>
        <button
          onClick={handleInsightsRefresh}
          disabled={insightsRefreshing}
          style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, padding: '6px 12px', borderRadius: 7, border: '1px solid rgb(var(--q-acc-rgb) / .4)', background: 'rgb(var(--q-acc-rgb) / .1)', color: insightsRefreshing ? 'var(--q-fg3)' : 'var(--q-acc-hi)', cursor: insightsRefreshing ? 'wait' : 'pointer' }}
        >
          <RefreshCw size={11} style={insightsRefreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          {insightsRefreshing ? 'Analyzing…' : '✦ Refresh · 1 credit'}
        </button>
      </div>
      <p style={{ fontSize: 11, color: 'var(--q-fg4)', margin: '0 0 16px' }}>
        {insightsUpdatedAt
          ? `Last analyzed ${new Date(insightsUpdatedAt).toLocaleString()}`
          : 'Quante analyzes your catalog, prices and sales, then suggests improvements.'}
      </p>

      {insightsError && (
        <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-danger-rgb) / .35)', background: 'rgb(var(--q-danger-rgb) / .07)', padding: '10px 14px', marginBottom: 14 }}>
          <p style={{ fontSize: 12, color: 'var(--q-danger-text)', margin: 0 }}>{insightsError}</p>
        </div>
      )}

      {(!insightCards || insightCards.length === 0) && !insightsRefreshing ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '3rem 1.5rem', gap: 10, borderRadius: 12, border: '1px dashed rgb(var(--q-ink-rgb) / .09)' }}>
          <Sparkles size={26} style={{ color: 'var(--q-fg4)' }} />
          <p style={{ fontSize: 13, color: 'var(--q-fg3)', textAlign: 'center', maxWidth: 380, lineHeight: 1.6, margin: 0 }}>
            No analysis yet. Run your first one — Quante reviews product images, descriptions, pricing and sales data, and returns concrete recommendations.
          </p>
          <button
            onClick={handleInsightsRefresh}
            disabled={insightsRefreshing}
            style={{ fontSize: 12, fontWeight: 600, padding: '8px 16px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: 'var(--primary-foreground)', cursor: 'pointer', marginTop: 4 }}
          >
            Analyze my store · 1 credit
          </button>
        </div>
      ) : insightCards && insightCards.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {(['finance', 'ux'] as const).map(cat => {
            const cards = insightCards.filter(c => c.category === cat)
            if (cards.length === 0) return null
            return (
              <div key={cat}>
                <p style={{ fontSize: 10, fontWeight: 600, fontFamily: 'var(--q-mono)', textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', marginBottom: 8 }}>
                  {cat === 'finance' ? 'Finance & pricing' : 'Store experience'}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {cards.map((c, i) => {
                    const sv = INSIGHT_SEVERITY[c.severity]
                    return (
                      <div key={i} style={{ borderRadius: 10, border: `1px solid ${sv.border}`, background: sv.bg, padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: sv.color }}>{sv.label}</span>
                          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>{c.title}</p>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--q-fg2)', lineHeight: 1.55, margin: 0 }}>{c.body}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )

  const AdminDashboard = (
    <div style={{ flex: 1, overflowY: 'auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 680 }}>

      {/* Store live banner */}
      {liveUrl ? (
        <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ok-rgb) / .25)', background: 'rgb(var(--q-ok-rgb) / .05)', padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--live)', boxShadow: '0 0 8px rgb(var(--q-ok-rgb) / .6)', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: 10, fontWeight: 600, color: 'var(--q-ok-text)', textTransform: 'uppercase', letterSpacing: '.06em', margin: '0 0 2px' }}>Store live</p>
              <p style={{ fontSize: 13, fontFamily: 'var(--q-mono)', color: 'var(--q-fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                {liveDomain ?? liveUrl}
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              onClick={() => navigator.clipboard.writeText(liveUrl ?? '')}
              title="Copy link"
              style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '6px 10px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent', color: 'var(--q-fg3)', cursor: 'pointer' }}
            >
              <Share2 size={11} /> Share
            </button>
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '6px 12px', borderRadius: 6, background: 'var(--live)', color: 'var(--q-acc-ink)', textDecoration: 'none' }}>
              Visit ↗
            </a>
          </div>
        </div>
      ) : (
        <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: '0 0 2px' }}>Store not live yet</p>
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>Deploy in the Builder to go live and start selling.</p>
          </div>
          <button onClick={() => setAdminMode(false)} style={{ fontSize: 11, fontWeight: 600, padding: '6px 12px', borderRadius: 6, border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }}>
            Go to Builder
          </button>
        </div>
      )}

      {/* Store Health Score */}
      <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'var(--q-s1)', padding: '16px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 style={{ fontSize: 13, fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle size={14} style={{ color: healthData?.readyToSell ? 'var(--live)' : 'var(--q-fg3)' }} />
            Ready to sell
          </h3>
          {healthData && (
            <span style={{
              fontSize: 12, fontFamily: 'var(--q-mono)', fontWeight: 700,
              color: healthData.score === 100 ? 'var(--live)' : healthData.score >= 50 ? 'var(--q-warn-text)' : 'var(--q-danger-text)',
            }}>
              {healthData.score}%
            </span>
          )}
        </div>

        {!healthData ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[1, 2, 3].map(i => (
              <div key={i} style={{ height: 28, borderRadius: 6, background: 'rgb(var(--q-ink-rgb) / .04)', animation: 'pulse 1.5s ease-in-out infinite' }} />
            ))}
          </div>
        ) : (
          <>
            <div style={{ height: 5, borderRadius: 3, background: 'rgb(var(--q-ink-rgb) / .06)', overflow: 'hidden', marginBottom: 14 }}>
              <div style={{
                height: '100%', width: `${healthData.score}%`, borderRadius: 3,
                background: healthData.score === 100 ? 'var(--live)' : 'var(--q-acc)',
                transition: 'width 0.3s ease',
              }} />
            </div>

            {healthActionError && (
              <p style={{ fontSize: 11, color: 'var(--q-danger-text)', margin: '0 0 10px' }}>{healthActionError}</p>
            )}

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {healthData.items.map((item, i) => (
                <div key={item.id} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
                  borderBottom: i < healthData.items.length - 1 ? '1px solid rgb(var(--q-ink-rgb) / .04)' : 'none',
                }}>
                  {item.done
                    ? <CheckCircle size={15} style={{ color: 'var(--q-ok-text)', flexShrink: 0, marginTop: 1 }} />
                    : <AlertCircle size={15} style={{ color: 'var(--q-fg4)', flexShrink: 0, marginTop: 1 }} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: item.done ? 'var(--q-fg)' : 'var(--q-fg2)', margin: 0 }}>{item.label}</p>
                    <p style={{ fontSize: 11, color: 'var(--q-fg4)', margin: '2px 0 0', lineHeight: 1.4 }}>{item.detail}</p>
                  </div>
                  {!item.done && item.actionLabel && (
                    <button
                      onClick={() => handleHealthAction(item)}
                      disabled={item.id === 'legal_pages' && isGeneratingLegal}
                      style={{
                        fontSize: 10.5, fontWeight: 600, padding: '4px 10px', borderRadius: 6,
                        border: '1px solid rgb(var(--q-acc-rgb) / .35)', background: 'rgb(var(--q-acc-rgb) / .08)',
                        color: 'var(--q-acc-hi)', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
                      }}
                    >
                      {item.id === 'legal_pages' && isGeneratingLegal ? '…' : item.actionLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
        {[
          { label: 'Revenue', value: orderRevenue > 0 ? `${currency} ${orderRevenue.toFixed(2)}` : null, empty: 'No sales yet', icon: TrendingUp, color: 'var(--q-ok-text)' },
          { label: 'Orders',  value: orders.length > 0 ? String(orders.length) : null, empty: '0', icon: ClipboardList, color: 'var(--q-warn-text)' },
          { label: 'Customers', value: customers.length > 0 ? String(customers.length) : null, empty: '0', icon: Users, color: 'var(--q-acc-hi)' },
          { label: 'Products', value: productCount > 0 ? String(productCount) : null, empty: '0', icon: ShoppingBag, color: 'var(--q-acc-text)' },
        ].map(({ label, value, empty, icon: Icon, color }) => (
          <div key={label} style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'var(--q-s1)', padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0 }}>{label}</p>
              <Icon size={13} style={{ color: 'var(--q-fg4)' }} />
            </div>
            {value ? (
              <p style={{ fontSize: 22, fontWeight: 700, color, fontFamily: 'var(--q-mono)', margin: 0 }}>{value}</p>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--q-fg4)', fontFamily: 'var(--q-mono)', margin: 0 }}>{empty}</p>
            )}
          </div>
        ))}
      </div>

      {/* Revenue chart */}
      <RevenueChart projectId={projectId} />

      {/* Orders empty state — shown prominently when no orders yet */}
      {orders.length === 0 && !ordersError && liveUrl && (
        <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '24px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <ClipboardList size={32} style={{ color: 'var(--q-fg4)' }} />
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>No orders yet</p>
          <p style={{ fontSize: 13, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.5, maxWidth: 320 }}>
            Share your store link to make your first sale. Orders appear here automatically.
          </p>
          <button
            onClick={() => navigator.clipboard.writeText(liveUrl ?? '')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, padding: '8px 16px', borderRadius: 7, border: '1px solid rgb(var(--q-ok-rgb) / .35)', background: 'rgb(var(--q-ok-rgb) / .08)', color: 'var(--q-ok-text)', cursor: 'pointer' }}
          >
            <Share2 size={13} /> Copy store link
          </button>
        </div>
      )}

      {/* Hosting */}
      <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <p style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', textTransform: 'uppercase', letterSpacing: '.06em', margin: '0 0 6px' }}>Hosting</p>
          {hostingInfo.subscribed ? (
            <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--q-ok-text)', margin: 0 }}>● Hosting active</p>
          ) : trialUsedElsewhere ? (
            <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--q-warn-text)', margin: 0, lineHeight: 1.5 }}>
              ● {trialUsedText}
            </p>
          ) : hostingInfo.trialEndsAt ? (
            <p style={{ fontSize: 13, fontWeight: 500, color: trialExpired ? 'var(--q-danger-text)' : 'var(--q-warn-text)', margin: 0 }}>
              ● {hostingInfo.suspendedAt ? 'Store paused' : trialExpired ? 'Trial ended' : `Free trial · ${trialDaysLeft} day${trialDaysLeft !== 1 ? 's' : ''} left`}
            </p>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--q-fg3)', margin: 0 }}>Not deployed</p>
          )}
        </div>
        {showSubscribeOptions && (
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button onClick={() => handleHostingSubscribe('year')} disabled={isSubscribing} style={{ fontSize: 12, fontWeight: 600, padding: '7px 14px', borderRadius: 6, border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: 'pointer', opacity: isSubscribing ? 0.6 : 1 }}>
              {isSubscribing ? '…' : '$99/year'}
            </button>
            <button onClick={() => handleHostingSubscribe('month')} disabled={isSubscribing} style={{ fontSize: 12, fontWeight: 600, padding: '7px 14px', borderRadius: 6, border: '1px solid rgb(var(--q-ink-rgb) / .12)', background: 'transparent', color: 'var(--q-fg)', cursor: 'pointer', opacity: isSubscribing ? 0.6 : 1 }}>
              {isSubscribing ? '…' : '$9.99/mo'}
            </button>
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div>
        <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.07em', marginBottom: 10 }}>Quick actions</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {[
            { label: 'View orders', sub: 'Revenue + order history', action: () => { setAdminTab('orders'); handleLoadOrders() }, icon: ClipboardList },
            { label: 'Products', sub: 'Inventory management', action: () => setAdminTab('products'), icon: ShoppingBag },
            { label: 'Customers', sub: 'Profiles + order history', action: () => { setAdminTab('customers'); handleLoadCustomers() }, icon: Users },
            { label: 'Settings', sub: 'Business, payments, shipping, domain', action: () => setAdminTab('settings'), icon: Settings2 },
            { label: 'AI Builder', sub: 'Edit design + content', action: () => setAdminMode(false), icon: Paintbrush },
          ].map(({ label, sub, action, icon: Icon }) => (
            <button key={label} onClick={action} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 14px', borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'transparent', color: 'var(--q-fg)', cursor: 'pointer', textAlign: 'left', transition: 'background 0.12s' }}
              onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'rgb(var(--q-ink-rgb) / .04)'}
              onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}
            >
              <Icon size={16} style={{ color: 'var(--q-fg3)' }} />
              <div>
                <p style={{ fontSize: 13, fontWeight: 600, margin: '0 0 2px' }}>{label}</p>
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0 }}>{sub}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )

  const AdminOrders = (
    <div style={{ flex: 1, overflowY: 'auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 720 }}>

      {/* Tab switcher: Store orders vs Stripe */}
      <div style={{ display: 'flex', gap: 4, background: 'rgb(var(--q-ink-rgb) / .04)', borderRadius: 9, padding: 4, alignSelf: 'flex-start' }}>
        {[
          { id: 'store' as const, label: 'All orders' },
          { id: 'stripe' as const, label: 'Paid · items' },
        ].map(({ id, label }) => (
          <button
            key={id}
            onClick={() => {
              setOrdersTab(id)
              if (id === 'store' && storeOrders.length === 0) handleLoadStoreOrders()
              if (id === 'stripe' && orders.length === 0 && !ordersError) handleLoadOrders()
            }}
            style={{
              fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 6,
              border: 'none', cursor: 'pointer', transition: 'all 0.12s',
              background: ordersTab === id ? 'rgb(var(--q-ink-rgb) / .09)' : 'transparent',
              color: ordersTab === id ? 'var(--q-fg)' : 'var(--q-fg3)',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {ordersTab === 'store' ? (
        /* ── Supabase store_orders (bank transfer, COD, Comgate/GoPay/PayPal etc.) ── */
        isLoadingStoreOrders ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[1, 2, 3].map(i => (
              <div key={i} style={{ height: 56, borderRadius: 8, background: 'rgb(var(--q-ink-rgb) / .04)', animation: 'pulse 1.5s ease-in-out infinite' }} />
            ))}
          </div>
        ) : storeOrders.length === 0 ? (
          <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '32px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <ClipboardList size={36} style={{ color: 'var(--q-fg4)' }} />
            <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>No orders yet</p>
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>Orders via bank transfer, cash on delivery, or other connected payment/shipping providers will appear here.</p>
            <button onClick={handleLoadStoreOrders} style={{ fontSize: 11, color: 'var(--q-fg3)', background: 'none', border: 'none', cursor: 'pointer' }}>↻ Refresh</button>
          </div>
        ) : (
          <>
            {/* Summary */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ok-rgb) / .2)', background: 'rgb(var(--q-ok-rgb) / .04)', padding: '14px 16px' }}>
                <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Revenue (paid)</p>
                <p style={{ fontSize: 24, fontWeight: 700, color: 'var(--q-ok-text)', fontFamily: 'var(--q-mono)', margin: 0 }}>
                  {currency} {storeOrderRevenue.toFixed(2)}
                </p>
              </div>
              <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'var(--q-s1)', padding: '14px 16px' }}>
                <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Orders</p>
                <p style={{ fontSize: 24, fontWeight: 700, color: 'var(--q-fg)', fontFamily: 'var(--q-mono)', margin: 0 }}>{storeOrders.length}</p>
              </div>
            </div>

            {/* Orders list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {storeOrders.map((o) => {
                const isZasilkovna = o.shippingMethod === 'zasilkovna'
                const shipped = o.status === 'shipped'
                const paid = o.paymentStatus === 'paid'
                // Gateway test mode: notifications set 'test_paid' — never real money.
                const testPaid = o.paymentStatus === 'test_paid'

                return (
                  <div key={o.id} style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {/* Row 1: customer + amount */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {o.customerName !== '—' ? o.customerName : o.customerEmail}
                        </p>
                        {o.customerName !== '—' && (
                          <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '1px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.customerEmail}</p>
                        )}
                        <p style={{ fontSize: 10, color: 'var(--q-fg4)', fontFamily: 'var(--q-mono)', margin: '3px 0 0' }}>#{o.orderNumber}</p>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <p style={{ fontSize: 14, fontWeight: 700, fontFamily: 'var(--q-mono)', color: paid ? 'var(--live)' : 'var(--q-fg)', margin: 0 }}>
                          {o.amount.toFixed(2)} {o.currency}
                        </p>
                        <p style={{ fontSize: 10, color: 'var(--q-fg3)', fontFamily: 'var(--q-mono)', margin: '2px 0 0' }}>{new Date(o.createdAt).toLocaleDateString('en-GB')}</p>
                      </div>
                    </div>

                    {/* Row 2: badges */}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 5, background: paid ? 'rgb(var(--q-ok-rgb) / .12)' : 'rgb(var(--q-warn-rgb) / .12)', color: paid ? 'var(--live)' : 'var(--q-warn-text)' }}>
                        {paid ? 'Paid' : testPaid ? 'Test payment — not real' : o.paymentStatus}
                      </span>
                      <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 5, background: 'rgb(var(--q-ink-rgb) / .06)', color: 'var(--q-fg3)' }}>
                        {o.paymentMethod}
                      </span>
                      {isZasilkovna && (
                        <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 5, background: 'rgb(var(--q-acc-rgb) / .12)', color: 'var(--q-acc-hi)' }}>
                          📦 {o.zasilkovnaBranchCountry && o.zasilkovnaBranchCountry !== 'cz'
                            ? `Packeta International · ${o.zasilkovnaBranchCountry.toUpperCase()}`
                            : 'Packeta'}
                          {o.zasilkovnaBranchId ? ` #${o.zasilkovnaBranchId}` : ''}
                        </span>
                      )}
                      {shipped && (
                        <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 5, background: 'rgb(var(--q-ok-rgb) / .12)', color: 'var(--q-ok-text)' }}>
                          ✓ Shipped
                        </span>
                      )}
                    </div>

                    {/* Create shipment — unified carrier dropdown */}
                    {(() => {
                      const zRes = shipmentResults[o.id]
                      const dRes = dhlResults[o.id]
                      const gRes = glsResults[o.id]
                      const bRes = byrdResults[o.id]
                      const tracking = o.trackingCode ?? zRes?.barcode ?? dRes?.trackingNumber ?? gRes?.parcelNumber ?? bRes?.trackingNumber
                      const trackUrl = o.trackingUrl ?? dRes?.trackingUrl ?? gRes?.trackingUrl ?? bRes?.trackingUrl ?? null
                      const label = dRes?.labelBase64
                        ? { prefix: 'DHL', base64: dRes.labelBase64 }
                        : gRes?.labelBase64 ? { prefix: 'GLS', base64: gRes.labelBase64 } : null
                      const shipErr = zRes?.error ?? dRes?.error ?? gRes?.error ?? bRes?.error
                      const creatingAny = creatingShipment === o.id || creatingDhlShipment === o.id || creatingGlsShipment === o.id || sendingToByrd === o.id
                      const byrdRef = o.fulfillmentRef ?? bRes?.byrdId ?? null
                      const byrdStatus = bRes?.status ?? o.fulfillmentStatus ?? 'new'
                      const defaultCarrier: 'packeta' | 'dhl' | 'gls' =
                        (o.shippingMethod === 'zasilkovna' || o.shippingMethod === 'packeta_international') && o.zasilkovnaBranchId
                          ? 'packeta'
                          : o.shippingMethod === 'dhl' ? 'dhl' : 'gls'
                      const carrier = shipmentCarrier[o.id] ?? defaultCarrier
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
                          {shipped || tracking ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-ok-text)', fontWeight: 600 }}>
                                {tracking}
                              </span>
                              {trackUrl && (
                                <a href={trackUrl} target="_blank" rel="noopener noreferrer"
                                  style={{ fontSize: 10, color: 'var(--q-acc-text)', textDecoration: 'none' }}>
                                  Track →
                                </a>
                              )}
                              {label && (
                                <button
                                  onClick={() => downloadLabelPdf(`${label.prefix}-${o.orderNumber}.pdf`, label.base64)}
                                  style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 5, border: '1px solid rgb(var(--q-warn-rgb) / .3)', background: 'rgb(var(--q-warn-rgb) / .08)', color: 'var(--q-warn-text)', cursor: 'pointer' }}
                                >
                                  ⬇ PDF Label
                                </button>
                              )}
                            </div>
                          ) : byrdRef ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-acc-hi)' }}>
                                byrd · {byrdStatus} · {byrdRef}
                              </span>
                              <button
                                onClick={() => handleRefreshByrd(o.id)}
                                disabled={refreshingByrd === o.id}
                                title="Check byrd for the current status and tracking number"
                                style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 5, border: '1px solid rgb(var(--q-acc-rgb) / .3)', background: 'rgb(var(--q-acc-rgb) / .08)', color: 'var(--q-acc-hi)', cursor: refreshingByrd === o.id ? 'wait' : 'pointer' }}
                              >
                                {refreshingByrd === o.id ? 'Checking…' : '↻ Refresh tracking'}
                              </button>
                              {shipErr && <span style={{ fontSize: 11, color: 'var(--q-danger-text)' }}>{shipErr}</span>}
                            </div>
                          ) : (
                            <>
                              {shipErr && <p style={{ fontSize: 11, color: 'var(--q-danger-text)', margin: 0 }}>{shipErr}</p>}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <select
                                  value={carrier}
                                  onChange={e => setShipmentCarrier(p => ({ ...p, [o.id]: e.target.value as 'packeta' | 'dhl' | 'gls' | 'byrd' }))}
                                  style={{ fontSize: 11, padding: '4px 7px', borderRadius: 5, border: '1px solid rgb(var(--q-ink-rgb) / .12)', background: 'var(--q-s2)', color: 'var(--q-fg)' }}
                                >
                                  <option value="packeta" disabled={!o.zasilkovnaBranchId}>📦 Packeta{!o.zasilkovnaBranchId ? ' (no pickup point)' : ''}</option>
                                  <option value="dhl">✈️ DHL Express</option>
                                  <option value="gls">🚚 GLS</option>
                                  <option value="byrd" disabled={!hasByrdApiKey || !hasByrdApiSecret}>🏭 byrd fulfillment{!hasByrdApiKey || !hasByrdApiSecret ? ' (not configured)' : ''}</option>
                                </select>
                                {carrier !== 'gls' && carrier !== 'byrd' && (
                                  <input
                                    type="number" min="0.1" step="0.1" placeholder="kg"
                                    value={shipmentWeights[o.id] ?? ''}
                                    onChange={e => setShipmentWeights(p => ({ ...p, [o.id]: e.target.value }))}
                                    title="Shipment weight in kg"
                                    style={{ width: 56, fontSize: 11, padding: '4px 7px', borderRadius: 5, border: '1px solid rgb(var(--q-ink-rgb) / .12)', background: 'rgb(var(--q-ink-rgb) / .05)', color: 'var(--q-fg)', fontFamily: 'var(--q-mono)' }}
                                  />
                                )}
                                <button
                                  onClick={() => {
                                    const w = parseFloat(shipmentWeights[o.id] ?? '1') || 1
                                    if (carrier === 'packeta') handleCreateShipment(o.id, w)
                                    else if (carrier === 'dhl') handleCreateDhlShipment(o.id, { weight: w })
                                    else if (carrier === 'byrd') handleSendToByrd(o.id)
                                    else handleCreateGlsShipment(o.id)
                                  }}
                                  disabled={creatingAny || !paid}
                                  title={!paid ? 'Order must be paid first' : 'Create shipment with the selected carrier'}
                                  style={{ fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 6, border: '1px solid rgb(var(--q-acc-rgb) / .3)', background: 'rgb(var(--q-acc-rgb) / .08)', color: 'var(--q-acc-hi)', cursor: creatingAny || !paid ? 'not-allowed' : 'pointer', opacity: !paid ? 0.5 : 1 }}
                                >
                                  {creatingAny ? (carrier === 'byrd' ? 'Sending…' : 'Creating…') : shipErr ? '↻ Retry' : carrier === 'byrd' ? '🏭 Send to fulfillment' : '📦 Create shipment'}
                                </button>
                              </div>
                            </>
                          )}
                          {o.invoiceUrl && (
                            <a href={o.invoiceUrl} target="_blank" rel="noopener noreferrer"
                              style={{ fontSize: 10, color: 'var(--q-fg3)', textDecoration: 'none', alignSelf: 'flex-start' }}>
                              Invoice →
                            </a>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                )
              })}
            </div>

            <button onClick={handleLoadStoreOrders} style={{ alignSelf: 'flex-start', fontSize: 11, color: 'var(--q-fg3)', background: 'none', border: 'none', cursor: 'pointer' }}>↻ Refresh</button>
          </>
        )
      ) : (
        /* ── Stripe orders ── */
        ordersError === 'no_key' ? (
          // Stripe checkout runs through Quante's own managed account (see
          // "Payments managed by Quante" in Settings -> Payments) — there is no
          // per-project Stripe key to add, so this used to link to a Settings
          // field that never existed. This tab only has data for the rare
          // project with its own connected Stripe account.
          <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-acc-rgb) / .25)', background: 'rgb(var(--q-acc-rgb) / .05)', padding: '28px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <Settings2 size={32} style={{ color: 'var(--q-fg4)' }} />
            <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>No Stripe orders here</p>
            <p style={{ fontSize: 13, color: 'var(--q-fg3)', lineHeight: 1.6, maxWidth: 320, margin: 0 }}>
              Card payments run through Quante&apos;s managed Stripe account, not a key you configure — check the &quot;All orders&quot; tab.
            </p>
            <button onClick={() => setOrdersTab('store')} style={{ fontSize: 12, fontWeight: 600, padding: '8px 20px', borderRadius: 7, border: 'none', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', cursor: 'pointer' }}>
              View all orders
            </button>
          </div>
        ) : isLoadingOrders ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[1, 2, 3].map(i => (
              <div key={i} style={{ height: 56, borderRadius: 8, background: 'rgb(var(--q-ink-rgb) / .04)', animation: 'pulse 1.5s ease-in-out infinite' }} />
            ))}
          </div>
        ) : ordersError ? (
          <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-danger-rgb) / .25)', background: 'rgb(var(--q-danger-rgb) / .05)', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <p style={{ fontSize: 13, color: 'var(--q-danger-text)', margin: 0 }}>{ordersError}</p>
            <button onClick={handleLoadOrders} style={{ fontSize: 12, fontWeight: 600, padding: '6px 12px', borderRadius: 6, border: '1px solid rgb(var(--q-danger-rgb) / .3)', background: 'transparent', color: 'var(--q-danger-text)', cursor: 'pointer', flexShrink: 0 }}>Retry</button>
          </div>
        ) : orders.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '32px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
              <ClipboardList size={36} style={{ color: 'var(--q-fg4)' }} />
              <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>No orders yet</p>
              <p style={{ fontSize: 13, color: 'var(--q-fg3)', lineHeight: 1.55, maxWidth: 300, margin: 0 }}>
                Share your store link to make your first sale — orders appear here automatically.
              </p>
              {liveUrl && (
                <button
                  onClick={() => navigator.clipboard.writeText(liveUrl ?? '')}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, padding: '8px 16px', borderRadius: 7, border: '1px solid rgb(var(--q-ok-rgb) / .3)', background: 'rgb(var(--q-ok-rgb) / .07)', color: 'var(--q-ok-text)', cursor: 'pointer' }}
                >
                  <Share2 size={13} /> Copy store link
                </button>
              )}
            </div>
            <button onClick={handleLoadOrders} style={{ alignSelf: 'center', fontSize: 11, color: 'var(--q-fg3)', background: 'none', border: 'none', cursor: 'pointer' }}>↻ Refresh</button>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ok-rgb) / .2)', background: 'rgb(var(--q-ok-rgb) / .04)', padding: '14px 16px' }}>
                <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Revenue</p>
                <p style={{ fontSize: 24, fontWeight: 700, color: 'var(--q-ok-text)', fontFamily: 'var(--q-mono)', margin: 0 }}>
                  {currency} {orderRevenue.toFixed(2)}
                </p>
              </div>
              <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'var(--q-s1)', padding: '14px 16px' }}>
                <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Orders</p>
                <p style={{ fontSize: 24, fontWeight: 700, color: 'var(--q-fg)', fontFamily: 'var(--q-mono)', margin: 0 }}>{orders.length}</p>
              </div>
            </div>
            <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'auto' }}>
              <div style={{ minWidth: 460, display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: 12, padding: '9px 16px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-ink-rgb) / .02)' }}>
                {['Customer', 'Items', 'Amount', 'Date'].map(h => (
                  <p key={h} style={{ fontSize: 10, fontWeight: 600, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', margin: 0 }}>{h}</p>
                ))}
              </div>
              {orders.map((o, idx) => (
                <div key={o.id} style={{ minWidth: 460, display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: 12, padding: '12px 16px', borderBottom: idx < orders.length - 1 ? '1px solid rgb(var(--q-ink-rgb) / .04)' : 'none', alignItems: 'center' }}>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--q-fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                      {o.customerName !== '—' ? o.customerName : o.customerEmail}
                    </p>
                    {o.customerName !== '—' && (
                      <p style={{ fontSize: 11, color: 'var(--q-fg3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: '2px 0 0' }}>{o.customerEmail}</p>
                    )}
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--q-fg3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                    {o.items.map(i => `${i.qty}× ${i.name}`).join(', ') || '—'}
                  </p>
                  <p style={{ fontSize: 13, fontWeight: 600, fontFamily: 'var(--q-mono)', color: 'var(--q-ok-text)', whiteSpace: 'nowrap', margin: 0 }}>
                    {o.amount.toFixed(2)} {o.currency}
                  </p>
                  <p style={{ fontSize: 11, color: 'var(--q-fg3)', whiteSpace: 'nowrap', fontFamily: 'var(--q-mono)', margin: 0 }}>
                    {new Date(o.createdAt).toLocaleDateString('en-GB')}
                  </p>
                </div>
              ))}
            </div>
            <button onClick={handleLoadOrders} style={{ alignSelf: 'flex-start', fontSize: 11, color: 'var(--q-fg3)', background: 'none', border: 'none', cursor: 'pointer' }}>↻ Refresh</button>
          </>
        )
      )}

      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.45}} @keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  const inpSt: React.CSSProperties = {
    width: '100%', fontSize: 13, padding: '8px 10px', borderRadius: 7,
    border: '1px solid var(--border)', background: 'var(--secondary)',
    color: 'var(--foreground)', outline: 'none', boxSizing: 'border-box',
    fontFamily: 'var(--q-mono)',
  }

  const AdminCustomers = (
    <div style={{ flex: 1, overflowY: 'auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 720 }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--q-fg)', margin: '0 0 2px' }}>Customers</h2>
          <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>
            {customers.length > 0 ? `${customers.length} unique customer${customers.length !== 1 ? 's' : ''}` : 'Aggregated from store orders'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {customers.length > 0 && (
            <button
              onClick={exportCustomersCsv}
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, padding: '6px 12px', borderRadius: 7, border: '1px solid rgb(var(--q-ok-rgb) / .35)', background: 'rgb(var(--q-ok-rgb) / .07)', color: 'var(--q-ok-text)', cursor: 'pointer' }}
            >
              ↓ Export CSV
            </button>
          )}
          <button
            onClick={handleLoadCustomers}
            disabled={isLoadingCustomers}
            style={{ fontSize: 11, padding: '6px 10px', borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent', color: 'var(--q-fg3)', cursor: 'pointer' }}
          >
            {isLoadingCustomers ? '…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {isLoadingCustomers ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3, 4].map(i => (
            <div key={i} style={{ height: 60, borderRadius: 10, background: 'rgb(var(--q-ink-rgb) / .04)', animation: 'pulse 1.5s ease-in-out infinite' }} />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '40px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
          <Users size={36} style={{ color: 'var(--q-fg4)' }} />
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>No customers yet</p>
          <p style={{ fontSize: 13, color: 'var(--q-fg3)', margin: 0, maxWidth: 280, lineHeight: 1.5 }}>
            Customers appear here once orders come in from your live store.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {customers.map((c) => (
            <div key={c.email} style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              {/* Avatar */}
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgb(var(--q-acc-rgb) / .15)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgb(var(--q-acc-rgb) / .25)' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--q-acc-hi)' }}>
                  {(c.name || c.email).charAt(0).toUpperCase()}
                </span>
              </div>

              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.name || '—'}
                </p>
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.email}</p>
                {c.phone && (
                  <p style={{ fontSize: 11, color: 'var(--q-fg4)', fontFamily: 'var(--q-mono)', margin: '1px 0 0' }}>{c.phone}</p>
                )}
              </div>

              {/* Stats */}
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--q-mono)', color: 'var(--q-ok-text)', margin: 0 }}>
                  {c.currency} {c.totalSpent.toFixed(2)}
                </p>
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0' }}>
                  {c.orderCount} order{c.orderCount !== 1 ? 's' : ''}
                </p>
                <p style={{ fontSize: 10, color: 'var(--q-fg4)', fontFamily: 'var(--q-mono)', margin: '2px 0 0' }}>
                  {new Date(c.lastOrderAt).toLocaleDateString('en-GB')}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  const ADMIN_SETTINGS_TABS: { id: typeof settingsTab; label: string }[] = [
    { id: 'business', label: 'Business & legal' },
    { id: 'payments', label: 'Payments' },
    { id: 'shipping', label: 'Shipping' },
    { id: 'domain', label: 'Domain & hosting' },
    { id: 'market', label: 'Market & language' },
    { id: 'emails', label: 'Emails' },
    { id: 'tracking', label: 'Ads & tracking' },
    { id: 'payout', label: 'Payout' },
  ]

  const AdminSettings = (
    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      {/* Sub-tabs — restructured (Studio IA wave 2, step 3) from one long scroll
          into pills, and now also absorbs MerchantPanel's content plus the
          Earnings/Payout and Hosting blocks that used to live stacked under
          Builder -> Publish. */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '16px 20px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .06)', flexShrink: 0 }}>
        {ADMIN_SETTINGS_TABS.map(({ id, label }) => {
          const active = settingsTab === id
          return (
            <button
              key={id}
              onClick={() => setSettingsTab(id)}
              style={{
                fontSize: 12, fontWeight: active ? 600 : 400, padding: '6px 14px', borderRadius: 20,
                border: `1px solid ${active ? 'rgb(var(--q-ok-rgb) / .4)' : 'rgb(var(--q-ink-rgb) / .1)'}`,
                background: active ? 'rgb(var(--q-ok-rgb) / .1)' : 'transparent',
                color: active ? 'var(--live)' : 'var(--q-fg3)', cursor: 'pointer', whiteSpace: 'nowrap',
                transition: 'background 0.12s, color 0.12s, border-color 0.12s',
              }}
            >
              {label}
            </button>
          )
        })}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 620 }}>

      {settingsTab === 'business' && <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="business" />}

      {settingsTab === 'market' && (
        <>
          <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="market" />
          <LanguagesPanel
            projectId={projectId}
            onUpdateStore={storeUpdateAvailable ? () => void handleStoreUpdate() : undefined}
            updating={isUpdatingStore || isDeploying}
          />
        </>
      )}

      {settingsTab === 'emails' && <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="emails" />}

      {settingsTab === 'payments' && <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="payments" />}

      {settingsTab === 'tracking' && (
        <MarketingPanel
          projectId={projectId}
          onUpdateStore={storeUpdateAvailable ? () => void handleStoreUpdate() : undefined}
          updating={isUpdatingStore || isDeploying}
        />
      )}

      {settingsTab === 'shipping' && (
        <>
      <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="shipping" />

      {/* Zásilkovna */}
      <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-acc-rgb) / .2)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-acc-rgb) / .04)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>📦</span>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>Zásilkovna / Packeta</p>
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0' }}>
              API keys for the pickup-point widget and shipment creation. Find both in your
              {' '}<a href="https://client.packeta.com" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--q-acc-hi)', textDecoration: 'none' }}>Packeta client zone</a>.
            </p>
          </div>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              API key — widget (public)
              {hasZasilkovnaKey && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input
              value={zasilkovnaKey}
              onChange={e => setZasilkovnaKey(e.target.value)}
              placeholder={hasZasilkovnaKey ? '••••••••••••••••' : 'Enter widget API key…'}
              style={inpSt}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              API password — shipments (private)
              {hasZasilkovnaPassword && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input
              type="password"
              value={zasilkovnaPassword}
              onChange={e => setZasilkovnaPassword(e.target.value)}
              placeholder={hasZasilkovnaPassword ? '••••••••••••••••' : 'Enter API password…'}
              style={inpSt}
            />
          </div>
          <button
            onClick={handleSaveZasilkovna}
            disabled={isSavingZasilkovna || (!zasilkovnaKey && !zasilkovnaPassword)}
            style={{ width: '100%', padding: '9px', fontSize: 13, fontWeight: 600, borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isSavingZasilkovna || (!zasilkovnaKey && !zasilkovnaPassword) ? 0.5 : 1 }}
          >
            {isSavingZasilkovna ? 'Saving…' : 'Save Packeta keys'}
          </button>
          {(hasZasilkovnaKey && hasZasilkovnaPassword) && (
            <p style={{ fontSize: 11, color: 'var(--q-ok-text)', margin: 0 }}>
              ✓ Packeta is configured — the &quot;Create shipment&quot; button is active in Orders.
            </p>
          )}
        </div>
      </div>

      {/* DHL Express */}
      <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-warn-rgb) / .18)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-warn-rgb) / .04)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>✈️</span>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>DHL Express — worldwide shipping</p>
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0' }}>
              Find your credentials at{' '}
              <a href="https://developer.dhl.com" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--q-acc-hi)', textDecoration: 'none' }}>developer.dhl.com</a>
              {' '}→ MyDHL+ API.
            </p>
          </div>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              API Key{hasDhlApiKey && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input value={dhlApiKey} onChange={e => setDhlApiKey(e.target.value)} placeholder={hasDhlApiKey ? '••••••••••••••••' : 'DHL API Key…'} style={inpSt} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              API Secret{hasDhlApiSecret && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input type="password" value={dhlApiSecret} onChange={e => setDhlApiSecret(e.target.value)} placeholder={hasDhlApiSecret ? '••••••••••••••••' : 'DHL API Secret…'} style={inpSt} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              Account Number{hasDhlAccount && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input value={dhlAccountNumber} onChange={e => setDhlAccountNumber(e.target.value)} placeholder={hasDhlAccount ? '••••••••' : '123456789'} style={inpSt} />
          </div>
          <button
            onClick={handleSaveDhl}
            disabled={isSavingDhl || (!dhlApiKey && !dhlApiSecret && !dhlAccountNumber)}
            style={{ width: '100%', padding: '9px', fontSize: 13, fontWeight: 600, borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isSavingDhl || (!dhlApiKey && !dhlApiSecret && !dhlAccountNumber) ? 0.5 : 1 }}
          >
            {isSavingDhl ? 'Saving…' : 'Save DHL keys'}
          </button>
          {(hasDhlApiKey && hasDhlApiSecret && hasDhlAccount) && (
            <p style={{ fontSize: 11, color: 'var(--q-ok-text)', margin: 0 }}>
              ✓ DHL configured — the &quot;Send DHL&quot; button is active in Orders.
            </p>
          )}
        </div>
      </div>

      {/* GLS */}
      <div style={{ borderRadius: 12, border: '1px solid rgba(0,102,204,.22)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgba(0,102,204,.05)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>🚚</span>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>GLS — parcel delivery</p>
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0' }}>
              Use your MyGLS account credentials from the{' '}
              <a href="https://www.mygls.cz" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--q-acc-hi)', textDecoration: 'none' }}>MyGLS client zone</a>.
            </p>
          </div>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              Username (e-mail){hasGlsUsername && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input value={glsUsername} onChange={e => setGlsUsername(e.target.value)} placeholder={hasGlsUsername ? '••••••••••••' : 'name@company.com'} style={inpSt} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              Password{hasGlsPassword && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input type="password" value={glsPassword} onChange={e => setGlsPassword(e.target.value)} placeholder={hasGlsPassword ? '••••••••••••••••' : 'MyGLS password…'} style={inpSt} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              Client number{hasGlsClientNumber && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input value={glsClientNumber} onChange={e => setGlsClientNumber(e.target.value)} placeholder={hasGlsClientNumber ? '••••••••' : '100123456'} style={inpSt} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              Account country
            </label>
            <select
              value={glsCountry}
              onChange={e => setGlsCountry(e.target.value)}
              style={{ ...inpSt, cursor: 'pointer' }}
            >
              <option value="cz">Czech Republic</option>
              <option value="sk">Slovakia</option>
              <option value="hu">Hungary</option>
              <option value="ro">Romania</option>
              <option value="si">Slovenia</option>
              <option value="hr">Croatia</option>
            </select>
          </div>
          <button
            onClick={handleSaveGls}
            disabled={isSavingGls || (!glsUsername && !glsPassword && !glsClientNumber)}
            style={{ width: '100%', padding: '9px', fontSize: 13, fontWeight: 600, borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isSavingGls || (!glsUsername && !glsPassword && !glsClientNumber) ? 0.5 : 1 }}
          >
            {isSavingGls ? 'Saving…' : 'Save GLS credentials'}
          </button>
          {(hasGlsUsername && hasGlsPassword && hasGlsClientNumber) && (
            <p style={{ fontSize: 11, color: 'var(--q-ok-text)', margin: 0 }}>
              ✓ GLS configured — pick GLS in the &quot;Create shipment&quot; dropdown in Orders.
            </p>
          )}
        </div>
      </div>

      {/* byrd fulfillment */}
      <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ok-rgb) / .18)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-ok-rgb) / .04)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>🏭</span>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>byrd — fulfillment warehouse</p>
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0' }}>
              byrd stores your products and ships orders for you. Request API credentials at{' '}
              <a href="https://developers.getbyrd.com" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--q-acc-hi)', textDecoration: 'none' }}>developers.getbyrd.com</a>.
              Product SKUs must match the ones registered in your byrd account.
            </p>
          </div>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              API Key{hasByrdApiKey && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input value={byrdApiKey} onChange={e => setByrdApiKey(e.target.value)} placeholder={hasByrdApiKey ? '••••••••••••••••' : 'byrd API key…'} style={inpSt} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--q-fg3)', display: 'block', marginBottom: 5, fontFamily: 'var(--q-mono)' }}>
              API Secret{hasByrdApiSecret && <span style={{ color: 'var(--q-ok-text)', marginLeft: 8 }}>✓ set</span>}
            </label>
            <input type="password" value={byrdApiSecret} onChange={e => setByrdApiSecret(e.target.value)} placeholder={hasByrdApiSecret ? '••••••••••••••••' : 'byrd API secret…'} style={inpSt} />
          </div>
          <button
            onClick={handleSaveByrd}
            disabled={isSavingByrd || (!byrdApiKey && !byrdApiSecret)}
            style={{ width: '100%', padding: '9px', fontSize: 13, fontWeight: 600, borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isSavingByrd || (!byrdApiKey && !byrdApiSecret) ? 0.5 : 1 }}
          >
            {isSavingByrd ? 'Saving…' : 'Save byrd credentials'}
          </button>
          {(hasByrdApiKey && hasByrdApiSecret) && (
            <p style={{ fontSize: 11, color: 'var(--q-ok-text)', margin: 0 }}>
              ✓ byrd configured — pick byrd fulfillment in the &quot;Create shipment&quot; dropdown in Orders.
            </p>
          )}
        </div>
      </div>
        </>
      )}

      {settingsTab === 'domain' && (
        <>
      {/* Custom domain */}
      <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-ink-rgb) / .02)' }}>
          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>Custom domain</p>
          <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0' }}>Connect your own domain. Works with any registrar — just add a CNAME record.</p>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {liveDeployment?.customDomain && !domainResult && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 7, background: 'rgb(var(--q-ink-rgb) / .04)', border: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
              <span style={{ fontSize: 11, color: liveDeployment.customDomainVerified ? 'var(--live)' : 'var(--q-warn-text)' }}>
                {liveDeployment.customDomainVerified ? '✓' : '⚠'}
              </span>
              <span style={{ flex: 1, fontSize: 12, fontFamily: 'var(--q-mono)', color: 'var(--q-fg)' }}>{liveDeployment.customDomain}</span>
              <span style={{ fontSize: 10, color: liveDeployment.customDomainVerified ? 'var(--live)' : 'var(--q-warn-text)' }}>
                {liveDeployment.customDomainVerified ? 'active' : 'pending DNS'}
              </span>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={customDomainInput} onChange={e => setCustomDomainInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddDomain()} placeholder="yourdomain.com" style={{ ...inpSt, flex: 1 }} />
            <button onClick={handleAddDomain} disabled={isAddingDomain || !customDomainInput.trim()} style={{ fontSize: 12, fontWeight: 600, padding: '8px 16px', borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isAddingDomain || !customDomainInput.trim() ? 0.5 : 1, flexShrink: 0 }}>
              {isAddingDomain ? '…' : 'Connect'}
            </button>
          </div>
          {domainResult && (
            <div style={{ borderRadius: 8, background: domainResult.verified ? 'rgb(var(--q-ok-rgb) / .07)' : 'rgb(var(--q-acc-rgb) / .07)', border: `1px solid ${domainResult.verified ? 'rgb(var(--q-ok-rgb) / .2)' : 'rgb(var(--q-acc-rgb) / .2)'}`, padding: '10px 12px' }}>
              {domainResult.verified ? (
                <p style={{ fontSize: 12, color: 'var(--q-ok-text)', fontWeight: 600, margin: 0 }}>✓ Domain connected and live!</p>
              ) : (
                <>
                  <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--q-fg)', marginBottom: 6 }}>Add this DNS record at your registrar:</p>
                  <div style={{ fontFamily: 'var(--q-mono)', fontSize: 11, background: 'rgba(0,0,0,.3)', borderRadius: 6, padding: '8px 10px', color: 'var(--q-acc-hi)', marginBottom: 6 }}>
                    {domainResult.dnsInstructions ?? `CNAME  @  →  cname.vercel-dns.com`}
                  </div>
                  <p style={{ fontSize: 10, color: 'var(--q-fg3)', margin: 0 }}>DNS changes can take up to 48 hours. Click Connect again to re-check.</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Hosting plan — moved here from Builder -> Publish, which now only
          keeps the first-time domain buy/connect flow. */}
      <div style={{ borderRadius: 12, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-ink-rgb) / .02)' }}>
          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>Hosting</p>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {hostingInfo.subscribed ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--live)', boxShadow: '0 0 8px rgb(var(--q-ok-rgb) / .6)', flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)' }}>Hosting active</span>
              </div>
              {hostingInfo.subscriptionEndsAt && (
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0 }}>
                  {hostingInfo.cancelAtPeriodEnd ? 'Ends' : 'Renews'} {new Date(hostingInfo.subscriptionEndsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                </p>
              )}
            </>
          ) : showSubscribeOptions ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: trialExpired ? 'var(--q-danger)' : 'var(--q-warn)', flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: trialExpired ? 'var(--q-danger-text)' : 'var(--q-warn-text)' }}>
                  {hostingInfo.suspendedAt
                    ? 'Store paused — hosting expired'
                    : trialUsedElsewhere
                      ? 'Free trial already used'
                      : trialExpired ? 'Free trial ended' : `Free trial · ${trialDaysLeft} day${trialDaysLeft !== 1 ? 's' : ''} left`}
                </span>
              </div>
              {trialUsedElsewhere && (
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.5 }}>
                  {trialUsedText}
                </p>
              )}
              {hostingInfo.suspendedAt && (
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.5 }}>
                  Visitors see a maintenance page. Your data is safe — subscribe and the store goes back online automatically.
                </p>
              )}
              <button
                onClick={() => handleHostingSubscribe('year')}
                disabled={isSubscribing}
                style={{ width: '100%', padding: '8px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: 'none', cursor: isSubscribing ? 'not-allowed' : 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isSubscribing ? 0.6 : 1 }}
              >
                {isSubscribing ? '…' : 'Subscribe · $99/year'}
              </button>
              <button
                onClick={() => handleHostingSubscribe('month')}
                disabled={isSubscribing}
                style={{ width: '100%', padding: '8px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .12)', cursor: isSubscribing ? 'not-allowed' : 'pointer', background: 'transparent', color: 'var(--q-fg)', opacity: isSubscribing ? 0.6 : 1 }}
              >
                {isSubscribing ? '…' : 'Or $9.99/month'}
              </button>
            </>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>Deploy your store to start your 30-day free trial.</p>
          )}
        </div>
      </div>
        </>
      )}

      {settingsTab === 'payout' && (
        <>
      {/* Earnings + Payout — moved here from Builder -> Publish. */}
      <p style={eyebrowSt}>Earnings <span style={{ color: 'var(--q-fg4)', marginLeft: 4 }}>5% platform fee</span></p>
      <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', padding: '14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1, background: 'var(--q-s2)', borderRadius: 8, padding: '10px 12px' }}>
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '.05em' }}>Available</p>
            <p style={{ fontSize: 20, fontWeight: 700, color: 'var(--q-ok-text)', fontFamily: 'var(--q-mono)', margin: 0 }}>
              {earnings ? `${earnings.currency} ${earnings.available.toFixed(2)}` : '—'}
            </p>
          </div>
          <div style={{ flex: 1, background: 'var(--q-s2)', borderRadius: 8, padding: '10px 12px' }}>
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '.05em' }}>Sales</p>
            <p style={{ fontSize: 20, fontWeight: 700, color: 'var(--q-fg)', fontFamily: 'var(--q-mono)', margin: 0 }}>
              {earnings ? String(earnings.saleCount) : '—'}
            </p>
          </div>
        </div>
        {(earnings?.heldCents ?? 0) > 0 && (
          <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.5 }}>
            {earnings!.currency} {((earnings!.heldCents ?? 0) / 100).toFixed(2)} is still in the {earnings!.holdDays ? `${earnings!.holdDays}-day ` : ''}hold period and becomes available afterwards.
          </p>
        )}
        <div style={{ borderTop: '1px solid rgb(var(--q-ink-rgb) / .06)', paddingTop: 12 }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--q-fg)', marginBottom: 8 }}>Payout account</p>
          <input
            value={holderInput}
            onChange={e => setHolderInput(e.target.value)}
            placeholder="Account holder name"
            style={{ width: '100%', fontSize: 12, padding: '7px 10px', borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'var(--q-s2)', color: 'var(--q-fg)', outline: 'none', marginBottom: 6, boxSizing: 'border-box' }}
          />
          <input
            value={ibanInput}
            onChange={e => setIbanInput(e.target.value)}
            placeholder="Your IBAN"
            style={{ width: '100%', fontSize: 12, padding: '7px 10px', borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'var(--q-s2)', color: 'var(--q-fg)', outline: 'none', marginBottom: 8, boxSizing: 'border-box', fontFamily: 'var(--q-mono)' }}
          />
          {payoutAccountWillChange && (
            <p style={{ fontSize: 11, color: 'var(--q-warn-text)', lineHeight: 1.5, margin: '0 0 8px' }}>
              Changing the IBAN or account holder pauses payouts for 7 days and the new account has to be re-verified before the next payout.
            </p>
          )}
          {!payoutAccount?.iban && (ibanInput.trim() || holderInput.trim()) && (
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', lineHeight: 1.5, margin: '0 0 8px' }}>
              After you add a payout account there is a 7-day waiting period, and we verify the account holder before the first payout.
            </p>
          )}
          {payoutAccount?.iban && !payoutAccountWillChange && payoutAccount.identity_verified === false && (
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', lineHeight: 1.5, margin: '0 0 8px' }}>
              Awaiting identity verification — we check that the account holder matches the store owner before the first payout.
            </p>
          )}
          {payoutAccount?.iban && !payoutAccountWillChange && payoutsPausedUntil && (
            <p style={{ fontSize: 11, color: 'var(--q-fg3)', lineHeight: 1.5, margin: '0 0 8px' }}>
              Payouts are in the security waiting period after the payout account was added or changed — available from {new Date(payoutsPausedUntil).toLocaleDateString('en-GB')}.
            </p>
          )}
          {payoutAccount?.iban && payableBalances.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <label htmlFor="payout-currency" style={{ fontSize: 11, color: 'var(--q-fg3)', whiteSpace: 'nowrap' }}>Pay out</label>
              <select
                id="payout-currency"
                value={selectedPayoutCurrency ?? ''}
                onChange={e => setPayoutCurrency(e.target.value)}
                style={{ flex: 1, fontSize: 12, padding: '6px 8px', borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'var(--q-s2)', color: 'var(--q-fg)', fontFamily: 'var(--q-mono)' }}
              >
                {payableBalances.map(b => (
                  <option key={b.currency} value={b.currency}>{b.currency} {(b.availableCents / 100).toFixed(2)}</option>
                ))}
              </select>
            </div>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={handleSaveIban}
              disabled={isSavingIban || !ibanInput.trim() || !holderInput.trim()}
              style={{ flex: 1, padding: '7px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: '1px solid rgb(var(--q-ink-rgb) / .09)', cursor: isSavingIban ? 'not-allowed' : 'pointer', background: 'transparent', color: 'var(--q-fg)', opacity: isSavingIban ? 0.5 : 1 }}
            >
              {isSavingIban ? '…' : payoutAccount?.iban ? 'Update IBAN' : 'Save IBAN'}
            </button>
            {payoutAccount?.iban && !payoutAccountWillChange && payableBalances.length > 0 && (
              <button
                onClick={handleRequestPayout}
                disabled={isRequestingPayout || !selectedPayoutCurrency}
                style={{ flex: 1, padding: '7px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: 'none', cursor: isRequestingPayout ? 'not-allowed' : 'pointer', background: 'var(--q-acc)', color: 'var(--q-acc-ink)', opacity: isRequestingPayout ? 0.5 : 1 }}
              >
                {isRequestingPayout ? '…' : 'Request payout'}
              </button>
            )}
          </div>
          {payoutMsg && (
            <p style={{ fontSize: 11, marginTop: 8, color: payoutMsgIsError ? 'var(--q-danger-text)' : 'var(--live)', lineHeight: 1.5, margin: '8px 0 0' }}>
              {payoutMsg}
            </p>
          )}
        </div>
      </div>
        </>
      )}

      </div>
    </div>
  )

  // Admin panel layout (full-screen, no preview pane)
  // Visually distinct from Builder: green accent on sidebar + green header underline
  const ADMIN_ACCENT = 'var(--live)' // var(--q-ok)
  const ADMIN_ACCENT_TEXT = 'var(--q-ok-text)' // text needs the darker shade in the light theme
  const ADMIN_ACCENT_BG = 'rgb(var(--q-ok-rgb) / .1)'
  const ADMIN_ACCENT_BORDER = 'rgb(var(--q-ok-rgb) / .25)'

  if (adminMode) {
    return (
      <div style={{ position: 'fixed', top: '3rem', left: 0, right: 0, bottom: 0, zIndex: 30, display: 'flex', flexDirection: 'column', background: 'var(--q-bg)' }}>
        {/* Admin-tinted TopBar: same as builder but with green bottom accent line */}
        <div style={{ position: 'relative' }}>
          {TopBar}
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 1, background: ADMIN_ACCENT, opacity: 0.35 }} />
        </div>
        {HostingBanner}
        {StoreUpdateBanner}

        {isDesktop ? (
          // Desktop: sidebar + content
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
            {/* Sidebar */}
            <div style={{ width: 200, flexShrink: 0, borderRight: '1px solid rgb(var(--q-ink-rgb) / .07)', display: 'flex', flexDirection: 'column', background: 'var(--q-s1)' }}>
              <nav style={{ flex: 1, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg4)', padding: '4px 12px 10px' }}>
                  Store admin
                </p>
                {ADMIN_TABS.map(({ id, label, icon: Icon }) => {
                  const active = adminTab === id
                  return (
                    <button
                      key={id}
                      onClick={() => { setAdminTab(id); if (id === 'orders' && orders.length === 0 && !ordersError) handleLoadOrders(); if (id === 'customers' && customers.length === 0 && !isLoadingCustomers) handleLoadCustomers() }}
                      style={{
                        width: '100%', textAlign: 'left', padding: '8px 12px 8px 14px', borderRadius: 8,
                        border: 'none', cursor: 'pointer', fontSize: 13,
                        fontWeight: active ? 550 : 400,
                        background: active ? ADMIN_ACCENT_BG : 'transparent',
                        color: active ? ADMIN_ACCENT_TEXT : 'var(--q-fg3)',
                        display: 'flex', alignItems: 'center', gap: 9,
                        position: 'relative', transition: 'background 0.12s, color 0.12s',
                      }}
                      onMouseEnter={e => { if (!active) { (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg)'; (e.currentTarget as HTMLButtonElement).style.background = 'rgb(var(--q-ink-rgb) / .05)' } }}
                      onMouseLeave={e => { if (!active) { (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg3)'; (e.currentTarget as HTMLButtonElement).style.background = 'transparent' } }}
                    >
                      {active && (
                        <span style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', width: 3, height: 16, borderRadius: '0 2px 2px 0', background: ADMIN_ACCENT, boxShadow: `0 0 8px rgb(var(--q-ok-rgb) / .5)` }} />
                      )}
                      <Icon size={14} strokeWidth={active ? 2.2 : 1.7} />
                      {label}
                    </button>
                  )
                })}
              </nav>

              {/* Back to Builder */}
              <div style={{ padding: '12px 10px 16px', borderTop: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
                <button
                  onClick={() => setAdminMode(false)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, background: 'transparent', color: 'var(--q-fg3)', transition: 'color 0.12s' }}
                  onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg)'}
                  onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg3)'}
                >
                  <ArrowLeft size={13} /> AI Builder
                </button>
              </div>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {adminTab === 'dashboard'  && AdminDashboard}
              {adminTab === 'orders'     && AdminOrders}
              {adminTab === 'products'   && <div style={{ flex: 1, overflowY: 'auto' }}>{ProductsPanel}</div>}
              {adminTab === 'customers'  && AdminCustomers}
              {adminTab === 'insights'   && AdminInsights}
              {adminTab === 'settings'   && AdminSettings}
            </div>
          </div>
        ) : (
          // Mobile: content + bottom tab bar (native app pattern)
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', position: 'relative' }}>
            {/* Scrollable content — padded at bottom so bottom bar doesn't overlap */}
            <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', paddingBottom: 56 }}>
              {adminTab === 'dashboard'  && AdminDashboard}
              {adminTab === 'orders'     && AdminOrders}
              {adminTab === 'products'   && <div style={{ flex: 1, overflowY: 'auto' }}>{ProductsPanel}</div>}
              {adminTab === 'customers'  && AdminCustomers}
              {adminTab === 'insights'   && AdminInsights}
              {adminTab === 'settings'   && AdminSettings}
            </div>
            {/* Bottom tab bar */}
            <div style={{
              position: 'absolute', bottom: 0, left: 0, right: 0, height: 56,
              borderTop: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'var(--q-s1)',
              display: 'flex', alignItems: 'stretch',
              // safe-area for iPhone home indicator
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
            }}>
              {ADMIN_TABS.map(({ id, label, icon: Icon }) => {
                const active = adminTab === id
                return (
                  <button
                    key={id}
                    onClick={() => { setAdminTab(id); if (id === 'orders' && orders.length === 0 && !ordersError) handleLoadOrders(); if (id === 'customers' && customers.length === 0 && !isLoadingCustomers) handleLoadCustomers() }}
                    style={{
                      flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      gap: 3, background: 'none', border: 'none', cursor: 'pointer',
                      color: active ? ADMIN_ACCENT_TEXT : 'var(--q-fg4)',
                      transition: 'color 0.12s',
                    }}
                  >
                    <Icon size={18} strokeWidth={active ? 2.2 : 1.7} />
                    <span style={{ fontSize: 9, fontWeight: active ? 600 : 400, letterSpacing: '.02em' }}>{label}</span>
                    {active && (
                      <span style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: ADMIN_ACCENT, borderRadius: '0 0 2px 2px', opacity: 0.8 }} />
                    )}
                  </button>
                )
              })}
              <button
                onClick={() => setAdminMode(false)}
                style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--q-fg4)' }}
              >
                <ArrowLeft size={18} strokeWidth={1.7} />
                <span style={{ fontSize: 9 }}>Builder</span>
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  // Suppress unused-variable warnings for admin accent vars — they're inside the adminMode block above
  void ADMIN_ACCENT_BG; void ADMIN_ACCENT_BORDER

  // ── Desktop 3-pane layout ────────────────────────────────────────────────────
  if (isDesktop) {
    return (
      <div style={{
        position: 'fixed', top: '3rem', left: 0, right: 0, bottom: 0,
        zIndex: 30, display: 'flex', flexDirection: 'column',
        background: 'var(--q-bg)',
      }}>
        {TopBar}
        {HostingBanner}
        {StoreUpdateBanner}
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>

          {/* ── Mode rail (icon + label — unified with Admin's sidebar pattern) ── */}
          <div style={{
            width: 190, flexShrink: 0,
            display: 'flex', flexDirection: 'column',
            padding: '12px 10px', gap: 2,
            background: 'var(--q-s1)',
            borderRight: '1px solid rgb(var(--q-ink-rgb) / .07)',
          }}>
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg4)', padding: '4px 12px 10px' }}>
              Build
            </p>
            {/* Sections/Theme only shown for legacy manifest-type stores — for code-gen
                stores (the current default), design changes go through Chat instead, so
                those two panels would otherwise be dead-ends here. */}
            {STUDIO_MODES.filter(m => m.id === 'sections' ? !!currentManifest : m.id === 'theme' ? (!!currentManifest || hasGeneratedOnce) : m.id === 'qgent' ? hasGeneratedOnce : true).map(({ id, icon: Icon, label }) => {
              const active = desktopTab === id
              return (
                <button
                  key={id}
                  onClick={() => setDesktopTab(id)}
                  style={{
                    width: '100%', textAlign: 'left', padding: '8px 12px 8px 14px', borderRadius: 8,
                    border: 'none', cursor: 'pointer', fontSize: 13,
                    fontWeight: active ? 550 : 400,
                    background: active ? 'rgb(var(--q-acc-rgb) / .1)' : 'transparent',
                    color: active ? 'var(--q-fg)' : 'var(--q-fg3)',
                    display: 'flex', alignItems: 'center', gap: 9,
                    position: 'relative', transition: 'background 0.12s, color 0.12s',
                  }}
                  onMouseEnter={e => { if (!active) { (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg)'; (e.currentTarget as HTMLButtonElement).style.background = 'rgb(var(--q-ink-rgb) / .05)' } }}
                  onMouseLeave={e => { if (!active) { (e.currentTarget as HTMLButtonElement).style.color = 'var(--q-fg3)'; (e.currentTarget as HTMLButtonElement).style.background = 'transparent' } }}
                >
                  {active && (
                    <span style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', width: 3, height: 16, borderRadius: '0 2px 2px 0', background: 'var(--q-acc)', boxShadow: '0 0 8px rgb(var(--q-acc-rgb) / .5)' }} />
                  )}
                  <Icon size={14} strokeWidth={active ? 2.2 : 1.7} style={active ? { color: 'var(--q-acc-text)' } : undefined} />
                  {label}
                  {id === 'publish' && currentManifest && !checklistAllOk && (
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--q-danger)', marginLeft: 'auto', flexShrink: 0 }} />
                  )}
                  {id === 'publish' && deployStatus === 'ready' && (
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--q-ok)', marginLeft: 'auto', flexShrink: 0 }} />
                  )}
                </button>
              )
            })}
          </div>

          {/* ── Active panel ────────────────────────────────────────── */}
          <div style={{
            width: 380, flexShrink: 0,
            display: 'flex', flexDirection: 'column',
            borderRight: '1px solid rgb(var(--q-ink-rgb) / .07)',
            background: 'var(--q-bg)',
          }}>
            {/* Panel header */}
            <div style={{
              flexShrink: 0, height: 36,
              display: 'flex', alignItems: 'center',
              padding: '0 14px',
              borderBottom: '1px solid rgb(var(--q-ink-rgb) / .05)',
            }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--q-fg)', letterSpacing: '-.01em' }}>
                {STUDIO_MODES.find(m => m.id === desktopTab)?.label}
              </span>
            </div>

            <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {desktopTab === 'chat'     && ChatPanel}
              {desktopTab === 'sections' && SectionsPanel}
              {desktopTab === 'products' && ProductsPanel}
              {desktopTab === 'theme'    && (currentManifest ? ThemePanel : CodeThemePanelEl)}
              {desktopTab === 'qgent'    && QgentPanelEl}
              {desktopTab === 'publish'  && (
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
                  {PublishPanel}
                </div>
              )}
            </div>
          </div>

          {/* ── Right panel: Preview or Logs ────────────────────────── */}
          {visualEdit ? (
            <VisualEditor
              projectId={projectId}
              canPublish={draftMode}
              onExit={handleEditorExit}
              onSaved={() => { fetchVersions(); fetchPublishState(); refreshBalance() }}
            />
          ) : rightPanel === 'logs' ? LogsPane : PreviewPane}
        </div>
        {showCommandPalette && (
          <CommandPalette
            onClose={() => setShowCommandPalette(false)}
            onSwitchMode={tab => { setDesktopTab(tab); setActiveTab(tab as StudioTab) }}
            onExport={handleExport}
            onDeploy={handleDeploy}
            onAddSection={handleAddSection}
            onRestoreVersion={handleRestore}
            versions={versions}
          />
        )}
      </div>
    )
  }

  // ── Mobile tabbed layout ─────────────────────────────────────────────────────
  return (
    <div style={{
      position: 'fixed', top: '3rem', left: 0, right: 0, bottom: 0,
      zIndex: 30, display: 'flex', flexDirection: 'column',
      background: 'var(--q-bg)',
    }}>
      {TopBar}
      {HostingBanner}
      {StoreUpdateBanner}

      {/* Mobile mode tabs — all of them fit on a 320 px screen (icon over label), none hidden past the edge */}
      <div data-mobile-tabs style={{ flexShrink: 0, display: visualEdit ? 'none' : 'flex', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', overflowX: 'auto', scrollbarWidth: 'none', background: 'var(--q-s1)' }}>
        {([
          { id: 'chat',     label: 'Chat',     icon: MessageCircle },
          { id: 'preview',  label: 'Store',    icon: Monitor       },
          { id: 'sections', label: 'Sections', icon: Layers        },
          { id: 'products', label: 'Products', icon: Package       },
          { id: 'theme',    label: 'Theme',    icon: Paintbrush    },
          ...(hasGeneratedOnce ? [{ id: 'qgent', label: 'Qgent', icon: ScanSearch }] : []),
          { id: 'publish',  label: 'Publish',  icon: Rocket        },
          ...(activeTab === 'logs' ? [{ id: 'logs', label: 'Logs', icon: Terminal }] : []),
        ] as { id: StudioTab; label: string; icon: React.ElementType }[]).map(({ id: tab, label, icon: Icon }) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              flex: '1 1 0', minWidth: 44, padding: '6px 2px 5px', fontSize: 10,
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
              fontWeight: activeTab === tab ? 600 : 450,
              background: 'none', border: 'none', cursor: 'pointer',
              color: activeTab === tab ? 'var(--q-fg)' : 'var(--q-fg3)',
              borderBottom: activeTab === tab ? '2px solid var(--q-acc)' : '2px solid transparent',
              transition: 'color 0.12s', position: 'relative', whiteSpace: 'nowrap',
            }}
          >
            <Icon size={15} strokeWidth={activeTab === tab ? 2.2 : 1.8} />
            {label}
            {tab === 'preview' && isGenerating && (
              <span style={{ marginLeft: 3, fontSize: 8, color: 'var(--q-acc-text)' }}>●</span>
            )}
            {tab === 'publish' && deployStatus === 'ready' && (
              <span style={{ position: 'absolute', top: 5, right: 5, width: 4, height: 4, borderRadius: '50%', background: 'var(--q-ok)' }} />
            )}
            {tab === 'publish' && currentManifest && !checklistAllOk && deployStatus !== 'ready' && (
              <span style={{ position: 'absolute', top: 5, right: 5, width: 4, height: 4, borderRadius: '50%', background: 'var(--q-danger)' }} />
            )}
          </button>
        ))}
      </div>

      {visualEdit ? (
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <VisualEditor
            projectId={projectId}
            canPublish={draftMode}
            onExit={handleEditorExit}
            onSaved={() => { fetchVersions(); fetchPublishState(); refreshBalance() }}
          />
        </div>
      ) : (
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {activeTab === 'chat'     && ChatPanel}
        {activeTab === 'preview'  && PreviewPane}
        {activeTab === 'logs'     && LogsPane}
        {activeTab === 'sections' && SectionsPanel}
        {activeTab === 'products' && ProductsPanel}
        {activeTab === 'theme'    && (currentManifest ? ThemePanel : CodeThemePanelEl)}
        {activeTab === 'qgent'    && QgentPanelEl}
        {activeTab === 'publish'  && (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            {PublishPanel}
          </div>
        )}
      </div>
      )}
      {showCommandPalette && (
        <CommandPalette
          onClose={() => setShowCommandPalette(false)}
          onSwitchMode={tab => { setDesktopTab(tab); setActiveTab(tab as StudioTab) }}
          onExport={handleExport}
          onDeploy={handleDeploy}
          onAddSection={handleAddSection}
          onRestoreVersion={handleRestore}
          versions={versions}
        />
      )}
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StreamingView({ text }: { text: string }) {
  return (
    <div style={{
      borderRadius: 8,
      background: 'rgb(var(--q-acc-rgb) / .06)',
      border: '1px solid rgb(var(--q-acc-rgb) / .15)',
      padding: '10px 12px',
      overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6,
      }}>
        <span style={{
          width: 5, height: 5, borderRadius: '50%',
          background: 'var(--q-acc)',
          boxShadow: '0 0 6px rgb(var(--q-acc-rgb) / .8)',
          animation: 'pulse 1.5s ease-in-out infinite',
          flexShrink: 0,
        }} />
        <span style={{ fontSize: 10, color: 'rgb(var(--q-acc-rgb) / .7)', fontFamily: 'var(--q-mono)', letterSpacing: '.04em' }}>
          AI writing
        </span>
      </div>
      <p style={{
        fontFamily: 'var(--q-mono)', fontSize: 10,
        color: 'rgb(var(--q-ink-rgb) / .25)', lineHeight: 1.6,
        wordBreak: 'break-all', margin: 0,
        display: '-webkit-box', WebkitLineClamp: 4,
        WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>
        {text}<span style={{ animation: 'blink 1s step-end infinite', opacity: 1, color: 'rgb(var(--q-acc-rgb) / .6)' }}>▋</span>
      </p>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.3} }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
      `}</style>
    </div>
  )
}

function ChatMessage({ message, onUndo }: { message: Message; onUndo?: () => void }) {
  const isUser = message.role === 'user'
  const isError = message.type === 'error'
  const isStatus = message.type === 'status'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: isUser ? 'flex-end' : 'flex-start', gap: 6 }}>
      <div style={{
        maxWidth: '88%', borderRadius: 10, padding: '8px 12px',
        fontSize: isStatus ? 12 : 14, lineHeight: 1.5,
        background: isUser ? 'var(--primary)' : isError ? 'rgb(var(--q-danger-rgb) / .12)' : isStatus ? 'transparent' : 'var(--secondary)',
        color: isUser ? 'var(--primary-foreground)' : isError ? 'var(--q-danger-text)' : isStatus ? 'var(--muted-foreground)' : 'var(--foreground)',
        border: isError ? '1px solid rgb(var(--q-danger-rgb) / .25)' : 'none',
        fontStyle: isStatus ? 'italic' : 'normal',
      }}>
        {message.content.split('**').map((part, i) =>
          i % 2 === 1 ? <strong key={i}>{part}</strong> : <span key={i}>{part}</span>
        )}
      </div>
      {message.changeSummary && message.changeSummary.changes.length > 0 && (
        <ChangeSummaryCard summary={message.changeSummary} onUndo={onUndo} />
      )}
      {isError && message.content.toLowerCase().includes('insufficient credits') && (
        <Link
          href="/billing"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 7,
            border: '1px solid rgb(var(--q-acc-rgb) / .3)', background: 'rgb(var(--q-acc-rgb) / .08)',
            color: 'var(--q-acc-text)', textDecoration: 'none',
          }}
        >
          Buy credits →
        </Link>
      )}
      {isError && isBillingHoldText(message.content) && (
        <Link
          href="/contact"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 7,
            border: '1px solid rgb(var(--q-warn-rgb) / .35)', background: 'rgb(var(--q-warn-rgb) / .08)',
            color: 'var(--q-warn-text)', textDecoration: 'none',
          }}
        >
          Contact support →
        </Link>
      )}
    </div>
  )
}

function ChangeSummaryCard({ summary, onUndo }: { summary: ChangeSummary; onUndo?: () => void }) {
  return (
    <div style={{
      maxWidth: '88%',
      borderRadius: 8,
      background: 'rgb(var(--q-ok-rgb) / .05)',
      border: '1px solid rgb(var(--q-ok-rgb) / .18)',
      padding: '8px 10px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{
          fontSize: 10, fontFamily: 'var(--q-mono)',
          color: 'var(--q-ok-text)', letterSpacing: '.04em', fontWeight: 600,
        }}>
          CHANGES
        </span>
        {onUndo && (
          <button
            onClick={onUndo}
            style={{
              display: 'flex', alignItems: 'center', gap: 4,
              fontSize: 10, fontFamily: 'var(--q-mono)',
              color: 'var(--q-fg3)', background: 'none', border: 'none',
              cursor: 'pointer', padding: '1px 6px',
              borderRadius: 4,
              transition: 'color 0.12s',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--q-fg)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--q-fg3)')}
          >
            <RotateCcw size={10} />
            undo
          </button>
        )}
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
        {summary.changes.map((change, i) => (
          <li key={i} style={{
            fontSize: 12, color: 'rgb(var(--q-ok-rgb) / .85)', lineHeight: 1.4,
            display: 'flex', alignItems: 'flex-start', gap: 5,
          }}>
            <span style={{ flexShrink: 0, marginTop: 1 }}>✓</span>
            <span>{change}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ─── Section picker modal ─────────────────────────────────────────────────────

const SECTION_TYPES = [
  { type: 'hero',         label: 'Hero',          desc: 'Full-width headline + CTA',         emoji: '🦸' },
  { type: 'productGrid',  label: 'Product Grid',  desc: 'Grid of products from your catalog', emoji: '🛍️' },
  { type: 'featureRow',   label: 'Feature Row',   desc: 'Icon + heading + body columns',      emoji: '✦'  },
  { type: 'testimonials', label: 'Testimonials',  desc: 'Customer quotes',                    emoji: '💬' },
  { type: 'richText',     label: 'Rich Text',     desc: 'Free-form editorial copy',           emoji: '📝' },
  { type: 'banner',       label: 'Banner',        desc: 'Announcement bar with CTA',          emoji: '📣' },
  { type: 'newsletter',   label: 'Newsletter',    desc: 'Email capture form',                 emoji: '✉️' },
  { type: 'gallery',      label: 'Gallery',       desc: 'Image grid or masonry',              emoji: '🖼️' },
  { type: 'faq',          label: 'FAQ',           desc: 'Accordion Q&A',                      emoji: '❓' },
] as const

function SectionPickerModal({ onPick, onClose }: { onPick: (type: string) => void; onClose: () => void }) {
  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(3px)' }}
      />

      {/* Modal */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 101,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem', pointerEvents: 'none',
      }}>
        <div style={{
          pointerEvents: 'all',
          width: '100%', maxWidth: 440,
          background: 'var(--q-s1)',
          border: '1px solid rgb(var(--q-ink-rgb) / .1)',
          borderRadius: 14,
          boxShadow: '0 24px 80px rgba(0,0,0,.8)',
          overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)' }}>
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>Add section</p>
              <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: '2px 0 0' }}>Pick a section type to add to the home page</p>
            </div>
            <button onClick={onClose} style={{ padding: 4, border: 'none', background: 'none', color: 'var(--q-fg3)', cursor: 'pointer', display: 'flex', borderRadius: 6, transition: 'color 0.12s' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--q-fg)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--q-fg3)')}
            >
              <X size={16} />
            </button>
          </div>

          {/* Grid */}
          <div style={{ padding: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {SECTION_TYPES.map(({ type, label, desc, emoji }) => (
              <button
                key={type}
                onClick={() => onPick(type)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                  gap: 4, padding: '12px 14px', borderRadius: 10,
                  border: '1px solid rgb(var(--q-ink-rgb) / .07)',
                  background: 'transparent', cursor: 'pointer', textAlign: 'left',
                  transition: 'background 0.12s, border-color 0.12s',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgb(var(--q-acc-rgb) / .08)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgb(var(--q-acc-rgb) / .3)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgb(var(--q-ink-rgb) / .07)' }}
              >
                <span style={{ fontSize: 20, lineHeight: 1 }}>{emoji}</span>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>{label}</p>
                <p style={{ fontSize: 11, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.35 }}>{desc}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

// ─── Command palette ──────────────────────────────────────────────────────────

interface PaletteCommand {
  group: string
  label: string
  hint?: string
  action: () => void
}

function CommandPalette({
  onClose,
  onSwitchMode,
  onExport,
  onDeploy,
  onAddSection,
  onRestoreVersion,
  versions,
}: {
  onClose: () => void
  onSwitchMode: (tab: DesktopTab) => void
  onExport: (includeAdmin: boolean) => void
  onDeploy: () => void
  onAddSection: (type: string) => void
  onRestoreVersion: (id: string) => void
  versions: VersionEntry[]
}) {
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const commands: PaletteCommand[] = [
    // Modes
    { group: 'Mode', label: 'Chat',     hint: 'AI conversation',            action: () => { onSwitchMode('chat');     onClose() } },
    { group: 'Mode', label: 'Sections', hint: 'Reorder & manage sections',  action: () => { onSwitchMode('sections'); onClose() } },
    { group: 'Mode', label: 'Products', hint: 'Edit catalog',               action: () => { onSwitchMode('products'); onClose() } },
    { group: 'Mode', label: 'Theme',    hint: 'Colors & typography',        action: () => { onSwitchMode('theme');    onClose() } },
    { group: 'Mode', label: 'Qgent',    hint: 'Review the store, confirm fixes', action: () => { onSwitchMode('qgent'); onClose() } },
    { group: 'Mode', label: 'Publish',  hint: 'Deploy & export',            action: () => { onSwitchMode('publish');  onClose() } },
    // Navigation
    { group: 'Navigate', label: 'Dashboard', action: () => { window.location.href = '/dashboard'; onClose() } },
    { group: 'Navigate', label: 'Billing',   action: () => { window.location.href = '/billing';   onClose() } },
    { group: 'Navigate', label: 'Settings',  action: () => { window.location.href = '/settings';  onClose() } },
    // Actions
    { group: 'Action', label: 'Export ZIP',          action: () => { onExport(false); onClose() } },
    { group: 'Action', label: 'Export ZIP + Admin',  action: () => { onExport(true);  onClose() } },
    { group: 'Action', label: 'Deploy to web',       action: () => { onDeploy();      onClose() } },
    // Add section
    ...SECTION_TYPES.map(s => ({
      group: 'Add section',
      label: s.label,
      hint: s.desc,
      action: () => { onAddSection(s.type); onClose() },
    })),
    // Version history
    ...versions.slice(0, 5).map(v => ({
      group: 'History',
      label: `Restore v${v.version_no}`,
      hint: v.prompt?.slice(0, 50) ?? '',
      action: () => { onRestoreVersion(v.id); onClose() },
    })),
  ]

  const filtered = query
    ? commands.filter(c =>
        `${c.group} ${c.label} ${c.hint ?? ''}`.toLowerCase().includes(query.toLowerCase())
      )
    : commands

  useEffect(() => { setCursor(0) }, [query])

  // Build groups preserving order
  const groups: Array<{ name: string; items: PaletteCommand[] }> = []
  for (const cmd of filtered) {
    const g = groups.find(x => x.name === cmd.group)
    if (g) g.items.push(cmd)
    else groups.push({ name: cmd.group, items: [cmd] })
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, filtered.length - 1)) }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)) }
    if (e.key === 'Enter' && filtered[cursor]) filtered[cursor].action()
    if (e.key === 'Escape') onClose()
  }

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.65)', backdropFilter: 'blur(4px)' }}
      />

      {/* Palette */}
      <div style={{
        position: 'fixed', top: '18vh', left: '50%', transform: 'translateX(-50%)',
        zIndex: 201, width: '100%', maxWidth: 520,
        background: 'var(--q-s1)', borderRadius: 14,
        border: '1px solid rgb(var(--q-ink-rgb) / .1)',
        boxShadow: '0 32px 100px rgba(0,0,0,.9)',
        overflow: 'hidden',
      }}>
        {/* Search */}
        <div style={{ padding: '12px 14px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 15, color: 'var(--q-fg4)', fontFamily: 'var(--q-mono)', flexShrink: 0 }}>⌘</span>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Search commands…"
            style={{
              flex: 1, background: 'none', border: 'none', outline: 'none',
              fontSize: 14, color: 'var(--q-fg)', fontFamily: 'inherit',
            }}
          />
          {query && (
            <button onClick={() => setQuery('')} style={{ background: 'none', border: 'none', color: 'var(--q-fg4)', cursor: 'pointer', fontSize: 12, padding: '2px 4px', borderRadius: 4, lineHeight: 1 }}>✕</button>
          )}
        </div>

        {/* Results */}
        <div style={{ maxHeight: 360, overflowY: 'auto', padding: '6px 0' }}>
          {filtered.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--q-fg4)', textAlign: 'center', padding: '2rem 1rem', margin: 0 }}>No commands found</p>
          ) : (
            groups.map(group => (
              <div key={group.name}>
                <p style={{
                  fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600,
                  textTransform: 'uppercase', letterSpacing: '.07em',
                  color: 'var(--q-fg4)', padding: '6px 14px 2px', margin: 0,
                }}>
                  {group.name}
                </p>
                {group.items.map(cmd => {
                  const idx = filtered.indexOf(cmd)
                  const active = idx === cursor
                  return (
                    <button
                      key={`${cmd.group}-${cmd.label}`}
                      onClick={cmd.action}
                      onMouseEnter={() => setCursor(idx)}
                      style={{
                        width: '100%', display: 'flex', alignItems: 'center',
                        padding: '7px 14px', border: 'none', cursor: 'pointer', textAlign: 'left',
                        background: active ? 'rgb(var(--q-acc-rgb) / .12)' : 'transparent',
                        transition: 'background 0.08s',
                      }}
                    >
                      <div>
                        <p style={{ fontSize: 13, color: active ? 'var(--q-fg)' : 'var(--q-fg2)', margin: 0, fontWeight: active ? 500 : 400 }}>
                          {cmd.label}
                        </p>
                        {cmd.hint && (
                          <p style={{ fontSize: 11, color: 'var(--q-fg4)', margin: '1px 0 0' }}>{cmd.hint}</p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer hints */}
        <div style={{ padding: '8px 14px', borderTop: '1px solid rgb(var(--q-ink-rgb) / .06)', display: 'flex', gap: 16 }}>
          {([['↑↓', 'Navigate'], ['↵', 'Select'], ['Esc', 'Close']] as [string, string][]).map(([key, label]) => (
            <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--q-fg4)' }}>
              <kbd style={{
                padding: '1px 5px', borderRadius: 4,
                border: '1px solid rgb(var(--q-ink-rgb) / .1)',
                fontFamily: 'var(--q-mono)', fontSize: 10,
                background: 'rgb(var(--q-ink-rgb) / .04)',
              }}>{key}</kbd>
              {label}
            </span>
          ))}
        </div>
      </div>
    </>
  )
}
