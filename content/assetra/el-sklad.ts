// El. Sklad: our warehouse app with a barcode scanner (owner, 2026-12-03). A product of AssetraDigital,
// NOT part of Quante and not a Quante module, so it is never listed in content/assetra/modules.ts or the
// „Produkty Quante“ menu. Built for a real customer's warehouse: that customer is never named here, in
// the screenshots or anywhere on the website (owner: the public name is only „El. Sklad“).
// Data, not markup: the page /el-sklad, the homepage showcase, the Qgent knowledge base and the agent
// pages are built from it. Every feature below exists in the app. There is no public app to open and no
// price list: it is set up for each warehouse, priced after a consultation (like our AI work, never type
// a price or a date here). Screenshots in public/el-sklad/ show an invented demo warehouse.

export const elSklad = {
  name: 'El. Sklad',
  path: '/el-sklad',
  /** Shown in the status badge: the app runs in a real warehouse, we set it up for others. */
  statusLabel: 'V provozu',

  hero: {
    tag: 'Skladový systém se čtečkou čárových kódů',
    promise: 'Sklad v telefonu: objednávky, příjem, vychystání i inventura skenem čárového kódu.',
    lead: 'El. Sklad je aplikace pro sklady, kde kancelář a skladníci pracují spolu. Kancelář zadá objednávku na počítači, skladník ji v mobilu vychystá skenem čárových kódů a aplikace sama připraví dodací list, fakturu i místo pro paletu.',
    cta: 'Chci El. Sklad',
    secondaryCta: { label: 'Prohlídka v mobilu', target: 'prohlidka' },
    checks: ['Mobil, tablet i počítač', 'Čtečka kamerou i externí', 'Česky'],
  },

  /** Meta description (≤155 characters). */
  description: 'El. Sklad: skladový systém se čtečkou čárových kódů. Objednávky, vychystání skenem, slepý příjem palet, škody, inventura a 3D přehled palet.',

  /** The phone tour on /el-sklad: one real screen per step (390 × 844 at 2×, light + dark). */
  tour: {
    label: 'Prohlídka',
    title: 'Projděte si El. Sklad v mobilu',
    sub: 'Takhle vypadá jeden den ve skladu. Skutečné obrazovky aplikace s ukázkovými daty.',
    steps: [
      { src: '/el-sklad/prehled.webp', dark: '/el-sklad/prehled-tmavy.webp', title: 'Přehled', text: 'Skladník hned vidí, co čeká: objednávky k vyřízení, palety k přepočítání a co je pod minimem.' },
      { src: '/el-sklad/objednavky.webp', dark: '/el-sklad/objednavky-tmavy.webp', title: 'Objednávka z kanceláře', text: 'Kancelář zadá objednávku na počítači a ta se skladníkovi objeví v mobilu.' },
      { src: '/el-sklad/sken.webp', dark: '/el-sklad/sken-tmavy.webp', title: 'Sken kamerou', text: 'Telefon funguje jako čtečka. Přečte EAN i dlouhé etikety GS1 na kartonech a paletách.' },
      { src: '/el-sklad/mnozstvi.webp', dark: '/el-sklad/mnozstvi-tmavy.webp', title: 'Potvrdit množství', text: 'Aplikace řekne, kolik vydat a ze které trvanlivosti. Nejdřív jde zboží, které dřív projde.' },
      { src: '/el-sklad/vychystani.webp', dark: '/el-sklad/vychystani-tmavy.webp', title: 'Vychystání', text: 'U každé položky je regál, stav skladem a průběh. Splete-li se skladník, položku vrátí jedním ťuknutím.' },
      { src: '/el-sklad/pripraveno.webp', dark: '/el-sklad/pripraveno-tmavy.webp', title: 'Připraveno k vydání', text: 'Paleta dostane místo ve skladu. Štítek, dodací list i faktura jsou hned k tisku.' },
      { src: '/el-sklad/prijem.webp', dark: '/el-sklad/prijem-tmavy.webp', title: 'Slepý příjem palet', text: 'Skladník skenuje kartony a nevidí, kolik jich má být. Až po „To je vše“ zjistí, jestli počet sedí.' },
      { src: '/el-sklad/skody.webp', dark: '/el-sklad/skody-tmavy.webp', title: 'Škody', text: 'Rozbitý nebo prošlý kus naskenuje, vybere důvod a přidá fotku. Zboží se hned odepíše.' },
      { src: '/el-sklad/inventura.webp', dark: '/el-sklad/inventura-tmavy.webp', title: 'Inventura', text: 'Skenování v regálech, porovnání s evidencí a srovnání stavů jedním tlačítkem.' },
    ],
    auto: 'Prohlídka běží sama, nebo ťukněte na krok.',
  },

  features: {
    label: 'Co umí',
    title: 'Co El. Sklad umí',
    items: [
      { title: 'Objednávky', text: 'Kancelář zadá objednávku na počítači, i vložením textu z e-mailu. Skladník ji vychystá skenem v mobilu a vidí, kterou trvanlivost vzít.' },
      { title: 'Dodací list a faktura', text: 'Po vychystání vznikne štítek na paletu, číslovaný dodací list se šaržemi a faktura s DPH a QR platbou.' },
      { title: 'Sklad 3D', text: '3D model skladu pro kancelář. Hotová objednávka dostane volné místo a ve 3D se na něm objeví paleta. Po vydání zmizí.' },
      { title: 'Slepý příjem palet', text: 'Kancelář zadá, co přijelo. Skladník kartony přepočítá skenem, aniž by znal očekávaný počet. Rozdíly vidí kancelář.' },
      { title: 'Kartony a etikety GS1', text: 'Produkt může mít kód kartonu s počtem kusů. Z etikety GS1-128 se samy doplní trvanlivost, šarže, datum výroby i váha.' },
      { title: 'Trvanlivost a šarže', text: 'Každý příjem si pamatuje šarži a trvanlivost. Při výdeji jde nejdřív zboží s nejkratší trvanlivostí.' },
      { title: 'Škody', text: 'Rozbité, zkažené nebo prošlé zboží se zapíše skenem s fotkou a odepíše dokladem. Kancelář vidí přehled škod a jejich hodnotu.' },
      { title: 'Inventura', text: 'Skenování v regálech, porovnání s evidencí a uzavření, které srovná stavy jen ve vybraném skladu.' },
      { title: 'Více skladů', text: 'Každý sklad má vlastní stavy, šarže, inventuru i číselnou řadu dokladů. Přesun mezi sklady se zapíše do historie.' },
      { title: 'Externí čtečka', text: 'Vedle kamery funguje i USB nebo Bluetooth čtečka čárových kódů, kdekoliv v aplikaci.' },
      { title: 'Role a účty', text: 'Sklad, Kancelář a Admin. Každý vidí jen to, co potřebuje, a nová objednávka se ve skladu objeví hned.' },
      { title: 'Historie a export', text: 'Všechny doklady se stavem před a po. Produkty, stavy, škody i pohyby jdou stáhnout do CSV.' },
    ],
  },

  office: {
    label: 'V kanceláři',
    title: 'Kancelář vidí celý sklad na počítači',
    text: 'Stejná aplikace běží na počítači v kanceláři. Kancelář zadává objednávky a příjmy, tiskne doklady a ve 3D modelu skladu vidí, kde stojí která připravená paleta.',
    shot: { src: '/el-sklad/pc-sklad3d.webp', dark: '/el-sklad/pc-sklad3d-tmavy.webp', alt: 'El. Sklad na počítači: 3D model skladu s připravenými paletami na místech P1 až P5 a seznam objednávek k vydání' },
  },

  steps: {
    label: 'Jak to funguje',
    title: 'Jak El. Sklad nasadíme',
    steps: [
      { hash: 'b41c7e2', title: 'Projdeme váš sklad', text: 'Jaké máte zboží, kódy, etikety a doklady, kdo pracuje v kanceláři a kdo ve skladu.' },
      { hash: '7d2f90a', title: 'Upravíme aplikaci', text: 'Sklady, role, doklady a štítky nastavíme podle vás. Co chybí, doprogramujeme.' },
      { hash: 'e5a813c', title: 'Spustíme a zaučíme', text: 'Naimportujeme produkty, nastavíme telefony a čtečky a dostanete návod pro kancelář i sklad.' },
    ],
  },

  install: 'El. Sklad si skladník přidá na plochu telefonu a otevírá ho jako aplikaci (PWA). Na počítači běží v prohlížeči.',

  /** Homepage showcase („Vlastní AI produkty“): three phones like Kapsa, four smaller screens below. */
  showcase: {
    features: [
      'Vychystání objednávek skenem v mobilu',
      'Dodací list a faktura hned po vychystání',
      'Slepý příjem palet',
      'Trvanlivost, šarže a etikety GS1',
      'Škody, inventura a více skladů',
      '3D přehled palet pro kancelář',
    ],
    more: 'Více o El. Skladu',
    example: 'Ukázková data',
    /** Left, centre (front), right. */
    stage: ['vychystani', 'sken', 'pripraveno'],
    screens: ['objednavky', 'prijem', 'skody', 'inventura'],
  },

  facts: {
    label: 'Stav',
    title: 'Kde El. Sklad pořídíte',
    note: 'El. Sklad nastavujeme pro každý sklad zvlášť. Cenu domluvíme po konzultaci podle vašeho skladu.',
  },

  end: {
    similar: { label: 'Na míru', title: 'Chcete El. Sklad u sebe?', text: 'Napište nám, jak váš sklad funguje. Ukážeme vám aplikaci a nastavíme ji pro vás.', cta: 'Domluvit konzultaci' },
    more: { label: 'AssetraDigital', title: 'Další naše produkty', text: 'Quante, Qgent, Qads, Kapsa, DocThink a Branka najdete na hlavní stránce.', cta: 'Naše produkty' },
  },
}

export type ElSkladStep = (typeof elSklad.tour.steps)[number]

/** A tour step by its file name (prehled, sken, …): the homepage showcase reuses the tour screens. */
export function elSkladScreen(id: string): ElSkladStep {
  const s = elSklad.tour.steps.find((x) => x.src === `/el-sklad/${id}.webp`)
  if (!s) throw new Error(`El. Sklad: no screen ${id}`)
  return s
}
