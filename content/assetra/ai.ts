// AssetraDigital homepage copy (2026-10-26, owner): AI solutions and software of any kind for
// companies, agencies, startups and individuals. Web & e-shop moved to /web-eshop (site.ts).
// Data, not markup — the homepage renders it and the Qgent knowledge base is built from it.
// Describes what we build, never invented facts: no client names here. The only prices and
// deadlines are the indicative packages in `aiPackages` (owner, 2026-12-11).


/** Glossy 3D objects drawn by app/(site)/_components/ai/Object3D.tsx. */
export type Object3DKind = 'core' | 'plug' | 'crm' | 'chat' | 'flow' | 'grid' | 'shop' | 'bars' | 'tiles' | 'spark' | 'person'

export const aiHero = {
  pill: { badge: 'AI', text: 'řešení a software na míru' },
  title: 'Postavíme cokoliv s umělou inteligencí',
  lead: 'Napojíme AI do vašich systémů, postavíme software kolem jednoho AI jádra, CRM nebo interní nástroj. Pro firmy, agentury, startupy i jednotlivce.',
  secondaryCta: { label: 'Co postavíme', target: 'sluzby' },
  checks: ['Konzultace zdarma', 'Napojení na vaše systémy', 'Od nápadu po provoz'],
  tapeWords: ['AI integrace', 'CRM', 'Software na míru', 'Automatizace', 'AI asistenti', 'Web & E-shop'],
  tapeItems: [
    { n: 'Firmy', d: 'interní systémy' },
    { n: 'Agentury', d: 'pro vaše klienty' },
    { n: 'Startupy', d: 'MVP' },
    { n: 'Jednotlivci', d: 'od nápadu k aplikaci' },
  ],
}

export const aiServices = {
  label: 'Služby',
  title: 'Co pro vás postavíme',
  sub: 'Cokoliv, co stojí na umělé inteligenci. Tohle je šest nejčastějších směrů.',
  items: [
    {
      kind: 'plug',
      title: 'AI integrace do vašich systémů',
      text: 'Napojíme AI tam, kde už pracujete: e-shop, CRM, účetnictví, helpdesk, e-mail nebo interní databáze. Nemusíte nic vyměňovat, AI se přizpůsobí vašim procesům.',
      features: ['Napojení přes API', 'E-shop, CRM, ERP, helpdesk', 'Práce s vašimi daty', 'Bez výměny stávajících systémů'],
    },
    {
      kind: 'core',
      title: 'Systém kolem AI jádra',
      text: 'Celý produkt, jehož srdcem je AI model: od zadání přes logiku až po rozhraní pro uživatele. Takhle jsme postavili i vlastní Quante.',
      features: ['Návrh architektury', 'Výběr a nastavení modelu', 'Hlídání nákladů a limitů', 'Webové rozhraní i API'],
    },
    {
      kind: 'crm',
      title: 'CRM na míru',
      text: 'Zákazníci, obchody a úkoly přesně podle toho, jak prodáváte. AI v něm třídí poptávky, navrhuje odpovědi a připomíná, co je potřeba udělat.',
      features: ['Zákazníci a obchody', 'Úkoly a připomínky', 'AI shrnutí a návrhy odpovědí', 'Napojení na e-mail a web'],
    },
    {
      kind: 'chat',
      title: 'AI asistenti a chatboti',
      text: 'Asistent na web, do e-shopu nebo pro váš tým. Odpovídá z vašich podkladů a ví, kdy věc předat člověku. Jeden takový najdete na tomhle webu vpravo dole.',
      features: ['Odpovědi z vašich dokumentů', 'Zákaznická podpora', 'Interní znalostní báze', 'Předání člověku'],
    },
    {
      kind: 'flow',
      title: 'Automatizace procesů',
      text: 'Opakovanou práci převezme AI: čtení faktur a dokumentů, třídění e-mailů, přepis dat mezi systémy, pravidelné reporty.',
      features: ['Vytěžování dokumentů', 'Třídění e-mailů', 'Přenos dat mezi systémy', 'Pravidelné reporty'],
    },
    {
      kind: 'grid',
      title: 'Software jakéhokoliv typu',
      text: 'Interní nástroje, klientské portály, administrace, webové i mobilní aplikace. Když se to dá naprogramovat, postavíme to.',
      features: ['Webové aplikace', 'Interní nástroje a administrace', 'Klientské portály', 'MVP pro startupy'],
    },
  ] satisfies { kind: Object3DKind; title: string; text: string; features: string[] }[],
}

export const aiAudience = {
  label: 'Pro koho',
  title: 'Pro koho to děláme',
  items: [
    { kind: 'bars', title: 'Firmy', text: 'Méně ruční práce, rychlejší odpovědi zákazníkům a přehled v datech.' },
    { kind: 'tiles', title: 'Agentury', text: 'AI řešení pro vaše klienty. Pod vaší značkou, nebo s námi jako technickým partnerem.' },
    { kind: 'spark', title: 'Startupy', text: 'Z nápadu funkční MVP, které ukážete zákazníkům i investorům.' },
    { kind: 'person', title: 'Jednotlivci', text: 'Máte nápad na aplikaci nebo nástroj? Probereme ho a postavíme.' },
  ] satisfies { kind: Object3DKind; title: string; text: string }[],
}

/**
 * The ideas list is also the way into an inquiry (owner 2026-12-11): every idea opens the savings
 * calculator (`IdeasCalc.tsx`, maths in `lib/assetra/ideas.ts`) and sends the visitor to the lead
 * form with the idea and the result filled in. `save` = the share of today's time the AI usually
 * takes over — an honest ESTIMATE for the calculator, shown as such, never a promise. `hours` is
 * only the starting value of the hours field.
 */
export const aiIdeas = {
  label: 'Nápady',
  title: 'Co firmy chtějí nejčastěji',
  sub: 'Klikněte na nápad a spočítejte si, kolik hodin by vám mohl ušetřit. Když tu ten svůj nevidíte, napište nám ho: zkusíme zautomatizovat cokoliv, co nám zadáte.',
  items: [
    { title: 'Odpovědi na dotazy zákazníků 24/7', what: 'Asistent odpoví na běžné dotazy z webu, e-mailu nebo chatu a složité předá člověku.', task: 'odpovídání na dotazy zákazníků', hours: 10, save: [40, 60] },
    { title: 'Vytěžení faktur a objednávek', what: 'AI přečte faktury a objednávky z e-mailu či PDF a údaje zapíše do vašeho systému.', task: 'přepisování faktur a objednávek', hours: 8, save: [60, 80] },
    { title: 'Chat nad firemními dokumenty', what: 'Zeptáte se vlastními slovy a dostanete odpověď s odkazem na konkrétní dokument.', task: 'hledání v dokumentech a směrnicích', hours: 4, save: [20, 40] },
    { title: 'Návrhy nabídek a e-mailů', what: 'AI připraví první verzi nabídky nebo odpovědi podle vašich podkladů a ceníku.', task: 'psaní nabídek a e-mailů', hours: 6, save: [30, 50] },
    { title: 'Třídění a kvalifikace poptávek', what: 'Každá poptávka dostane štítek, prioritu a shrnutí a jde rovnou správnému člověku.', task: 'třídění a čtení poptávek', hours: 5, save: [50, 70] },
    { title: 'Popisky produktů do e-shopu', what: 'Z parametrů a fotek vzniknou popisky ve vašem tónu, připravené ke kontrole.', task: 'psaní popisků produktů', hours: 6, save: [60, 80] },
    { title: 'Shrnutí schůzek a hovorů', what: 'Ze záznamu vznikne zápis s úkoly a termíny, který odejde všem účastníkům.', task: 'psaní zápisů ze schůzek', hours: 3, save: [50, 70] },
    { title: 'Reporty z prodejních dat', what: 'Report se sestaví sám z vašich dat a AI k němu napíše, co se změnilo a proč.', task: 'skládání reportů', hours: 4, save: [50, 70] },
    { title: 'Překlady a lokalizace', what: 'Texty, produkty a dokumenty přeložené s vaším slovníkem pojmů, člověk je jen zkontroluje.', task: 'překlady', hours: 5, save: [50, 70] },
    { title: 'Reklamní videa a fotky', what: 'Z fotky produktu vzniknou reklamní fotky a krátká videa pro sociální sítě.', task: 'přípravu reklamních fotek a videí', hours: 6, save: [40, 60] },
    { title: 'Kontrola smluv a dokumentů', what: 'AI projde smlouvu, označí rizika a chybějící body a navrhne úpravy.', task: 'čtení a kontrolu smluv', hours: 4, save: [30, 50] },
    { title: 'Interní asistent pro zaměstnance', what: 'Zaměstnanci se zeptají na postupy, systémy a pravidla a nemusí shánět kolegu.', task: 'odpovídání na interní dotazy', hours: 3, save: [20, 40] },
  ] satisfies { title: string; what: string; task: string; hours: number; save: [number, number] }[],
  /** „Váš nápad“: the visitor describes it; the estimate is the widest, most careful range. */
  own: { title: 'Váš nápad', what: 'Napište, co by AI měla dělat. Spočítáme to s vámi na konzultaci zdarma.', task: 'tuhle práci', hours: 5, save: [20, 50] as [number, number] },
}

/**
 * Our own AI products — everything here exists in this repository. Each one gets its own showcase
 * section on the homepage (owner, 2026-10-27). Facts follow content/assetra/modules.ts.
 * Screens in public/produkty/: Quante = a recording of the Studio (public/quante-hero.mp4), Qads =
 * the /qads composer + ads from the community seed, Qgent = the website assistant.
 */
export const aiBuilt = {
  label: 'Už to děláme',
  title: 'Vlastní AI produkty',
  sub: 'AI nejen nabízíme, sami na ní stavíme. Tohle jsou naše vlastní produkty.',
  items: [
    {
      id: 'quante',
      kind: 'grid',
      title: 'Quante',
      text: 'AI vytvoří celý e-shop podle zadání. Úpravy v chatu, kód si stáhnete.',
      kicker: 'AI, která postaví celý e-shop',
      lead: 'Popíšete obchod a Quante ho postaví: napíše kód e-shopu, nasadí ho na Vercel a hlídá, aby se sestavil. Když build selže, přečte chybu a opraví se sám.',
      features: ['Zadání v chatu', 'Kód pro každý obchod zvlášť', 'Sestaví a opraví se sám', 'Úpravy větou', 'Vlastní administrace', 'Kód si stáhnete jako ZIP'],
      href: '/produkty/quantecode',
      cta: 'Více o Quante',
    },
    {
      id: 'qgent',
      kind: 'chat',
      title: 'Qgent',
      text: '20 AI agentů najednou projde váš e-shop a navrhne úpravy, nebo z něj postaví nový. Na tomhle webu odpovídá na vaše dotazy.',
      kicker: '20 AI agentů pro váš e-shop',
      lead: 'Zadáte adresu e-shopu a dvacet agentů ho projde vrstvu po vrstvě: nadpisy, texty, ceny, dopravu, SEO, mobil i právní minimum. Návrhy přijmete, nebo odmítnete, a z přijatých vám agenti postaví nový obchod. Na tomhle webu odpovídá návštěvníkům.',
      features: ['20 specialistů naráz, živě po vrstvách', 'Každý návrh přijmete, nebo odmítnete', 'Nový e-shop podle starého', 'Ve Studiu i úpravy kódu po potvrzení'],
      href: '/produkty/qgent',
      cta: 'Více o Qgentu',
    },
    {
      id: 'qads',
      kind: 'spark',
      title: 'Qads',
      text: 'Reklamní videa a fotky produktů, které vytvoří AI.',
      kicker: 'Reklama z jedné fotky',
      lead: 'Nahrajete fotku produktu a Qads z ní udělá reklamní fotky a krátká videa pro sítě. Hotové soubory si stáhnete a použijete, kde chcete.',
      features: ['9:16, 4:5, 1:1 i 16:9', 'Pět stylů od packshotu po film', 'Videa v 1080p, 4 až 30 sekund', 'Reklamní texty ve čtyřech jazycích', 'Stažení jako ZIP'],
      href: '/produkty/qads',
      cta: 'Více o Qads',
    },
  ] satisfies {
    id: 'quante' | 'qgent' | 'qads'; kind: Object3DKind; title: string; text: string
    kicker: string; lead: string; features: string[]; href: string; cta: string
  }[],
}

/** Screens of our own products (public/produkty/). */
export const productScreens = {
  quante: {
    video: '/produkty/quante-studio.mp4',
    poster: '/produkty/quante-store.webp',
    url: 'quantecode.com/project/aether',
    steps: [
      { src: '/produkty/quante-chat.webp', caption: 'Zadání', text: 'Quante se ptá jako designér.' },
      { src: '/produkty/quante-build.webp', caption: 'Build', text: 'Chybu najde a opraví sám.' },
      { src: '/produkty/quante-edit.webp', caption: 'Úpravy', text: 'Změnu napíšete jednou větou.' },
    ],
  },
  qgent: {
    src: '/produkty/qgent-answer.webp',
    alt: 'Qgent na webu AssetraDigital odpovídá na dotaz, co umí v e-shopu',
    /** The review card in the Studio, drawn in CSS. */
    finding: { title: 'Na úvodní stránce chybí informace o dopravě.', edit: 'Doprava a platby v patičce' },
  },
  qads: {
    composer: '/produkty/qads-composer.webp',
    url: 'quantecode.com/qads',
    ads: [
      { video: '/produkty/qads-keyboard.mp4', poster: '/qads/community/video-keyboard.webp', label: 'Video 9:16' },
      { video: '/produkty/qads-wheel.mp4', poster: '/qads/community/video-wheel.webp', label: 'Video 9:16' },
    ],
    photo: { src: '/qads/community/photo-lighter.webp', label: 'Fotka 1:1' },
  },
}

/**
 * Names of the products we have built, right under the homepage hero (owner, 2026-12-04: "no icons,
 * just the names, each in a different font"). Every name links to its own page on this website
 * (owner 2026-12-14; content/assetra/products.ts). `font` picks
 * the face in `ProductNames.tsx`; `kind` is the short word read out with the name.
 */
export const aiProductNames = {
  label: 'Naše produkty',
  // One calm row of seven, in the owner's order (2026-12-21: „jedna řada sedmi log … klidněji a dražší“).
  items: [
    { name: 'Quante', kind: 'AI e-shopy', href: '/produkty/quantecode', font: 'mono' },
    { name: 'Qgent', kind: '20 AI agentů', href: '/produkty/qgent', font: 'instrument' },
    { name: 'Qads', kind: 'AI reklamy', href: '/produkty/qads', font: 'bricolage' },
    { name: 'El. Sklad', kind: 'Sklad v mobilu', href: '/el-sklad', font: 'shoulders' },
    { name: 'DocThink', kind: 'Kontrola smluv', href: '/docthink', font: 'cormorant' },
    { name: 'BRANKA', kind: 'Fitka a kurty', href: '/produkty/branka', font: 'unbounded' },
    { name: 'Kapsa', kind: 'Osobní finance', href: '/kapsa', font: 'fraunces' },
  ] satisfies {
    name: string; kind: string; href: string
    font: 'mono' | 'fraunces' | 'instrument' | 'bricolage' | 'shoulders' | 'cormorant' | 'unbounded'
  }[],
}

/**
 * BRANKA — our software for gyms, courts and classes (owner, 2026-10-27). Screens are the
 * product's own app screenshots from branka-site.vercel.app (public/branka/). Product facts only
 * as that site states them; its price stays on its own site.
 */
export const aiBranka = {
  label: 'Branka',
  title: 'Branka',
  kicker: 'Software pro fitka, kurty a lekce',
  lead: 'Rezervace po telefonu, storna přes Messenger a permanentky v sešitě nahradí jedna aplikace. Členové si v ní rezervují a otevírají dveře telefonem, majitel vidí celé fitko na jedné obrazovce. Provoz bez recepce.',
  features: [
    'Rezervace kurtů, lekcí i trenérů',
    'Dveře se otevírají telefonem nebo QR kódem',
    'Platby kartou, Apple Pay a Google Pay rovnou na účet fitka',
    'Kdo je uvnitř, tržby a rezervace v reálném čase',
    'Aplikace pro iOS i Android, administrace na webu',
    'Převod členů ze starého systému, tabulky i sešitu',
  ],
  href: 'https://branka-site.vercel.app',
  cta: 'Prohlédnout Branku',
  /** Three phones in the stage: left, centre (front), right. */
  stage: [
    { src: '/branka/rezervace.webp', alt: 'Branka: rozvrh kurtů s volnými a obsazenými časy' },
    { src: '/branka/domu.webp', alt: 'Branka: úvodní obrazovka člena s počtem lidí ve fitku a další rezervací' },
    { src: '/branka/sprava.webp', alt: 'Branka: správa fitka s lidmi uvnitř, tržbami a otevřením dveří na dálku' },
  ],
  screens: [
    { src: '/branka/vstup.webp', caption: 'Vstup', text: 'Klepni a dveře se odemknou.' },
    { src: '/branka/trener.webp', caption: 'Trenéři', text: 'Profil, hodnocení a volné termíny.' },
    { src: '/branka/ja.webp', caption: 'Statistiky', text: 'Návštěvy, čas v pohybu, série týdnů.' },
    { src: '/branka/vstup-open.webp', caption: 'Otevřeno', text: 'Bez čipů, karet a klíčů.' },
  ],
  automate: {
    title: 'Zautomatizujeme i to vaše',
    text: 'Branka je jeden příklad provozu, který jde automatizovat. Pošlete nám, co vás ve firmě zdržuje, a zkusíme zautomatizovat jakékoliv zadání, které nám dáte: rezervace, objednávky, dokumenty, provoz, cokoliv.',
    cta: 'Zadat automatizaci',
  },
}

export const aiWebShop = {
  label: 'Web & Eshop',
  title: 'Weby a e-shopy děláme dál',
  text: 'Web nebo e-shop na míru bez vstupní investice. Platíte měsíční paušál, ve kterém je hosting, správa i drobné úpravy.',
  href: '/web-eshop',
  cta: 'Web & Eshop',
}

/**
 * Indicative packages (owner 2026-12-11: „Na webu chybí orientační ceny i doby dodání… 2–3 balíčky
 * s cenou ‚od‘ a dobou dodání prototypu“). Prices and times are the owner's business decision —
 * change them only here. No VAT wording until VAT is decided (site.ts `pricing.vat`), no company data.
 * `need` must be one of LEAD_NEEDS: the package's button picks it in the contact form.
 */
export const aiPackages = {
  label: 'Balíčky',
  title: 'Orientační ceny',
  sub: 'Ať hned víte, jestli jsme ve vašem rozpočtu. Každý projekt začíná prototypem na vašich datech: vyzkoušíte si ho dřív, než se pustíme do vývoje.',
  items: [
    {
      id: 'start',
      name: 'AI start',
      tag: 'jeden proces',
      what: 'AI asistent nebo automatizace jedné opakované činnosti.',
      from: '14 990',
      prototype: 'do 7 dní',
      includes: ['Asistent nad vašimi dokumenty, nebo jedna automatizace', 'Napojení na e-mail, web nebo tabulku', 'Předání člověku, když si AI neví rady', 'Spuštění a zaškolení týmu'],
      need: 'AI řešení',
      hot: false,
    },
    {
      id: 'integrace',
      name: 'AI integrace',
      tag: 'nejčastější',
      what: 'AI napojená do systémů, ve kterých už pracujete.',
      from: '49 990',
      prototype: 'do 14 dní',
      includes: ['E-shop, CRM, účetnictví nebo helpdesk', 'Několik navazujících kroků v jednom toku', 'Hlídání nákladů a limitů AI', 'Přehled, co AI udělala a proč'],
      need: 'AI řešení',
      hot: true,
    },
    {
      id: 'software',
      name: 'Software',
      tag: 'celý produkt',
      what: 'Software na míru: CRM, klientský portál nebo MVP kolem AI jádra.',
      from: '89 990',
      prototype: 'do 4 týdnů',
      includes: ['Návrh architektury a rozhraní', 'Webová aplikace s přihlášením a rolemi', 'API a napojení na vaše data', 'Kód a data předáme'],
      need: 'Software na míru',
      hot: false,
    },
  ],
  /** One line under the cards: what „od“ and „prototyp“ mean. */
  fine: 'Ceny jsou orientační, „od“ znamená nejmenší běžný rozsah. Přesnou cenu a termín dostanete v nabídce po konzultaci zdarma. Prototyp je funkční ukázka na vašich datech; doba běží od dodání podkladů.',
  cta: 'Probrat projekt',
  webShop: { text: 'Web nebo e-shop bez AI?', label: 'Ceník webů a e-shopů', href: '/web-eshop#cenik' },
} satisfies {
  label: string; title: string; sub: string; fine: string; cta: string
  webShop: { text: string; label: string; href: string }
  items: { id: string; name: string; tag: string; what: string; from: string; prototype: string; includes: string[]; need: 'AI řešení' | 'Software na míru'; hot: boolean }[]
}

export const aiSteps = {
  label: 'Postup',
  title: 'Jak spolupráce probíhá',
  steps: [
    { hash: 'b71e0a2', title: 'Konzultace', text: 'Zdarma. Probereme nápad, vaše data a co má AI dělat.' },
    { hash: '4d9c3f8', title: 'Návrh a prototyp', text: 'Navrhneme řešení a ověříme, že funguje na vašich datech.' },
    { hash: 'c2a8e61', title: 'Vývoj', text: 'Postavíme ho a napojíme na vaše systémy.' },
    { hash: '7f30d95', title: 'Spuštění a provoz', text: 'Spustíme, hlídáme a dál vylepšujeme.' },
  ],
}
