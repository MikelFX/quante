// Words and numbers of the tool pages (/studio, /ads, /audit, /edit, /sandbox, /agencies) and the full
// credit price list on /pricing (owner 2026-12-22: „tenhle styl musí být i quantecode.com a vše už na
// AssetraDigital.agency“). Same rules as content/home.ts, kept by the same test. Every price and limit
// is read from the code that charges or enforces it; nothing here is typed twice.
import {
  AGENCY_ANNUAL_USD, AGENCY_BATCH_CONCURRENCY, AGENCY_BATCH_SIZE, AGENCY_FAIR_USE, AGENCY_MONTHLY_USD, CREDIT_COSTS, HOSTING_ANNUAL_USD,
  HOSTING_MONTHLY_USD, MAX_AUTO_FIX_ATTEMPTS, QSCAN_DAILY_SCANS,
} from '@/lib/config'
import { QADS_EDIT_CREDITS, QADS_GENERATOR_CREDIT_COSTS as AD, TIKTOKER_CREDIT_COSTS, TIKTOKER_DURATIONS } from '@/lib/qads/pricing'
import { QADS_VOICE_CREDITS } from '@/lib/qads/voice/model'
import { QBOX_EARN, QBOX_PAID, QBOX_PRICING } from '@/lib/qbox/limits'
import { videoCredits } from '@/lib/quante-calc'
import { cr } from './home'

export type ToolPath = '/studio' | '/ads' | '/audit' | '/edit' | '/sandbox' | '/agencies'

const talking = (s: number) => Math.ceil(TIKTOKER_CREDIT_COSTS.videoPerSecond * s) + TIKTOKER_CREDIT_COSTS.scriptPerGeneration
const [SHORT, LONG] = TIKTOKER_DURATIONS

/** Numbers the pages print, by name. */
export const N = {
  store: CREDIT_COSTS.generate,
  chat: CREDIT_COSTS.iterate,
  free: CREDIT_COSTS.welcome_grant,
  fixes: MAX_AUTO_FIX_ATTEMPTS,
  code: CREDIT_COSTS.export,
  codeAdmin: CREDIT_COSTS.export_admin,
  scans: QSCAN_DAILY_SCANS,
  hostMonth: HOSTING_MONTHLY_USD,
  hostYear: HOSTING_ANNUAL_USD,
  photo: AD.imagePerVariant,
  prep: AD.strategyPerGeneration,
  final5: AD.videoPerSecond * 5,
  preview5: Math.ceil(AD.videoPreviewPerSecond * 5),
  /** a whole run with one 5 s video, preparation included */
  runFinal5: videoCredits(5, 'final'),
  runPreview5: videoCredits(5, 'preview'),
  voice: QADS_VOICE_CREDITS,
  person: TIKTOKER_CREDIT_COSTS.characterPerSheet,
  talkShort: talking(SHORT),
  talkLong: talking(LONG),
  plan: CREDIT_COSTS.qads_plan,
  adEdit: Math.max(QADS_EDIT_CREDITS.basic, QADS_EDIT_CREDITS.aiImage),
  audit: CREDIT_COSTS.qgent_swarm,
  codeAudit: CREDIT_COSTS.qgent_review,
  codeChange: CREDIT_COSTS.qgent_apply,
  askEdit: CREDIT_COSTS.iterate,
  boxMinutes: QBOX_PRICING.vcpuMinutesPerCredit,
  boxMinutesUsd: QBOX_PRICING.vcpuMinutesPerUsd,
  boxOp: QBOX_PRICING.opVcpuMinutes,
  boxAtOnce: QBOX_PAID.maxConcurrent,
  boxLife: QBOX_PAID.maxTimeoutMs / 60_000,
  sellFee: QBOX_EARN.feePercent,
  sellListing: QBOX_EARN.publishFeeUsd,
  agency: AGENCY_MONTHLY_USD,
  agencyYear: AGENCY_ANNUAL_USD,
  batch: AGENCY_BATCH_SIZE,
  atOnce: AGENCY_BATCH_CONCURRENCY,
} as const

export const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** One line a store owner could have written, next to the sample store it became (our own samples). */
export const BRIEFS: Readonly<Record<string, string>> = {
  mamut: 'Wooden toys from a small workshop, for families with little kids. Playful and warm, with a sense of humor. Nothing sterile.',
  axiom: 'Gaming keyboards and mice for players who count every millisecond. A dark, technical store with specs on everything.',
  seve: 'Hand-blended perfumes from a small atelier in Provence, six scents and a discovery set. For people who want a scent, not a brand.',
  koen: 'One hand-forged Japanese chef’s knife, made by one smith. A one-product store with lots of white space and exact specs.',
  ardmore: 'Single malt Scotch from an old Highland distillery, four bottles. Dark and distinguished. Asks your age at the door.',
}

/** The receipt on /studio: what comes in one store. Every line is something the store has. */
export const IN_THE_STORE = [
  'A design made for your brand',
  'Home, collection, product, about and contact pages',
  'Copy for every page and product',
  'Cart and checkout',
  'Cards, PayPal, bank transfer, cash on delivery',
  'An admin for orders, products and customers',
  'Terms, privacy and a cookie bar',
  'Five languages for shoppers',
  'Product feeds for Google and Meta',
] as const

/** Kinds of solution, never named companies. `y` = yes, `p` = partly, `n` = no. */
export const COMPARE: ReadonlyArray<{ k: string; cells: readonly [mark: 'y' | 'p' | 'n', text: string][] }> = [
  { k: 'The look', cells: [['p', 'A theme others use too'], ['p', 'Picked from a gallery'], ['y', 'Drawn from your brief']] },
  { k: 'When a build breaks', cells: [['n', 'You or a developer fix it'], ['n', 'You can’t see the code'], ['y', `Repairs itself, up to ${N.fixes} times, free`]] },
  { k: 'Ads for your products', cells: [['n', 'Another tool'], ['p', 'Another tool or an add-on'], ['y', 'Same account, same credits']] },
  { k: 'The source code', cells: [['p', 'Yours, changes are up to you'], ['n', 'Stays on the platform'], ['y', `Download all of it for ${cr(N.code)}`]] },
]

/** Title, description and the share card's alt of each page; the same words go to AI agents (lib/agents/pages.ts). */
export const PAGE_META: Readonly<Record<ToolPath, { title: string; description: string; og: string; ogAlt: string }>> = {
  '/studio': {
    title: 'Studio: say what you sell, get the store',
    description: `Describe your shop in a few lines and get a whole working store: design, copy, products, cart and checkout. ${N.store} credits, ${N.free} free to start.`,
    og: 'og-studio', ogAlt: 'Say what you sell. Get the store.',
  },
  '/ads': {
    title: 'Ads: photo and video ads from one product photo',
    description: `Upload a photo of your product and get photo ads, video ads, an AI presenter, captions and a posting plan. A photo ad costs ${cr(N.photo)}.`,
    og: 'og-ads', ogAlt: 'One photo goes in. The ads come out.',
  },
  '/audit': {
    title: 'Audit: 20 AI agents check your online store',
    description: `Type the address of your store. Twenty agents read it and tell you what stops people from buying. ${cr(N.audit)} per store, the phone speed check is free.`,
    og: 'og-audit', ogAlt: 'Twenty agents walk into a store.',
  },
  '/edit': {
    title: 'Edit: change your store by clicking on it',
    description: 'Click a headline, a button or a photo in your own store and change it on the spot. By hand it’s free, shoppers see it only after you publish.',
    og: 'og-edit', ogAlt: 'See it. Click it. Change it.',
  },
  '/sandbox': {
    title: 'Sandbox: a spare computer for your AI agents',
    description: `A clean Linux machine that starts for one job and disappears afterwards. Connect it to Claude or any agent that speaks MCP. One credit buys ${N.boxMinutes} vCPU-minutes.`,
    og: 'og-sandbox', ogAlt: 'A spare computer for your agents.',
  },
  '/agencies': {
    title: 'For agencies: stores and ads for every client on one plan',
    description: `Send in up to ${N.batch} briefs and ${N.atOnce} stores build at a time. Builds, edits, ads and hosting for ${N.agency} USD a month, without credits and without our name on the work.`,
    og: 'og-agencies', ogAlt: 'One list in. Twenty stores out.',
  },
}

export interface QA { q: string; a: string }
export const QUESTIONS: Readonly<Record<ToolPath, readonly QA[]>> = {
  '/studio': [
    { q: 'How much does a store cost?', a: `${cr(N.store)}. You get ${N.free} for free when you sign up, so the first store and two chat edits cost nothing. After that every change you ask for in the chat is ${cr(N.chat)}.` },
    { q: 'Can people really buy in it?', a: 'Yes. The cart and the checkout are the same solid engine in every store. You choose how shoppers pay: by card, PayPal, bank transfer or cash on delivery. Orders show up in your admin.' },
    { q: 'What if the store doesn’t build?', a: `Studio reads the error, fixes the code and tries again, up to ${N.fixes} times and free of charge. If it still fails, your credits come back.` },
    { q: 'Do I have to host it with you?', a: `No. Hosting is ${N.hostMonth} USD a month or ${N.hostYear} USD a year per store, with the first month free once per account. Or download the code for ${cr(N.code)}, once per store, and run it anywhere.` },
    { q: 'Can I import any shop?', a: 'Only one that is yours, or content you have the right to use. Some shops block automatic visitors; we respect that and tell you so.' },
  ],
  '/ads': [
    { q: 'What do I need to start?', a: 'One to four photos of the product and a sentence or two about it. A phone photo in decent light is enough.' },
    { q: 'What does an ad cost?', a: `A photo is ${cr(N.photo)}. A 5-second video is ${cr(N.preview5)} as a 720p preview and ${cr(N.final5)} as a 1080p final. Preparing each run, the idea and the words, adds ${cr(N.prep)}. You see the total before you press the button.` },
    { q: 'Do you publish the ads for me?', a: 'No. You download the files and post them from your own accounts. The plan tells you what to post and when.' },
    { q: 'Will people know it’s AI?', a: 'Every file carries a machine-readable mark that says so. When you post it, switch on the AI label the network offers. In the EU that’s the rule for realistic scenes and people.' },
    { q: 'What if an ad fails?', a: 'The credits for it come back by themselves. You can also run a single picture or clip again without redoing the whole set.' },
  ],
  '/audit': [
    { q: 'What does the audit read?', a: 'Your home page and one product page, the same way a visitor sees them. It never signs in and changes nothing.' },
    { q: 'Does it work for any shop?', a: 'For any public online store, whatever it runs on. You confirm that the shop is yours or that you may have it checked.' },
    { q: 'What does it cost?', a: `${cr(N.audit)} per store. If the audit fails, they come back. The phone speed check and the check for ads in ChatGPT are free.` },
    { q: 'What do I do with the findings?', a: `Copy the ones you accept as a to-do list, or have a new store built from them for ${cr(N.store)}. If the store was made in Studio, the audit can propose the exact change in the code and you approve it.` },
    { q: 'Is it always right?', a: 'No. Most checks are plain rules, the rest is an AI reading your page, and it can be wrong. That’s why nothing happens until you accept it.' },
  ],
  '/edit': [
    { q: 'Which stores can I edit?', a: 'Stores made in Studio, and shops you brought over with the import. Open the store and press Edit.' },
    { q: 'Does it cost credits?', a: `Changing things by hand is free, as often as you like. Asking the AI to change something is ${cr(N.askEdit)}, and it comes back if the change fails.` },
    { q: 'Can I break my store?', a: 'Not for your shoppers. Changes stay in a draft until you publish, you can go back to any earlier version, and the cart, checkout and legal pages can’t be touched here.' },
    { q: 'Can the phone look different from the computer?', a: 'Yes. Switch to the phone view and change sizes, spacing or what shows there. The computer view stays as it was.' },
  ],
  '/sandbox': [
    { q: 'What is a sandbox?', a: 'A small Linux computer in the cloud that starts for one job and disappears afterwards. An agent can install things, run code and break it without touching yours.' },
    { q: 'What does it cost?', a: `${cr(1)} buys ${N.boxMinutes} vCPU-minutes. A machine with two vCPUs uses two of them a minute. Each command or file costs another ${N.boxOp}. Time you reserved and didn’t use comes back when you stop it.` },
    { q: 'Can I pay with the free credits?', a: 'No. Sandbox time needs credits you bought, or a payment straight from the agent.' },
    { q: 'Which agents work with it?', a: 'Anything that speaks MCP or can send an HTTP request. In Claude you add it as a custom connector and sign in; there is no key to copy.' },
    { q: 'What’s inside?', a: `Linux with Node.js 24, Node.js 22 or Python 3.13. One, two or four vCPUs with 2 GB of memory each, up to ${N.boxLife} minutes per machine and ${N.boxAtOnce} machines at once.` },
  ],
  '/agencies': [
    { q: 'What does “without credits” mean?', a: `Store builds, edits and ads don’t take any credits while the plan runs. Fair use is ${AGENCY_FAIR_USE.generationsPerDay} store builds, ${AGENCY_FAIR_USE.qadsPhotosPerDay} ad photos and ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} seconds of ad video a day.` },
    { q: 'Will my client see your name?', a: 'No. The stores carry no branding of ours, and neither does the code you hand over.' },
    { q: 'Is hosting included?', a: 'Yes, for every store you run with us while the plan is active.' },
    { q: 'Can I cancel?', a: 'Any time, in Billing. The plan runs to the end of the period you paid for.' },
    { q: 'I only build one or two stores a year.', a: 'Then credits will cost you less. The calculator above says so too.' },
  ],
}

export const AGENCY_FEATURES = [
  { h: 'As many stores as you like', t: 'No project limit. Every client under one account.' },
  { h: 'Builds without credits', t: `Up to ${AGENCY_FAIR_USE.generationsPerDay} new stores a day.` },
  { h: 'Edits without credits', t: 'In the chat, by hand and from the audit.' },
  { h: 'Ads included', t: `${AGENCY_FAIR_USE.qadsPhotosPerDay} photos and ${AGENCY_FAIR_USE.qadsVideoSecondsPerDay} seconds of video a day.` },
  { h: 'Hosting included', t: 'For every store, with your clients’ own domains.' },
  { h: 'Code without our name', t: `Up to ${AGENCY_BATCH_SIZE} stores in one download. It belongs to your client.` },
] as const

/** Kinds of shops on the batch picture; not stores that exist. */
export const SHOP_KINDS = ['Ceramics', 'Coffee', 'Cosmetics', 'Fashion', 'Toys', 'Tea', 'Candles', 'Books', 'Bikes', 'Jewellery', 'Flowers', 'Wine', 'Furniture', 'Pet supplies', 'Sport', 'Electronics', 'Stationery', 'Outdoor', 'Herbs', 'Bakery'] as const

const perSecond = (x: number) => `${x} credits a second`
export interface PriceGroup { tool: string; path: ToolPath | null; rows: readonly (readonly [what: string, price: string, note?: string])[] }
/** Every credit price, one tool after another (/pricing). */
export const PRICE_LIST: readonly PriceGroup[] = [
  {
    tool: 'Studio', path: '/studio', rows: [
      ['A whole store from your brief', cr(CREDIT_COSTS.generate)],
      ['A change in the chat', cr(CREDIT_COSTS.iterate)],
      ['Automatic repairs of a build', 'Free'],
      ['Reading your old shop', 'Free', `up to ${QSCAN_DAILY_SCANS} a day`],
      ['A new store from your old shop', cr(CREDIT_COSTS.generate)],
      ['Code of the store', cr(CREDIT_COSTS.export), 'once per store, downloads after that are free'],
      ['Code with the admin panel', cr(CREDIT_COSTS.export_admin), 'per store'],
      ['Listing in the registry for AI agents', cr(CREDIT_COSTS.agent_shop_listing), 'once per store'],
    ],
  },
  {
    tool: 'Ads', path: '/ads', rows: [
      ['Photo ad', cr(AD.imagePerVariant)],
      ['Video ad, 1080p', perSecond(AD.videoPerSecond), `5 seconds = ${cr(N.final5)}`],
      ['Video preview, 720p', perSecond(AD.videoPreviewPerSecond), `5 seconds = ${cr(N.preview5)}`],
      ['Preparing a run: ideas and copy', cr(AD.strategyPerGeneration)],
      ['Voice-over with captions', cr(QADS_VOICE_CREDITS), 'per video'],
      ['A presenter of your own', cr(TIKTOKER_CREDIT_COSTS.characterPerSheet)],
      ['Video with a talking presenter', cr(N.talkShort), `${SHORT} seconds; ${LONG} seconds = ${cr(N.talkLong)}`],
      ['30-day ad plan', cr(CREDIT_COSTS.qads_plan)],
      ['Text, logo, cut or an AI change of a photo', cr(N.adEdit)],
      ['AI change inside a video', perSecond(QADS_EDIT_CREDITS.aiVideoDraftPerSecond), `draft; the 1080p final is ${QADS_EDIT_CREDITS.aiVideoFinalPerSecond} a second`],
    ],
  },
  {
    tool: 'Audit', path: '/audit', rows: [
      ['20 agents go through a store', cr(CREDIT_COSTS.qgent_swarm)],
      ['Audit of the code in Studio', cr(CREDIT_COSTS.qgent_review)],
      ['Making a change you approved', cr(CREDIT_COSTS.qgent_apply), 'undo is free'],
      ['Phone speed and readiness for ChatGPT ads', 'Free'],
    ],
  },
  {
    tool: 'Edit', path: '/edit', rows: [
      ['Editing by hand', 'Free'],
      ['Asking the AI to change something', cr(CREDIT_COSTS.iterate)],
    ],
  },
  {
    tool: 'Sandbox', path: '/sandbox', rows: [
      [`${QBOX_PRICING.vcpuMinutesPerCredit} vCPU-minutes`, cr(1), 'credits you bought, not the free ones'],
      ['A command or a file', `${QBOX_PRICING.opVcpuMinutes} vCPU-minute`],
    ],
  },
  {
    tool: 'Hosting', path: null, rows: [
      ['A store on our servers', `${HOSTING_MONTHLY_USD} USD a month`, `or ${HOSTING_ANNUAL_USD} USD a year; the first month is free once per account`],
    ],
  },
]

/** The looks an ad can have (lib/qads/styles.ts), each with an ad made in it; `minimal` is a joke. */
export interface Look { name: string; text: string; img: string; clip?: string; alt: string; w: number; h: number }
export const LOOKS: readonly Look[] = [
  { name: 'Packshot', text: 'Clean studio, nothing in the way.', img: '/qads/community/video-wheel.webp', clip: '/qads/community/video-wheel.mp4', alt: 'Video ad of a racing wheel in a studio', w: 405, h: 720 },
  { name: 'Lifestyle', text: 'In real life, in someone’s hands.', img: '/qads/community/photo-lighter.webp', alt: 'Photo ad of a lighter', w: 1080, h: 1080 },
  { name: 'Homemade', text: 'As if a customer filmed it.', img: '/qads/demo/branka-zamek.webp', clip: '/qads/demo/branka-zamek.mp4', alt: 'An AI presenter shows a smart lock on a door', w: 432, h: 768 },
  { name: 'Cinematic', text: 'Deep shadows, slow camera.', img: '/qads/community/video-keyboard.webp', clip: '/qads/community/video-keyboard.mp4', alt: 'Video ad of a keyboard in warm, dark light', w: 405, h: 720 },
  { name: 'Minimal', text: 'You get the idea.', img: '', alt: '', w: 0, h: 0 },
]

export const PLAN_STEPS = [
  { h: 'Who buys', t: 'The kinds of people your store is for, and what makes them stop.' },
  { h: 'What works', t: 'Hooks and formats similar shops are paying for right now.' },
  { h: 'What to post', t: 'Ready ideas with copy. One click opens each of them in Ads.' },
] as const

type Channel = 'ig' | 'tt' | 'fb'
/** A sample month on the /ads plan picture: the channel and what goes out that day. */
export const MONTH: ReadonlyArray<readonly [Channel, string] | null> = [
  ['ig', 'The kiln'], null, ['tt', 'First sip'], null, null, ['fb', 'Gift set'],
  null, ['tt', 'Glaze test'], null, ['ig', 'Mist mug'], null, null,
  ['tt', 'Oops, a crack'], null, null, ['fb', 'Free shipping'], null, ['ig', 'Hands'],
  null, null, ['tt', 'Packing'], null, ['ig', 'Daily bowl'], null,
  ['fb', 'The studio'], null, ['tt', 'Q and A'], null, null, ['ig', 'New glaze'],
]

/** Findings of the sample audit people can accept or reject on /audit. */
export const FINDINGS = [
  { id: 'shipping', agent: 'Shipping', what: 'Nobody knows what delivery costs.', fix: 'Say it on the product page, before the cart does.' },
  { id: 'cta', agent: 'CTA', what: 'The main button is grey.', fix: 'Give it a color nothing else on the page has.' },
  { id: 'nav', agent: 'Navigation', what: 'The menu has 18 links.', fix: 'Keep five. Put the rest in the footer.' },
  { id: 'speed', agent: 'Speed', what: 'The first photo weighs 4 MB.', fix: 'Send phones a smaller one.' },
  { id: 'trust', agent: 'Trust', what: 'There is no way to reach you.', fix: 'Put an e-mail or a phone number in the footer.' },
] as const
/** Plain names for the two agents whose own names are shop talk. */
export const AGENT_NAMES: Readonly<Record<string, string>> = { access: 'Access', nav: 'Menu' }

/** The version list on /edit; a sample, newest first. */
export const VERSIONS = [
  { when: 'just now', what: 'Bigger headline', by: 'by hand', state: 'draft' },
  { when: '5 minutes ago', what: 'Photo fits the frame', by: 'by the AI', state: '' },
  { when: 'yesterday', what: 'Winter colors', by: 'by hand', state: 'live' },
  { when: 'Monday', what: 'New product page', by: 'in the chat', state: '' },
  { when: 'last week', what: 'The first version', by: 'by Studio', state: '' },
] as const
