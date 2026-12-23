'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { CREDIT_COSTS, MAX_AUTO_FIX_ATTEMPTS } from '@/lib/config'
import { formatHostingBoth } from '@/lib/pricing'
import type { ShopManifest, Section } from '@/types/manifest'
import type { StoreProduct } from '@/types/store-code'
import { validGtin } from '@/lib/feeds/gtin'
import type { StoreHealthResult, HealthActionTarget } from '@/lib/store-health'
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
  LayoutDashboard, ShoppingBag, ClipboardList, Settings2, Users,
  Terminal, Wrench, Sparkles, RefreshCw, ScanSearch,
  MoreHorizontal, PenLine, Download, Globe, Megaphone, Coins, Check, Paperclip, ArrowUp, Image as ImageIcon,
} from 'lucide-react'
import { UserButton } from '@clerk/nextjs'
import { LogoMark } from '@/components/shell/Brand'
import { Bag } from '@/components/cream/Bag'
import './studio.css'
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
  // Server-computed (page.tsx, hosting_trial_ends_at set = it went live once). A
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

/** How an order was paid, in words (ids: lib/store-template/agent-shop.ts). */
const PAID_BY: Record<string, string> = { stripe: 'Card', comgate: 'Comgate', gopay: 'GoPay', paypal: 'PayPal', prevod: 'Bank transfer', dobirka: 'Cash on delivery' }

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
  // Every build that is not live is a draft that only exists at its own *.vercel.app
  // URL: a live store's unpublished edits (the store domain keeps serving the published
  // build), a paused store's edits (the domain shows the paused page) and every build of
  // a store that is not live yet (it has no domain at all). The Studio must show
  // that URL as-is instead of the store domain.
  const keepRawPreview = hostingPaused || draftMode || !everLive
  // The store's own address, only once it has one (Go live attaches it).
  const liveStoreUrl = everLive ? storeUrl : null
  // Preview + logs state (new code-gen approach)
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    (() => {
      const u = latestDeployment?.url ?? null
      const safe = (u && !u.includes('://null') && u !== 'null') ? u : null
      // A live store's published build: show it on the store domain. Drafts (a live
      // store's staged build, a paused store, a store not live yet) keep their own URL.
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
  // What the last Publish did, on the Publish page (the chat says it too).
  const [publishNote, setPublishNote] = useState<{ text: string; bad: boolean } | null>(null)
  // Visual editor v1 (sandboxed live preview with click-to-edit, VisualEditor.tsx)
  const [visualEdit, setVisualEdit] = useState(false)
  // Phone: the top bar's actions (Export, Logs, Publish, Go live …) live in a "More" menu.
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
  const trialUsedText = 'Your free month went to another store. This one needs its own hosting.'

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

  // "Ready to sell?" is read again every time Admin's home opens: a step done in Settings
  // or Products is ticked the moment the merchant comes back. Free, no credits.
  useEffect(() => {
    if (!adminMode || adminTab !== 'dashboard') return
    const ctrl = new AbortController()
    fetch(`/api/projects/${projectId}/health`, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d) setHealthData(d) })
      .catch(() => {})
    return () => ctrl.abort()
  }, [adminMode, adminTab, projectId])

  // Every step opens the very place where it gets done, never just the Studio.
  function handleHealthAction(target: HealthActionTarget) {
    if (target === 'products') { setAdminTab('products'); return }
    if (target === 'chat') { setAdminMode(false); setActiveTab('chat'); setDesktopTab('chat'); return }
    setSettingsTab(target)
    setAdminTab('settings')
  }

  // The orders behind Admin's numbers and its Orders page, however Admin was opened.
  useEffect(() => {
    if (!adminMode) return
    const t = setTimeout(() => { void handleLoadStoreOrders() }, 0)
    return () => clearTimeout(t)
    // handleLoadStoreOrders is a plain function re-created every render; only opening Admin counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminMode])

  // A page of Admin or Settings starts at its top, with its chip in view (the chips scroll on a phone).
  const adminPageRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!adminMode) return
    const page = adminPageRef.current?.querySelector('.st-page')
    if (!page) return
    page.scrollTop = 0
    const chip = page.querySelector<HTMLElement>('nav.st-chips [aria-current]')
    const row = chip?.parentElement
    if (chip && row) row.scrollLeft = chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2
  }, [adminMode, adminTab, settingsTab])

  // "Copied" on the button that was pressed, so a tap never looks like nothing happened.
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  async function copyText(id: string, text: string) {
    let ok = true
    try { await navigator.clipboard.writeText(text) } catch { ok = false }
    setCopied({ id, ok })
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied(null), 2200)
  }
  const copyLabel = (id: string, label: string) => <span aria-live="polite">{copied?.id !== id ? label : copied.ok ? 'Copied' : 'It did not copy'}</span>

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
        setPublishNote({ text: 'The build is taking longer than usual. Publish again once it is ready.', bad: true })
        setMessages((prev) => [...prev, { role: 'assistant', content: 'The build is taking longer than usual. Press **Publish** again once it is ready.', type: 'status' }])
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
            setPublishNote({ text: 'The build of your latest changes failed, so nothing was published. The Build log says why.', bad: true })
            setMessages((prev) => [...prev, { role: 'assistant', content: 'The build of your latest changes failed, so nothing was published. The Build log says why.', type: 'error' }])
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
              content: draftMode ? 'Draft ready — your live store stays unchanged until you click **Publish**.' : everLive ? 'Build ready.' : 'Your draft is ready. Press **Go live** to open the store to shoppers.',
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
              setMessages(prev => [...prev, { role: 'assistant', content: everLive ? 'Build ready.' : 'Your draft is ready. Press **Go live** to open the store to shoppers.', type: 'done' as const }])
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
          // The draft builds and shows below the Go live bar; Go live is what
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

  // Going live answers in the chat and on the Publish page. When it could not even start, that page
  // opens by itself: the button may have been pressed in Admin or in the phone's menu.
  function noteLive(text: string, bad = false, open = bad) {
    setPublishNote({ text: text.replace(/\n```[\s\S]*$/, '').replace(/\*\*/g, ''), bad })
    if (open) { setAdminMode(false); setActiveTab('publish'); setDesktopTab('publish') }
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
        else noteLive(`Your store is live at ${data.domain ?? data.url}.`)
        setMessages((prev) => [
          ...prev,
          wasStoreUpdate
            ? { role: 'assistant', content: `Store updated — **${data.domain ?? data.url}** now runs the latest platform version.`, type: 'done' }
            : { role: 'assistant', content: `Your store is live at **${data.domain ?? data.url}**. Your domain is in Publish.`, type: 'done' },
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
          noteLive('The build did not finish, so nothing changed for shoppers. The Build log says why.', true, false)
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
    setPublishNote(null)
    const say = (content: string, type: 'status' | 'done' | 'error') => {
      setMessages((prev) => [...prev, { role: 'assistant', content, type }])
      noteLive(content, type === 'error')
    }
    try {
      const res = await fetch(`/api/projects/${projectId}/publish`, { method: 'POST' })
      const data = await res.json().catch(() => ({} as Record<string, unknown>)) as {
        mode?: string; url?: string | null; versionNo?: number; error?: string; code?: string; reason?: string
      }
      if (res.status === 409 && data.code === 'draft_building') {
        setPendingPublish(true)
        say('Your latest changes are still being built. They go live by themselves in about a minute.', 'status')
        return
      }
      if (!res.ok) {
        say(data.error ?? 'It did not publish. Try again.', 'error')
        return
      }
      if (data.mode === 'promoted') {
        const url = data.url ?? storeUrl
        setDeployStatus('ready')
        if (url) { setDeployUrl(url); setPreviewUrl(url); setPreviewReady(true) }
        say(`Published. Shoppers now see version ${data.versionNo} at **${(url ?? '').replace('https://', '')}**.`, 'done')
        fetchPublishState()
        return
      }
      if (data.mode === 'up_to_date') {
        say('Your live store already has the latest version.', 'done')
        fetchPublishState()
        return
      }
      // 'rebuild' — a full production build of the latest version.
      await handleDeploy()
    } catch {
      say('It did not publish. Check your connection and try again.', 'error')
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
    setPublishNote(null)
    setIsDeploying(true)
    setDeployStatus('building')
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', content: 'Putting your store live…', type: 'status' },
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
          : serverErrorText(data, 'Your store did not go live. Try again.')
        noteLive(msg, true)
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
      noteLive('Your store did not go live. Check your connection and try again.', true)
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: 'Your store did not go live. Check your connection and try again.', type: 'error' }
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

  function editProductInChat(name: string) {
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
    const label = (t: string) => <p className="st-lab">{t}</p>

    if (d.type === 'hero') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Headline')}<textarea rows={2} className="q-in" value={d.props.headline ?? ''} onChange={e => set('headline', e.target.value)} />
        {label('Subheadline')}<input className="q-in" value={d.props.subheadline ?? ''} onChange={e => set('subheadline', e.target.value)} />
        {label('CTA text')}<input className="q-in" value={d.props.ctaLabel ?? ''} onChange={e => set('ctaLabel', e.target.value)} />
        {label('CTA link')}<input className="q-in" value={d.props.ctaHref ?? ''} onChange={e => set('ctaHref', e.target.value)} />
        {label('Image URL')}
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="q-in" style={{ flex: 1 }} value={d.props.imageSrc ?? ''} onChange={e => set('imageSrc', e.target.value)} placeholder="https://..." />
          <button onClick={() => openImagePicker(url => set('imageSrc', url), sectionImageInputRef)} disabled={isUploadingImage} aria-label="Upload a picture" className="q-btn q-btn-gl q-btn-s"><ImageIcon /></button>
        </div>
      </div>
    )

    if (d.type === 'banner') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Text')}<input className="q-in" value={d.props.text ?? ''} onChange={e => set('text', e.target.value)} />
        {label('CTA text')}<input className="q-in" value={d.props.ctaLabel ?? ''} onChange={e => set('ctaLabel', e.target.value)} />
        {label('CTA link')}<input className="q-in" value={d.props.ctaHref ?? ''} onChange={e => set('ctaHref', e.target.value)} />
      </div>
    )

    if (d.type === 'newsletter') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title')}<input className="q-in" value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Description')}<input className="q-in" value={d.props.description ?? ''} onChange={e => set('description', e.target.value)} />
        {label('Button text')}<input className="q-in" value={d.props.buttonLabel ?? ''} onChange={e => set('buttonLabel', e.target.value)} />
      </div>
    )

    if (d.type === 'richText') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Content')}<textarea rows={5} className="q-in" value={d.props.content ?? ''} onChange={e => set('content', e.target.value)} />
      </div>
    )

    if (d.type === 'faq') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title (optional)')}<input className="q-in" value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Items')}
        {(d.props.items as Array<{ question: string; answer: string }>).map((item, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 14, border: '1.5px solid var(--q-edge)', background: 'var(--q-s2)' }}>
            <input className="q-in" style={{ marginBottom: 4 }} placeholder="Question" value={item.question} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], question: e.target.value }; set('items', items) }} />
            <textarea rows={2} className="q-in" placeholder="Answer" value={item.answer} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], answer: e.target.value }; set('items', items) }} />
            <button onClick={() => { const items = d.props.items.filter((_: unknown, j: number) => j !== i); set('items', items) }} className="st-link st-red-t" style={{ marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('items', [...d.props.items, { question: '', answer: '' }])} className="q-btn q-btn-gl q-btn-s">+ Add item</button>
      </div>
    )

    if (d.type === 'featureRow') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title (optional)')}<input className="q-in" value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Features')}
        {(d.props.features as Array<{ title: string; description: string; icon?: string }>).map((f, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 14, border: '1.5px solid var(--q-edge)', background: 'var(--q-s2)' }}>
            <input className="q-in" style={{ marginBottom: 4 }} placeholder="Title" value={f.title} onChange={e => { const items = [...d.props.features]; items[i] = { ...items[i], title: e.target.value }; set('features', items) }} />
            <textarea rows={2} className="q-in" placeholder="Description" value={f.description} onChange={e => { const items = [...d.props.features]; items[i] = { ...items[i], description: e.target.value }; set('features', items) }} />
            <button onClick={() => set('features', d.props.features.filter((_: unknown, j: number) => j !== i))} className="st-link st-red-t" style={{ marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('features', [...d.props.features, { title: '', description: '' }])} className="q-btn q-btn-gl q-btn-s">+ Add feature</button>
      </div>
    )

    if (d.type === 'testimonials') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Title (optional)')}<input className="q-in" value={d.props.title ?? ''} onChange={e => set('title', e.target.value)} />
        {label('Reviews')}
        {(d.props.items as Array<{ quote: string; author: string; role?: string }>).map((item, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 14, border: '1.5px solid var(--q-edge)', background: 'var(--q-s2)' }}>
            <input className="q-in" style={{ marginBottom: 4 }} placeholder="Author name" value={item.author} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], author: e.target.value }; set('items', items) }} />
            <input className="q-in" style={{ marginBottom: 4 }} placeholder="Role (optional)" value={item.role ?? ''} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], role: e.target.value }; set('items', items) }} />
            <textarea rows={2} className="q-in" placeholder="Quote" value={item.quote} onChange={e => { const items = [...d.props.items]; items[i] = { ...items[i], quote: e.target.value }; set('items', items) }} />
            <button onClick={() => set('items', d.props.items.filter((_: unknown, j: number) => j !== i))} className="st-link st-red-t" style={{ marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('items', [...d.props.items, { quote: '', author: '' }])} className="q-btn q-btn-gl q-btn-s">+ Add review</button>
      </div>
    )

    if (d.type === 'gallery') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {label('Images')}
        {(d.props.images as Array<{ src: string; alt: string }>).map((img, i) => (
          <div key={i} style={{ marginBottom: 8, padding: 8, borderRadius: 14, border: '1.5px solid var(--q-edge)', background: 'var(--q-s2)' }}>
            <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
              <input className="q-in" style={{ flex: 1 }} placeholder="Image URL" value={img.src} onChange={e => { const items = [...d.props.images]; items[i] = { ...items[i], src: e.target.value }; set('images', items) }} />
              <button onClick={() => openImagePicker(url => { const items = [...d.props.images]; items[i] = { ...items[i], src: url }; set('images', items) }, sectionImageInputRef)} disabled={isUploadingImage} aria-label="Upload a picture" className="q-btn q-btn-gl q-btn-s"><ImageIcon /></button>
            </div>
            <input className="q-in" placeholder="Alt text" value={img.alt} onChange={e => { const items = [...d.props.images]; items[i] = { ...items[i], alt: e.target.value }; set('images', items) }} />
            <button onClick={() => set('images', d.props.images.filter((_: unknown, j: number) => j !== i))} className="st-link st-red-t" style={{ marginTop: 2 }}>Remove</button>
          </div>
        ))}
        <button onClick={() => set('images', [...d.props.images, { src: '', alt: '' }])} className="q-btn q-btn-gl q-btn-s">+ Add image</button>
      </div>
    )

    return <p style={{ fontSize: 14.5, color: 'var(--q-fg3)', padding: '8px 0' }}>This section is edited in the chat.</p>
  }

  // ── Products panel ────────────────────────────────────────────────────────────

  // Shared eyebrow label style (used in Publish + Theme panels)

  const ProductsPanel = (() => {
    const uploads = [imageInputRef, sectionImageInputRef].map((ref, i) => (
      <input key={i} ref={ref} type="file" accept={UPLOAD_IMAGE_ACCEPT} style={{ display: 'none' }} onChange={async e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file || !pendingImageTarget) return
        await handleUploadImage(file, pendingImageTarget)
        setPendingImageTarget(null)
      }} />
    ))
    const shell = (children: React.ReactNode) => <div className="st-scroll">{uploads}{children}</div>
    const nothing = (title: string, text: React.ReactNode, more?: React.ReactNode) => shell(
      <div className="q-empty"><Bag size={86} /><h3 className="q-h2">{title}</h3><p className="q-sub">{text}</p>{more}</div>
    )

    if (!hasGeneratedOnce) return nothing('No products yet.', 'They come with your store. Describe it in the chat first.')

    const currencyNow = currentManifest?.catalog.currency ?? codeCurrency
    if (productDraft) {
      const known = currentManifest ? currentManifest.catalog.products.some(p => p.id === productDraft.id) : (codeProducts ?? []).some(p => p.id === productDraft.id)
      const set = (patch: Partial<ProductDraft>) => setProductDraft(d => d ? { ...d, ...patch } : d)
      const badGtin = productDraft.gtin.trim() !== '' && !validGtin(productDraft.gtin)
      const saving = isSavingManifest || isSavingProducts
      return shell(
        <div className="st-form">
          <div className="q-row">
            <h3 className="q-h3">{known ? 'Edit the product' : 'New product'}</h3>
            <button onClick={() => setProductDraft(null)} className="st-link">Cancel</button>
          </div>

          <div className="st-photos">
            {productDraft.images.map((img, i) => (
              <div key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt="" />
                <button onClick={() => set({ images: productDraft.images.filter((_, j) => j !== i) })} aria-label="Remove the photo"><X /></button>
              </div>
            ))}
            <button onClick={() => openImagePicker(url => setProductDraft(d => d ? { ...d, images: [...d.images, url] } : d), imageInputRef)} disabled={isUploadingImage}>
              <Plus /> {isUploadingImage ? 'Uploading…' : 'Photo'}
            </button>
          </div>
          <button onClick={handleImageSuggest} disabled={isSuggestingImages || !productDraft.name.trim()} className="q-btn q-btn-gl q-btn-s">
            <Sparkles /> {isSuggestingImages ? 'Looking for photos…' : 'Find photos for it, 1 credit'}
          </button>
          {suggestedImages && suggestedImages.length > 0 && (
            <div className="st-card">
              <div className="q-row">
                <h4 className="q-h3">Tap a photo to add it</h4>
                <button onClick={() => setSuggestedImages(null)} aria-label="Close" className="st-ic"><X /></button>
              </div>
              <div className="st-found">
                {suggestedImages.slice(0, 9).map((img, i) => (
                  <button
                    key={i}
                    data-on={productDraft.images.includes(img.url) || undefined}
                    onClick={() => setProductDraft(d => d ? { ...d, images: d.images.includes(img.url) ? d.images : [...d.images, img.url] } : d)}
                    title={`Photo by ${img.credit} on Unsplash`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.thumb} alt={img.alt} />
                  </button>
                ))}
              </div>
              <p className="st-dim">Photos from Unsplash</p>
            </div>
          )}

          <label className="q-field">Name<input className="q-in" value={productDraft.name} onChange={e => set({ name: e.target.value, slug: toSlug(e.target.value) })} /></label>
          <div className="st-two">
            <label className="q-field">Price in {currencyNow}<input className="q-in" type="number" min="0" step="0.01" value={productDraft.price} onChange={e => set({ price: e.target.value })} placeholder="0.00" /></label>
            <label className="q-field">Price before the sale<input className="q-in" type="number" min="0" step="0.01" value={productDraft.compareAtPrice} onChange={e => set({ compareAtPrice: e.target.value })} placeholder="No sale" /></label>
          </div>
          <label className="q-field">Description<textarea rows={4} className="q-in" value={productDraft.description} onChange={e => set({ description: e.target.value })} /></label>
          <label className="q-field">Address of its page<input className="q-in" value={productDraft.slug} onChange={e => set({ slug: toSlug(e.target.value) })} /></label>
          <label className="q-field">Tags, with commas between them<input className="q-in" value={productDraft.tags} onChange={e => set({ tags: e.target.value })} placeholder="skincare, serum, bestseller" /></label>
          {!currentManifest && (
            <>
              <div className="st-two">
                <label className="q-field">Your code (SKU)<input className="q-in" value={productDraft.sku} onChange={e => set({ sku: e.target.value })} placeholder="TSHIRT-BLK-M" /></label>
                <label className="q-field">Barcode (EAN)<input className="q-in" inputMode="numeric" aria-invalid={badGtin || undefined} value={productDraft.gtin} onChange={e => set({ gtin: e.target.value })} placeholder="8594001021499" /></label>
              </div>
              <label className="q-field">Brand<input className="q-in" value={productDraft.brand} maxLength={70} onChange={e => set({ brand: e.target.value })} placeholder={`Who makes it (empty means ${projectName || 'your store'})`} /></label>
              <p className="st-dim" data-err={badGtin || undefined}>
                {badGtin
                  ? 'This is not a valid barcode. Please check the digits.'
                  : 'Google Shopping, Heureka and Zboží.cz match products by the brand and the barcode.'}
              </p>
            </>
          )}
          <label className="st-check">
            <input type="checkbox" checked={productDraft.available} onChange={e => set({ available: e.target.checked })} /> People can buy it
          </label>
          <button onClick={handleProductSave} disabled={saving || !productDraft.name.trim()} className="q-btn">
            {saving ? 'Saving…' : 'Save the product'}
          </button>
          {!currentManifest && <p className="st-dim" style={{ textAlign: 'center' }}>Shoppers see it once you publish.</p>}
        </div>
      )
    }

    if (!currentManifest && codeProducts === null) return shell(<p className="st-dim" style={{ padding: '0 18px' }}>Loading the products…</p>)
    if (!currentManifest && !codeProductsEditable) {
      return nothing('Edit them in the chat.', <>The product file of this store can&apos;t be opened here. Write for example &quot;change the price of the mug to 499&quot;.</>)
    }

    const list: StoreProduct[] = currentManifest ? currentManifest.catalog.products as unknown as StoreProduct[] : codeProducts ?? []
    return shell(
      <>
        <div className="st-listhead">
          <span className="st-dim">{list.length} {list.length === 1 ? 'product' : 'products'}</span>
          {selectedProductIds.size > 0 && (
            <button onClick={currentManifest ? handleBulkDeleteProducts : handleCodeBulkDelete} disabled={isSavingProducts} className="q-btn q-btn-gl q-btn-s st-red-t">
              Delete {selectedProductIds.size}
            </button>
          )}
          {!currentManifest && (
            <button onClick={() => setCatalogOpen(true)} title="Products from suppliers who ship to your customers for you" className="q-btn q-btn-gl q-btn-s">
              <Package /> Catalog
            </button>
          )}
          <button onClick={() => setProductDraft(emptyProduct())} className="q-btn q-btn-s"><Plus /> Add</button>
        </div>

        {catalogOpen && !currentManifest && (
          <CatalogPanel
            projectId={projectId}
            currency={codeCurrency}
            onClose={() => setCatalogOpen(false)}
            onAdded={(product) => { setCodeProducts(prev => [...(prev ?? []), product]); setProductsSavedNote(true) }}
          />
        )}
        {productsSavedNote && !currentManifest && <p className="q-note" data-c="ok" style={{ margin: '0 18px 12px' }}>Saved. Shoppers see it once you publish.</p>}

        {list.length === 0 ? (
          <div className="q-empty"><Bag size={86} /><h3 className="q-h2">No products yet.</h3><p className="q-sub">Add the first one and it shows in your store.</p></div>
        ) : (
          <ul className="st-list">
            {list.map(p => {
              const sale = !!p.compareAtPrice && p.compareAtPrice > p.price
              return (
                <li key={p.id} data-on={selectedProductIds.has(p.id) || undefined}>
                  <input
                    type="checkbox"
                    aria-label={`Select ${p.name}`}
                    checked={selectedProductIds.has(p.id)}
                    onChange={() => setSelectedProductIds(prev => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  />
                  {p.images[0]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={p.images[0]} alt="" />
                    : <i><Package /></i>}
                  <div>
                    <b>{p.name}</b>
                    <p>
                      {p.price} {currencyNow}
                      {sale && <> <s>{p.compareAtPrice}</s></>}
                      {p.sku && ` · ${p.sku}`}
                      {p.id.startsWith('sup-') && <span title="From the catalog: the supplier ships it"> · supplier</span>}
                    </p>
                    {(sale || p.available === false) && (
                      <p>{sale && <span className="q-tag" data-c="yellow">Sale</span>} {p.available === false && <span className="q-tag" data-c="peach">Not for sale</span>}</p>
                    )}
                  </div>
                  <button
                    onClick={() => setProductDraft({ id: p.id, name: p.name, description: p.description ?? '', price: String(p.price), compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : '', slug: p.slug, tags: (p.tags ?? []).join(', '), images: p.images, available: p.available !== false, sku: p.sku ?? '', brand: p.brand ?? '', gtin: p.gtin ?? '' })}
                    className="q-btn q-btn-gl q-btn-s"
                  >
                    Edit
                  </button>
                  {!currentManifest && (
                    <button onClick={() => editProductInChat(p.name)} title="Change it in the chat" aria-label={`Change ${p.name} in the chat`} className="st-ic"><Sparkles /></button>
                  )}
                  <button onClick={() => (currentManifest ? handleProductDelete(p.id) : handleCodeProductDelete(p.id))} title="Delete" aria-label={`Delete ${p.name}`} className="st-ic"><Trash2 /></button>
                </li>
              )
            })}
          </ul>
        )}
      </>
    )
  })()

  // ── Studio modes (desktop rail) ──────────────────────────────────────────────
  const STUDIO_MODES: { id: DesktopTab; icon: React.ElementType; label: string }[] = [
    { id: 'chat',     icon: MessageCircle, label: 'Chat'        },
    { id: 'sections', icon: Layers,        label: 'Sections'    },
    { id: 'products', icon: Package,       label: 'Products'    },
    { id: 'theme',    icon: Paintbrush,    label: 'Theme'       },
    { id: 'qgent',    icon: ScanSearch,    label: 'Code review' },
    { id: 'publish',  icon: Rocket,        label: 'Publish'     },
  ]

  // A strip under the bar: the trial's last week, a trial that ended, a paused store
  const HostingBanner = showHostingBanner ? (
    <div className="st-strip" data-c={hostingInfo.suspendedAt || trialExpired ? 'err' : undefined}>
      <p>
        {hostingInfo.suspendedAt
          ? 'Your store is paused and visitors see a maintenance page. Your data is safe.'
          : trialUsedElsewhere
            ? trialUsedText
            : trialExpired
              ? 'The free hosting ended. Subscribe to keep your store live.'
              : `Free hosting: ${trialDaysLeft} day${trialDaysLeft !== 1 ? 's' : ''} left`}
      </p>
      <button onClick={() => handleHostingSubscribe('year')} disabled={isSubscribing} className="q-btn q-btn-s">
        {isSubscribing ? '…' : '$99 a year'}
      </button>
      <button onClick={() => handleHostingSubscribe('month')} disabled={isSubscribing} className="q-btn q-btn-gl q-btn-s">
        {isSubscribing ? '…' : '$9.99 a month'}
      </button>
    </div>
  ) : null

  // "Store update available" (platform scaffold rollout), can be closed
  const StoreUpdateBanner = (storeUpdateAvailable || storeUpdateError) && !storeUpdateDismissed ? (
    <div className="st-strip" data-c={storeUpdateError ? 'err' : 'ok'}>
      <p>
        {storeUpdateError
          ? storeUpdateError
          : 'A free store update is ready: better security and checkout. Your content stays the same.'}
      </p>
      {storeUpdateAvailable && (
        <button onClick={() => void handleStoreUpdate()} disabled={isUpdatingStore || isDeploying} className="q-btn q-btn-s">
          {isUpdatingStore ? 'Updating…' : 'Update now'}
        </button>
      )}
      <button onClick={() => setStoreUpdateDismissed(true)} aria-label="Close" className="st-ic">
        <X />
      </button>
    </div>
  ) : null

  const liveHref = (deployStatus === 'ready' || draftMode) ? (liveUrl ?? (draftMode ? storeUrl : null)) : null
  const pendingChanges = !!(draftMode && publishState && !publishState.upToDate)
  const busyLive = isDeploying || deployStatus === 'building'
  const publishLabel = pendingPublish ? 'Publishing when ready' : isPublishing || busyLive ? 'Publishing…' : null

  const VersionsMenu = (
    <>
      <div className="st-shut" onClick={() => setShowVersions(false)} />
      <div className="st-menu" data-versions>
        <p className="q-h3">Versions</p>
        {versions.length === 0 ? <p className="st-dim">No versions yet.</p> : (
          <ol>
            {versions.map((v, i) => (
              <li key={v.id}>
                <b>{v.version_no}</b>
                <span title={v.prompt || undefined}>{v.prompt || 'New store'}<small>{timeAgo(v.created_at)}</small></span>
                {i === 0
                  ? <span className="q-tag" data-c="yellow">Now</span>
                  : <button onClick={() => handleRestore(v.id)} className="st-link">Restore</button>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  )

  const TopBar = (
    // Its own layer above the tabs and the store frame (zIndex: 20 in studio.css): the menus open over them.
    <header className="st-top">
      <div className="st-where">
        <Link href="/dashboard" className="st-home" title="Back to your dashboard" aria-label="Back to your dashboard">
          <LogoMark />
        </Link>
        <h1 className="st-name">{projectName}</h1>
        {isDesktop && (
          <div className="st-pop">
            <button
              onClick={() => { const next = !showVersions; setShowVersions(next); if (next) fetchVersions() }}
              aria-expanded={showVersions}
              title="Every version of this store"
              className="q-btn q-btn-gl q-btn-s"
            >
              {latestVersion ? `Version ${latestVersion.version_no}` : 'Versions'}
              <ChevronDown />
            </button>
            {showVersions && VersionsMenu}
          </div>
        )}
      </div>

      <div className="st-acts">
        <div className="q-seg" role="radiogroup" aria-label="What you work on">
          <button role="radio" aria-checked={!adminMode} onClick={() => setAdminMode(false)}>Build</button>
          <button role="radio" aria-checked={adminMode} onClick={() => setAdminMode(true)}>Admin</button>
        </div>

        {isDesktop && (isAgency
          ? <span className="q-tag" data-c="green">Agency</span>
          : <Link href="/billing" className="st-coins" data-long title="Your credits">{balance} credits</Link>)}

        {/* Phone: everything the wide bar shows, in one menu */}
        {!isDesktop && (() => {
          const close = () => { setShowMobileMenu(false); setShowVersions(false) }
          return (
            <div className="st-pop">
              <button
                data-mobile-more
                onClick={() => (showMobileMenu || showVersions ? close() : setShowMobileMenu(true))}
                aria-label="More actions"
                aria-expanded={showMobileMenu}
                className="st-more"
              >
                <MoreHorizontal size={19} />
                {(pendingChanges || buildError) && <span className="st-dot" data-c={buildError ? 'err' : 'new'} />}
              </button>
              {showVersions && !showMobileMenu && VersionsMenu}
              {showMobileMenu && (
                <>
                  <div className="st-shut" onClick={close} />
                  <div data-mobile-menu className="st-menu">
                    {pendingChanges && (
                      <button
                        className="st-item" data-c="go"
                        disabled={isPublishing || busyLive || pendingPublish}
                        onClick={() => { close(); setAdminMode(false); setActiveTab('publish'); void handlePublish() }}
                      >
                        <Rocket /> {publishLabel ?? 'Publish changes'}
                      </button>
                    )}
                    {liveHref ? (
                      <a className="st-item" href={liveHref} target="_blank" rel="noopener noreferrer" onClick={close}>
                        <Globe /> Open the live store <span className="st-dot" />
                      </a>
                    ) : (
                      <button
                        className="st-item" data-c="live"
                        disabled={!hasGeneratedOnce || busyLive}
                        onClick={() => { close(); setAdminMode(false); setActiveTab('logs'); void handleDeploy() }}
                      >
                        <Globe /> {busyLive ? 'Going live…' : 'Go live'}
                      </button>
                    )}
                    <button className="st-item" disabled={!hasGeneratedOnce} onClick={() => { close(); setAdminMode(false); setVisualEdit(true) }}>
                      <PenLine /> Edit visually
                    </button>
                    <button className="st-item" onClick={() => { setShowMobileMenu(false); setShowVersions(true); fetchVersions() }}>
                      <RotateCcw /> Versions
                    </button>
                    <button className="st-item" disabled={!hasGeneratedOnce} onClick={() => { close(); setAdminMode(false); setActiveTab('logs') }}>
                      <Terminal /> Build log {buildError && <span className="st-dot" data-c="err" />}
                    </button>
                    <button className="st-item" disabled={!hasGeneratedOnce || isExporting} onClick={() => { close(); void handleExport(false) }}>
                      <Download /> {isExporting ? 'Exporting…' : 'Export the code (ZIP)'}
                    </button>
                    <a className="st-item" href="/qads" target="_blank" rel="noopener noreferrer" onClick={close}>
                      <Megaphone /> Make an ad
                    </a>
                    <Link className="st-item" href="/billing" onClick={close}>
                      <Coins /> {isAgency ? 'Agency plan' : `${balance} credits`}
                    </Link>
                  </div>
                </>
              )}
            </div>
          )
        })()}

        {isDesktop && (
          <>
            <button
              onClick={() => handleExport(false)}
              disabled={!hasGeneratedOnce || isExporting || isExportingAdmin}
              title="Download the whole code as a ZIP"
              className="q-btn q-btn-gl q-btn-s"
            >
              {isExporting ? 'Exporting…' : 'Export'}
            </button>
            {pendingChanges && (
              <button
                onClick={handlePublish}
                disabled={isPublishing || pendingPublish || busyLive}
                title="Show your latest changes to shoppers"
                className="q-btn q-btn-s"
              >
                {publishLabel ?? 'Publish'}
              </button>
            )}
            {liveHref ? (
              <a href={liveHref} target="_blank" rel="noopener noreferrer" title="Open the live store" className="q-btn q-btn-gl q-btn-s">
                <span className="st-dot" /> Live
              </a>
            ) : (
              <button
                onClick={handleDeploy}
                disabled={!hasGeneratedOnce || busyLive}
                title="Put your store on its address. It takes about 2 minutes."
                className="q-btn q-btn-s"
              >
                {busyLive ? 'Going live…' : 'Go live'}
              </button>
            )}
          </>
        )}
        <UserButton appearance={{ elements: { avatarBox: { width: 34, height: 34 } } }} />
      </div>
    </header>
  )

  const ChatPanel = (
    <>
      <div className="st-talk">
        {messages.length === 0 && (
          <div className="st-hello">
            <Bag size={78} />
            <h2 className="q-h2">{hasGeneratedOnce ? 'Your store is ready.' : 'What do you sell?'}</h2>
            <p>
              {hasGeneratedOnce
                ? 'Tell us what to change: words, colors, products, a new page, anything.'
                : 'Tell us about the brand, the products, the mood and the currency. We write the whole store.'}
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

      <div className="st-say">
        {/* Design by picture or by one word, for code-gen stores (their design changes happen here) */}
        {hasGeneratedOnce && !currentManifest && !isGenerating && visionResult && (
          <div className="st-look">
            <h3 className="q-h3">Colors from your picture</h3>
            <div className="st-colors">
              {Object.entries(visionResult.palette).map(([k, v]) => <i key={k} title={k} style={{ background: v as string }} />)}
            </div>
            <p>{visionResult.reasoning}</p>
            <div className="q-row">
              <button onClick={handleApplyVision} className="q-btn q-btn-s">Use it in the store</button>
              <button onClick={() => setVisionResult(null)} className="q-btn q-btn-gl q-btn-s">No, thanks</button>
            </div>
          </div>
        )}

        {hasGeneratedOnce && !isGenerating && (
          <div className="st-chips" aria-label="Ideas">
            {!currentManifest && (
              <>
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
                <button onClick={() => visionInputRef.current?.click()} disabled={isVisionAnalyzing} title="We read the colors and the mood of a picture. 1 credit." className="q-btn q-btn-gl">
                  <ImageIcon /> {isVisionAnalyzing ? 'Looking at it…' : 'Colors from a picture'}
                </button>
                {[['Accent color', 'Change the accent color to '], ['Fonts', 'Change the fonts to ']].map(([label, prompt]) => (
                  <button key={label} onClick={() => { setInput(prompt); setTimeout(() => textareaRef.current?.focus(), 10) }} className="q-btn q-btn-gl">{label}</button>
                ))}
              </>
            )}
            {QUICK_CHIPS.map(({ label, prompt }) => (
              <button key={label} onClick={() => { setInput(prompt); setTimeout(() => textareaRef.current?.focus(), 10) }} className="q-btn q-btn-gl">{label}</button>
            ))}
          </div>
        )}

        {/* A photo for the store: drop it, say where it goes, send */}
        {hasGeneratedOnce && chatAttachedImage && (
          <div className="st-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={chatAttachedImage.previewUrl} alt="" />
            <span>{chatAttachedImage.uploading ? `Uploading ${chatAttachedImage.name}…` : chatAttachedImage.name}</span>
            <button onClick={clearChatAttachedImage} aria-label="Remove the photo" className="st-ic"><X /></button>
          </div>
        )}

        <div className="st-box">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }}
            disabled={isGenerating}
            aria-label={hasGeneratedOnce ? 'What should change?' : 'Describe your store'}
            placeholder={
              !hasGeneratedOnce
                ? 'Handmade candles, calm and natural, prices in euro…'
                : chatAttachedImage
                  ? 'Say where the photo goes, for example: the big picture on the home page'
                  : 'What should change?'
            }
            rows={3}
          />
          <button
            onClick={() => handleSend()}
            disabled={isGenerating || (!input.trim() && !(chatAttachedImage?.uploadedUrl && !chatAttachedImage.uploading))}
            aria-label="Send"
            className="q-btn st-round"
            style={{ gridArea: '1 / 3' }}
          >
            <ArrowUp />
          </button>
        </div>
        <div className="st-hint">
          {hasGeneratedOnce ? (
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
              <button onClick={() => chatImageInputRef.current?.click()} disabled={isGenerating} className="st-link"><Paperclip size={15} /> Add a photo</button>
              <span>1 credit a change</span>
            </>
          ) : <><span>Enter sends it</span><span>{isAgency ? 'In your plan' : `${CREDIT_COSTS.generate} credits`}</span></>}
        </div>
      </div>
    </>
  )

  const SectionsPanel = (
    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      {!hasGeneratedOnce ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '3rem 1.5rem', gap: 8 }}>
          <Layers size={28} style={{ color: 'var(--q-fg3)' }} />
          <p style={{ fontSize: 16, color: 'var(--q-fg3)', textAlign: 'center' }}>Generate a store first to manage sections.</p>
        </div>
      ) : !currentManifest ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '3rem 1.5rem', gap: 8 }}>
          <Layers size={28} style={{ color: 'var(--q-fg3)' }} />
          <p style={{ fontSize: 16, color: 'var(--q-fg3)', textAlign: 'center' }}>Use the chat to add or rearrange sections — e.g. &quot;add a testimonials section&quot;.</p>
        </div>
      ) : (
        <>
          {/* Header */}
          <div style={{ padding: '10px 14px', borderBottom: '1.5px solid var(--q-line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
            <span style={{ fontSize: 13.5, color: 'var(--q-fg3)' }}>
              {homeSections.length} sections
            </span>
            <button
              onClick={() => setShowSectionPicker(true)}
              className="q-btn q-btn-gl q-btn-s"
            >
              <Plus size={11} /> Add section
            </button>
          </div>

          {/* Section list */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {homeSections.length === 0 ? (
              <div style={{ padding: '2rem 1.5rem', textAlign: 'center' }}>
                <p style={{ fontSize: 15, color: 'var(--q-fg3)' }}>No sections yet.</p>
                <button onClick={() => setShowSectionPicker(true)} className="st-link" style={{ marginTop: 8 }}>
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
                    borderBottom: isDragOver ? '2px solid var(--q-edge)' : '1.5px solid var(--q-line)',
                    opacity: isDraggingThis ? 0.4 : isHidden ? 0.45 : 1,
                    background: isDragOver ? 'var(--q-yellow)' : 'transparent',
                  }}
                >
                  {/* Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 12px 10px 8px' }}>
                    {/* Drag handle */}
                    <span
                      style={{ color: 'var(--q-fg3)', cursor: 'grab', flexShrink: 0, display: 'flex', alignItems: 'center', padding: '0 2px' }}
                      title="Drag to reorder"
                    >
                      <GripVertical size={14} />
                    </span>

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 15, fontWeight: 500, color: isHidden ? 'var(--q-fg3)' : 'var(--q-fg)', margin: 0 }}>
                        {SECTION_LABELS[section.type] ?? section.type}
                      </p>
                      <p style={{ fontSize: 13.5, color: 'var(--q-fg3)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {sectionSummary(section)}
                      </p>
                    </div>

                    {/* Controls */}
                    <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                      {/* Visibility toggle */}
                      <button
                        onClick={() => setHiddenSections(prev => { const next = new Set(prev); if (next.has(i)) next.delete(i); else next.add(i); return next })}
                        title={isHidden ? 'Show section' : 'Hide section'}
                        className="st-ic"
                      >
                        {isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>

                      {/* Edit */}
                      <button
                        onClick={() => {
                          if (isEditingDirect) { setEditingSection(null); setSectionDraft(null); setSectionEditMode(null) }
                          else { setEditingSection(i); setSectionDraft(JSON.parse(JSON.stringify(homeSections[i]))); setSectionEditMode('direct'); setExpandedSection(null); setSectionInput('') }
                        }}
                        className="q-btn q-btn-gl q-btn-s"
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
                        className="q-btn q-btn-gl q-btn-s"
                      >
                        {regeneratingSection === i ? '…' : 'AI'}
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => { if (confirm(`Remove ${SECTION_LABELS[section.type] ?? section.type}?`)) handleDeleteSection(i) }}
                        title="Remove section"
                        className="st-ic"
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
                        <button onClick={handleSectionDirectSave} disabled={isSavingManifest} className="q-btn q-btn-s" style={{ flex: 1 }}>
                          {isSavingManifest ? 'Saving…' : 'Save'}
                        </button>
                        <button onClick={() => { setEditingSection(null); setSectionDraft(null); setSectionEditMode(null) }} className="q-btn q-btn-gl q-btn-s">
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
                        className="q-in" style={{ width: '100%', resize: 'none', boxSizing: 'border-box' }}
                      />
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button onClick={() => handleSectionRegenerate(i, sectionInput)} disabled={isGenerating} className="q-btn q-btn-s" style={{ flex: 1 }}>
                          Regenerate
                        </button>
                        <button onClick={() => { setExpandedSection(null); setSectionInput(''); setSectionEditMode(null) }} className="q-btn q-btn-gl q-btn-s">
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
        ? 'You see every change right away. Shoppers see it once you publish.'
        : 'You see every change right away. Shoppers see it once your store goes live.'}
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
      content: `Code review ${r.undo ? 'took back' : 'applied'} “${r.title}”, saved as draft v${r.versionNo}.${r.deploymentId ? (draftMode ? ' Building a draft; your live store stays unchanged until you click Publish.' : ' Building a draft (~1–2 min).') : ''}`,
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
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg3)', marginBottom: 8 }}>Image → Brand</p>
        <input ref={visionInputRef} type="file" accept={VISION_IMAGE_ACCEPT} style={{ display: 'none' }} onChange={e => {
          const file = e.target.files?.[0]
          if (file) handleVisionAnalyze(file)
          e.target.value = ''
        }} />
        {!visionResult ? (
          <button
            onClick={() => visionInputRef.current?.click()}
            disabled={isVisionAnalyzing}
            className="q-btn q-btn-gl q-btn-s" style={{ width: '100%' }}
          >
            {isVisionAnalyzing ? '✦ Analysing…' : '↑ Upload inspiration photo · 1 credit'}
          </button>
        ) : (
          <div style={{ borderRadius: 18, border: '2px solid var(--q-edge)', background: 'var(--q-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {Object.entries(visionResult.palette).map(([k, v]) => (
                <div key={k} title={`${k}: ${v}`} style={{ width: 22, height: 22, borderRadius: 99, background: v as string, border: '1.5px solid var(--q-edge)', flexShrink: 0 }} />
              ))}
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.5 }}>{visionResult.reasoning}</p>
            <p style={{ fontSize: 13.5, color: 'var(--q-fg)', margin: 0 }}>
              {visionResult.typography.headingFont} + {visionResult.typography.bodyFont} · {visionResult.voice} · {visionResult.radius} radius
            </p>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={handleApplyVision}
                disabled={isSavingManifest}
                className="q-btn q-btn-s" style={{ flex: 1 }}
              >
                Apply to store
              </button>
              <button
                onClick={() => setVisionResult(null)}
                className="q-btn q-btn-gl q-btn-s"
              >
                Discard
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Palette */}
      <section>
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg3)', marginBottom: 10 }}>Palette</p>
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
              style={{ width: 28, height: 28, borderRadius: 14, border: '1.5px solid var(--q-edge)', cursor: 'pointer', padding: 2, background: 'transparent', flexShrink: 0 }}
            />
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 14.5, color: 'var(--q-fg)' }}>{label}</p>
              <p style={{ fontSize: 13, color: 'var(--q-fg3)' }}>{currentManifest.design.palette[key]}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Typography scale */}
      <section>
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg3)', marginBottom: 10 }}>Typography</p>
        <label style={{ fontSize: 14.5, color: 'var(--q-fg3)', display: 'block', marginBottom: 4 }}>Scale</label>
        <select
          value={currentManifest.design.typography.scale}
          onChange={async (e) => {
            const updated: ShopManifest = { ...currentManifest, design: { ...currentManifest.design, typography: { ...currentManifest.design.typography, scale: e.target.value as ShopManifest['design']['typography']['scale'] } } }
            setCurrentManifest(updated)
            await handleSaveManifest(updated, 'Theme: scale')
          }}
          className="q-in" style={{ width: '100%' }}
        >
          {['compact', 'comfortable', 'spacious'].map(v => <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>)}
        </select>
      </section>

      {/* Shape & feel */}
      <section>
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg3)', marginBottom: 10 }}>Shape & Feel</p>
        {([
          { key: 'radius',  label: 'Radius',  opts: ['none', 'sm', 'md', 'lg', 'full'] },
          { key: 'density', label: 'Density', opts: ['tight', 'normal', 'airy'] },
          { key: 'motion',  label: 'Motion',  opts: ['none', 'subtle', 'expressive'] },
        ] as { key: 'radius' | 'density' | 'motion'; label: string; opts: string[] }[]).map(({ key, label, opts }) => (
          <div key={key} style={{ marginBottom: 10 }}>
            <label style={{ fontSize: 14.5, color: 'var(--q-fg3)', display: 'block', marginBottom: 4 }}>{label}</label>
            <select
              value={currentManifest.design[key]}
              onChange={async (e) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const updated: ShopManifest = { ...currentManifest, design: { ...currentManifest.design, [key]: e.target.value as any } }
                setCurrentManifest(updated)
                await handleSaveManifest(updated, `Theme: ${key}`)
              }}
              className="q-in" style={{ width: '100%' }}
            >
              {opts.map(v => <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>)}
            </select>
          </div>
        ))}
      </section>

      {isSavingManifest && (
        <p style={{ fontSize: 13.5, color: 'var(--q-fg3)', textAlign: 'center', marginTop: 4 }}>Saving…</p>
      )}
    </div>
  ) : hasGeneratedOnce ? (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 1.5rem' }}>
      <p style={{ fontSize: 14.5, color: 'var(--q-fg3)' }}>Use the chat to change design — e.g. &ldquo;change accent to blue&rdquo; or &ldquo;use a minimal font&rdquo;.</p>
    </div>
  ) : (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <p style={{ fontSize: 14.5, color: 'var(--q-fg3)' }}>Generate a store to unlock Theme controls.</p>
    </div>
  )

  // Hosting, offered where the free month can't be used again
  const HostingOffer = (
    <div className="q-note" data-c="warn">
      <p style={{ margin: '0 0 10px' }}>{trialUsedText}</p>
      <div className="q-row" style={{ justifyContent: 'flex-start' }}>
        <button onClick={() => handleHostingSubscribe('year')} disabled={isSubscribing} className="q-btn q-btn-s">{isSubscribing ? '…' : '$99 a year'}</button>
        <button onClick={() => handleHostingSubscribe('month')} disabled={isSubscribing} className="q-btn q-btn-gl q-btn-s">{isSubscribing ? '…' : '$9.99 a month'}</button>
      </div>
    </div>
  )

  // „Published“ from before says nothing about changes made since.
  const noteNow = publishNote && (publishNote.bad || !pendingChanges || pendingPublish) ? publishNote : null

  const PublishPanel = (
    <>
    <div className="st-cards">
      {/* ── Changes that wait for Publish ── */}
      {(pendingChanges || noteNow) && (
        <section className="st-card" data-c="yellow">
          <h3 className="q-h3">{noteNow?.bad ? 'It did not go live' : pendingChanges ? 'Your latest changes wait here' : isDeploying ? 'Going live…' : 'All your changes are live'}</h3>
          {pendingChanges && publishState?.live?.versionNo && publishState.latest && (
            <p className="st-dim">Shoppers still see version {publishState.live.versionNo}. Your latest is version {publishState.latest.versionNo}.</p>
          )}
          {noteNow && <p role="status" className="q-note" data-c={noteNow.bad ? 'err' : 'ok'}>{noteNow.text}</p>}
          {pendingChanges && (
            <button onClick={handlePublish} disabled={isPublishing || pendingPublish || busyLive} className="q-btn" style={{ justifySelf: 'start' }}>{publishLabel ?? 'Publish the changes'}</button>
          )}
        </section>
      )}

      {/* ── Is it live? ── */}
      {(deployStatus === 'ready' || (liveDeployment?.domain && liveDeployment?.status === 'ready')) && liveUrl ? (
        <section className="st-card" data-c="green">
          <h3 className="q-h3">Your store is live</h3>
          <p className="st-addr">{liveDomain ?? liveUrl}</p>
          <div className="st-acts3">
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" className={pendingChanges ? 'q-btn q-btn-gl q-btn-s' : 'q-btn q-btn-s'}>Open it</a>
            <button onClick={() => void copyText('publish', liveUrl ?? '')} className="q-btn q-btn-gl q-btn-s">{copyLabel('publish', 'Copy link')}</button>
            <button onClick={handleDeploy} disabled={isDeploying} title="Build the live store again. It is part of your hosting." className="q-btn q-btn-gl q-btn-s">
              {isDeploying ? 'Building…' : 'Rebuild'}
            </button>
          </div>
        </section>
      ) : deployStatus === 'building' || (liveDeployment?.domain && liveDeployment?.status === 'building') ? (
        <section className="st-card" data-c="yellow">
          <h3 className="q-h3">Going live…</h3>
          <p className="st-dim">It takes a minute or two.{liveDeployment?.domain ? ` The address will be ${liveDeployment.domain}.` : ''}</p>
        </section>
      ) : (
        <section className="st-card" data-c="yellow">
          <h3 className="q-h3">Put your store online</h3>
          <p className="st-dim">
            It gets its own address right away and costs no credits. Until then only you see it, here in the Studio.
            {!hostingInfo.subscribed && !hostingInfo.trialEndsAt && !trialUsedElsewhere && ' The first launch starts 30 days of free hosting.'}
          </p>
          {trialUsedElsewhere && HostingOffer}
          {hasGeneratedOnce
            ? <button onClick={handleDeploy} disabled={isDeploying || !checklistAllOk} className="q-btn">{isDeploying ? 'Going live…' : checklistAllOk ? 'Go live' : 'Finish the list below first'}</button>
            : <p className="st-dim">Describe your store in the chat first.</p>}
        </section>
      )}

      {/* ── What is still missing (stores made from a manifest) ── */}
      {publishChecklist.length > 0 && (
        <section className="st-card">
          <h3 className="q-h3">{checklistAllOk ? 'Everything is ready' : 'Before you go live'}</h3>
          <ul className="st-todo">
            {publishChecklist.map((item) => {
              // Products are fixed here in the Studio, the rest in Admin, Settings.
              const builderFix: Record<string, DesktopTab | undefined> = { products: 'products', product_images: 'products' }
              const settingsFix: Record<string, typeof settingsTab | undefined> = { merchant: 'business', legal: 'business', payment: 'payments', shipping: 'shipping' }
              const builderMode = builderFix[item.id]
              const settingsMode = settingsFix[item.id]
              return (
                <li key={item.id} data-ok={item.ok || undefined}>
                  <i>{item.ok ? <Check /> : null}</i>
                  <span>{item.label}</span>
                  {!item.ok && builderMode && <button onClick={() => { setDesktopTab(builderMode); setActiveTab(builderMode) }} className="st-link">Do it</button>}
                  {!item.ok && settingsMode && <button onClick={() => { setSettingsTab(settingsMode); setAdminTab('settings'); setAdminMode(true) }} className="st-link">Do it</button>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* ── Domain: buy one or connect your own ── */}
      <section className="st-card">
        <h3 className="q-h3">Your own domain</h3>
        <form className="st-ask" onSubmit={e => { e.preventDefault(); handleDomainSearch() }}>
          <label className="q-field">Find a new one<input value={domainQuery} onChange={e => setDomainQuery(e.target.value)} placeholder="mystorename" className="q-in" /></label>
          <button type="submit" disabled={domainSearching || !domainQuery.trim()} className="q-btn q-btn-gl q-btn-s">{domainSearching ? 'Searching…' : 'Search'}</button>
        </form>

        {/* Always say what came back: an error, nothing free, or the list */}
        {domainSearchError
          ? <p className="q-note" data-c="err">{domainSearchError}</p>
          : domainSearched && !domainSearching && domainResults.length === 0
            ? <p className="q-note">Nothing free for {domainQuery}. Try another name.</p>
            : null}
        {domainResults.length > 0 && (
          <ul className="st-rows">
            {domainResults.map(r => (
              <li key={r.domain} data-off={!r.available || undefined}>
                <b>{r.domain}</b>
                {r.available
                  ? <><span>${r.price.toFixed(2)} a year</span><button onClick={() => handleDomainBuy(r.domain, r.price)} disabled={domainPurchasing} className="q-btn q-btn-s">Buy</button></>
                  : <span>Taken</span>}
              </li>
            ))}
          </ul>
        )}

        {/* Domains of THIS store, then the account's domains that no store uses yet (2026-08-21: never mixed). */}
        {ownedDomains.some(d => d.project_id === projectId) && (
          <ul className="st-rows">
            {ownedDomains.filter(d => d.project_id === projectId).map(d => (
              <li key={d.id}>
                <b>{d.domain}</b>
                <span className="q-tag" data-c={d.status === 'active' ? 'green' : d.status === 'pending' ? 'yellow' : 'peach'}>{d.dns_verified ? 'Connected' : d.status}</span>
              </li>
            ))}
          </ul>
        )}
        {ownedDomains.some(d => !d.project_id) && (
          <>
            <p className="st-lab">Yours, not used yet</p>
            <ul className="st-rows">
              {ownedDomains.filter(d => !d.project_id).map(d => (
                <li key={d.id}>
                  <b>{d.domain}</b>
                  <button onClick={() => handleDomainAssign(d.id)} disabled={domainAssigning === d.id} className="q-btn q-btn-gl q-btn-s">{domainAssigning === d.id ? 'Connecting…' : 'Connect'}</button>
                </li>
              ))}
            </ul>
          </>
        )}

        <form className="st-ask" onSubmit={e => { e.preventDefault(); handleDomainConnect() }}>
          <label className="q-field">Connect one you have<input value={domainConnectInput} onChange={e => setDomainConnectInput(e.target.value)} placeholder="yourstore.com" className="q-in" /></label>
          <button type="submit" disabled={domainConnecting || !domainConnectInput.trim()} className="q-btn q-btn-gl q-btn-s">{domainConnecting ? 'Connecting…' : 'Connect'}</button>
        </form>
        {domainConnectResult && (
          <div className="q-note" data-c="warn">
            <b>Add this record where you bought the domain:</b>
            <pre className="st-code">{domainConnectResult.instructions}</pre>
            <button onClick={() => void copyText('dns', domainConnectResult!.dnsValue)} className="st-link">{copyLabel('dns', 'Copy the value')}</button>
          </div>
        )}
      </section>

      {/* ── Export (payouts and hosting are in Admin, Settings) ── */}
      <section className="st-card">
        <h3 className="q-h3">Take the code with you</h3>
        <p className="st-dim">The whole store as a Next.js project. It runs anywhere and you pay for it once.</p>
        <div className="st-acts2">
          <button onClick={() => handleExport(false)} disabled={!hasGeneratedOnce || isExporting} className="q-btn q-btn-gl q-btn-s">
            {isExporting ? 'Exporting…' : `Store, ${CREDIT_COSTS.export} credits`}
          </button>
          <button onClick={() => handleExport(true)} disabled={!hasGeneratedOnce || isExportingAdmin} className="q-btn q-btn-gl q-btn-s">
            {isExportingAdmin ? 'Exporting…' : 'With the admin'}
          </button>
        </div>
      </section>
    </div>

    {/* Who the domain will belong to: asked before every purchase, nothing is charged yet */}
    {pendingBuyDomain && (
      <div className="st-over" onClick={e => { if (e.target === e.currentTarget && !domainPurchasing) setPendingBuyDomain(null) }}>
        <div className="st-sheet">
          <DomainRegistrantForm
            domain={pendingBuyDomain.domain}
            price={pendingBuyDomain.price}
            submitting={domainPurchasing}
            onCancel={() => setPendingBuyDomain(null)}
            onSubmit={handleConfirmDomainPurchase}
          />
        </div>
      </div>
    )}
    </>
  )


  const DEVICE_WIDTHS: Record<'desktop' | 'tablet' | 'mobile', number | null> = {
    desktop: null, tablet: 768, mobile: 390,
  }

  // ── Logs Panel ────────────────────────────────────────────────────────────────
  // The store or its build log: one switch in the head of the right pane
  const PaneSwitch = isDesktop && hasGeneratedOnce ? (
    <div className="q-seg" role="radiogroup" aria-label="What to show">
      <button role="radio" aria-checked={rightPanel === 'preview'} onClick={() => setRightPanel('preview')}>Store</button>
      <button role="radio" aria-checked={rightPanel === 'logs'} onClick={() => setRightPanel('logs')}>
        Build log {buildError && <span className="st-dot" data-c="err" />}
      </button>
    </div>
  ) : null

  const LogsPane = (
    <div className="st-col">
      <div className="st-tools">
        <div>
          {PaneSwitch ?? <h2 className="q-h3">Build log</h2>}
          {logEventSourceRef.current && <span className="q-tag" data-c="yellow">Building now</span>}
        </div>
        <button onClick={() => setDeployLogs([])} className="st-link">Clear</button>
      </div>

      <div className="st-log">
        {deployLogs.length === 0 ? (
          <p className="st-dim">Nothing here yet. The log starts with the next build.</p>
        ) : (
          deployLogs.map((line, i) => (
            <div key={i} data-err={line.type === 'stderr' || line.text.includes('Error') || line.text.includes('error') || undefined}>
              {line.text}
            </div>
          ))
        )}
        <div ref={logsEndRef} />
      </div>

      {buildError && (
        <div className="q-note" data-c="err" style={{ margin: '0 14px 14px', flexShrink: 0 }}>
          <h3 className="q-h3">The store did not build</h3>
          <p style={{ margin: '5px 0 0', wordBreak: 'break-all' }}>{buildError.filePath}{buildError.line ? `, line ${buildError.line}` : ''}</p>
          <p style={{ margin: '2px 0 12px' }}>{buildError.message}</p>
          <button onClick={handleFix} disabled={isFixing} className="q-btn q-btn-s">
            <Wrench /> {isFixing ? 'Fixing…' : 'Fix it for free'}
          </button>
        </div>
      )}
      {isFixing && (
        <p className="st-strip" style={{ margin: 0, borderTop: '2px solid var(--q-edge)', borderBottom: 0 }}>
          We are fixing it, try {Math.min(autoFixAttempts + 1, MAX_AUTO_FIX)} of {MAX_AUTO_FIX}…
        </p>
      )}
      {!isFixing && (autoFixAttempts >= MAX_AUTO_FIX || autoFixGaveUp) && buildError && (
        <p className="st-strip" data-c="err" style={{ margin: 0, borderTop: '2px solid var(--q-edge)', borderBottom: 0 }}>
          {autoFixAttempts >= MAX_AUTO_FIX ? `We tried ${MAX_AUTO_FIX} times and it still does not build` : 'We stopped fixing it'}
          {autoFixRefund?.status === 'pending'
            ? '. We are checking whether your credits can be returned…'
            : autoFixRefund?.status === 'refunded'
              ? `. ${autoFixRefund.credits} credit${autoFixRefund.credits > 1 ? 's are' : ' is'} back on your account.`
              : autoFixRefund?.status === 'not_refunded'
                ? `. ${autoFixRefund.message}`
                : '.'}
          {' '}Describe the problem in the chat.
        </p>
      )}
    </div>
  )

  // ── Preview Pane ──────────────────────────────────────────────────────────────
  const PreviewPane = (
    <div className="st-col">
      <div className="st-tools">
        <div>
          {PaneSwitch}
          <div className="q-seg" role="radiogroup" aria-label="Screen size">
            {([
              { id: 'desktop', icon: Monitor, name: 'Computer'  },
              { id: 'tablet',  icon: Tablet, name: 'Tablet'   },
              { id: 'mobile',  icon: Smartphone, name: 'Phone' },
            ] as { id: typeof previewDevice; icon: React.ElementType; name: string }[]).map(({ id, icon: Icon, name }) => (
              <button key={id} role="radio" aria-checked={previewDevice === id} aria-label={name} title={name} onClick={() => setPreviewDevice(id)}>
                <Icon size={17} />
              </button>
            ))}
          </div>
        </div>

        <div>
          {previewUrl && isDesktop && <span className="st-url">{previewUrl.replace('https://', '')}</span>}
          {draftMode && publishState && previewUrl && (
            <span
              className="q-tag" data-c={publishState.upToDate ? 'green' : 'yellow'}
              title={publishState.upToDate ? 'This is what shoppers see.' : 'Shoppers still see the published version.'}
            >
              {publishState.upToDate ? 'Live' : 'Draft'}
            </span>
          )}
          {previewUrl && (
            <a href={previewUrl} target="_blank" rel="noopener noreferrer" title="Open in a new tab" aria-label="Open in a new tab" className="st-ic">
              <ExternalLink />
            </a>
          )}
          {hasGeneratedOnce && (
            <button
              data-edit-visually
              onClick={() => setVisualEdit(true)}
              title="Click anything in your store and change it"
              className="q-btn q-btn-gl q-btn-s"
            >
              <PenLine /> {isDesktop ? 'Edit visually' : 'Edit'}
            </button>
          )}
        </div>
      </div>

      {/* A store that is not live yet: its draft shows below, one click puts it on its address */}
      {hasGeneratedOnce && !isDeploying && deployStatus !== 'ready' && deployStatus !== 'building' && (showPushToLive || !everLive) && (
        <div data-qlive-bar className="st-strip" data-c="ok">
          <p>Only you see this draft. Its address will be <b>{storeUrl?.replace('https://', '') ?? 'ready with the first launch'}</b>.</p>
          <button onClick={handleDeploy} disabled={isDeploying} title="It takes about 2 minutes" className="q-btn q-btn-s">Go live</button>
        </div>
      )}

      <div className="st-stage">
        {!previewUrl ? (
          <div className="st-wait">
            <Bag size={92} />
            <p>{hasGeneratedOnce ? 'This store has no build yet.' : 'Your store will show here.'}</p>
            {hasGeneratedOnce && <button onClick={() => triggerRedeploy()} className="q-btn q-btn-s">Build it</button>}
          </div>
        ) : !previewReady ? (
          (() => {
            // Real state, never a made-up progress (fix 2026-08-18): each step reads the build's own stage.
            const stage = logStreamStage
            const failed = stage === 'timeout' || stage === 'error'
            const steps: { label: string; state: 'done' | 'now' | 'err' | 'todo' }[] = [
              { label: 'The code is written', state: hasGeneratedOnce ? 'done' : 'todo' },
              { label: 'Sent to the server', state: stage === 'building' || stage === 'ready' ? 'done' : stage === 'pushed' ? 'now' : 'todo' },
              { label: failed ? 'The build failed' : 'Building the store', state: failed ? 'err' : stage === 'ready' ? 'done' : stage === 'building' ? 'now' : 'todo' },
            ]
            return (
              <div className="st-wait">
                <Bag size={92} />
                <ol className="st-steps">
                  {steps.map(({ label, state }) => (
                    <li key={label} data-s={state}><i>{state === 'done' ? <Check /> : state === 'err' ? <X /> : null}</i>{label}</li>
                  ))}
                </ol>
                <p>
                  {stage === 'timeout'
                    ? 'The server never answered. Please build it once more.'
                    : failed
                      ? 'Describe the problem in the chat, or build it once more.'
                      : 'It usually takes 1 to 2 minutes.'}
                </p>
                {failed && <button onClick={() => triggerRedeploy()} className="q-btn q-btn-s">Build it again</button>}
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
            borderRadius: previewDevice === 'tablet' ? 30 : 44,
            overflow: 'hidden',
            border: `${previewDevice === 'tablet' ? 12 : 10}px solid var(--q-edge)`,
            boxShadow: 'var(--q-lift)',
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
          <div className="st-veil">
            <div className="st-wait q-wait">
              <Bag size={92} />
              <p>Putting it together…</p>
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

  const INSIGHT_SEVERITY: Record<InsightCard['severity'], { c: string; label: string }> = {
    good:       { c: 'green',  label: 'Works well' },
    suggestion: { c: 'blue',   label: 'Idea' },
    warning:    { c: 'yellow', label: 'Look at this' },
  }
  const money = (amount: number, cur: string) => `${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${cur}`
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  const loadingRows = <div className="st-ghosts" aria-label="Loading">{[1, 2, 3].map(i => <i key={i} />)}</div>
  const copyStoreLink = (id: string) => void copyText(id, liveUrl ?? '')

  const AdminInsights = (
    <div className="st-page">
      <header>
        <div>
          <h1 className="q-h1">Insights</h1>
          <p className="q-sub">{insightsUpdatedAt ? `Last look ${new Date(insightsUpdatedAt).toLocaleString('en-GB')}` : 'What we would change in your store, and why.'}</p>
        </div>
        {insightCards && insightCards.length > 0 && (
          <button onClick={handleInsightsRefresh} disabled={insightsRefreshing} className="q-btn q-btn-gl">
            {insightsRefreshing ? 'Looking…' : 'Look again, 1 credit'}
          </button>
        )}
      </header>

      {insightsError && <p className="q-note" data-c="err">{insightsError}</p>}

      {(!insightCards || insightCards.length === 0) ? (
        <section className="st-card">
          <div className={insightsRefreshing ? 'q-empty q-wait' : 'q-empty'}>
            <Bag size={110} color="yellow" />
            <h2 className="q-h2">{insightsRefreshing ? 'Reading your store…' : 'What could sell better?'}</h2>
            <p className="q-sub" style={{ maxWidth: '46ch' }}>We go through your photos, words, prices and sales and tell you what to change first.</p>
            {!insightsRefreshing && <button onClick={handleInsightsRefresh} className="q-btn">Look at my store, 1 credit</button>}
          </div>
        </section>
      ) : (['finance', 'ux'] as const).map(cat => {
        const cards = insightCards.filter(c => c.category === cat)
        if (cards.length === 0) return null
        return (
          <section key={cat} className="st-group">
            <h2 className="q-h2">{cat === 'finance' ? 'Prices and money' : 'How the store works'}</h2>
            <div className="st-pair">
              {cards.map((c, i) => (
                <article key={i} className="st-card">
                  <span className="q-tag" data-c={INSIGHT_SEVERITY[c.severity].c}>{INSIGHT_SEVERITY[c.severity].label}</span>
                  <h3 className="q-h3">{c.title}</h3>
                  <p className="st-dim">{c.body}</p>
                </article>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )

  const AdminDashboard = (
    <div className="st-page">
      <header>
        <div>
          <h1 className="q-h1">{projectName}</h1>
          <p className="q-sub">{liveUrl ? (liveDomain ?? liveUrl) : 'Only you see this store so far.'}</p>
        </div>
        {liveUrl ? (
          <div className="q-row">
            <button onClick={() => copyStoreLink('home')} className="q-btn q-btn-gl">{copyLabel('home', 'Copy link')}</button>
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="q-btn">Open the store</a>
          </div>
        ) : <button onClick={() => { setAdminMode(false); setDesktopTab('publish'); setActiveTab('publish') }} className="q-btn">Go live</button>}
      </header>

      <div className="st-nums">
        {[
          { label: 'Paid sales', value: money(storeOrderRevenue || orderRevenue, currency), c: 'green' },
          { label: 'Orders', value: String(storeOrders.length || orders.length), c: 'yellow' },
          { label: 'Customers', value: String(customers.length || new Set(storeOrders.map((o) => o.customerEmail?.toLowerCase())).size), c: 'pink' },
          { label: 'Products', value: String(currentManifest ? productCount : codeProducts?.length ?? 0), c: 'blue' },
        ].map(({ label, value, c }) => <div key={label} data-c={c}><span>{label}</span><b>{value}</b></div>)}
      </div>

      <div className="st-split">
        <div className="st-stack">
          <RevenueChart projectId={projectId} />
          {liveUrl && storeOrders.length === 0 && orders.length === 0 && !ordersError && (
            <section className="st-card" data-c="yellow">
              <h2 className="q-h3">No orders yet</h2>
              <p className="st-dim">Send the link to the first people. Orders show here by themselves.</p>
              <button onClick={() => copyStoreLink('first')} className="q-btn q-btn-gl q-btn-s" style={{ justifySelf: 'start' }}>{copyLabel('first', 'Copy the store’s link')}</button>
            </section>
          )}
          <section className="st-card">
            <div className="q-row">
              <h2 className="q-h3">Hosting</h2>
              {hostingInfo.subscribed
                ? <span className="q-tag" data-c="green">Paid</span>
                : hostingInfo.trialEndsAt && !trialUsedElsewhere
                  ? <span className="q-tag" data-c={trialExpired ? 'peach' : 'yellow'}>{hostingInfo.suspendedAt ? 'Paused' : trialExpired ? 'Free month ended' : `${trialDaysLeft} day${trialDaysLeft !== 1 ? 's' : ''} free`}</span>
                  : null}
            </div>
            <p className="st-dim">{hostingInfo.subscribed ? 'Your store runs and renews by itself.' : trialUsedElsewhere ? trialUsedText : hostingInfo.trialEndsAt ? 'Keep the store online with $9.99 a month or $99 a year.' : 'The first month is free. It starts when the store goes live.'}</p>
            {showSubscribeOptions && (
              <div className="q-row" style={{ justifyContent: 'flex-start' }}>
                <button onClick={() => handleHostingSubscribe('year')} disabled={isSubscribing} className="q-btn q-btn-s">{isSubscribing ? '…' : '$99 a year'}</button>
                <button onClick={() => handleHostingSubscribe('month')} disabled={isSubscribing} className="q-btn q-btn-gl q-btn-s">{isSubscribing ? '…' : '$9.99 a month'}</button>
              </div>
            )}
          </section>
        </div>

        <section className="st-card">
          <div className="q-row">
            <h2 className="q-h2">Ready to sell?</h2>
            {healthData && <span className="q-tag" data-c={healthData.score === 100 ? 'green' : 'yellow'}>{healthData.items.filter(i => i.done).length} of {healthData.items.length}</span>}
          </div>
          {!healthData ? loadingRows : (
            <>
              <ul className="st-todo" data-lines>
                {healthData.items.map(item => (
                  <li key={item.id} data-ok={item.done || undefined}>
                    <i>{item.done ? <Check /> : null}</i>
                    <span><b>{item.label}</b>{item.detail}</span>
                    {!item.done && item.actionTarget && (
                      <button onClick={() => handleHealthAction(item.actionTarget!)} aria-label={`${item.actionLabel}: ${item.label}`} className="q-btn q-btn-gl q-btn-s">{item.actionLabel}</button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  )

  const AdminOrders = (
    <div className="st-page">
      <header>
        <div>
          <h1 className="q-h1">Orders</h1>
          <p className="q-sub">{storeOrders.length > 0 ? `${storeOrders.length} orders, ${money(storeOrderRevenue, currency)} paid` : 'Everything people bought in your store.'}</p>
        </div>
        <div className="q-row">
          <div className="q-seg" role="radiogroup" aria-label="Which orders">
            {[
              { id: 'store' as const, label: 'All orders' },
              { id: 'stripe' as const, label: 'Your own Stripe' },
            ].map(({ id, label }) => (
              <button
                key={id}
                role="radio"
                aria-checked={ordersTab === id}
                onClick={() => {
                  setOrdersTab(id)
                  if (id === 'store' && storeOrders.length === 0) handleLoadStoreOrders()
                  if (id === 'stripe' && orders.length === 0 && !ordersError) handleLoadOrders()
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <button onClick={ordersTab === 'store' ? handleLoadStoreOrders : handleLoadOrders} title="Load again" aria-label="Load again" className="st-ic"><RefreshCw /></button>
        </div>
      </header>

      {ordersTab === 'store' ? (
        // every order of the store: card, gateways, bank transfer, cash on delivery
        isLoadingStoreOrders ? loadingRows : storeOrders.length === 0 ? (
          <section className="st-card"><div className="q-empty">
            <Bag size={110} color="pink" />
            <h2 className="q-h2">No orders yet.</h2>
            <p className="q-sub" style={{ maxWidth: '44ch' }}>Card, bank transfer or cash on delivery: every order shows here by itself.</p>
            {liveUrl && <button onClick={() => copyStoreLink('orders')} className="q-btn q-btn-gl">{copyLabel('orders', 'Copy the store’s link')}</button>}
          </div></section>
        ) : (
          <div className="st-orders">
            {storeOrders.map((o) => {
              const isZasilkovna = o.shippingMethod === 'zasilkovna'
              const shipped = o.status === 'shipped'
              const paid = o.paymentStatus === 'paid'
              // A gateway's test mode sends 'test_paid': never real money.
              const testPaid = o.paymentStatus === 'test_paid'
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
                <article key={o.id} className="st-card">
                  <div className="st-order">
                    <div>
                      <b>{o.customerName !== '—' ? o.customerName : o.customerEmail}</b>
                      <p>{o.customerName !== '—' && <>{o.customerEmail}<br /></>}Order {o.orderNumber}, {day(o.createdAt)}</p>
                    </div>
                    <strong>{money(o.amount, o.currency)}</strong>
                  </div>
                  <div className="st-chips">
                    <span className="q-tag" data-c={paid ? 'green' : 'yellow'}>{paid ? 'Paid' : testPaid ? 'Test, not real money' : o.paymentStatus}</span>
                    <span className="q-tag">{PAID_BY[o.paymentMethod] ?? o.paymentMethod}</span>
                    {isZasilkovna && (
                      <span className="q-tag" data-c="pink">
                        {o.zasilkovnaBranchCountry && o.zasilkovnaBranchCountry !== 'cz' ? `Packeta ${o.zasilkovnaBranchCountry.toUpperCase()}` : 'Packeta'}
                        {o.zasilkovnaBranchId ? `, point ${o.zasilkovnaBranchId}` : ''}
                      </span>
                    )}
                    {shipped && <span className="q-tag" data-c="blue">Shipped</span>}
                  </div>

                  {shipErr && !(shipped || tracking) && <p className="q-note" data-c="err">{shipErr}</p>}
                  <div className="st-ship">
                    {shipped || tracking ? (
                      <>
                        {tracking && <span>Parcel {tracking}</span>}
                        {trackUrl && <a href={trackUrl} target="_blank" rel="noopener noreferrer" className="q-link">Where is it?</a>}
                        {label && <button onClick={() => downloadLabelPdf(`${label.prefix}-${o.orderNumber}.pdf`, label.base64)} className="q-btn q-btn-gl q-btn-s">Label (PDF)</button>}
                      </>
                    ) : byrdRef ? (
                      <>
                        <span>byrd warehouse: {byrdStatus}, {byrdRef}</span>
                        <button onClick={() => handleRefreshByrd(o.id)} disabled={refreshingByrd === o.id} title="Ask byrd for the status and the tracking number" className="q-btn q-btn-gl q-btn-s">
                          {refreshingByrd === o.id ? 'Asking…' : 'Check again'}
                        </button>
                      </>
                    ) : (
                      <>
                        <select
                          value={carrier}
                          aria-label="Carrier"
                          onChange={e => setShipmentCarrier(p => ({ ...p, [o.id]: e.target.value as 'packeta' | 'dhl' | 'gls' | 'byrd' }))}
                          className="q-in"
                        >
                          <option value="packeta" disabled={!o.zasilkovnaBranchId}>Packeta{!o.zasilkovnaBranchId ? ' (no pickup point)' : ''}</option>
                          <option value="dhl">DHL Express</option>
                          <option value="gls">GLS</option>
                          <option value="byrd" disabled={!hasByrdApiKey || !hasByrdApiSecret}>byrd warehouse{!hasByrdApiKey || !hasByrdApiSecret ? ' (not set up)' : ''}</option>
                        </select>
                        {carrier !== 'gls' && carrier !== 'byrd' && (
                          <input
                            type="number" min="0.1" step="0.1" placeholder="kg"
                            value={shipmentWeights[o.id] ?? ''}
                            onChange={e => setShipmentWeights(p => ({ ...p, [o.id]: e.target.value }))}
                            aria-label="Weight in kilograms"
                            className="q-in" style={{ width: 74 }}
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
                          title={!paid ? 'The order must be paid first' : undefined}
                          className="q-btn q-btn-s"
                        >
                          {creatingAny ? 'One moment…' : shipErr ? 'Try again' : carrier === 'byrd' ? 'Send to byrd' : 'Create the parcel'}
                        </button>
                      </>
                    )}
                    {o.invoiceUrl && <a href={o.invoiceUrl} target="_blank" rel="noopener noreferrer" className="q-link" style={{ marginLeft: 'auto' }}>Invoice</a>}
                  </div>
                </article>
              )
            })}
          </div>
        )
      ) : ordersError === 'no_key' ? (
        // Card payments run through our managed Stripe account (Settings, Payments): there is no key to
        // add, this view only has data for a project with a connected Stripe account of its own.
        <section className="st-card"><div className="q-empty">
          <h2 className="q-h2">No Stripe account of yours.</h2>
          <p className="q-sub" style={{ maxWidth: '46ch' }}>We take the card payments for you, so there is nothing to set up. You find them under All orders.</p>
          <button onClick={() => setOrdersTab('store')} className="q-btn q-btn-gl">Show all orders</button>
        </div></section>
      ) : isLoadingOrders ? loadingRows : ordersError ? (
        <div className="q-note q-row" data-c="err"><span>{ordersError}</span><button onClick={handleLoadOrders} className="q-btn q-btn-gl q-btn-s">Try again</button></div>
      ) : orders.length === 0 ? (
        <section className="st-card"><div className="q-empty">
          <Bag size={110} color="pink" />
          <h2 className="q-h2">No orders yet.</h2>
          {liveUrl && <button onClick={() => copyStoreLink('orders')} className="q-btn q-btn-gl">{copyLabel('orders', 'Copy the store’s link')}</button>}
        </div></section>
      ) : (
        <section className="st-card st-wide">
          <table className="q-table">
            <thead><tr>{['Customer', 'Items', 'Amount', 'Date'].map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {orders.map(o => (
                <tr key={o.id}>
                  <td><b>{o.customerName !== '—' ? o.customerName : o.customerEmail}</b>{o.customerName !== '—' && <><br />{o.customerEmail}</>}</td>
                  <td>{o.items.map(i => `${i.qty}× ${i.name}`).join(', ')}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{money(o.amount, o.currency)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{day(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )

  const AdminCustomers = (
    <div className="st-page">
      <header>
        <div>
          <h1 className="q-h1">Customers</h1>
          <p className="q-sub">{customers.length > 0 ? `${customers.length} ${customers.length === 1 ? 'person' : 'people'} bought from you` : 'Everyone who bought from you.'}</p>
        </div>
        <div className="q-row">
          {customers.length > 0 && <button onClick={exportCustomersCsv} className="q-btn q-btn-gl">Download as CSV</button>}
          <button onClick={handleLoadCustomers} disabled={isLoadingCustomers} title="Load again" aria-label="Load again" className="st-ic"><RefreshCw /></button>
        </div>
      </header>

      {isLoadingCustomers ? loadingRows : customers.length === 0 ? (
        <section className="st-card"><div className="q-empty">
          <Bag size={110} color="green" />
          <h2 className="q-h2">Nobody yet.</h2>
          <p className="q-sub">They show here with the first order.</p>
        </div></section>
      ) : (
        <section className="st-card" style={{ padding: '4px 0' }}>
          <ul className="st-people">
            {customers.map((c) => (
              <li key={c.email}>
                <i>{(c.name || c.email).charAt(0).toUpperCase()}</i>
                <div><b>{c.name || c.email}</b><p>{c.name ? c.email : ''}{c.phone ? `${c.name ? ', ' : ''}${c.phone}` : ''}</p></div>
                <div><b>{money(c.totalSpent, c.currency)}</b><p>{c.orderCount} order{c.orderCount !== 1 ? 's' : ''}, last {day(c.lastOrderAt)}</p></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )

  const ADMIN_SETTINGS_TABS: { id: typeof settingsTab; label: string }[] = [
    { id: 'business', label: 'Your business' },
    { id: 'payments', label: 'Payments' },
    { id: 'shipping', label: 'Shipping' },
    { id: 'domain', label: 'Domain and hosting' },
    { id: 'market', label: 'Market and languages' },
    { id: 'emails', label: 'E-mails' },
    { id: 'tracking', label: 'Ads & tracking' },
    { id: 'payout', label: 'Payouts' },
  ]

  // A carrier's keys: they are stored encrypted, only "saved" is ever shown back.
  const secretField = (name: string, saved: boolean, value: string, onChange: (v: string) => void, placeholder: string, secret = false) => (
    <label className="q-field">
      <span>{name} {saved && <em className="st-saved">saved</em>}</span>
      <input type={secret ? 'password' : 'text'} autoComplete="off" value={value} onChange={e => onChange(e.target.value)} placeholder={saved ? '••••••••••••' : placeholder} className="q-in" />
    </label>
  )
  const carrierCard = (name: string, text: React.ReactNode, ready: boolean, fields: React.ReactNode, save: { run: () => void; busy: boolean; off: boolean }) => (
    <section className="st-card">
      <div className="q-row"><h2 className="q-h3">{name}</h2>{ready && <span className="q-tag" data-c="green">Works</span>}</div>
      <p className="st-dim">{text}</p>
      {fields}
      <button onClick={save.run} disabled={save.busy || save.off} className="q-btn q-btn-s" style={{ justifySelf: 'start' }}>{save.busy ? 'Saving…' : 'Save'}</button>
    </section>
  )
  const outside = (href: string, label: string) => <a href={href} target="_blank" rel="noopener noreferrer" className="q-link">{label}</a>

  const AdminSettings = (
    <div className="st-page" data-narrow>
      <header><div><h1 className="q-h1">Settings</h1></div></header>
      <nav className="st-chips" aria-label="Settings">
        {ADMIN_SETTINGS_TABS.map(({ id, label }) => (
          <button key={id} onClick={() => setSettingsTab(id)} aria-current={settingsTab === id ? 'page' : undefined} className="st-pick" data-on={settingsTab === id || undefined}>{label}</button>
        ))}
      </nav>

      {settingsTab === 'business' && <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="business" />}
      {settingsTab === 'emails' && <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="emails" />}
      {settingsTab === 'payments' && <MerchantPanel projectId={projectId} onBalanceRefresh={refreshBalance} section="payments" />}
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
          <h2 className="q-h2">Parcels in one click</h2>
          <p className="q-sub">Connect a carrier and you create its parcels right from an order.</p>
          <div className="st-pair">
            {carrierCard('Packeta (Zásilkovna)',
              <>Pickup points and parcels. Both keys are in the {outside('https://client.packeta.com', 'Packeta client zone')}.</>,
              hasZasilkovnaKey && hasZasilkovnaPassword,
              <>
                {secretField('API key for the map', hasZasilkovnaKey, zasilkovnaKey, setZasilkovnaKey, 'The public key')}
                {secretField('API password for parcels', hasZasilkovnaPassword, zasilkovnaPassword, setZasilkovnaPassword, 'The private password', true)}
              </>,
              { run: handleSaveZasilkovna, busy: isSavingZasilkovna, off: !zasilkovnaKey && !zasilkovnaPassword })}
            {carrierCard('GLS',
              <>The login of your account in the {outside('https://www.mygls.cz', 'MyGLS client zone')}.</>,
              hasGlsUsername && hasGlsPassword && hasGlsClientNumber,
              <>
                {secretField('E-mail', hasGlsUsername, glsUsername, setGlsUsername, 'name@company.com')}
                {secretField('Password', hasGlsPassword, glsPassword, setGlsPassword, 'The MyGLS password', true)}
                <div className="st-two">
                  {secretField('Client number', hasGlsClientNumber, glsClientNumber, setGlsClientNumber, '100123456')}
                  <label className="q-field">Country
                    <select value={glsCountry} onChange={e => setGlsCountry(e.target.value)} className="q-in">
                      <option value="cz">Czechia</option>
                      <option value="sk">Slovakia</option>
                      <option value="hu">Hungary</option>
                      <option value="ro">Romania</option>
                      <option value="si">Slovenia</option>
                      <option value="hr">Croatia</option>
                    </select>
                  </label>
                </div>
              </>,
              { run: handleSaveGls, busy: isSavingGls, off: !glsUsername && !glsPassword && !glsClientNumber })}
            {carrierCard('DHL Express',
              <>Worldwide. The keys are at {outside('https://developer.dhl.com', 'developer.dhl.com')} under MyDHL API.</>,
              hasDhlApiKey && hasDhlApiSecret && hasDhlAccount,
              <>
                {secretField('API key', hasDhlApiKey, dhlApiKey, setDhlApiKey, 'The key')}
                {secretField('API secret', hasDhlApiSecret, dhlApiSecret, setDhlApiSecret, 'The secret', true)}
                {secretField('Account number', hasDhlAccount, dhlAccountNumber, setDhlAccountNumber, '123456789')}
              </>,
              { run: handleSaveDhl, busy: isSavingDhl, off: !dhlApiKey && !dhlApiSecret && !dhlAccountNumber })}
            {carrierCard('byrd warehouse',
              <>They keep your goods and send the orders for you. Ask for the keys at {outside('https://developers.getbyrd.com', 'developers.getbyrd.com')}. Your product codes must be the same as theirs.</>,
              hasByrdApiKey && hasByrdApiSecret,
              <>
                {secretField('API key', hasByrdApiKey, byrdApiKey, setByrdApiKey, 'The key')}
                {secretField('API secret', hasByrdApiSecret, byrdApiSecret, setByrdApiSecret, 'The secret', true)}
              </>,
              { run: handleSaveByrd, busy: isSavingByrd, off: !byrdApiKey && !byrdApiSecret })}
          </div>
        </>
      )}

      {settingsTab === 'domain' && (
        <div className="st-pair">
          <section className="st-card">
            <h2 className="q-h3">Your own domain</h2>
            <p className="st-dim">Bought anywhere. You add one record where you bought it and we do the rest.</p>
            {liveDeployment?.customDomain && !domainResult && (
              <ul className="st-rows">
                <li><b>{liveDeployment.customDomain}</b><span className="q-tag" data-c={liveDeployment.customDomainVerified ? 'green' : 'yellow'}>{liveDeployment.customDomainVerified ? 'Works' : 'Waiting for DNS'}</span></li>
              </ul>
            )}
            <form className="st-ask" onSubmit={e => { e.preventDefault(); handleAddDomain() }}>
              <label className="q-field">Domain<input value={customDomainInput} onChange={e => setCustomDomainInput(e.target.value)} placeholder="yourdomain.com" className="q-in" /></label>
              <button type="submit" disabled={isAddingDomain || !customDomainInput.trim()} className="q-btn q-btn-s">{isAddingDomain ? 'Connecting…' : 'Connect'}</button>
            </form>
            {domainResult && (domainResult.verified
              ? <p className="q-note" data-c="ok">Your store runs on its own domain.</p>
              : (
                <div className="q-note" data-c="warn">
                  <b>Add this record where you bought the domain:</b>
                  <pre className="st-code">{domainResult.dnsInstructions ?? 'CNAME  @  cname.vercel-dns.com'}</pre>
                  It can take up to 48 hours. Press Connect again to check it.
                </div>
              ))}
          </section>

          <section className="st-card">
            <div className="q-row">
              <h2 className="q-h3">Hosting</h2>
              {hostingInfo.subscribed
                ? <span className="q-tag" data-c="green">Paid</span>
                : showSubscribeOptions && !trialUsedElsewhere
                  ? <span className="q-tag" data-c={trialExpired ? 'peach' : 'yellow'}>{hostingInfo.suspendedAt ? 'Paused' : trialExpired ? 'Free month ended' : `${trialDaysLeft} day${trialDaysLeft !== 1 ? 's' : ''} free`}</span>
                  : null}
            </div>
            {hostingInfo.subscribed ? (
              <p className="st-dim">{hostingInfo.subscriptionEndsAt ? `${hostingInfo.cancelAtPeriodEnd ? 'It ends' : 'It renews'} on ${day(hostingInfo.subscriptionEndsAt)}.` : 'Your store runs.'}</p>
            ) : showSubscribeOptions ? (
              <>
                <p className="st-dim">
                  {trialUsedElsewhere
                    ? trialUsedText
                    : hostingInfo.suspendedAt
                      ? 'Visitors see a maintenance page. Your data is safe and the store comes back right after you pay.'
                      : 'Keep the store online after the free month.'}
                </p>
                <div className="st-acts2">
                  <button onClick={() => handleHostingSubscribe('year')} disabled={isSubscribing} className="q-btn q-btn-s">{isSubscribing ? '…' : '$99 a year'}</button>
                  <button onClick={() => handleHostingSubscribe('month')} disabled={isSubscribing} className="q-btn q-btn-gl q-btn-s">{isSubscribing ? '…' : '$9.99 a month'}</button>
                </div>
              </>
            ) : <p className="st-dim">The first month is free. It starts when your store goes live.</p>}
          </section>
        </div>
      )}

      {settingsTab === 'payout' && (
        <div className="st-pair">
          <section className="st-card" data-c="green">
            <h2 className="q-h3">Money from card payments</h2>
            <div className="st-nums" data-two>
              <div><span>You can take</span><b>{earnings ? money(earnings.available, earnings.currency) : '…'}</b></div>
              <div><span>Sales</span><b>{earnings ? String(earnings.saleCount) : '…'}</b></div>
            </div>
            <p className="st-dim">
              We keep a 5% fee from each sale.
              {(earnings?.heldCents ?? 0) > 0 && ` Another ${money((earnings!.heldCents ?? 0) / 100, earnings!.currency)} waits${earnings!.holdDays ? ` ${earnings!.holdDays} days` : ''} before you can take it.`}
            </p>
            {payoutAccount?.iban && payableBalances.length > 1 && (
              <label className="q-field">Which currency
                <select value={selectedPayoutCurrency ?? ''} onChange={e => setPayoutCurrency(e.target.value)} className="q-in">
                  {payableBalances.map(b => <option key={b.currency} value={b.currency}>{money(b.availableCents / 100, b.currency)}</option>)}
                </select>
              </label>
            )}
            {payoutAccount?.iban && !payoutAccountWillChange && payableBalances.length > 0 && (
              <button onClick={handleRequestPayout} disabled={isRequestingPayout || !selectedPayoutCurrency} className="q-btn">{isRequestingPayout ? 'Sending…' : 'Send it to my account'}</button>
            )}
          </section>

          <section className="st-card">
            <h2 className="q-h3">Your bank account</h2>
            <label className="q-field">Name on the account<input value={holderInput} onChange={e => setHolderInput(e.target.value)} className="q-in" /></label>
            <label className="q-field">IBAN<input value={ibanInput} onChange={e => setIbanInput(e.target.value)} className="q-in" /></label>
            {payoutAccountWillChange && <p className="q-note" data-c="warn">After a change payouts stop for 7 days and we check the new account first.</p>}
            {!payoutAccount?.iban && (ibanInput.trim() || holderInput.trim()) && <p className="st-dim">The first payout waits 7 days and we check whose account it is.</p>}
            {payoutAccount?.iban && !payoutAccountWillChange && payoutAccount.identity_verified === false && <p className="st-dim">We are checking that the account belongs to the store&apos;s owner. The first payout goes after that.</p>}
            {payoutAccount?.iban && !payoutAccountWillChange && payoutsPausedUntil && <p className="st-dim">Payouts open on {day(payoutsPausedUntil)}, seven days after the account changed.</p>}
            <button onClick={handleSaveIban} disabled={isSavingIban || !ibanInput.trim() || !holderInput.trim()} className="q-btn q-btn-gl" style={{ justifySelf: 'start' }}>{isSavingIban ? 'Saving…' : 'Save the account'}</button>
            {payoutMsg && <p className="q-note" data-c={payoutMsgIsError ? 'err' : 'ok'}>{payoutMsg}</p>}
          </section>
        </div>
      )}
    </div>
  )

  const openAdminTab = (id: AdminTab) => {
    setAdminTab(id)
    if (id === 'orders' && orders.length === 0 && !ordersError) handleLoadOrders()
    if (id === 'customers' && customers.length === 0 && !isLoadingCustomers) handleLoadCustomers()
  }

  // ── Admin: the store's orders, products, customers and settings over the whole width ──
  if (adminMode) {
    const page = (
      <div className="st-col" ref={adminPageRef}>
        {adminTab === 'dashboard'  && AdminDashboard}
        {adminTab === 'orders'     && AdminOrders}
        {adminTab === 'products'   && (
          <div className="st-page">
            <header><div><h1 className="q-h1">Products</h1><p className="q-sub">What your store sells. A change waits until you publish.</p></div></header>
            <section className="st-card st-prods">{ProductsPanel}</section>
          </div>
        )}
        {adminTab === 'customers'  && AdminCustomers}
        {adminTab === 'insights'   && AdminInsights}
        {adminTab === 'settings'   && AdminSettings}
      </div>
    )
    return (
      <div className="st-root">
        {TopBar}
        {HostingBanner}
        {StoreUpdateBanner}
        <div className="st-body" style={isDesktop ? undefined : { flexDirection: 'column' }}>
          {isDesktop && (
            <div className="st-rail">
              <nav aria-label="Store admin">
                {ADMIN_TABS.map(({ id, label, icon: Icon }) => (
                  <button key={id} onClick={() => openAdminTab(id)} className="st-mode" aria-current={adminTab === id ? 'page' : undefined}>
                    <Icon strokeWidth={adminTab === id ? 2.2 : 1.8} /> {label}
                  </button>
                ))}
              </nav>
            </div>
          )}
          {page}
          {!isDesktop && (
            <nav className="st-tabs" data-low aria-label="Store admin">
              {ADMIN_TABS.map(({ id, label, icon: Icon }) => (
                <button key={id} onClick={() => openAdminTab(id)} className="st-tab" aria-current={adminTab === id ? 'page' : undefined}>
                  <i><Icon strokeWidth={adminTab === id ? 2.2 : 1.8} /></i>
                  {id === 'dashboard' ? 'Home' : label}
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>
    )
  }

  const palette = showCommandPalette && (
    <CommandPalette
      onClose={() => setShowCommandPalette(false)}
      onSwitchMode={tab => { setDesktopTab(tab); setActiveTab(tab as StudioTab) }}
      onExport={handleExport}
      onDeploy={handleDeploy}
      onAddSection={handleAddSection}
      onRestoreVersion={handleRestore}
      versions={versions}
    />
  )
  const editor = (
    <VisualEditor
      projectId={projectId}
      canPublish={draftMode}
      onExit={handleEditorExit}
      onSaved={() => { fetchVersions(); fetchPublishState(); refreshBalance() }}
    />
  )
  const panel = (id: DesktopTab | StudioTab) => (
    <>
      {id === 'chat'     && ChatPanel}
      {id === 'sections' && SectionsPanel}
      {id === 'products' && ProductsPanel}
      {id === 'theme'    && (currentManifest ? ThemePanel : CodeThemePanelEl)}
      {id === 'qgent'    && QgentPanelEl}
      {id === 'publish'  && <div className="st-scroll">{PublishPanel}</div>}
    </>
  )
  // Sections and the old theme panel belong to the first, manifest-made stores only.
  const modes = STUDIO_MODES.filter(m => m.id === 'sections' ? !!currentManifest : m.id === 'theme' ? (!!currentManifest || hasGeneratedOnce) : m.id === 'qgent' ? hasGeneratedOnce : true)
  const publishDot = pendingChanges ? <span className="st-dot" data-c="new" /> : deployStatus === 'ready' ? <span className="st-dot" /> : currentManifest && !checklistAllOk ? <span className="st-dot" data-c="err" /> : null

  // ── Computer: the modes, the open panel, the store ──
  if (isDesktop) {
    return (
      <div className="st-root">
        {TopBar}
        {HostingBanner}
        {StoreUpdateBanner}
        <div className="st-body">
          <div className="st-rail">
            <nav aria-label="Studio">
              {modes.map(({ id, icon: Icon, label }) => (
                <button key={id} onClick={() => setDesktopTab(id)} className="st-mode" aria-current={desktopTab === id ? 'page' : undefined}>
                  <Icon strokeWidth={desktopTab === id ? 2.2 : 1.8} /> {label}
                  {id === 'publish' && publishDot}
                </button>
              ))}
            </nav>
            <footer>
              <a href="/qads" target="_blank" rel="noopener noreferrer" className="st-mode"><Megaphone strokeWidth={1.8} /> Make an ad</a>
            </footer>
          </div>
          <section className="st-panel">
            {desktopTab !== 'chat' && <h2 className="q-h2">{STUDIO_MODES.find(m => m.id === desktopTab)?.label}</h2>}
            {panel(desktopTab)}
          </section>
          {visualEdit ? editor : rightPanel === 'logs' ? LogsPane : PreviewPane}
        </div>
        {palette}
      </div>
    )
  }

  // ── Phone: one thing at a time, every tab fits a 320 px screen (icon over label) ──
  return (
    <div className="st-root">
      {TopBar}
      {HostingBanner}
      {StoreUpdateBanner}
      <nav data-mobile-tabs className="st-tabs" aria-label="Studio" style={visualEdit ? { display: 'none' } : undefined}>
        {([
          modes[0],
          { id: 'preview', label: 'Store', icon: Monitor },
          ...modes.slice(1),
          ...(activeTab === 'logs' ? [{ id: 'logs', label: 'Log', icon: Terminal }] : []),
        ] as { id: StudioTab; label: string; icon: React.ElementType }[]).map(({ id: tab, label, icon: Icon }) => (
          <button key={tab} onClick={() => setActiveTab(tab)} className="st-tab" aria-current={activeTab === tab ? 'page' : undefined}>
            <i><Icon strokeWidth={activeTab === tab ? 2.2 : 1.8} /></i>
            {tab === 'qgent' ? 'Review' : label}
            {tab === 'preview' && isGenerating && <span className="st-dot" data-c="new" />}
            {tab === 'publish' && publishDot}
          </button>
        ))}
      </nav>
      <div className="st-col" data-pad={(!visualEdit && !['chat', 'preview', 'logs'].includes(activeTab)) || undefined}>
        {visualEdit ? editor : activeTab === 'preview' ? PreviewPane : activeTab === 'logs' ? LogsPane : panel(activeTab)}
      </div>
      {palette}
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StreamingView({ text }: { text: string }) {
  return (
    <div className="st-writing">
      <h3 className="q-h3">Writing your store…</h3>
      <pre>{text.slice(-360)}</pre>
    </div>
  )
}

function ChatMessage({ message, onUndo }: { message: Message; onUndo?: () => void }) {
  const isError = message.type === 'error'
  const kind = message.role === 'user' ? 'me' : isError ? 'err' : message.type === 'status' ? 'info' : undefined

  return (
    <div className="st-msg" data-k={kind}>
      <div>
        {message.content.split('**').map((part, i) =>
          i % 2 === 1 ? <strong key={i}>{part}</strong> : <span key={i}>{part}</span>
        )}
      </div>
      {message.changeSummary && message.changeSummary.changes.length > 0 && (
        <ChangeSummaryCard summary={message.changeSummary} onUndo={onUndo} />
      )}
      {isError && message.content.toLowerCase().includes('insufficient credits') && (
        <Link href="/billing" className="q-btn q-btn-s">Get credits</Link>
      )}
      {isError && isBillingHoldText(message.content) && (
        <a href="mailto:info@assetradigital.agency" className="q-btn q-btn-gl q-btn-s">Write to us</a>
      )}
    </div>
  )
}

function ChangeSummaryCard({ summary, onUndo }: { summary: ChangeSummary; onUndo?: () => void }) {
  return (
    <div className="st-changes">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h3 className="q-h3">What changed</h3>
        {onUndo && <button onClick={onUndo} className="st-link"><RotateCcw size={14} /> Undo</button>}
      </div>
      <ul>
        {summary.changes.map((change, i) => <li key={i}><Check /> <span>{change}</span></li>)}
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
        style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgb(var(--q-ink-rgb) / .38)' }}
      />

      {/* Modal */}
      <div style={{
        position: 'fixed',
        inset: 0,
        zIndex: 101,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        pointerEvents: 'none',
      }}>
        <div style={{
          pointerEvents: 'all',
          width: '100%',
          maxWidth: 440,
          background: 'var(--q-s1)',
          border: '2px solid var(--q-edge)',
          borderRadius: 18,
          boxShadow: 'var(--q-lift)',
          overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: '1.5px solid var(--q-line)' }}>
            <div>
              <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>Add section</p>
              <p style={{ fontSize: 13.5, color: 'var(--q-fg3)', margin: '2px 0 0' }}>Pick a section type to add to the home page</p>
            </div>
            <button onClick={onClose} className="st-ic"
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
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 4,
                  padding: '12px 14px',
                  borderRadius: 18,
                  border: '2px solid var(--q-edge)',
                  background: 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: 20, lineHeight: 1 }}>{emoji}</span>
                <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--q-fg)', margin: 0 }}>{label}</p>
                <p style={{ fontSize: 13.5, color: 'var(--q-fg3)', margin: 0, lineHeight: 1.35 }}>{desc}</p>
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
    { group: 'Mode', label: 'Code review', hint: 'Review the store, confirm fixes', action: () => { onSwitchMode('qgent'); onClose() } },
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
        style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgb(var(--q-ink-rgb) / .38)' }}
      />

      {/* Palette */}
      <div style={{
        position: 'fixed',
        top: '18vh',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 201,
        width: '100%',
        maxWidth: 520,
        background: 'var(--q-s1)',
        borderRadius: 18,
        border: '2px solid var(--q-edge)',
        boxShadow: 'var(--q-lift)',
        overflow: 'hidden',
      }}>
        {/* Search */}
        <div style={{ padding: '12px 14px', borderBottom: '1.5px solid var(--q-line)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16.5, color: 'var(--q-fg3)', flexShrink: 0 }}>⌘</span>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Search commands…"
            className="q-in" style={{ flex: 1 }}
          />
          {query && (
            <button onClick={() => setQuery('')} className="st-ic">✕</button>
          )}
        </div>

        {/* Results */}
        <div style={{ maxHeight: 360, overflowY: 'auto', padding: '6px 0' }}>
          {filtered.length === 0 ? (
            <p style={{ fontSize: 15, color: 'var(--q-fg3)', textAlign: 'center', padding: '2rem 1rem', margin: 0 }}>No commands found</p>
          ) : (
            groups.map(group => (
              <div key={group.name}>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg3)', padding: '6px 14px 2px', margin: 0 }}>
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
                      className="st-pick" data-on={active || undefined} style={{ width: '100%', textAlign: 'left' }}
                    >
                      <div>
                        <p style={{ fontSize: 15, color: active ? 'var(--q-fg)' : 'var(--q-fg2)', margin: 0, fontWeight: active ? 500 : 400 }}>
                          {cmd.label}
                        </p>
                        {cmd.hint && (
                          <p style={{ fontSize: 13.5, color: 'var(--q-fg3)', margin: '1px 0 0' }}>{cmd.hint}</p>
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
        <div style={{ padding: '8px 14px', borderTop: '1.5px solid var(--q-line)', display: 'flex', gap: 16 }}>
          {([['↑↓', 'Navigate'], ['↵', 'Select'], ['Esc', 'Close']] as [string, string][]).map(([key, label]) => (
            <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--q-fg3)' }}>
              <kbd style={{ padding: '1px 5px', borderRadius: 99, border: '1.5px solid var(--q-edge)', fontSize: 13, background: 'var(--q-s2)' }}>{key}</kbd>
              {label}
            </span>
          ))}
        </div>
      </div>
    </>
  )
}
