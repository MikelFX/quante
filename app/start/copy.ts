// Words of the onboarding wizard (/start) in Czech and English (owner 2026-12-10: „Z české stránky
// se začíná anglicky“). The ids, routing and limits stay in lib/onboarding/model.ts; only words
// live here. The language comes from lib/quante-lang.ts (the Quante page the visitor read last).
import type { AdKind, GoalId, PersonaId } from '@/lib/onboarding/model'
import type { QuanteLang } from '@/lib/quante-lang'

interface StartCopy {
  persona: Record<PersonaId, { label: string; text: string }>
  goal: Record<GoalId, { label: string; text: string }>
  kind: Record<AdKind, { label: string; text: string }>
  examples: Record<PersonaId, { product: string; brief: string }>
  titles: [string, string]
  detail: Record<GoalId, string>
  cta: Record<GoalId, string> & { adPlan: string; adCharacter: string; fallback: string }
  account: (credits: number) => string
  next: {
    adPlan: string; ad: string; scan: string; new: string; edit: string; review: string
  }
  skipDashboard: string
  close: string
  step: (n: number, of: number) => string
  takingYou: (module: string) => string
  creatingAccount: string
  back: string
  forStore: string
  kindLabel: string
  planFor: string
  product: string
  goodAt: string
  optional: string
  descPh: string
  storeAddress: string
  urlPh: string
  urlBad: string
  platforms: string
  describe: string
  useExample: string
  yourStores: string
  createAndGo: string
  haveAccount: string
  signIn: string
  noStore: string
  untitled: string
}

export const START_COPY: Record<QuanteLang, StartCopy> = {
  en: {
    persona: {
      business: { label: 'A small business owner', text: 'I sell products or services and want more customers.' },
      creator: { label: 'A creator or freelancer', text: 'I make content or work for my own clients.' },
      agency: { label: 'An agency', text: 'We build stores and run ads for many brands.' },
    },
    goal: {
      ads: { label: 'Make ads for a product', text: 'Ad videos and photos, an AI creator who presents it, or a 30-day plan.' },
      scan: { label: 'Bring my existing store over', text: 'Paste its address — we copy products, photos and copy into a new, better store.' },
      new: { label: 'Build a new online store', text: 'Describe what you sell and Quante builds the whole store with checkout.' },
      edit: { label: 'Change how my store looks', text: 'Click any text or block on your store and edit it in place.' },
      review: { label: 'Let AI check my store', text: 'Qgent reviews copy, products and trust signals and suggests fixes.' },
    },
    kind: {
      ad: { label: 'Ad video + photos', text: 'From one product photo' },
      character: { label: 'AI creator', text: 'A person who talks about it' },
      plan: { label: '30-day plan', text: 'What to post and when' },
    },
    examples: {
      business: { product: 'Organic face serum 30 ml', brief: 'Fresh roasted coffee beans from our roastery in Brno, subscriptions and gift boxes.' },
      creator: { product: 'Handmade ceramic mug', brief: 'Prints of my travel photography, A3 and A4, shipped rolled in a tube.' },
      agency: { product: 'Client’s bestseller', brief: 'A store for a client: natural cosmetics, 20 products, Czech and English.' },
    },
    titles: ['What describes you best?', 'What do you want to do first?'],
    detail: {
      ads: 'What should the ad sell?',
      scan: 'Where is your store now?',
      new: 'What will your store sell?',
      edit: 'Which store do you want to change?',
      review: 'Which store should Qgent check?',
    },
    cta: { ads: 'Open Qads', adPlan: 'Open the plan', adCharacter: 'Open Character', scan: 'Scan my store', new: 'Start building', edit: 'Open the editor', review: 'Open Qgent', fallback: 'Continue' },
    account: (n) => `First a free account — you get ${n} credits after verifying your email. `,
    next: {
      adPlan: 'Qads reads your store’s products and suggests ads and a posting calendar.',
      ad: 'Next you add one product photo and press Generate — the price is shown before anything is spent.',
      scan: 'Scanning is free. You tick that the store is yours and Qscan reads it.',
      new: 'Quante asks one or two questions about your brief, then builds the store.',
      edit: 'The visual editor runs on a computer. Changes stay a draft until you publish.',
      review: 'The review runs when you press it there; its price is shown first.',
    },
    skipDashboard: 'Skip to the dashboard',
    close: 'Close',
    step: (n, of) => `Step ${n} of ${of}`,
    takingYou: (m) => `Taking you to ${m}…`,
    creatingAccount: 'Creating your account first…',
    back: 'Back',
    forStore: 'For a store you already have here',
    kindLabel: 'Kind of ad',
    planFor: 'Plan ads for',
    product: 'Product',
    goodAt: 'What makes it good?',
    optional: 'optional',
    descPh: 'Who it is for, what it does, the price…',
    storeAddress: 'Store address',
    urlPh: 'yourstore.com',
    urlBad: 'That doesn’t look like a web address — try e.g. yourstore.cz',
    platforms: 'Shopify · WooCommerce · Shoptet · any website',
    describe: 'Describe it in a sentence or two',
    useExample: 'Use the example',
    yourStores: 'Your stores',
    createAndGo: 'Create account & continue',
    haveAccount: 'Already have an account?',
    signIn: 'Sign in',
    noStore: 'You don’t have a store here yet — go back and build or import one first.',
    untitled: 'Untitled store',
  },
  cs: {
    persona: {
      business: { label: 'Mám firmu nebo e-shop', text: 'Prodávám produkty nebo služby a chci víc zákazníků.' },
      creator: { label: 'Tvořím nebo jsem na volné noze', text: 'Dělám obsah nebo pracuji pro své klienty.' },
      agency: { label: 'Jsme agentura', text: 'Stavíme e-shopy a reklamy pro víc značek.' },
    },
    goal: {
      ads: { label: 'Reklamy na produkt', text: 'Reklamní videa a fotky, AI tvůrce, který produkt představí, nebo plán na 30 dní.' },
      scan: { label: 'Převést můj e-shop', text: 'Zadáte adresu a Qscan z produktů, fotek a textů postaví nový, lepší obchod.' },
      new: { label: 'Nový e-shop', text: 'Popíšete, co prodáváte, a Quante postaví celý obchod i s pokladnou.' },
      edit: { label: 'Upravit vzhled obchodu', text: 'Kliknete na text nebo blok v obchodě a upravíte ho přímo na místě.' },
      review: { label: 'Nechat AI zkontrolovat obchod', text: 'Qgent projde texty, produkty a důvěryhodnost a navrhne opravy.' },
    },
    kind: {
      ad: { label: 'Video a fotky', text: 'Z jedné fotky produktu' },
      character: { label: 'AI tvůrce', text: 'Postava, která o produktu mluví' },
      plan: { label: 'Plán na 30 dní', text: 'Co a kdy zveřejnit' },
    },
    examples: {
      business: { product: 'Přírodní pleťové sérum 30 ml', brief: 'Čerstvě praženou kávu z naší pražírny v Brně, i jako předplatné a dárkové balíčky.' },
      creator: { product: 'Ručně točený hrnek', brief: 'Tisky mých cestovatelských fotek ve formátu A3 a A4, posílané srolované v tubě.' },
      agency: { product: 'Nejprodávanější produkt klienta', brief: 'E-shop pro klienta: přírodní kosmetika, 20 produktů, česky a anglicky.' },
    },
    titles: ['Co vás nejlépe vystihuje?', 'Co chcete udělat jako první?'],
    detail: {
      ads: 'Co má reklama prodávat?',
      scan: 'Kde je váš e-shop teď?',
      new: 'Co bude váš e-shop prodávat?',
      edit: 'Který obchod chcete upravit?',
      review: 'Který obchod má Qgent zkontrolovat?',
    },
    cta: { ads: 'Otevřít Qads', adPlan: 'Otevřít plán', adCharacter: 'Otevřít Character', scan: 'Naskenovat e-shop', new: 'Začít stavět', edit: 'Otevřít editor', review: 'Otevřít Qgent', fallback: 'Pokračovat' },
    account: (n) => `Nejdřív účet zdarma: po ověření e-mailu dostanete ${n} kreditů. `,
    next: {
      adPlan: 'Qads přečte produkty vašeho obchodu a navrhne reklamy i kalendář příspěvků.',
      ad: 'Pak přidáte jednu fotku produktu a stisknete Generovat. Cenu uvidíte dřív, než se cokoli utratí.',
      scan: 'Sken je zdarma. Potvrdíte, že je obchod váš, a Qscan ho přečte.',
      new: 'Quante se k zadání zeptá na jednu dvě věci a pak obchod postaví.',
      edit: 'Vizuální editor běží na počítači. Změny zůstanou konceptem, dokud je nezveřejníte.',
      review: 'Kontrola proběhne, až ji tam spustíte. Cenu uvidíte předem.',
    },
    skipDashboard: 'Přeskočit na přehled',
    close: 'Zavřít',
    step: (n, of) => `Krok ${n} z ${of}`,
    takingYou: (m) => `Otevírám ${m}…`,
    creatingAccount: 'Nejdřív založíme účet…',
    back: 'Zpět',
    forStore: 'Pro obchod, který už tu máte',
    kindLabel: 'Druh reklamy',
    planFor: 'Plán reklam pro',
    product: 'Produkt',
    goodAt: 'Čím je dobrý?',
    optional: 'nepovinné',
    descPh: 'Pro koho je, co umí, cena…',
    storeAddress: 'Adresa e-shopu',
    urlPh: 'vas-eshop.cz',
    urlBad: 'Tohle nevypadá jako webová adresa. Zkuste třeba vas-eshop.cz',
    platforms: 'Shopify · WooCommerce · Shoptet · jakýkoli web',
    describe: 'Popište ho jednou dvěma větami',
    useExample: 'Použít příklad',
    yourStores: 'Vaše obchody',
    createAndGo: 'Založit účet a pokračovat',
    haveAccount: 'Už účet máte?',
    signIn: 'Přihlásit se',
    noStore: 'Zatím tu nemáte žádný obchod. Vraťte se a nejdřív si ho postavte nebo převeďte.',
    untitled: 'Obchod bez názvu',
  },
}
