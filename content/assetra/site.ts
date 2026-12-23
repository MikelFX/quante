// AssetraDigital website copy, first taken from design/assetradigital-design-v2.dc.html. Since
// 2026-10-26 this is the Web & Eshop page (/web-eshop); the homepage copy is ai.ts. The services
// were reworked in detail on 2026-12-12 (owner); the sample client project was removed then.
// This file is data, not markup: the pages render it and the Qgent knowledge base is built
// from it. Anything we do not know yet is `null` and renders as a visible [placeholder] —
// never invent company data, prices, contacts or promises.

export const company = {
  // Owner 2026-11-08: no company (s.r.o.) or trade licence yet — the name only, no legal form,
  // IČO / DIČ / registry stay null and are not shown until the business is registered.
  name: 'AssetraDigital',
  person: 'Michal Svoboda', // contact person
  ico: null as string | null, // not registered yet
  seat: 'Švermova 441/12, 273 43 Buštěhrad' as string | null,
  registry: null as string | null, // [obchodní rejstřík]
}

export const contact = {
  phone: '+420 608 492 555' as string | null, // owner 2026-12-16
  email: 'info@assetradigital.agency' as string | null,
  responseTime: '24 hodin' as string | null, // „Ozveme se do 24 hodin“ (owner 2026-12-16)
}

export const cta = { label: 'Domluvit konzultaci', target: 'kontakt' } as const

export const hero = {
  pill: { badge: '0 Kč', text: 'předem · weby a e-shopy na míru' },
  title: 'Web nebo e-shop bez vstupní investice',
  lead: 'Navrhneme a postavíme ho na míru. Vy platíte měsíční paušál, ve kterém je hosting, správa i drobné úpravy.',
  secondaryCta: { label: 'Prohlédnout ceník', target: 'cenik' },
  checks: ['Vlastní kód bez šablon', 'České platby a doprava', 'Konzultace zdarma'],
  integrations: [
    { n: 'Comgate', d: 'platby' },
    { n: 'Zásilkovna', d: 'výdejní místa' },
    { n: 'PPL', d: 'doprava' },
    { n: 'Fakturoid', d: 'faktury' },
  ],
  tapeWords: ['Web', 'E-shop', 'Správa', '0 Kč předem', 'Vlastní kód'],
}

/** The two ways in: we build it for you, or you build it yourself with our tools. */
export const paths = [
  {
    kicker: 'Uděláme to za vás',
    title: 'Web nebo e-shop na míru',
    text: 'Navrhneme, postavíme a spravujeme. Bez vstupní investice, za měsíční paušál.',
    cta: { label: 'Domluvit konzultaci', href: '#kontakt' },
  },
  {
    kicker: 'Udělejte si to sami',
    title: 'Naše nástroje',
    text: 'Celý e-shop na jednom místě: postavit, upravit, propagovat a spravovat.',
    cta: { label: 'Prohlédnout nástroje', href: '#nastroje' },
  },
] as const

export const services = {
  label: 'Služby',
  title: 'Co pro vás uděláme',
  sub: 'Tři služby, které do sebe zapadají: web nebo e-shop navrhneme a postavíme na míru a pak se o něj staráme.',
  items: [
    {
      id: 'web',
      title: 'Firemní web',
      lead: 'Web, který jasně řekne, co děláte, a přivede poptávky. Vlastní design podle vaší značky, rychlý v počítači i v mobilu.',
      features: [
        { b: 'Vlastní design', t: 'navrhneme vzhled podle vaší značky, žádná koupená šablona' },
        { b: 'Funguje v mobilu', t: 'stránky se přizpůsobí telefonu, tabletu i velkému monitoru' },
        { b: 'Rychlý', t: 'vlastní kód bez zbytečných doplňků, stránky se načítají hned' },
        { b: 'Formulář', t: 'poptávka z webu přijde rovnou k vám' },
        { b: 'Základ SEO', t: 'titulky, popisy a struktura stránek, aby vás našly vyhledávače' },
      ],
      get: ['Návrh vzhledu ke schválení', 'Web na vaší doméně', 'Kód a data předáme'],
      img: { src: '/web-eshop/web-zarizeni', alt: 'Ukázkový web truhlářství na notebooku a v mobilu', w: 1600, h: 1100 },
    },
    {
      id: 'eshop',
      title: 'E-shop',
      lead: 'Obchod napojený na české platby, dopravu a fakturaci. Zákazník zaplatí, faktura se vystaví a štítek pro dopravce je připravený, bez přepisování mezi systémy.',
      features: [
        { b: 'Platby', t: 'Comgate, QR platba a dobírka, peníze jdou rovnou na váš účet' },
        { b: 'Doprava', t: 'Zásilkovna a PPL, štítek se připraví k objednávce' },
        { b: 'Faktury', t: 'přes Fakturoid, k zaplacené objednávce automaticky' },
        { b: 'Vlastní administrace', t: 'objednávky, produkty a zákazníci na jednom místě' },
      ],
      get: ['Návrh obchodu ke schválení', 'Napojené platby, doprava a faktury', 'Kód a data předáme'],
      img: { src: '/web-eshop/eshop-objednavka', alt: 'Zabalená objednávka s fakturou a štítkem pro dopravce, vedle balíčky kávy z ukázkového obchodu', w: 1600, h: 1100 },
      flow: [
        { k: 'košík', v: 'Objednávka', log: 'objednávka #2044 · 1 590 Kč' },
        { k: 'platba', v: 'Comgate', log: 'zaplaceno přes Comgate' },
        { k: 'faktura', v: 'Fakturoid', log: 'faktura vystavená ve Fakturoidu' },
        { k: 'štítek', v: 'Zásilkovna', log: 'štítek Zásilkovny připravený' },
      ],
    },
    {
      id: 'sprava',
      title: 'Správa a hosting',
      lead: 'Po spuštění se o web staráme my. Hosting, zálohy a aktualizace jsou v paušálu a drobné úpravy uděláme na požádání.',
      features: [
        { b: 'Hosting', t: 'web běží na rychlé infrastruktuře s certifikátem SSL' },
        { b: 'Zálohy', t: 'pravidelné zálohy webu i dat' },
        { b: 'Aktualizace', t: 'udržujeme kód a doplňky aktuální a bezpečné' },
        { b: 'Drobné úpravy', t: 'nový text, fotka nebo produkt, stačí napsat' },
      ],
      get: ['Hlídání dostupnosti', 'Úpravy na přání v ceně paušálu', 'Jeden kontakt na nás'],
    },
  ],
}

export const contract = {
  label: 'Smlouva',
  title: 'Pravidla ve smlouvě',
  sub: 'Čtyři věci, které platí v každé naší smlouvě.',
  rules: [
    { title: 'Doména patří vám', code: 'vlastník: vy' },
    { title: 'Kód a data předáme', code: 'předání: kód + data' },
    { title: 'Pevná cena a jasný rozsah', code: 'cena: pevná' },
    { title: 'Platby jdou rovnou vám', code: 'platby → váš účet' },
  ],
}

/**
 * The store packages built for you, paid once (owner's pricing mockup 2026-12-22; owner 2026-12-23
 * on a card: „Balíčky Starter, Growth, Scale“ — these are THE one-time e-shop prices everywhere, the
 * older „e-shop od 49 900“ is gone). The one source for /pricing (content/home.ts PLANS) and the
 * one-time view of /web-eshop. `products` = how many products the package builds (null = no limit).
 */
export const buildPackages = [
  { id: 'starter', name: 'Starter', price: '14 990', products: 20 as number | null, hot: false, items: ['Hotový web obchodu', 'Design nejdřív pro mobil', 'Až 20 produktů', 'Základní nastavení SEO', 'Spuštění do 7 dní'] },
  { id: 'growth', name: 'Growth', price: '49 990', products: 100 as number | null, hot: true, items: ['Vše ze Starteru', 'Až 100 produktů', 'Nastavení reklam', 'Doladění textů', 'Analytika a pixely', '30 dní podpory'] },
  { id: 'scale', name: 'Scale', price: '89 990', products: null as number | null, hot: false, items: ['Vše z Growthu', 'Bez omezení počtu produktů', 'Funkce na míru', 'Návrh značky a UX', 'Přednostní dodání', '90 dní podpory'] },
] as const

export const pricing = {
  label: 'Ceník',
  title: 'Ceník',
  subscription: {
    upfront: '0 Kč',
    minMonths: 24,
    plans: [
      { name: 'Web', monthly: '990', includes: ['Návrh a stavba na míru', 'Hosting, správa a zálohy', 'Drobné úpravy'], hot: false },
      { name: 'E-shop', monthly: '2 490', includes: ['Návrh a stavba na míru', 'Doprava, platby a faktury napojené', 'Hosting, správa a zálohy', 'Drobné úpravy'], hot: true },
    ],
  },
  oneOff: {
    web: '14 900',
    /** a one-time e-shop starts at the smallest package */
    eshop: buildPackages[0].price as string,
    management: null as string | null, // „Správa od [cena] měsíčně“
    hourly: null as string | null, // „Práce navíc [sazba] za hodinu“
  },
  vat: null as string | null, // „Ceny jsou uvedeny [bez DPH / s DPH]“
}

/**
 * What the whole minimum term of a plan costs: monthly × months, as „23 760“ (owner 2026-12-16:
 * „uveď celkovou cenu za 24 měsíců“). Never typed into copy — always computed from `pricing`.
 */
export function subscriptionTotal(monthly: string, months: number = pricing.subscription.minMonths): string {
  const n = Number(monthly.replace(/\D/g, '')) * months
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

export const steps = {
  label: 'Postup',
  title: 'Jak spolupráce probíhá',
  steps: [
    { hash: 'a3f9c21', title: 'Konzultace', text: 'Zdarma. Probereme, co potřebujete a co dává smysl.' },
    { hash: '9c2f7d1', title: 'Nabídka a návrh', text: 'Pevná cena, jasný rozsah a návrh vzhledu.' },
    { hash: 'e07a3b5', title: 'Stavba', text: 'Postavíme web na míru ve vlastním kódu.' },
    { hash: 'f1d9c84', title: 'Spuštění a správa', text: 'Spustíme na vaší doméně a dál se o web staráme.' },
  ],
}

export const contactSection = {
  label: 'Kontakt',
  title: ['Pojďme', 'to probrat'],
  needs: ['AI řešení', 'Software na míru', 'Firemní web', 'E-shop', 'Správa', 'Něco jiného'],
}

export const legalPages = [
  { slug: 'obchodni-podminky', title: 'Obchodní podmínky' },
  { slug: 'ochrana-osobnich-udaju', title: 'Ochrana osobních údajů' },
  { slug: 'vzorova-smlouva', title: 'Vzorová smlouva' },
] as const
