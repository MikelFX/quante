// Kapsa: an AI personal-finance coach for people in Czechia (owner, 2026-11). A product of
// AssetraDigital with its own app, domain and deployment: NOT part of Quante and not a
// Quante module, so it is never listed in content/assetra/modules.ts or the „Produkty Quante“ menu.
// Data, not markup: the website page /kapsa renders it, the Qgent knowledge base and the agent
// pages are built from it. Only facts the owner gave: every feature below exists in the app.
// Unknown facts are null and render as visible [placeholders]: the price. The app runs on
// kapsa.assetradigital.agency (owner, 2026-11-16). Never type a price or a date here.

/** Same words as the Quante modules: 'dev' = „Ve vývoji“, no way into the app yet. */
export type KapsaStatus = 'live' | 'dev'

export const kapsa = {
  name: 'Kapsa',
  status: 'dev' as KapsaStatus,
  /** The Kapsa app (own Vercel project, subdomain of the website; owner, 2026-11-16). */
  appUrl: 'https://kapsa.assetradigital.agency' as string | null,
  /** null = [placeholder]. Never type a price into copy. */
  price: null as string | null,
  path: '/kapsa',

  hero: {
    tag: 'AI kouč osobních financí',
    promise: 'Každý den víte, kolik můžete utratit, a máte plán, jak se zbavit dluhů.',
    lead: 'Kapsa je aplikace pro lidi v Česku, která hlídá výplatu, rozpočty a dluhy. Ukáže vám, kolik můžete utratit dnes, aby peníze vydržely do další výplaty, a spočítá, jak dluhy splatit rychleji.',
    cta: 'Otevřít Kapsu',
    secondaryCta: { label: 'Co Kapsa umí', target: 'co-umi' },
    checks: ['Česky', 'V telefonu jako aplikace', 'Soukromá data'],
  },

  /** Meta description (≤155 characters). */
  description: 'Kapsa: AI kouč osobních financí. Denní limit do výplaty, rozpočty, plán splácení dluhů a nápady na přivýdělek. Produkt AssetraDigital.',

  features: {
    label: 'Co umí',
    title: 'Co Kapsa umí',
    items: [
      {
        title: 'Kolik můžete utratit dnes',
        text: 'Zadáte čistou výplatu, den výplaty, pravidelné platby a rozpočty. Kapsa z nich spočítá denní limit, tedy kolik můžete utratit dnes, aby peníze vydržely do další výplaty.',
      },
      {
        title: 'Utratil jsi dnes něco?',
        text: 'Kapsa se vás každý den zeptá právě takhle. Odpovíte a máte přehled, jak na tom jste.',
      },
      {
        title: 'Večerní připomínka',
        text: 'Když jste ještě nic nezapsali, Kapsa vám kolem 19:00 pošle do telefonu připomínku. Když už máte zapsáno, neruší.',
      },
      {
        title: 'Rozpočty po kategoriích',
        text: 'Nájem, jídlo, cigarety, předplatné nebo cokoliv dalšího. Každá kategorie má svůj rozpočet.',
      },
      {
        title: 'Kam jde výplata',
        text: 'Na jednom místě vidíte, kolik z výplaty spotřebují pravidelné platby, rozpočty a splátky dluhů.',
      },
      {
        title: 'Co vidím',
        text: 'Kapsa sama upozorní, když utrácíte rychleji, než výplata stačí, když přečerpáte rozpočet, nebo kolik vás za rok stojí cigarety a předplatné.',
      },
      {
        title: 'Další krok',
        text: 'Karta Další krok vám řekne, na co se zaměřit teď: nejdřív rezerva na jeden měsíc, pak dluhy s vysokým úrokem, potom rezerva na tři měsíce a nakonec růst.',
      },
      {
        title: 'Plán splácení dluhů',
        text: 'Ke každému dluhu zadáte zůstatek, úrok (RPSN) a měsíční splátku. Vyberete lavinu, která splácí nejdřív dluh s nejvyšším úrokem, nebo sněhovou kouli, která splácí nejdřív nejmenší dluh.',
      },
      {
        title: 'Splátka navíc',
        text: 'Posuvníkem přidáte k splátkám částku navíc každý měsíc. Hned vidíte, kolik přesně ušetříte na úrocích a kdy budete bez dluhů.',
      },
      {
        title: 'Můžu si to dovolit?',
        text: 'Zadáte cenu věci, kterou chcete koupit. Kapsa ukáže, jaký by pak byl váš denní limit a kolik byste ušetřili na úrocích, kdybyste stejnou částku poslali na dluh.',
      },
      {
        title: 'AI kouč',
        text: 'Útratu napíšete do chatu jako zprávu, třeba „dnes 180 jídlo, 135 cigára“, a kouč ji zapíše. Udělá i celý rozbor vašich financí a navrhne konkrétní a reálné nápady na přivýdělek podle toho, co umíte a kolik máte času.',
      },
    ],
  },

  steps: {
    label: 'Jak to funguje',
    title: 'Jak Kapsa funguje',
    steps: [
      { hash: '5e1b0c7', title: 'Zadáte své finance', text: 'Čistou výplatu a den výplaty, pravidelné platby, rozpočty a dluhy.' },
      { hash: 'a94d2f3', title: 'Každý den denní limit', text: 'Kapsa ukáže, kolik můžete dnes utratit, a zeptá se, jestli jste dnes něco utratili.' },
      { hash: '3c7e8b1', title: 'Plán a další krok', text: 'Uvidíte, kam jde výplata, jak splatit dluhy a na co se zaměřit jako další.' },
    ],
  },

  /** What Kapsa does not do and how its numbers are made. Shown as-is, never softened. */
  honest: {
    label: 'Na rovinu',
    title: 'Co Kapsa dělá a co ne',
    items: [
      {
        title: 'Nevybírá finanční produkty',
        text: 'AI kouč nedoporučuje konkrétní finanční produkty, banky, úvěry, akcie ani kryptoměny. Pomáhá s rozpočtem, dluhy a nápady na přivýdělek. Když je situace vážná, doporučí bezplatnou dluhovou poradnu.',
      },
      {
        title: 'Čísla počítá kód, ne AI',
        text: 'Ušetřené úroky a datum, kdy budete bez dluhů, Kapsa počítá přesně pevnými výpočty v kódu. AI si tato čísla nevymýšlí.',
      },
      {
        title: 'Vaše data jsou soukromá',
        text: 'Data v Kapse jsou soukromá. Každý uživatel vidí jen svoje.',
      },
    ],
  },

  install: 'Kapsu si přidáte na plochu telefonu a otevíráte ji jako aplikaci (PWA).',

  /** Homepage showcase („04 Vlastní AI produkty“): real screenshots of the app (owner, 2026-11-16),
   *  390 × 844 in public/kapsa/, demo account data. The centre phone has a light and a dark screenshot
   *  and follows the website's theme. */
  showcase: {
    features: [
      'Denní limit do výplaty',
      'Rozpočty po kategoriích',
      'Plán splácení: lavina nebo sněhová koule',
      'Splátka navíc a kolik ušetříte',
      'AI kouč: útratu napíšete jako zprávu',
      'V telefonu jako aplikace',
    ],
    more: 'Více o Kapse',
    example: 'Ukázkový účet',
    /** Left, centre (front, light + dark), right. */
    stage: [
      { src: '/kapsa/dluhy.webp', alt: 'Kapsa: dluhy celkem, strategie lavina, splátka navíc 1 500 Kč a graf, kdy budete bez dluhů' },
      { src: '/kapsa/prehled.webp', dark: '/kapsa/prehled-tmavy.webp', alt: 'Kapsa: přehled s částkou, kterou dnes můžete utratit, výplatou za 24 dní a kartou Další krok' },
      { src: '/kapsa/kouc.webp', alt: 'Kapsa: AI kouč odpovídá na otázku, jestli si můžete koupit boty za 2 000 Kč' },
    ],
    screens: [
      { src: '/kapsa/start.webp', caption: 'Začátek', text: 'Nastavení zabere asi 2 minuty.' },
      { src: '/kapsa/akce.webp', caption: 'Rychlé akce', text: 'Útrata, Můžu si to dovolit?, kouč a dluhy.' },
      { src: '/kapsa/vyplata.webp', caption: 'Výplata', text: 'Čistá výplata, den výplaty a pravidelné výdaje.' },
      { src: '/kapsa/pripominka.webp', caption: 'Připomínka', text: 'Kolem 19:00, jen když jste nic nezapsali.' },
    ],
  },

  facts: {
    label: 'Stav',
    title: 'Kde Kapsu najdete',
    note: 'Kapsa je ve vývoji. Termín spuštění neuvádíme.',
  },

  end: {
    similar: { label: 'Na míru', title: 'Chcete podobnou aplikaci?', text: 'Kapsu jsme postavili sami. Stejně tak postavíme aplikaci s AI pro vás nebo vaši firmu.', cta: 'Domluvit konzultaci' },
    more: { label: 'AssetraDigital', title: 'Další naše produkty', text: 'Quante, Qgent, Qads, El. Sklad, DocThink a Branka najdete na hlavní stránce.', cta: 'Naše produkty' },
  },
}

/** The status label („Ve vývoji“ like the Quante modules in development), computed from `status`. */
export const kapsaStatusLabel = () => (kapsa.status === 'live' ? 'K dispozici' : 'Ve vývoji')
