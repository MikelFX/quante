// DocThink: our AI contract check (owner, 2026-12-04: "Docthink chci taky přidat jako náš produkt").
// A product of AssetraDigital, NOT part of Quante and not a Quante module, so it is never listed in
// content/assetra/modules.ts or the „Produkty Quante“ part of the menu. It runs on its own address
// (docthink.app, own sign-in and own credit payments); this website only presents it and links there.
// Data, not markup: the page /docthink, the homepage showcase, the Qgent knowledge base and the agent
// pages are built from it. Every feature below exists in the live app. No price list here: the app sells
// its own credits and its offer is being reworked (DocThink 2.0), so the website only says "try it free,
// further analyses for credits" — never type a price, a credit count or a date here.
// Screens in public/docthink/ are the real app (dark theme) with an invented sample lease.

export const docThink = {
  name: 'DocThink',
  path: '/docthink',
  appUrl: 'https://docthink.app',
  /** Shown in the status badge: the app is live with real customers and its own payments. */
  statusLabel: 'V provozu',

  hero: {
    tag: 'AI kontrola smluv',
    promise: 'Nahrajte smlouvu a za pár vteřin víte, jestli ji podepsat, upravit, nebo odmítnout.',
    lead: 'DocThink přečte smlouvu za vás. Najde rizikové podmínky, ukáže, co ve smlouvě chybí, a navrhne, co si před podpisem vyjednat. Stačí soubor nebo fotka z telefonu.',
    cta: 'Vyzkoušet DocThink',
    secondaryCta: { label: 'Jak to funguje', target: 'jak-funguje' },
    checks: ['Vyzkoušení zdarma, bez registrace', 'PDF, Word i fotka smlouvy', '24 jazyků'],
  },

  /** Meta description (≤155 characters). */
  description: 'DocThink: AI kontrola smluv. Nahrajte smlouvu a za pár vteřin máte verdikt, rizika s vysvětlením, chybějící podmínky a doporučení.',

  /** Real screens of the app (390 × 844 at 2×, dark theme), sample lease. */
  screens: [
    { id: 'domu', src: '/docthink/domu.webp', title: 'Nahrát smlouvu', text: 'Přetáhněte soubor, nebo smlouvu vyfoťte telefonem. PDF, Word, text i fotky.' },
    { id: 'analyza', src: '/docthink/analyza.webp', title: 'Rozbor', text: 'AI projde smlouvu podmínku po podmínce. Trvá to pár vteřin.' },
    { id: 'verdikt', src: '/docthink/verdikt.webp', title: 'Verdikt', text: 'Podepsat, upravit, nebo odmítnout. S krátkým zdůvodněním a doporučením.' },
    { id: 'rizika', src: '/docthink/rizika.webp', title: 'Rizika', text: 'Každá riziková podmínka zvlášť, srozumitelně a podle závažnosti.' },
    { id: 'chybejici', src: '/docthink/chybejici.webp', title: 'Co chybí', text: 'Podmínky, které by ve smlouvě měly být, a nejsou.' },
  ],

  features: {
    label: 'Co umí',
    title: 'Co DocThink umí',
    items: [
      { title: 'Verdikt', text: 'Podepsat, upravit před podpisem, nebo odmítnout. Hned nahoře a jednou větou proč.' },
      { title: 'Rizikové podmínky', text: 'Automatické prodloužení, vysoké pokuty, dlouhé lhůty. Každé riziko zvlášť a s vysvětlením.' },
      { title: 'Co ve smlouvě chybí', text: 'DocThink upozorní i na podmínky, které ve smlouvě nejsou, a přitom by tam měly být.' },
      { title: 'Doporučení', text: 'Co si před podpisem vyjednat, napsané tak, abyste to mohli rovnou poslat druhé straně.' },
      { title: 'Otázky ke smlouvě', text: 'Ke každé smlouvě se můžete doptat vlastními slovy a DocThink odpoví z jejího textu.' },
      { title: 'Fotka i soubor', text: 'PDF, Word, text, nebo fotka papírové smlouvy z telefonu.' },
      { title: 'Sdílení a PDF', text: 'Výsledek stáhnete jako PDF, nebo ho pošlete odkazem, e-mailem či přes WhatsApp a Telegram.' },
      { title: 'Historie', text: 'Předchozí rozbory máte po ruce a můžete se k nim kdykoliv vrátit.' },
      { title: '24 jazyků', text: 'Rozhraní i rozbor v češtině, angličtině, slovenštině, němčině a dalších jazycích.' },
    ],
  },

  steps: {
    label: 'Jak to funguje',
    title: 'Od smlouvy k verdiktu',
    steps: [
      { hash: '3fa9c21', title: 'Nahrajte smlouvu', text: 'Soubor z počítače, nebo fotka z telefonu. Nájemní, pracovní, dodavatelská, jakákoliv.' },
      { hash: 'c08d4e7', title: 'AI ji přečte', text: 'Projde každou podmínku, porovná ji s tím, co je obvyklé, a najde, co vás může stát peníze.' },
      { hash: '91b5f30', title: 'Rozhodnete se', text: 'Verdikt, rizika, co chybí a doporučení. Pak se ptáte dál, nebo výsledek pošlete dál.' },
    ],
  },

  /** Honest limits, shown on the page as they are in the app. */
  honest: 'DocThink není advokát a nenahrazuje právní poradu. Pomůže vám smlouvě rozumět a připravit se. U velkých částek nebo sporů se poraďte s právníkem.',

  /** Homepage showcase („Naše produkty“): three phones like Kapsa and El. Sklad. */
  showcase: {
    features: [
      'Verdikt: podepsat, upravit, nebo odmítnout',
      'Rizikové podmínky s vysvětlením',
      'Co ve smlouvě chybí',
      'Doporučení, co vyjednat',
      'Otázky ke smlouvě vlastními slovy',
      'PDF, Word i fotka smlouvy',
    ],
    more: 'Více o DocThinku',
    example: 'Ukázková nájemní smlouva',
    /** Left, centre (front), right. */
    stage: ['domu', 'verdikt', 'rizika'],
  },

  facts: {
    label: 'Stav',
    title: 'Kde DocThink najdete',
    price: 'Vyzkoušení zdarma, další rozbory za kredity',
    note: 'DocThink běží na vlastní adrese docthink.app, s vlastním účtem a platbami. Kredity si koupíte přímo v aplikaci.',
  },

  end: {
    similar: { label: 'Na míru', title: 'Chcete podobnou AI pro svou firmu?', text: 'DocThink jsme postavili sami. Stejně tak postavíme AI, která čte a hlídá vaše dokumenty.', cta: 'Domluvit konzultaci' },
    more: { label: 'AssetraDigital', title: 'Další naše produkty', text: 'Quante, Qgent, Qads, Kapsa, El. Sklad a Branka najdete na hlavní stránce.', cta: 'Naše produkty' },
  },
}

export type DocThinkScreen = (typeof docThink.screens)[number]

/** A screen by its id (domu, verdikt, …). */
export function docThinkScreen(id: string): DocThinkScreen {
  const s = docThink.screens.find((x) => x.id === id)
  if (!s) throw new Error(`DocThink: no screen ${id}`)
  return s
}
