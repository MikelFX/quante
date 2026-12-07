// Právne stránky obchodu po slovensky (CLAUDE.md §13zh): preklad obchodných podmienok podľa českého práva
// pre predávajúcich z ČR (poučenie o odstúpení a vzorový formulár v znení prílohy I smernice
// 2011/83/EÚ), všeobecné podmienky pre predávajúcich inde. Overené 2026-12-07.

import { STORE_STRINGS } from '../store-template/i18n-strings.ts'
import {
  COI, LANG_NAMES_IN, UOOU, fullAddress, listOf, textsDate, toolLine, toolName,
  type LegalCtx, type LegalPack, type LegalPage,
} from './shared.ts'

const L = 'sk' as const
const W = STORE_STRINGS.sk

function seller(ctx: LegalCtx): string {
  return ctx.b.name || 'prevádzkovateľ obchodu'
}

function contactLine(ctx: LegalCtx): string {
  const b = ctx.b
  const parts = [b.email ? `e-mail ${b.email}` : '', b.phone ? `telefón ${b.phone}` : ''].filter(Boolean)
  return parts.length ? parts.join(', ') : 'pozri stránku Kontakt'
}

function sellerIntro(ctx: LegalCtx): string {
  const b = ctx.b
  const ids = [b.taxId ? `IČO ${b.taxId}` : '', b.vatId ? `DIČ ${b.vatId}` : ''].filter(Boolean).join(', ')
  const addr = fullAddress(b, L)
  return `Predávajúcim je ${seller(ctx)}${ids ? ` (${ids})` : ''}${addr ? `, so sídlom ${addr}` : ''} (ďalej len „predávajúci“ alebo „my“). Kontakt: ${contactLine(ctx)}.`
}

function payments(ctx: LegalCtx): string[] {
  const p = ctx.p
  const out = ['platobnou kartou cez zabezpečenú platobnú bránu']
  if (p?.providers?.length) out.push('online kartou alebo bankovým tlačidlom cez platobnú bránu')
  if (p?.bankTransfer?.enabled === true) out.push('bankovým prevodom – číslo účtu, sumu a variabilný symbol uvidíte po odoslaní objednávky a v potvrdzujúcom e-maile; tovar odošleme po pripísaní platby na náš účet')
  if (p?.cod?.enabled === true) out.push('na dobierku – zaplatíte pri prevzatí zásielky; výšku príplatku uvidíte v košíku')
  return out
}

function shippingMethods(ctx: LegalCtx): string {
  const s = ctx.s
  const names = (s?.methods ?? []).map((m) => m.label).filter(Boolean)
  if (s?.pickupEnabled) names.push('osobný odber')
  return names.length ? listOf(names, 'a') : 'spôsobmi uvedenými v košíku'
}

function langList(ctx: LegalCtx): string {
  return listOf(ctx.langs.map((l) => LANG_NAMES_IN.sk[l]), 'a')
}

function termsCz(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  const who = [seller(ctx), addr, b.phone ? `tel. ${b.phone}` : '', b.email ? `e-mail ${b.email}` : ''].filter(Boolean).join(', ')
  const returnTo = [seller(ctx), addr].filter(Boolean).join(', ')
  return {
    title: 'Obchodné podmienky',
    lang: L,
    sections: [
      {
        heading: '1. Úvodné ustanovenia',
        body: [
          `Tieto obchodné podmienky upravujú nákup tovaru v tomto internetovom obchode. ${sellerIntro(ctx)}`,
          'Vzťahy neupravené týmito podmienkami sa riadia českým zákonom č. 89/2012 Sb., občiansky zákonník, a ak ste spotrebiteľ, aj zákonom č. 634/1992 Sb., o ochrane spotrebiteľa. Spotrebiteľom je každý, kto nakupuje mimo rámca svojej podnikateľskej činnosti alebo samostatného výkonu povolania.',
        ],
      },
      {
        heading: '2. Objednávka a uzavretie zmluvy',
        body: [
          'Tovar si vyberiete a vložíte do košíka. V košíku vyplníte meno a priezvisko, e-mail, prípadne telefón a doručovaciu adresu, zvolíte spôsob dopravy a platby a uvidíte celkovú cenu vrátane dopravy a prípadných príplatkov.',
          `Až do odoslania objednávky môžete v košíku všetky údaje skontrolovať a opraviť, meniť množstvo aj odoberať tovar – chyby pri zadávaní tak zistíte a opravíte ešte pred odoslaním. Objednávku odošlete tlačidlom „${W.placeOrder}“ (pri platbe online „${W.proceedToPayment}“); tým sa zaväzujete zaplatiť kúpnu cenu.`,
          'Zmluva je uzavretá okamihom, keď vám prijatie objednávky potvrdíme e-mailom. Zjavnou chybou v cene (napríklad preklepom) nie sme viazaní; v takom prípade vás budeme kontaktovať a už zaplatenú sumu vám bez zbytočného odkladu vrátime.',
          'Uzavretú zmluvu (objednávku) archivujeme v elektronickej podobe počas doby potrebnej na jej splnenie a počas doby stanovenej právnymi predpismi; tretím osobám nie je prístupná. Tieto obchodné podmienky sú na tejto stránke kedykoľvek k dispozícii a môžete si ich uložiť alebo vytlačiť.',
          `Zmluvu možno uzavrieť v týchto jazykoch: ${langList(ctx)}. Nie sme viazaní žiadnym kódexom správania. Za použitie prostriedkov diaľkovej komunikácie (internet, telefón) neúčtujeme nič navyše.`,
        ],
      },
      {
        heading: '3. Cena a platba',
        body: [
          `Ceny sú uvedené pri tovare a v košíku${b.vatRegistered ? ' vrátane DPH' : '; predávajúci nie je platiteľom DPH'}. Cenu dopravy a prípadný príplatok za zvolený spôsob platby uvidíte v košíku pred odoslaním objednávky.`,
          `Zaplatiť môžete: ${payments(ctx).join('; ')}. Spôsoby platby dostupné pre vašu objednávku vidíte v košíku.`,
          'Po zaplatení vám e-mailom pošleme doklad o kúpe.',
        ],
      },
      {
        heading: '4. Doprava a dodanie',
        body: [
          `Tovar doručujeme týmito spôsobmi: ${shippingMethods(ctx)}. Cenu jednotlivých spôsobov vidíte v košíku${ctx.s?.freeShippingFrom ? '; od sumy uvedenej v košíku je doprava zadarmo' : ''}.`,
          'Ak pri tovare nie je uvedené inak, odošleme ho bez zbytočného odkladu a dodáme najneskôr do 30 dní od uzavretia zmluvy; pri platbe prevodom plynie táto lehota od pripísania platby.',
          'Pri prevzatí skontrolujte neporušenosť obalu. Ak je zásielka zjavne poškodená, môžete ju odmietnuť alebo s dopravcom spísať záznam o poškodení. Nebezpečenstvo škody na tovare prechádza na vás jeho prevzatím.',
        ],
      },
      {
        heading: '5. Poučenie o práve na odstúpenie od zmluvy',
        body: [
          'Ak ste spotrebiteľ, máte právo od zmluvy uzavretej v tomto obchode odstúpiť podľa nasledujúceho poučenia.',
          'Právo na odstúpenie od zmluvy',
          'Máte právo odstúpiť od tejto zmluvy bez uvedenia dôvodu v lehote 14 dní. Lehota na odstúpenie od zmluvy uplynie 14 dní odo dňa, keď vy alebo vami určená tretia osoba s výnimkou dopravcu prevezmete tovar; ak ide o viac kusov tovaru dodávaných samostatne, posledný kus tovaru.',
          `Pri uplatnení práva na odstúpenie od zmluvy nás (${who}) musíte informovať o svojom rozhodnutí odstúpiť od tejto zmluvy jednoznačným vyhlásením (napríklad listom zaslaným poštou alebo e-mailom). Môžete použiť priložený vzorový formulár na odstúpenie od zmluvy, nie je to však povinné.`,
          'Lehota na odstúpenie od zmluvy je zachovaná, ak oznámenie o uplatnení práva na odstúpenie od zmluvy zašlete pred uplynutím lehoty na odstúpenie od zmluvy.',
          'Dôsledky odstúpenia od zmluvy',
          'Ak odstúpite od tejto zmluvy, vrátime vám všetky platby, ktoré ste uhradili v súvislosti s uzavretím zmluvy, najmä kúpnu cenu vrátane nákladov na doručenie tovaru k vám. To sa nevzťahuje na dodatočné náklady, ak ste si zvolili iný druh doručenia, ako je najlacnejší bežný spôsob doručenia, ktorý ponúkame. Platby vám budú vrátené bez zbytočného odkladu, najneskôr do 14 dní odo dňa, keď nám bolo doručené vaše oznámenie o odstúpení od tejto zmluvy. Úhrada platieb bude uskutočnená rovnakým spôsobom, aký ste použili pri vašej platbe, pokiaľ ste výslovne nesúhlasili s iným spôsobom platby, a to bez účtovania akýchkoľvek ďalších poplatkov. Platba bude uhradená až po doručení vráteného tovaru alebo predložení dokladu o zaslaní tovaru späť podľa toho, čo nastane skôr.',
          `Tovar nám zašlite späť alebo ho odovzdajte na adrese ${returnTo || 'uvedenej na stránke Kontakt'} bez zbytočného odkladu, najneskôr do 14 dní odo dňa, keď ste nám oznámili svoje odstúpenie od tejto zmluvy. Lehota sa považuje za dodržanú, ak tovar odošlete späť pred uplynutím 14-dňovej lehoty.`,
          'Priame náklady na vrátenie tovaru znášate vy.',
          'Zodpovedáte len za akékoľvek zníženie hodnoty tovaru v dôsledku zaobchádzania s ním iným spôsobom, než aký je potrebný na zistenie povahy, vlastností a funkčnosti tovaru.',
          'Od zmluvy nemožno odstúpiť najmä pri tovare vyrobenom podľa vašich požiadaviek alebo pre vašu osobu, pri tovare, ktorý podlieha rýchlej skaze, pri tovare v uzavretom obale, ktorý ste z obalu vybrali a z hygienických dôvodov ho nie je možné vrátiť, a pri zvukovej či obrazovej nahrávke alebo počítačovom programe, ak ste porušili ich pôvodný obal (§ 1837 českého občianskeho zákonníka).',
        ],
      },
      {
        heading: '6. Vzorový formulár na odstúpenie od zmluvy',
        body: [
          '(vyplňte a zašlite tento formulár len v prípade, že chcete odstúpiť od zmluvy)',
          `– Komu: ${[seller(ctx), addr, b.email].filter(Boolean).join(', ')}`,
          '– Týmto oznamujem/oznamujeme (*), že odstupujem/odstupujeme (*) od zmluvy na tento tovar/od zmluvy o poskytnutí tejto služby (*):',
          '– Dátum objednania/dátum prijatia (*):',
          '– Meno a priezvisko spotrebiteľa/spotrebiteľov:',
          '– Adresa spotrebiteľa/spotrebiteľov:',
          '– Podpis spotrebiteľa/spotrebiteľov (iba ak sa tento formulár podáva v listinnej podobe):',
          '– Dátum:',
          '(*) Nehodiace sa prečiarknite.',
        ],
      },
      {
        heading: '7. Práva zo zodpovednosti za vady (reklamácia)',
        body: [
          'Zodpovedáme za to, že tovar pri prevzatí nemá vady – najmä že zodpovedá popisu, je vhodný na účel, na ktorý sa obvykle používa, a je dodaný v dohodnutom množstve a kvalite, s dohodnutým príslušenstvom a návodom na použitie.',
          'Vadu, ktorá sa na tovare prejaví do dvoch rokov od prevzatia, môžete uplatniť u nás. Ak sa vada prejaví v priebehu jedného roka od prevzatia, má sa za to, že tovar bol vadný už pri prevzatí, ak tomu neodporuje povaha tovaru alebo vady.',
          'Ak má tovar vadu, môžete požadovať jeho opravu alebo výmenu. Ak to nie je možné, ak odmietneme vadu odstrániť alebo ju neodstránime v primeranej lehote, ak sa vada prejaví opakovane alebo ak ide o podstatné porušenie zmluvy, môžete požadovať primeranú zľavu alebo od zmluvy odstúpiť. Pre nevýznamnú vadu od zmluvy odstúpiť nemožno.',
          `Reklamáciu uplatníte ${b.email ? `e-mailom na ${b.email}` : 'e-mailom'}${addr ? ` alebo na adrese ${addr}` : ''}; uveďte číslo objednávky, popis vady a aké vybavenie požadujete. Uplatnenie reklamácie vám bez zbytočného odkladu potvrdíme v textovej podobe (kedy ste ju uplatnili, čo je jej obsahom a aké vybavenie požadujete). Reklamáciu vybavíme bez zbytočného odkladu, najneskôr do 30 dní odo dňa jej uplatnenia, ak sa nedohodneme na dlhšej lehote, a jej vybavenie vám tiež potvrdíme v textovej podobe.`,
          'Reklamovaný tovar prevezmeme na vlastné náklady. Máte právo na náhradu nákladov účelne vynaložených pri uplatnení oprávnenej reklamácie.',
        ],
      },
      {
        heading: '8. Recenzie',
        body: ['Ak obchod zobrazuje hodnotenia alebo ohlasy zákazníkov, neoverujeme, či pochádzajú od spotrebiteľov, ktorí tovar skutočne kúpili alebo používali.'],
      },
      {
        heading: '9. Sťažnosti a mimosúdne riešenie sporov',
        body: [
          `Sťažnosti vybavujeme ${b.email ? `na e-maile ${b.email}` : 'prostredníctvom kontaktov na stránke Kontakt'}.`,
          `Ak ste spotrebiteľ, máte právo na mimosúdne riešenie sporu z kúpnej zmluvy. Príslušným subjektom je Česká obchodná inšpekcia (${COI.name}), ${COI.address}, Česká republika, IČO ${COI.ico}, ${COI.adrUrl}. Návrh môžete podať najneskôr do jedného roka odo dňa, keď ste u nás právo, ktoré je predmetom sporu, prvýkrát uplatnili.`,
          `Dozor nad dodržiavaním povinností na ochranu spotrebiteľa vykonáva Česká obchodná inšpekcia (${COI.web}), nad ochranou osobných údajov Úrad na ochranu osobných údajov Českej republiky (${UOOU.name}, ${UOOU.web}).`,
        ],
      },
      {
        heading: '10. Záverečné ustanovenia',
        body: [
          'Zmluva a tieto obchodné podmienky sa riadia českým právom. Ak ste spotrebiteľ s obvyklým pobytom v inom štáte Európskej únie, neprichádzate o ochranu, ktorú vám poskytujú kogentné ustanovenia práva tohto štátu.',
          'Spracúvanie osobných údajov opisujú Zásady ochrany osobných údajov.',
          `Tieto obchodné podmienky platia od ${textsDate(L)}. Pre objednávku platí znenie účinné v okamihu jej odoslania.`,
        ],
      },
    ],
  }
}

function termsGeneric(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Obchodné podmienky',
    lang: L,
    sections: [
      { heading: '1. Predávajúci', body: [`Tieto obchodné podmienky upravujú nákup tovaru v tomto internetovom obchode. ${sellerIntro(ctx)}`] },
      {
        heading: '2. Objednávka a uzavretie zmluvy',
        body: [
          `Až do odoslania objednávky môžete v košíku všetky údaje skontrolovať a opraviť. Objednávku odošlete tlačidlom „${W.placeOrder}“ (pri platbe online „${W.proceedToPayment}“); tým sa zaväzujete zaplatiť kúpnu cenu. Zmluva je uzavretá okamihom, keď vám prijatie objednávky potvrdíme e-mailom.`,
          `Zmluvu možno uzavrieť v týchto jazykoch: ${langList(ctx)}.`,
        ],
      },
      { heading: '3. Cena a platba', body: [`Ceny sú konečné a uvedené pri tovare a v košíku, kde uvidíte aj cenu dopravy. Zaplatiť môžete: ${payments(ctx).join('; ')}.`] },
      { heading: '4. Doprava', body: [`Tovar doručujeme týmito spôsobmi: ${shippingMethods(ctx)}. Ceny a predpokladané doby dodania uvidíte v košíku.`] },
      {
        heading: '5. Odstúpenie od zmluvy a reklamácie',
        body: [
          `Ak ste spotrebiteľ, máte právo od zmluvy uzavretej na diaľku odstúpiť v zákonnej lehote (v Európskej únii 14 dní od prevzatia tovaru) bez uvedenia dôvodu. Odstúpenie aj reklamáciu nám pošlite ${b.email ? `na ${b.email}` : 'na kontakt uvedený na stránke Kontakt'}${addr ? ` alebo na adresu ${addr}` : ''}. Vaše zákonné práva zo zodpovednosti za vady tým nie sú dotknuté.`,
        ],
      },
      {
        heading: '6. Rozhodné právo',
        body: [
          'Zmluva sa riadi právom štátu, v ktorom má predávajúci sídlo; ak ste spotrebiteľ, neprichádzate o ochranu, ktorú vám poskytujú kogentné ustanovenia práva štátu vášho obvyklého pobytu.',
          `Tieto obchodné podmienky platia od ${textsDate(L)}.`,
        ],
      },
    ],
  }
}

function adNetworkSharing(ctx: LegalCtx): string[] {
  if (!ctx.tools.length) return []
  const names = ctx.tools.map((t) => `${toolName(t, L)} (${t.provider})`).join(', ')
  return [
    `Len ak to povolíte v cookie lište, dostávajú analytické a reklamné nástroje uvedené v Zásadách cookies – ${names} – údaje o vašej návšteve: zobrazené stránky, prezerané tovary a tovary vložené do košíka, vaše objednávky a ich hodnotu, spolu s IP adresou, údajmi o prehliadači a identifikátormi vo svojich cookies. Používajú ich na meranie našich reklám a obchodu, reklamné siete aj na zobrazovanie relevantnej reklamy. Za zhromaždenie a odovzdanie týchto údajov zodpovedáme spoločne s poskytovateľom; čo s nimi poskytovateľ robí ďalej, upravujú jeho vlastné zásady ochrany osobných údajov a niektorí ich môžu prenášať mimo EÚ so zárukami, ktoré v nich opisujú. Súhlas môžete kedykoľvek odvolať v Nastaveniach cookies na stránke Zásady cookies.`,
  ]
}

function privacy(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Zásady ochrany osobných údajov',
    lang: L,
    sections: [
      { heading: '1. Prevádzkovateľ', body: [`Prevádzkovateľom vašich osobných údajov je ${seller(ctx)}${b.taxId ? `, IČO ${b.taxId}` : ''}${addr ? `, ${addr}` : ''}. Kontakt: ${contactLine(ctx)}.`] },
      {
        heading: '2. Aké údaje spracúvame',
        body: [
          'Pri objednávke: meno a priezvisko, e-mail, telefón (ak je uvedený), doručovaciu adresu, obsah objednávky, spôsob a stav platby. Pri návšteve obchodu: technické údaje, ako je IP adresa a typ prehliadača, a cookies podľa Zásad cookies. Ak povolíte cookies a prišli ste cez reklamu, uložíme k objednávke aj označenie tejto reklamy (parametre utm_* a identifikátor kliknutia reklamnej siete), aby sme vedeli, ktorá reklama objednávku priniesla.',
        ],
      },
      {
        heading: '3. Prečo a na akom základe',
        body: [
          'Vybavenie objednávky, platba, doprava a komunikácia k objednávke – plnenie zmluvy (čl. 6 ods. 1 písm. b) GDPR). Účtovníctvo a dane – plnenie zákonnej povinnosti (písm. c). Ochrana pred podvodmi a obhajoba našich nárokov – oprávnený záujem (písm. f). Analytické a marketingové cookies a meranie reklám – váš súhlas (písm. a), ktorý môžete kedykoľvek odvolať.',
          'Údaje potrebné na vybavenie objednávky sú nevyhnutné na uzavretie zmluvy; bez nich objednávku vybaviť nemôžeme. Automatizované rozhodovanie ani profilovanie s právnymi účinkami nevykonávame.',
        ],
      },
      {
        heading: '4. Komu údaje poskytujeme',
        body: [
          'Údaje poskytujeme len tým, ktorí ich potrebujú na prevádzku obchodu: poskytovateľom platieb, dopravcom, poskytovateľovi platformy e-shopu a e-mailových a hostingových služieb. Konajú podľa našich pokynov alebo podľa vlastných povinností na ochranu údajov. Osobné údaje nepredávame.',
          ...adNetworkSharing(ctx),
        ],
      },
      {
        heading: '5. Ako dlho',
        body: ['Údaje o objednávkach a doklady uchovávame počas doby stanovenej účtovnými a daňovými predpismi (spravidla 10 rokov) a počas doby, keď možno uplatniť práva zo zmluvy. Ostatné údaje len počas doby nevyhnutnej na účely uvedené vyššie, údaje na základe súhlasu do jeho odvolania.'],
      },
      {
        heading: '6. Vaše práva',
        body: [
          `Máte právo na prístup k svojim údajom, ich opravu, vymazanie, obmedzenie spracúvania a prenosnosť, právo namietať proti spracúvaniu na základe oprávneného záujmu a právo kedykoľvek odvolať súhlas. Napíšte nám ${b.email ? `na ${b.email}` : 'na kontakt uvedený vyššie'}. Máte tiež právo podať sťažnosť dozornému orgánu – v Českej republike je to ${UOOU.name}, ${UOOU.address}, ${UOOU.web}, na Slovensku Úrad na ochranu osobných údajov Slovenskej republiky.`,
        ],
      },
      { body: [`Tieto zásady platia od ${textsDate(L)}.`] },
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
        heading: '1. Čo sú cookies',
        body: ['Cookies sú malé textové súbory, ktoré si web ukladá do vášho zariadenia. Tento obchod ich používa, aby fungoval, a s vaším súhlasom aj na to, aby sme vedeli, ako sa používa, a mohli merať svoje reklamy.'],
      },
      {
        heading: '2. Aké cookies používame',
        body: [
          'Nevyhnutné (vždy zapnuté): košík, pokladňa a vaša voľba cookies (uložené v miestnom úložisku prehliadača), cookie store-lang, ktorá si na 1 rok pamätá jazyk, ktorý ste si sami vybrali, a uložené preklady obchodu. Bez nich obchod nefunguje, preto ich nemožno vypnúť.',
          analytics.length
            ? 'Analytické (voliteľné, len s vaším súhlasom):'
            : 'Analytické (voliteľné): obchod teraz nepoužíva žiadny analytický nástroj. Ak ho začne používať, bude uvedený tu a spustený len s vaším súhlasom.',
          ...analytics.map(line),
          'Marketingové (voliteľné, len s vaším súhlasom): cookie store_attribution si na 30 dní pamätá, cez ktorý odkaz reklamy ste prišli, aby sa objednávka pripísala správnej reklame; zostáva v tomto obchode a reklamným sieťam sa neposkytuje.',
          ...marketing.map(line),
          ...(marketing.length
            ? ['Tieto reklamné siete dostávajú zobrazené stránky, prezerané tovary a tovary vložené do košíka a vaše objednávky s ich hodnotou, prepojené s identifikátormi vo svojich cookies; môžu ich spojiť s tým, čo o vás vedia z vášho účtu u nich. Viac v Zásadách ochrany osobných údajov.']
            : []),
        ],
      },
      {
        heading: '3. Ako cookies spravovať',
        body: [
          'Kým neodpoviete v cookie lište, nespustí sa nič voliteľné: môžete prijať všetko, ponechať len nevyhnutné cookies alebo si vybrať v Nastaveniach. Svoju voľbu môžete kedykoľvek zmeniť alebo odvolať tlačidlom Nastavenia cookies na tejto stránke; cookies všetkého, čo vypnete, sa z domény tohto obchodu vymažú. Cookies môžete mazať aj v nastaveniach svojho prehliadača.',
        ],
      },
      { body: [`Tieto zásady platia od ${textsDate(L)}. S otázkami sa obráťte na ${ctx.b.email || 'kontakt na stránke Kontakt'}.`] },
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
  if (b.phone) lines.push(`Telefón: ${b.phone}`)
  if (b.taxId) lines.push(`IČO: ${b.taxId}`)
  if (b.vatId) lines.push(`DIČ: ${b.vatId}`)
  return { title: 'Kontakt', lang: L, sections: [{ body: lines.length ? lines : ['Kontaktné údaje zatiaľ nie sú doplnené.'] }] }
}

export const sk: LegalPack = {
  terms: (ctx) => (ctx.czech ? termsCz(ctx) : termsGeneric(ctx)),
  privacy,
  cookies,
  contact,
}
