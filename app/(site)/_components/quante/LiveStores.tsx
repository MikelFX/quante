'use client'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { quanteApp, type Locale } from '@/content/assetra/modules'

import { StorePreview } from '../ModuleVisual'
import { STORE_SPEED } from '@/content/assetra/store-speed'
import { clsText, seconds } from '@/lib/mobile-speed'
import { NUMBER_LOCALE, ruPlural } from '@/lib/site-lang'
import { FOUNDER_COPY } from '@/lib/founders/copy'
import type { PublicFounder } from '@/lib/founders/model'

// The overview: "stores built in Quante". Owner 2026-12-10: three sample stores in one layout
// said the opposite of what Quante is; 2026-12-11: „jedna tmavá technická a jedna luxusní ukázka
// vedle HLÍNY, třeba AXIOM a Maison Sève“ — and the hero's example chips match these three. HLÍNA
// is the sample store the walk above uses (drawn, labelled „Ukázka“, no address); Axiom and Maison
// Sève are stores Quante really generated and that run (our own test stores, screenshots in
// public/quante/stores/, taken 2026-12-10 / 2026-12-11; the fine print says so). Owner 2026-12-16:
// „vodorovný pás s náhledy desktop + mobil by ukázal šíři stylů“ — Mamut, Kōen and Ardmore & Black
// (also our own generated test stores, screenshots 2026-12-16) join them in one swipeable strip.
// Real customers'
// stores come only from the public registry their owners listed them in (GET /api/agent/v1/shops)
// and are added after ours. Since 2026-12-18 the stores of the founders' program (§13zy: approved by
// the operator, their owners agreed to be shown) come right after ours, as the first real references.
interface Shop { name: string; description: string; url: string; products: number; currency: string | null }

type ShowId = 'hlina' | 'axiom' | 'seve' | 'mamut' | 'koen' | 'ardmore'
type LiveId = Exclude<ShowId, 'hlina'>

interface Showcase {
  id: ShowId
  name: string
  /** null = a drawn sample, not a running store */
  url: string | null
  text: string
  traits: readonly string[]
  brief: string
}

const SHOWCASE_URL = {
  axiom: 'https://axiom.stores.quantecode.com',
  seve: 'https://maison-s-ve.stores.quantecode.com',
  mamut: 'https://mamut.stores.quantecode.com',
  koen: 'https://k-en.stores.quantecode.com',
  ardmore: 'https://ardmore-black.stores.quantecode.com',
} as const satisfies Record<LiveId, string>

/** Height of each 720 px wide page screenshot (public/quante/stores/<id>-page.webp): the hover scroll
 *  stops where the page ends, whatever its length. */
const PAGE_H: Record<LiveId, number> = { axiom: 1700, seve: 1700, mamut: 1700, koen: 1401, ardmore: 1700 }
/** The picture's box is 16:11 (site.css .q-ls-shot): how far up the page slides on hover, in % of its height. */
export const scrollShare = (h: number) => Math.max(0, Math.round((1 - (720 * 11) / 16 / h) * 1000) / 10)

const COPY = {
  cs: {
    made: 'Vygenerováno v Quante',
    sample: 'Ukázka',
    live: 'Živý obchod',
    products: (n: number) => (n === 1 ? '1 produkt' : n >= 2 && n <= 4 ? `${n} produkty` : `${n} produktů`),
    open: 'Otevřít obchod',
    build: 'Postavit podobný',
    shot: (name: string) => `Snímek obchodu ${name} na počítači`,
    phone: (name: string) => `Obchod ${name} na telefonu`,
    scroll: 'Táhlem porovnáte zadání s hotovým obchodem, najetím myší na snímek projedete celou stránku. Pás posunete šipkami nebo tažením.',
    brief: 'Zadání',
    slider: (name: string) => `Zadání a obchod ${name}`,
    sliderValue: (p: number) => `${p} % zadání`,
    strip: 'Obchody postavené v Quante',
    prev: 'Předchozí obchody',
    next: 'Další obchody',
    speed: 'Rychlost na mobilu',
    measureMine: 'Změřit můj obchod',
    measureH: 'Změřte svůj obchod zdarma',
    measureText: 'Stejné měření jako u obchodů výše: Google Lighthouse na simulovaném telefonu. Stačí adresa a přihlášení, nic se na vašem webu nemění.',
    measureLabel: 'Adresa vašeho obchodu',
    measureBtn: 'Změřit zdarma',
    speedHow: (date: string, v: string, runs: number) => `Rychlost na mobilu jsme změřili ${date} nástrojem Google Lighthouse ${v} v mobilním profilu (simulovaný běžný telefon na pomalém 4G), medián z ${runs} měření úvodní stránky. Skóre je ze 100; LCP je čas, kdy se ukáže hlavní obsah (dobré do 2,5 s), CLS jak moc stránka při načítání poskočí (dobré do 0,1). HLÍNA nemá vlastní adresu, proto ji neměříme. Stejné měření pro váš obchod udělá Qgent.`,
    fine: 'Axiom, Maison Sève, Mamut, Kōen a Ardmore & Black jsou naše testovací obchody: každý celý vygenerovalo Quante ze zadání na pár vět, včetně textů a produktů. HLÍNA je ukázka, na které výše procházíme moduly. Nejsou to obchody zákazníků; ty sem přibývají z programu zakladatelů (štítek „Zakladatel“) a z veřejného registru, do kterého je zapsali jejich majitelé.',
    showcase: [
      { id: 'hlina', name: 'HLÍNA', url: null, text: 'Ručně točená keramika z Vysočiny. Světlý, klidný obchod s velkými fotkami a cenami v korunách.', traits: ['Světlý', 'Klidný', 'CZK'], brief: 'Ručně točenou keramiku z naší dílny na Vysočině. Pro lidi, kteří mají rádi klidný domov a věci na roky.' },
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Herní klávesnice a myši. Tmavý technický obchod se specifikacemi u každého produktu.', traits: ['Tmavý', 'Strojové písmo', 'USD'], brief: 'Herní klávesnice a myši pro hráče, kteří řeší každou milisekundu. Technický, tmavý obchod se specifikacemi.' },
      { id: 'seve', name: 'Maison Sève', url: SHOWCASE_URL.seve, text: 'Parfémy z dílny v Grasse. Luxusní obchod se vzdušnou typografií, patkovým písmem a dárkovou sadou.', traits: ['Luxusní', 'Patkové písmo', 'EUR'], brief: 'Ručně míchané parfémy z malé dílny v Provence, šest vůní a dárková sada. Pro lidi, kteří chtějí vůni, ne značku.' },
      { id: 'mamut', name: 'Mamut', url: SHOWCASE_URL.mamut, text: 'Dřevěné hračky z Brna. Teplý, hravý obchod s barevnými dlaždicemi a s humorem v každém textu.', traits: ['Hravý', 'Teplé barvy', 'EUR'], brief: 'Dřevěné hračky z naší dílny v Brně pro rodiny s malými dětmi. Hravý, teplý obchod s humorem, žádná sterilní dokonalost.' },
      { id: 'koen', name: 'Kōen', url: SHOWCASE_URL.koen, text: 'Jeden ručně kovaný kuchařský nůž z dílny v Sakai. Japonský minimalismus, hodně bílého místa a parametry jako v katalogu.', traits: ['Minimalistický', 'Jeden produkt', 'USD'], brief: 'Jeden ručně kovaný japonský kuchařský nůž od kováře ze Sakai. Minimalistický obchod pro jeden produkt, hodně bílého místa a přesné parametry.' },
      { id: 'ardmore', name: 'Ardmore & Black', url: SHOWCASE_URL.ardmore, text: 'Skotská single malt whisky ze staré palírny ve skotské Vysočině. Tmavý obchod s ověřením věku a čtyřmi lahvemi jako z knihovny.', traits: ['Tmavý', 'Ověření věku', 'GBP'], brief: 'Skotská single malt whisky ze staré palírny v Highlands, čtyři lahve včetně ročníku 1994. Tmavý, noblesní obchod s dotazem na věk při vstupu.' },
    ] as readonly Showcase[],
  },
  en: {
    made: 'Generated in Quante',
    sample: 'Sample',
    live: 'Live store',
    products: (n: number) => (n === 1 ? '1 product' : `${n} products`),
    open: 'Open the store',
    build: 'Build one like it',
    shot: (name: string) => `The ${name} store on a computer`,
    phone: (name: string) => `The ${name} store on a phone`,
    scroll: 'Drag the handle to compare the brief with the finished store, hover a picture to scroll through the whole page. Move the strip with the arrows or by dragging.',
    brief: 'Brief',
    slider: (name: string) => `Brief and store ${name}`,
    sliderValue: (p: number) => `${p}% brief`,
    strip: 'Stores built in Quante',
    prev: 'Previous stores',
    next: 'More stores',
    speed: 'Speed on a phone',
    measureMine: 'Measure my store',
    measureH: 'Measure your store for free',
    measureText: 'The same test as the stores above: Google Lighthouse on a simulated phone. Just the address and a sign-in, nothing on your site changes.',
    measureLabel: 'Your store’s address',
    measureBtn: 'Measure for free',
    speedHow: (date: string, v: string, runs: number) => `We measured speed on a phone on ${date} with Google Lighthouse ${v} in its mobile profile (a simulated mid-range phone on slow 4G), the median of ${runs} runs of the home page. The score is out of 100; LCP is when the main content appears (good under 2.5 s), CLS how much the page jumps while loading (good under 0.1). HLÍNA has no address of its own, so it is not measured. Qgent runs the same check on your store.`,
    fine: 'Axiom, Maison Sève, Mamut, Kōen and Ardmore & Black are our own test stores: Quante generated all of each from a brief of a few sentences, texts and products included. HLÍNA is the sample we walk through the modules above. They are not customers’ stores; those arrive here from the founders’ program (the “Founder” tag) and from the public registry their owners listed them in.',
    showcase: [
      { id: 'hlina', name: 'HLÍNA', url: null, text: 'Hand-thrown ceramics from the Czech highlands. A light, calm store with big photos and prices in crowns.', traits: ['Light', 'Calm', 'CZK'], brief: 'Hand-thrown ceramics from our own workshop. For people who like a calm home and things that last.' },
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Gaming keyboards and mice. A dark, technical store with specs on every product.', traits: ['Dark', 'Monospace', 'USD'], brief: 'Gaming keyboards and mice for players who count every millisecond. A dark, technical store with specs.' },
      { id: 'seve', name: 'Maison Sève', url: SHOWCASE_URL.seve, text: 'Perfumes from an atelier in Grasse. A luxury store with airy serif type and a discovery set.', traits: ['Luxury', 'Serif', 'EUR'], brief: 'Hand-blended perfumes from a small atelier in Provence, six scents and a discovery set. For people who want a scent, not a brand.' },
      { id: 'mamut', name: 'Mamut', url: SHOWCASE_URL.mamut, text: 'Wooden toys from Brno. A warm, playful store with colourful tiles and a joke in every line.', traits: ['Playful', 'Warm colours', 'EUR'], brief: 'Wooden toys from our workshop in Brno for families with small children. A playful, warm store with humour, no sterile perfection.' },
      { id: 'koen', name: 'Kōen', url: SHOWCASE_URL.koen, text: 'One hand-forged chef’s knife from a smithy in Sakai. Japanese minimalism, lots of white space and specs like a catalogue.', traits: ['Minimal', 'One product', 'USD'], brief: 'One hand-forged Japanese chef’s knife by a smith in Sakai. A minimal one-product store with lots of white space and exact specs.' },
      { id: 'ardmore', name: 'Ardmore & Black', url: SHOWCASE_URL.ardmore, text: 'Highland single malt Scotch whisky. A dark store with an age check at the door and four bottles shown like a library.', traits: ['Dark', 'Age check', 'GBP'], brief: 'Single malt Scotch whisky from an old Highland distillery, four bottles including a 1994 vintage. A dark, distinguished store that asks your age at the door.' },
    ] as readonly Showcase[],
  },
  de: {
    made: 'In Quante generiert',
    sample: 'Beispiel',
    live: 'Live-Shop',
    products: (n: number) => (n === 1 ? '1 Produkt' : `${n} Produkte`),
    open: 'Shop öffnen',
    build: 'So einen bauen',
    shot: (name: string) => `Der Shop ${name} am Computer`,
    phone: (name: string) => `Der Shop ${name} auf dem Smartphone`,
    scroll: 'Mit dem Regler vergleichen Sie das Briefing mit dem fertigen Shop, mit der Maus über dem Bild scrollen Sie durch die ganze Seite. Den Streifen bewegen Sie mit den Pfeilen oder durch Ziehen.',
    brief: 'Briefing',
    slider: (name: string) => `Briefing und Shop ${name}`,
    sliderValue: (p: number) => `${p} % Briefing`,
    strip: 'Mit Quante gebaute Shops',
    prev: 'Vorherige Shops',
    next: 'Weitere Shops',
    speed: 'Geschwindigkeit auf dem Smartphone',
    measureMine: 'Meinen Shop messen',
    measureH: 'Messen Sie Ihren Shop kostenlos',
    measureText: 'Derselbe Test wie bei den Shops oben: Google Lighthouse auf einem simulierten Smartphone. Nur die Adresse und eine Anmeldung, an Ihrer Website ändert sich nichts.',
    measureLabel: 'Adresse Ihres Shops',
    measureBtn: 'Kostenlos messen',
    speedHow: (date: string, v: string, runs: number) => `Die Geschwindigkeit auf dem Smartphone haben wir am ${date} mit Google Lighthouse ${v} im mobilen Profil gemessen (ein simuliertes Mittelklasse-Smartphone mit langsamem 4G), Median aus ${runs} Messungen der Startseite. Der Score geht bis 100; LCP ist der Moment, in dem der Hauptinhalt erscheint (gut unter 2,5 s), CLS, wie stark die Seite beim Laden springt (gut unter 0,1). HLÍNA hat keine eigene Adresse und wird daher nicht gemessen. Dieselbe Messung macht Qgent für Ihren Shop.`,
    fine: 'Axiom, Maison Sève, Mamut, Kōen und Ardmore & Black sind unsere eigenen Test-Shops: Quante hat jeden vollständig aus einem Briefing von wenigen Sätzen generiert, samt Texten und Produkten. HLÍNA ist das Beispiel, an dem wir oben die Module durchgehen. Es sind keine Shops von Kunden; diese kommen aus dem Gründerprogramm (Abzeichen „Gründer“) und aus dem öffentlichen Register hinzu, in das ihre Inhaber sie eingetragen haben.',
    showcase: [
      { id: 'hlina', name: 'HLÍNA', url: null, text: 'Handgedrehte Keramik aus dem tschechischen Hochland. Ein heller, ruhiger Shop mit großen Fotos und Preisen in Kronen.', traits: ['Hell', 'Ruhig', 'CZK'], brief: 'Handgedrehte Keramik aus unserer eigenen Werkstatt. Für Menschen, die ein ruhiges Zuhause und Dinge für viele Jahre lieben.' },
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Gaming-Tastaturen und -Mäuse. Ein dunkler, technischer Shop mit Datenblatt zu jedem Produkt.', traits: ['Dunkel', 'Monospace', 'USD'], brief: 'Gaming-Tastaturen und -Mäuse für Spieler, die um jede Millisekunde kämpfen. Ein dunkler, technischer Shop mit Datenblättern.' },
      { id: 'seve', name: 'Maison Sève', url: SHOWCASE_URL.seve, text: 'Parfums aus einem Atelier in Grasse. Ein luxuriöser Shop mit luftiger Serifenschrift und einem Probierset.', traits: ['Luxuriös', 'Serifenschrift', 'EUR'], brief: 'Von Hand gemischte Parfums aus einem kleinen Atelier in der Provence, sechs Düfte und ein Probierset. Für Menschen, die einen Duft wollen, keine Marke.' },
      { id: 'mamut', name: 'Mamut', url: SHOWCASE_URL.mamut, text: 'Holzspielzeug aus Brünn. Ein warmer, verspielter Shop mit bunten Kacheln und Humor in jeder Zeile.', traits: ['Verspielt', 'Warme Farben', 'EUR'], brief: 'Holzspielzeug aus unserer Werkstatt in Brünn für Familien mit kleinen Kindern. Ein verspielter, warmer Shop mit Humor, keine sterile Perfektion.' },
      { id: 'koen', name: 'Kōen', url: SHOWCASE_URL.koen, text: 'Ein einziges handgeschmiedetes Kochmesser aus einer Schmiede in Sakai. Japanischer Minimalismus, viel Weißraum und Daten wie im Katalog.', traits: ['Minimalistisch', 'Ein Produkt', 'USD'], brief: 'Ein handgeschmiedetes japanisches Kochmesser von einem Schmied aus Sakai. Ein minimalistischer Shop für ein Produkt, viel Weißraum und genaue Daten.' },
      { id: 'ardmore', name: 'Ardmore & Black', url: SHOWCASE_URL.ardmore, text: 'Schottischer Single Malt Whisky aus den Highlands. Ein dunkler Shop mit Alterskontrolle am Eingang und vier Flaschen wie in einer Bibliothek.', traits: ['Dunkel', 'Alterskontrolle', 'GBP'], brief: 'Schottischer Single Malt Whisky aus einer alten Brennerei in den Highlands, vier Flaschen inklusive Jahrgang 1994. Ein dunkler, vornehmer Shop, der am Eingang nach dem Alter fragt.' },
    ] as readonly Showcase[],
  },
  ru: {
    made: 'Сгенерирован в Quante',
    sample: 'Пример',
    live: 'Работающий магазин',
    products: (n: number) => `${n} ${ruPlural(n, 'товар', 'товара', 'товаров')}`,
    open: 'Открыть магазин',
    build: 'Построить похожий',
    shot: (name: string) => `Магазин ${name} на компьютере`,
    phone: (name: string) => `Магазин ${name} на телефоне`,
    scroll: 'Ползунком сравните задание с готовым магазином, наведите мышь на снимок, чтобы пролистать всю страницу. Ленту двигайте стрелками или перетаскиванием.',
    brief: 'Задание',
    slider: (name: string) => `Задание и магазин ${name}`,
    sliderValue: (p: number) => `${p} % задания`,
    strip: 'Магазины, построенные в Quante',
    prev: 'Предыдущие магазины',
    next: 'Следующие магазины',
    speed: 'Скорость на телефоне',
    measureMine: 'Измерить мой магазин',
    measureH: 'Измерьте свой магазин бесплатно',
    measureText: 'Тот же тест, что и у магазинов выше: Google Lighthouse на симулированном телефоне. Нужны только адрес и вход, на вашем сайте ничего не меняется.',
    measureLabel: 'Адрес вашего магазина',
    measureBtn: 'Измерить бесплатно',
    speedHow: (date: string, v: string, runs: number) => `Скорость на телефоне мы измерили ${date} инструментом Google Lighthouse ${v} в мобильном профиле (симуляция обычного телефона на медленном 4G), медиана ${runs} замеров главной страницы. Оценка из 100; LCP — момент, когда появляется основное содержимое (хорошо до 2,5 с), CLS — насколько страница прыгает при загрузке (хорошо до 0,1). У HLÍNA нет своего адреса, поэтому её не измеряем. Такой же замер для вашего магазина сделает Qgent.`,
    fine: 'Axiom, Maison Sève, Mamut, Kōen и Ardmore & Black — наши собственные тестовые магазины: каждый целиком сгенерировал Quante по заданию в несколько предложений, вместе с текстами и товарами. HLÍNA — пример, на котором мы выше проходим модули. Это не магазины клиентов; те добавляются из программы основателей (значок «Основатель») и из публичного реестра, куда их внесли владельцы.',
    showcase: [
      { id: 'hlina', name: 'HLÍNA', url: null, text: 'Керамика ручной работы с Чешско-Моравской возвышенности. Светлый, спокойный магазин с большими фото и ценами в кронах.', traits: ['Светлый', 'Спокойный', 'CZK'], brief: 'Керамика ручной работы из нашей мастерской. Для тех, кто любит спокойный дом и вещи на годы.' },
      { id: 'axiom', name: 'Axiom', url: SHOWCASE_URL.axiom, text: 'Игровые клавиатуры и мыши. Тёмный технический магазин с характеристиками у каждого товара.', traits: ['Тёмный', 'Моноширинный шрифт', 'USD'], brief: 'Игровые клавиатуры и мыши для тех, кто борется за каждую миллисекунду. Тёмный технический магазин с характеристиками.' },
      { id: 'seve', name: 'Maison Sève', url: SHOWCASE_URL.seve, text: 'Духи из мастерской в Грасе. Роскошный магазин с воздушной типографикой, шрифтом с засечками и пробным набором.', traits: ['Роскошный', 'С засечками', 'EUR'], brief: 'Духи ручного смешивания из маленькой мастерской в Провансе, шесть ароматов и пробный набор. Для тех, кому нужен аромат, а не бренд.' },
      { id: 'mamut', name: 'Mamut', url: SHOWCASE_URL.mamut, text: 'Деревянные игрушки из Брно. Тёплый, игривый магазин с яркими плитками и юмором в каждой строке.', traits: ['Игривый', 'Тёплые цвета', 'EUR'], brief: 'Деревянные игрушки из нашей мастерской в Брно для семей с маленькими детьми. Игривый, тёплый магазин с юмором, без стерильного совершенства.' },
      { id: 'koen', name: 'Kōen', url: SHOWCASE_URL.koen, text: 'Один кованый вручную поварской нож из кузницы в Сакаи. Японский минимализм, много белого пространства и характеристики как в каталоге.', traits: ['Минималистичный', 'Один товар', 'USD'], brief: 'Один японский поварской нож ручной ковки от кузнеца из Сакаи. Минималистичный магазин одного товара, много белого пространства и точные характеристики.' },
      { id: 'ardmore', name: 'Ardmore & Black', url: SHOWCASE_URL.ardmore, text: 'Шотландский односолодовый виски из старой винокурни в Хайленде. Тёмный магазин с проверкой возраста на входе и четырьмя бутылками, как в библиотеке.', traits: ['Тёмный', 'Проверка возраста', 'GBP'], brief: 'Шотландский односолодовый виски из старой винокурни в Хайленде, четыре бутылки, включая винтаж 1994 года. Тёмный, благородный магазин, который на входе спрашивает возраст.' },
    ] as readonly Showcase[],
  },
} as const

/** How many registry stores the section adds after ours. */
const SLOTS = 3

/** A store from the registry, cleaned: an https address and a name, or nothing. */
export function cleanShop(raw: unknown): Shop | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (typeof o.name !== 'string' || typeof o.url !== 'string') return null
  let url: URL
  try { url = new URL(o.url) } catch { return null }
  const name = o.name.trim().slice(0, 60)
  if (url.protocol !== 'https:' || !name) return null
  return {
    name,
    description: typeof o.description === 'string' ? o.description.trim().slice(0, 140) : '',
    url: url.origin,
    products: typeof o.products === 'number' && o.products > 0 ? Math.floor(o.products) : 0,
    currency: typeof o.currency === 'string' ? o.currency.slice(0, 3) : null,
  }
}

const DATE = (iso: string, locale: Locale) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(NUMBER_LOCALE[locale], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** The screenshot's alt names the measured Lighthouse score too (owner 2026-12-18: alt texts for
 *  search engines and AI readers) — measured, never typed, absent for a store without a measurement. */
function scoreNote(id: string, speed: string): string {
  const m = (STORE_SPEED.stores as Record<string, { score?: number } | undefined>)[id]
  return typeof m?.score === 'number' ? ` · ${speed} ${m.score}/100 (Google Lighthouse)` : ''
}

/** Measured, never typed: content/assetra/store-speed.ts comes from scripts/store-speed.mjs. */
function Speed({ id, locale, label, mine }: { id: LiveId; locale: Locale; label: string; mine: string }) {
  const m = (STORE_SPEED.stores as Partial<Record<LiveId, (typeof STORE_SPEED.stores)['axiom']>>)[id]
  if (!m) return null
  return (
    <dl className="q-ls-speed" aria-label={label}>
      <div><dt>{label}</dt><dd><b>{m.score}</b>/100</dd></div>
      <div><dt>LCP</dt><dd>{seconds(m.lcp, locale === 'en' ? 'en' : 'cs')}</dd></div>
      <div><dt>CLS</dt><dd>{clsText(m.cls, locale === 'en' ? 'en' : 'cs')}</dd></div>
      <div className="q-ls-mine"><a href="#zmerit-obchod">{mine}<span aria-hidden="true"> ↓</span></a></div>
    </dl>
  )
}

/** The before/after of a store (owner 2026-12-21: „posuvník popis zadání ↔ vygenerovaný obchod by
 *  z nich udělal důkaz, ne galerii“): the brief the store was generated from on the left, the store on
 *  the right, a handle between them. Only the handle takes the pointer (touch-action: none on it alone),
 *  so swiping the strip and opening the store by a tap on the picture keep working; arrows, Home/End and
 *  Page keys move it from the keyboard. The brief stays real text in the page. */
function BriefShot({ brief, label, slider, value, end, children }: {
  brief: string; label: string; slider: string; value: (p: number) => string; end: number; children: ReactNode
}) {
  const [ba, setBa] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef(false)
  const at = (x: number) => {
    const r = box.current?.getBoundingClientRect()
    if (r && r.width > 0) setBa(clampBa(((x - r.left) / r.width) * 100))
  }
  const key = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -20, PageUp: 20 }
    if (e.key === 'Home' || e.key === 'End') setBa(e.key === 'Home' ? 0 : 100)
    else if (e.key in step) setBa((v) => clampBa(v + step[e.key]))
    else return
    e.preventDefault()
  }
  return (
    <div className="q-ls-shot q-ls-ba" ref={box}
      style={{ '--ls-end': `-${end}%`, '--ba': `${ba}%` } as CSSProperties}>
      {children}
      <div className="q-ls-brief">
        <div className="q-ls-brief-in">
          <span className="q-ls-bk">{label}</span>
          <q>{brief}</q>
        </div>
      </div>
      <div className="q-ls-knob" role="slider" tabIndex={0} aria-label={slider} aria-orientation="horizontal"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={ba} aria-valuetext={value(ba)}
        onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault() }}
        onPointerMove={(e) => { if (drag.current) at(e.clientX) }}
        onPointerUp={() => { drag.current = false }}
        onPointerCancel={() => { drag.current = false }}
        onKeyDown={key}>
        <span aria-hidden="true">↔</span>
      </div>
    </div>
  )
}

/** 0–100, whole numbers. */
export const clampBa = (v: number) => Math.round(Math.min(100, Math.max(0, Number.isFinite(v) ? v : 50)))

const startWith = (brief: string) => `${quanteApp.start}?goal=new&brief=${encodeURIComponent(brief)}`
const ours = new Set<string>(Object.values(SHOWCASE_URL))

export function LiveStores({ locale = 'cs', founders = [] }: { locale?: Locale; founders?: readonly PublicFounder[] }) {
  const c = COPY[locale]
  const fc = FOUNDER_COPY[locale]
  const founderUrls = founders.map((f) => f.url).join(' ')
  const [shops, setShops] = useState<Shop[]>([])
  useEffect(() => {
    const ctl = new AbortController()
    const shown = new Set([...ours, ...founderUrls.split(' ').filter(Boolean)])
    // Same path on both hosts: /api/* answers on the website and on the app host.
    fetch(`/api/agent/v1/shops?limit=${SLOTS + 2}`, { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list = Array.isArray(j?.shops) ? (j.shops as unknown[]).map(cleanShop).filter((s): s is Shop => !!s && !shown.has(s.url)) : []
        if (list.length) setShops(list.slice(0, SLOTS))
      })
      .catch(() => {})
    return () => ctl.abort()
  }, [founderUrls])
  const strip = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })
  const measure = useCallback(() => {
    const el = strip.current
    if (!el) return
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
  }, [])
  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure, shops.length])
  const move = (dir: 1 | -1) => {
    const el = strip.current
    const card = el?.querySelector<HTMLElement>('.q-ls-card')
    if (!el || !card) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion !== 'off'
    el.scrollBy({ left: dir * (card.offsetWidth + 16), behavior: smooth ? 'smooth' : 'auto' })
  }
  return (
    <>
      <div className="q-ls-nav">
        <button type="button" className="q-ls-arrow" onClick={() => move(-1)} disabled={edge.start} aria-label={c.prev}><span aria-hidden="true">←</span></button>
        <button type="button" className="q-ls-arrow" onClick={() => move(1)} disabled={edge.end} aria-label={c.next}><span aria-hidden="true">→</span></button>
      </div>
      <div className="q-ls" ref={strip} onScroll={measure} role="region" aria-label={c.strip} tabIndex={0}>
        {c.showcase.map((s) => (
          <article key={s.id} className="q-ls-card q-ls-show glass" data-store={s.id}>
            {s.url && s.id !== 'hlina' ? (
              <BriefShot brief={s.brief} label={c.brief} slider={c.slider(s.name)} value={c.sliderValue} end={scrollShare(PAGE_H[s.id])}>
                <a className="q-ls-link" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${c.open}: ${s.name}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, sized here */}
                  <img className="q-ls-page" src={`/quante/stores/${s.id}-page.webp`} width={720} height={PAGE_H[s.id]} alt={c.shot(s.name) + scoreNote(s.id, c.speed)} loading="lazy" decoding="async" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, sized here */}
                  <img className="q-ls-phone" src={`/quante/stores/${s.id}-phone.webp`} width={260} height={562} alt={c.phone(s.name)} loading="lazy" decoding="async" />
                </a>
                <span className="q-ls-tag">{c.made}</span>
              </BriefShot>
            ) : (
              <div className="q-ls-shot q-ls-sample">
                <StorePreview id="hlina" locale={locale} />
                <span className="q-ls-tag">{c.sample}</span>
              </div>
            )}
            <div className="q-ls-body">
              <div className="q-ls-head">
                <h3>{s.name}</h3>
                {s.url && <span className="q-ls-url">{s.url.replace(/^https:\/\//, '')}</span>}
              </div>
              <p>{s.text}</p>
              <ul className="q-ls-traits">{s.traits.map((t) => <li key={t}>{t}</li>)}</ul>
              {s.id !== 'hlina' && <Speed id={s.id} locale={locale} label={c.speed} mine={c.measureMine} />}
              <div className="q-ls-acts">
                {s.url && <a className="q-ls-go" href={s.url} target="_blank" rel="noopener noreferrer">{c.open}<span aria-hidden="true">↗</span></a>}
                <a className={s.url ? 'q-ls-go alt' : 'q-ls-go'} href={startWith(s.brief)}>{c.build}<span aria-hidden="true">→</span></a>
              </div>
            </div>
          </article>
        ))}
        {founders.map((f, i) => (
          <article key={f.url} className="q-ls-card q-ls-founder glass spot">
            {/* No screenshot of a customer's store is taken for them: a typographic cover instead. */}
            <a className="q-ls-shot q-ls-fcover" href={f.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
              <span className="q-ls-fmono">{Array.from(f.name)[0]}</span>
              <span className="q-ls-fname">{f.url.replace(/^https:\/\//, '')}</span>
              <span className="q-ls-tag live">{fc.tag(i + 1)}</span>
            </a>
            <div className="q-ls-body">
              <div className="q-ls-head">
                <h3>{f.name}</h3>
                <span className="q-ls-url">{f.url.replace(/^https:\/\//, '')}</span>
              </div>
              {f.text && <p>{f.text}</p>}
              {f.since && <p className="q-ls-since">{fc.since} {DATE(f.since, locale)}</p>}
              <a className="q-ls-go" href={f.url} target="_blank" rel="noopener noreferrer">{c.open}<span className="vh"> {f.name}</span><span aria-hidden="true">↗</span></a>
            </div>
          </article>
        ))}
        {shops.map((s) => (
          <article key={s.url} className="q-ls-card q-ls-real glass spot">
            <div className="q-ls-body">
              <span className="q-ls-tag live">{c.live}</span>
              <div className="q-ls-head">
                <h3>{s.name}</h3>
                <span className="q-ls-url">{s.url.replace(/^https:\/\//, '')}</span>
              </div>
              <p>{s.description || (s.products ? c.products(s.products) : '')}</p>
              <a className="q-ls-go" href={s.url} target="_blank" rel="noopener noreferrer">{c.open}<span aria-hidden="true">↗</span></a>
            </div>
          </article>
        ))}
      </div>
      {/* The measured scores above are proof; this turns them into a lead (owner 2026-12-16): the same
          Lighthouse test for the visitor's own store, free, on /qgent (mode=speed starts it by itself). */}
      <form id="zmerit-obchod" data-qso-aside="" className="q-ls-measure glass" action={quanteApp.qgent} method="get">
        <div className="q-ls-measure-t">
          <h3>{c.measureH}</h3>
          <p>{c.measureText}</p>
        </div>
        <input type="hidden" name="mode" value="speed" />
        <label className="vh" htmlFor="q-ls-url">{c.measureLabel}</label>
        <div className="q-ls-measure-f">
          <input id="q-ls-url" name="url" type="text" inputMode="url" autoComplete="url" autoCapitalize="off" spellCheck={false}
            placeholder={locale === 'cs' ? 'mujobchod.cz' : 'yourstore.com'} maxLength={2048} required />
          <button type="submit" className="btn pri q-ls-measure-go">{c.measureBtn}<span aria-hidden="true">→</span></button>
        </div>
      </form>
      <p className="fine q-ls-hint">{c.scroll}</p>
      <p className="fine">{c.fine} {c.speedHow(DATE(STORE_SPEED.measured, locale), STORE_SPEED.lighthouse, STORE_SPEED.stores.axiom.runs)}</p>
    </>
  )
}
