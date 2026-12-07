// Právní stránky obchodu česky (CLAUDE.md §13zh). Obchodní podmínky podle českého práva pro prodávající
// z ČR: zákon č. 89/2012 Sb. (občanský zákoník) a č. 634/1992 Sb. (o ochraně spotřebitele), poučení
// o odstoupení a vzorový formulář doslovně podle nařízení vlády č. 29/2023 Sb. ve znění č. 66/2026 Sb.
// Prodávající mimo ČR dostanou obecné podmínky. Ověřeno 2026-12-07.

import { STORE_STRINGS } from '../store-template/i18n-strings.ts'
import {
  COI, LANG_NAMES_IN, UOOU, fullAddress, listOf, textsDate, toolLine, toolName,
  type LegalCtx, type LegalPack, type LegalPage,
} from './shared.ts'

const L = 'cs' as const
const W = STORE_STRINGS.cs

function seller(ctx: LegalCtx): string {
  return ctx.b.name || 'provozovatel obchodu'
}

function contactLine(ctx: LegalCtx): string {
  const b = ctx.b
  const parts = [b.email ? `e-mail ${b.email}` : '', b.phone ? `telefon ${b.phone}` : ''].filter(Boolean)
  return parts.length ? parts.join(', ') : 'viz stránka Kontakt'
}

function sellerIntro(ctx: LegalCtx): string {
  const b = ctx.b
  const ids = [b.taxId ? `IČO ${b.taxId}` : '', b.vatId ? `DIČ ${b.vatId}` : ''].filter(Boolean).join(', ')
  const addr = fullAddress(b, L)
  return `Prodávajícím je ${seller(ctx)}${ids ? ` (${ids})` : ''}${addr ? `, se sídlem ${addr}` : ''} (dále jen „prodávající“ nebo „my“). Kontakt: ${contactLine(ctx)}.`
}

function payments(ctx: LegalCtx): string[] {
  const p = ctx.p
  const out = ['platební kartou přes zabezpečenou platební bránu']
  if (p?.providers?.length) out.push('online kartou nebo bankovním tlačítkem přes platební bránu')
  if (p?.bankTransfer?.enabled === true) out.push('bankovním převodem – číslo účtu, částku a variabilní symbol uvidíte po odeslání objednávky a v potvrzovacím e-mailu; zboží odešleme po připsání platby na náš účet')
  if (p?.cod?.enabled === true) out.push('na dobírku – zaplatíte při převzetí zásilky; výši příplatku uvidíte v košíku')
  return out
}

function shippingMethods(ctx: LegalCtx): string {
  const s = ctx.s
  const names = (s?.methods ?? []).map((m) => m.label).filter(Boolean)
  if (s?.pickupEnabled) names.push('osobní odběr')
  return names.length ? listOf(names, 'a') : 'způsoby uvedenými v košíku'
}

function langList(ctx: LegalCtx): string {
  return listOf(ctx.langs.map((l) => LANG_NAMES_IN.cs[l]), 'a')
}

function termsCz(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  const who = [seller(ctx), addr, b.phone ? `tel. ${b.phone}` : '', b.email ? `e-mail ${b.email}` : ''].filter(Boolean).join(', ')
  const returnTo = [seller(ctx), addr].filter(Boolean).join(', ')
  return {
    title: 'Obchodní podmínky',
    lang: L,
    sections: [
      {
        heading: '1. Úvodní ustanovení',
        body: [
          `Tyto obchodní podmínky upravují nákup zboží v tomto internetovém obchodě. ${sellerIntro(ctx)}`,
          'Vztahy neupravené těmito podmínkami se řídí zákonem č. 89/2012 Sb., občanský zákoník, a jste-li spotřebitel, také zákonem č. 634/1992 Sb., o ochraně spotřebitele. Spotřebitelem je každý, kdo nakupuje mimo rámec své podnikatelské činnosti nebo samostatného výkonu povolání.',
        ],
      },
      {
        heading: '2. Objednávka a uzavření smlouvy',
        body: [
          'Zboží vyberete a vložíte do košíku. V košíku vyplníte jméno a příjmení, e-mail, případně telefon a doručovací adresu, zvolíte způsob dopravy a platby a uvidíte celkovou cenu včetně dopravy a případných příplatků.',
          `Až do odeslání objednávky můžete v košíku všechny údaje zkontrolovat a opravit, měnit množství i odebírat zboží – chyby při zadávání tak zjistíte a opravíte ještě před odesláním. Objednávku odešlete tlačítkem „${W.placeOrder}“ (při platbě online „${W.proceedToPayment}“); tím se zavazujete zaplatit kupní cenu.`,
          'Smlouva je uzavřena okamžikem, kdy Vám přijetí objednávky potvrdíme e-mailem. Zjevnou chybou v ceně (například překlepem) nejsme vázáni; v takovém případě Vás budeme kontaktovat a již zaplacenou částku Vám bez zbytečného odkladu vrátíme.',
          'Uzavřenou smlouvu (objednávku) archivujeme v elektronické podobě po dobu potřebnou k jejímu splnění a po dobu stanovenou právními předpisy; třetím osobám není přístupná. Tyto obchodní podmínky jsou na této stránce kdykoli k dispozici a můžete si je uložit nebo vytisknout.',
          `Smlouvu lze uzavřít v těchto jazycích: ${langList(ctx)}. Nejsme vázáni žádným kodexem chování. Za použití prostředků komunikace na dálku (internet, telefon) neúčtujeme nic navíc.`,
        ],
      },
      {
        heading: '3. Cena a platba',
        body: [
          `Ceny jsou uvedeny u zboží a v košíku${b.vatRegistered ? ' včetně DPH' : '; prodávající není plátcem DPH'}. Cenu dopravy a případný příplatek za zvolený způsob platby uvidíte v košíku před odesláním objednávky.`,
          `Zaplatit můžete: ${payments(ctx).join('; ')}. Způsoby platby dostupné pro Vaši objednávku vidíte v košíku.`,
          'Po zaplacení Vám e-mailem pošleme doklad o koupi.',
        ],
      },
      {
        heading: '4. Doprava a dodání',
        body: [
          `Zboží doručujeme těmito způsoby: ${shippingMethods(ctx)}. Cenu jednotlivých způsobů vidíte v košíku${ctx.s?.freeShippingFrom ? '; od částky uvedené v košíku je doprava zdarma' : ''}.`,
          'Není-li u zboží uvedeno jinak, odešleme je bez zbytečného odkladu a dodáme nejpozději do 30 dnů od uzavření smlouvy; při platbě převodem běží tato lhůta od připsání platby.',
          'Při převzetí zkontrolujte neporušenost obalu. Je-li zásilka zjevně poškozená, můžete ji odmítnout nebo s dopravcem sepsat záznam o poškození. Nebezpečí škody na zboží přechází na Vás jeho převzetím.',
        ],
      },
      {
        heading: '5. Poučení o právu na odstoupení od smlouvy',
        body: [
          'Jste-li spotřebitel, máte právo od smlouvy uzavřené v tomto obchodě odstoupit podle následujícího poučení.',
          'Právo odstoupit od smlouvy',
          'Do 14 dnů máte právo odstoupit od této smlouvy bez udání důvodu. Lhůta pro odstoupení od smlouvy končí uplynutím 14 dnů ode dne následujícího po dni, kdy Vy nebo Vámi určená třetí osoba (jiná než dopravce) převezmete zboží; jde-li o více kusů zboží dodávaných samostatně, poslední kus zboží.',
          `Odstoupit od této smlouvy můžete jakýmkoli jednoznačným prohlášením adresovaným ${who} (například dopisem zaslaným prostřednictvím provozovatele poštovních služeb nebo prostřednictvím elektronické pošty). Můžete použít přiložený vzorový formulář pro odstoupení od smlouvy, není to však Vaší povinností.`,
          'Aby byla dodržena lhůta pro odstoupení od této smlouvy, postačuje odeslat odstoupení od smlouvy před uplynutím příslušné lhůty.',
          'Důsledky odstoupení od smlouvy',
          'Pokud odstoupíte od této smlouvy, vrátíme Vám bez zbytečného odkladu, nejpozději do 14 dnů ode dne, kdy nám došlo Vaše odstoupení od smlouvy, všechny peněžní prostředky, které jsme od Vás na základě smlouvy přijali, včetně nákladů na dodání (kromě dodatečných nákladů vzniklých v důsledku Vámi zvoleného způsobu dodání, který je jiný než námi nabízený nejlevnější způsob dodání). Pro vrácení peněžních prostředků použijeme stejný platební prostředek, který jste použil(a) pro provedení počáteční transakce, pokud jste výslovně neurčil(a) jinak. V žádném případě Vám tím nevzniknou další náklady. Přijaté peněžní prostředky můžeme vrátit až po obdržení vráceného zboží nebo až prokážete, že jste zboží odeslal(a) zpět, podle toho, co nastane dříve.',
          `Zboží bez zbytečného odkladu, nejpozději do 14 dnů ode dne, kdy došlo k odstoupení od této smlouvy, zašlete zpět nebo je předejte na adrese ${returnTo || 'uvedené na stránce Kontakt'}. Lhůta se považuje za zachovanou, pokud nám zboží odešlete zpět před uplynutím 14 dnů.`,
          'Ponesete přímé náklady spojené s vrácením zboží.',
          'Odpovídáte pouze za snížení hodnoty zboží, které vzniklo v důsledku nakládání s tímto zbožím jinak, než je nutné k obeznámení se s povahou, vlastnostmi a funkčností zboží.',
          'Od smlouvy nelze odstoupit zejména u zboží upraveného podle Vašeho přání nebo pro Vaši osobu, u zboží, které podléhá rychlé zkáze, u zboží v uzavřeném obalu, které jste z obalu vyňal(a) a z hygienických důvodů jej není možné vrátit, a u zvukové nebo obrazové nahrávky či počítačového programu, pokud jste porušil(a) jejich původní obal (§ 1837 občanského zákoníku).',
        ],
      },
      {
        heading: '6. Vzorový formulář pro odstoupení od smlouvy',
        body: [
          '(vyplňte tento formulář a pošlete jej zpět pouze v případě, že chcete odstoupit od smlouvy)',
          'Odstoupení od smlouvy',
          `– Adresát: ${[seller(ctx), addr, b.email].filter(Boolean).join(', ')}`,
          '– Oznamuji/oznamujeme*), že tímto odstupuji/odstupujeme*) od smlouvy o koupi tohoto zboží*)/o poskytnutí těchto služeb*):',
          '– Datum objednání*)/datum obdržení*):',
          '– Jméno a příjmení spotřebitele/spotřebitelů:',
          '– Adresa spotřebitele/spotřebitelů:',
          '– Datum:',
          '– Podpis spotřebitele/spotřebitelů (pouze pokud je tento formulář zasílán na listině):',
          '*) Nehodící se škrtněte nebo údaje doplňte.',
        ],
      },
      {
        heading: '7. Práva z vadného plnění (reklamace)',
        body: [
          'Odpovídáme za to, že zboží při převzetí nemá vady – zejména že odpovídá popisu, je vhodné k účelu, k němuž se obvykle používá, a je dodáno v ujednaném množství a jakosti, s ujednaným příslušenstvím a návodem k použití.',
          'Vadu, která se u zboží projeví do dvou let od převzetí, můžete uplatnit u nás. Projeví-li se vada v průběhu jednoho roku od převzetí, má se za to, že zboží bylo vadné již při převzetí, neodporuje-li tomu povaha zboží nebo vady.',
          'Má-li zboží vadu, můžete požadovat jeho opravu nebo výměnu. Není-li to možné, odmítneme-li vadu odstranit nebo ji neodstraníme v přiměřené době, projeví-li se vada opakovaně nebo jde-li o podstatné porušení smlouvy, můžete požadovat přiměřenou slevu nebo od smlouvy odstoupit. Pro nevýznamnou vadu od smlouvy odstoupit nelze.',
          `Reklamaci uplatníte ${b.email ? `e-mailem na ${b.email}` : 'e-mailem'}${addr ? ` nebo na adrese ${addr}` : ''}; uveďte číslo objednávky, popis vady a jaké vyřízení požadujete. Uplatnění reklamace Vám bez zbytečného odkladu potvrdíme v textové podobě (kdy jste ji uplatnil(a), co je jejím obsahem a jaké vyřízení požadujete). Reklamaci vyřídíme bez zbytečného odkladu, nejpozději do 30 dnů ode dne jejího uplatnění, nedohodneme-li se na delší lhůtě, a její vyřízení Vám rovněž potvrdíme v textové podobě.`,
          'Reklamované zboží převezmeme na vlastní náklady. Máte právo na náhradu nákladů účelně vynaložených při uplatnění oprávněné reklamace.',
        ],
      },
      {
        heading: '8. Recenze',
        body: [
          'Pokud obchod zobrazuje hodnocení nebo ohlasy zákazníků, neověřujeme, zda pocházejí od spotřebitelů, kteří zboží skutečně zakoupili nebo užili.',
        ],
      },
      {
        heading: '9. Stížnosti a mimosoudní řešení sporů',
        body: [
          `Stížnosti vyřizujeme ${b.email ? `na e-mailu ${b.email}` : 'prostřednictvím kontaktů na stránce Kontakt'}.`,
          `Jste-li spotřebitel, máte právo na mimosoudní řešení sporu z kupní smlouvy. Příslušným subjektem je ${COI.name}, ${COI.address}, IČO ${COI.ico}, ${COI.adrUrl}. Návrh můžete podat nejpozději do jednoho roku ode dne, kdy jste u nás právo, které je předmětem sporu, poprvé uplatnil(a).`,
          `Dozor nad dodržováním povinností na ochranu spotřebitele vykonává ${COI.name} (${COI.web}), nad ochranou osobních údajů ${UOOU.name} (${UOOU.web}).`,
        ],
      },
      {
        heading: '10. Závěrečná ustanovení',
        body: [
          'Smlouva a tyto obchodní podmínky se řídí českým právem. Jste-li spotřebitel s obvyklým bydlištěm v jiném státě Evropské unie, nepřicházíte o ochranu, kterou Vám poskytují kogentní ustanovení práva tohoto státu.',
          'Zpracování osobních údajů popisují Zásady ochrany osobních údajů.',
          `Tyto obchodní podmínky platí od ${textsDate(L)}. Pro objednávku platí znění účinné v okamžiku jejího odeslání.`,
        ],
      },
    ],
  }
}

function termsGeneric(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Obchodní podmínky',
    lang: L,
    sections: [
      { heading: '1. Prodávající', body: [`Tyto obchodní podmínky upravují nákup zboží v tomto internetovém obchodě. ${sellerIntro(ctx)}`] },
      {
        heading: '2. Objednávka a uzavření smlouvy',
        body: [
          `Až do odeslání objednávky můžete v košíku všechny údaje zkontrolovat a opravit. Objednávku odešlete tlačítkem „${W.placeOrder}“ (při platbě online „${W.proceedToPayment}“); tím se zavazujete zaplatit kupní cenu. Smlouva je uzavřena okamžikem, kdy Vám přijetí objednávky potvrdíme e-mailem.`,
          `Smlouvu lze uzavřít v těchto jazycích: ${langList(ctx)}.`,
        ],
      },
      {
        heading: '3. Cena a platba',
        body: [`Ceny jsou konečné a uvedené u zboží a v košíku, kde uvidíte i cenu dopravy. Zaplatit můžete: ${payments(ctx).join('; ')}.`],
      },
      { heading: '4. Doprava', body: [`Zboží doručujeme těmito způsoby: ${shippingMethods(ctx)}. Ceny a předpokládané doby dodání uvidíte v košíku.`] },
      {
        heading: '5. Odstoupení od smlouvy a reklamace',
        body: [
          `Jste-li spotřebitel, máte právo od smlouvy uzavřené na dálku odstoupit v zákonné lhůtě (v Evropské unii 14 dní od převzetí zboží) bez udání důvodu. Odstoupení i reklamaci nám pošlete ${b.email ? `na ${b.email}` : 'na kontakt uvedený na stránce Kontakt'}${addr ? ` nebo na adresu ${addr}` : ''}. Vaše zákonná práva z vadného plnění tím nejsou dotčena.`,
        ],
      },
      {
        heading: '6. Rozhodné právo',
        body: [
          'Smlouva se řídí právem státu, v němž má prodávající sídlo; jste-li spotřebitel, nepřicházíte o ochranu, kterou Vám poskytují kogentní ustanovení práva státu Vašeho obvyklého bydliště.',
          `Tyto obchodní podmínky platí od ${textsDate(L)}.`,
        ],
      },
    ],
  }
}

function adNetworkSharing(ctx: LegalCtx): string[] {
  if (!ctx.tools.length) return []
  const names = ctx.tools.map((t) => `${toolName(t, L)} (${t.provider})`).join(', ')
  return [
    `Jen pokud to povolíte v cookie liště, dostávají analytické a reklamní nástroje uvedené v Zásadách cookies – ${names} – údaje o Vaší návštěvě: zobrazené stránky, prohlížené zboží a zboží vložené do košíku, Vaše objednávky a jejich hodnotu, spolu s IP adresou, údaji o prohlížeči a identifikátory ve svých cookies. Používají je k měření našich reklam a obchodu, reklamní sítě také k zobrazování relevantní reklamy. Za shromáždění a předání těchto údajů odpovídáme společně s poskytovatelem; co s nimi poskytovatel dělá dál, upravují jeho vlastní zásady ochrany osobních údajů a někteří je mohou předávat mimo EU se zárukami, které v nich popisují. Souhlas můžete kdykoli odvolat v Nastavení cookies na stránce Zásady cookies.`,
  ]
}

function privacy(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Zásady ochrany osobních údajů',
    lang: L,
    sections: [
      {
        heading: '1. Správce',
        body: [`Správcem Vašich osobních údajů je ${seller(ctx)}${b.taxId ? `, IČO ${b.taxId}` : ''}${addr ? `, ${addr}` : ''}. Kontakt: ${contactLine(ctx)}.`],
      },
      {
        heading: '2. Jaké údaje zpracováváme',
        body: [
          'Při objednávce: jméno a příjmení, e-mail, telefon (je-li uveden), doručovací adresu, obsah objednávky, způsob a stav platby. Při návštěvě obchodu: technické údaje, jako je IP adresa a typ prohlížeče, a cookies podle Zásad cookies. Povolíte-li cookies a přišli jste přes reklamu, uložíme k objednávce také označení této reklamy (parametry utm_* a identifikátor kliknutí reklamní sítě), abychom věděli, která reklama objednávku přinesla.',
        ],
      },
      {
        heading: '3. Proč a na jakém základě',
        body: [
          'Vyřízení objednávky, platba, doprava a komunikace k objednávce – plnění smlouvy (čl. 6 odst. 1 písm. b) GDPR). Účetnictví a daně – plnění právní povinnosti (písm. c). Ochrana před podvody a obhajoba našich nároků – oprávněný zájem (písm. f). Analytické a marketingové cookies a měření reklam – Váš souhlas (písm. a), který můžete kdykoli odvolat.',
          'Údaje potřebné k vyřízení objednávky jsou nutné k uzavření smlouvy; bez nich objednávku vyřídit nemůžeme. Automatizované rozhodování ani profilování s právními účinky neprovádíme.',
        ],
      },
      {
        heading: '4. Komu údaje předáváme',
        body: [
          'Údaje předáváme jen tomu, kdo je potřebuje k provozu obchodu: poskytovatelům plateb, dopravcům, poskytovateli platformy e-shopu a e-mailových a hostingových služeb. Jednají podle našich pokynů nebo podle vlastních povinností k ochraně údajů. Osobní údaje neprodáváme.',
          ...adNetworkSharing(ctx),
        ],
      },
      {
        heading: '5. Jak dlouho',
        body: [
          'Údaje o objednávkách a doklady uchováváme po dobu stanovenou účetními a daňovými předpisy (zpravidla 10 let) a po dobu, kdy lze uplatnit práva ze smlouvy. Ostatní údaje jen po dobu nezbytnou k účelům výše, údaje na základě souhlasu do jeho odvolání.',
        ],
      },
      {
        heading: '6. Vaše práva',
        body: [
          `Máte právo na přístup ke svým údajům, jejich opravu, výmaz, omezení zpracování a přenositelnost, právo vznést námitku proti zpracování na základě oprávněného zájmu a právo kdykoli odvolat souhlas. Napište nám ${b.email ? `na ${b.email}` : 'na kontakt uvedený výše'}. Máte také právo podat stížnost u dozorového úřadu – v Česku je to ${UOOU.name}, ${UOOU.address}, ${UOOU.web}.`,
        ],
      },
      { body: [`Tyto zásady platí od ${textsDate(L)}.`] },
    ],
  }
}

function cookies(ctx: LegalCtx): LegalPage {
  const analytics = ctx.tools.filter((t) => t.category === 'analytics')
  const marketing = ctx.tools.filter((t) => t.category === 'marketing')
  const line = (t: (typeof ctx.tools)[number]) => toolLine(t, L, 'Cookies')
  return {
    title: 'Zásady cookies',
    lang: L,
    sections: [
      {
        heading: '1. Co jsou cookies',
        body: ['Cookies jsou malé textové soubory, které si web ukládá do Vašeho zařízení. Tento obchod je používá, aby fungoval, a s Vaším souhlasem také k tomu, abychom věděli, jak se používá, a mohli měřit své reklamy.'],
      },
      {
        heading: '2. Jaké cookies používáme',
        body: [
          'Nezbytné (vždy zapnuté): košík, pokladna a Vaše volba cookies (uložené v místním úložišti prohlížeče), cookie store-lang, která si na 1 rok pamatuje jazyk, který jste si sami vybrali, a uložené překlady obchodu. Bez nich obchod nefunguje, proto je nelze vypnout.',
          analytics.length
            ? 'Analytické (volitelné, jen s Vaším souhlasem):'
            : 'Analytické (volitelné): obchod teď žádný analytický nástroj nepoužívá. Pokud ho začne používat, bude uveden zde a spuštěn jen s Vaším souhlasem.',
          ...analytics.map(line),
          'Marketingové (volitelné, jen s Vaším souhlasem): cookie store_attribution si na 30 dní pamatuje, přes který odkaz reklamy jste přišli, aby se objednávka připsala správné reklamě; zůstává v tomto obchodě a reklamním sítím se nepředává.',
          ...marketing.map(line),
          ...(marketing.length
            ? ['Tyto reklamní sítě dostávají zobrazené stránky, prohlížené zboží a zboží vložené do košíku a Vaše objednávky s jejich hodnotou, propojené s identifikátory ve svých cookies; mohou je spojit s tím, co o Vás vědí z Vašeho účtu u nich. Více v Zásadách ochrany osobních údajů.']
            : []),
        ],
      },
      {
        heading: '3. Jak cookies spravovat',
        body: [
          'Dokud neodpovíte v cookie liště, nespustí se nic volitelného: můžete přijmout vše, ponechat jen nezbytné cookies nebo si vybrat v Nastavení. Svou volbu můžete kdykoli změnit nebo odvolat tlačítkem Nastavení cookies na této stránce; cookies všeho, co vypnete, se z domény tohoto obchodu smažou. Cookies můžete mazat i v nastavení svého prohlížeče.',
        ],
      },
      { body: [`Tyto zásady platí od ${textsDate(L)}. S dotazy se obraťte na ${ctx.b.email || 'kontakt na stránce Kontakt'}.`] },
    ],
  }
}

function contact(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const lines: string[] = []
  if (b.name) lines.push(b.name)
  const addr = fullAddress(b, L)
  if (addr) lines.push(addr)
  if (b.email) lines.push(`E-mail: ${b.email}`)
  if (b.phone) lines.push(`Telefon: ${b.phone}`)
  if (b.taxId) lines.push(`IČO: ${b.taxId}`)
  if (b.vatId) lines.push(`DIČ: ${b.vatId}`)
  return { title: 'Kontakt', lang: L, sections: [{ body: lines.length ? lines : ['Kontaktní údaje zatím nejsou doplněny.'] }] }
}

export const cs: LegalPack = {
  terms: (ctx) => (ctx.czech ? termsCz(ctx) : termsGeneric(ctx)),
  privacy,
  cookies,
  contact,
}
