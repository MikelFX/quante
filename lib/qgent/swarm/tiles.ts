// The 20 Qgent agents as tiles (owner 2026-12-10: „Dvacet agentů je zatím jen číslo … mřížka
// dvaceti dlaždic se jménem agenta a jedním skutečným nálezem“). Shown on /quante/qgent and drawn
// into its share image (/og/qgent). One tile per agent of SWARM_AGENTS, in the same order.
//
// `rule` tiles quote a finding title exactly as the free rule checks write it (checks.ts; a number
// stands where the check prints a count) — a test keeps them in step. The six agents that read the
// page only through the model (`ai`) have no fixed wording, so their line is an example of the kind
// of finding they return, and the page says so.
import { SWARM_AGENTS } from './agents.ts'

export interface AgentTile {
  id: string
  name: string
  role: { cs: string; en: string; de: string; ru: string }
  finding: { cs: string; en: string; de: string; ru: string }
  source: 'rule' | 'ai'
}

const ROLE_CS: Record<string, string> = {
  scout: 'Struktura stránky',
  headline: 'Hlavní sdělení',
  copy: 'Texty',
  typo: 'Pravopis',
  cta: 'Tlačítka',
  nav: 'Menu',
  cards: 'Karty produktů',
  detail: 'Stránka produktu',
  price: 'Ceny',
  trust: 'Důvěra',
  shipping: 'Doprava a vrácení',
  checkout: 'Cesta do košíku',
  seo: 'Výsledek v Googlu',
  schema: 'Strukturovaná data',
  alt: 'Popisky obrázků',
  access: 'Přístupnost',
  mobile: 'Telefony',
  speed: 'Rychlost',
  legal: 'Podmínky a soukromí',
  social: 'Sdílení',
}

const ROLE_DE: Record<string, string> = {
  scout: 'Seitenstruktur', headline: 'Hauptbotschaft', copy: 'Texte', typo: 'Rechtschreibung', cta: 'Buttons', nav: 'Menü',
  cards: 'Produktkarten', detail: 'Produktseite', price: 'Preise', trust: 'Vertrauen', shipping: 'Versand und Rückgabe',
  checkout: 'Weg zum Warenkorb', seo: 'Treffer bei Google', schema: 'Strukturierte Daten', alt: 'Bildbeschreibungen',
  access: 'Barrierefreiheit', mobile: 'Smartphones', speed: 'Geschwindigkeit', legal: 'AGB und Datenschutz', social: 'Teilen',
}

const ROLE_RU: Record<string, string> = {
  scout: 'Структура страницы', headline: 'Главный посыл', copy: 'Тексты', typo: 'Орфография', cta: 'Кнопки', nav: 'Меню',
  cards: 'Карточки товаров', detail: 'Страница товара', price: 'Цены', trust: 'Доверие', shipping: 'Доставка и возврат',
  checkout: 'Путь в корзину', seo: 'Выдача Google', schema: 'Структурированные данные', alt: 'Подписи картинок',
  access: 'Доступность', mobile: 'Телефоны', speed: 'Скорость', legal: 'Условия и конфиденциальность', social: 'Шеринг',
}

// German and Russian lines of the same findings (display only; the checks themselves write cs / en).
const FINDING_DE_RU: Record<string, { de: string; ru: string }> = {
  scout: { de: 'Die Seite hat keine Hauptüberschrift (h1)', ru: 'На странице нет главного заголовка (h1)' },
  headline: { de: 'Die Überschrift sagt nicht, was der Shop verkauft', ru: 'По заголовку непонятно, что продаёт магазин' },
  copy: { de: 'Der Absatz über „Qualität und Tradition“ sagt nichts Konkretes', ru: 'Абзац о «качестве и традициях» ничего конкретного не говорит' },
  typo: { de: 'Die Seite schreibt mal „E-Shop“, mal „Eshop“', ru: 'На странице то «интернет-магазин», то «интернет магазин»' },
  cta: { de: 'Auf der Seite gibt es keinen deutlichen Button', ru: 'На странице нет заметной кнопки' },
  nav: { de: 'Das Menü hat 18 Links', ru: 'В меню 18 ссылок' },
  cards: { de: 'Zwei Produktkarten haben kein Foto', ru: 'У двух карточек товаров нет фото' },
  detail: { de: 'Bei der Tasse fehlen Volumen und ob sie spülmaschinenfest ist', ru: 'У кружки не указан объём и можно ли её мыть в посудомойке' },
  price: { de: 'Die Produkte auf der Startseite zeigen keine Preise', ru: 'У товаров на главной не видно цен' },
  trust: { de: 'Es ist nicht zu sehen, wie man Sie erreicht', ru: 'Не видно, как с вами связаться' },
  shipping: { de: 'Angaben zum Versand fehlen', ru: 'Нет информации о доставке' },
  checkout: { de: 'Der Button „In den Warenkorb“ steht erst unter einer langen Beschreibung', ru: 'Кнопка «В корзину» стоит только под длинным описанием' },
  seo: { de: 'Die Meta-Beschreibung fehlt', ru: 'Нет мета-описания' },
  schema: { de: 'Das Produkt hat keine strukturierten Daten', ru: 'У товара нет структурированных данных' },
  alt: { de: 'Bilder ohne Alt-Text (7)', ru: 'Картинки без alt-текста (7)' },
  access: { de: 'Links ohne Text (3)', ru: 'Ссылки без текста (3)' },
  mobile: { de: 'Die Seite ist nicht für Smartphones eingerichtet', ru: 'Страница не настроена для телефонов' },
  speed: { de: 'Alle Bilder laden auf einmal', ru: 'Все картинки грузятся сразу' },
  legal: { de: 'Keine AGB gefunden', ru: 'Условия продажи не найдены' },
  social: { de: 'Geteilte Links haben weder Bild noch Titel', ru: 'У ссылки при шеринге нет ни картинки, ни заголовка' },
}

const FINDING: Record<string, { cs: string; en: string; source: 'rule' | 'ai' }> = {
  scout: { source: 'rule', cs: 'Na stránce není hlavní nadpis (h1)', en: 'The page has no main heading (h1)' },
  headline: { source: 'ai', cs: 'Z nadpisu není poznat, co obchod prodává', en: 'The headline doesn’t say what the store sells' },
  copy: { source: 'ai', cs: 'Odstavec o „kvalitě a tradici“ neříká nic konkrétního', en: 'The “quality and tradition” paragraph says nothing concrete' },
  typo: { source: 'ai', cs: 'Stránka střídá „e-shop“ a „eshop“', en: 'The page mixes “e-shop” and “eshop”' },
  cta: { source: 'rule', cs: 'Na stránce není žádné výrazné tlačítko', en: 'No clear button on the page' },
  nav: { source: 'rule', cs: 'V menu je 18 odkazů', en: 'The menu has 18 links' },
  cards: { source: 'ai', cs: 'Dvě karty produktů nemají fotku', en: 'Two product cards have no photo' },
  detail: { source: 'ai', cs: 'U hrnku chybí objem a jestli patří do myčky', en: 'The mug’s page gives no volume and says nothing about the dishwasher' },
  price: { source: 'rule', cs: 'U produktů na úvodní stránce nejsou ceny', en: 'Products on the home page show no prices' },
  trust: { source: 'rule', cs: 'Není vidět, jak vás kontaktovat', en: 'No visible way to contact you' },
  shipping: { source: 'rule', cs: 'Chybí informace o dopravě', en: 'No delivery information' },
  checkout: { source: 'ai', cs: 'Tlačítko „Do košíku“ je až pod dlouhým popisem', en: 'The “Add to cart” button sits below a long description' },
  seo: { source: 'rule', cs: 'Chybí meta popis', en: 'No meta description' },
  schema: { source: 'rule', cs: 'Produkt nemá strukturovaná data', en: 'The product has no structured data' },
  alt: { source: 'rule', cs: 'Obrázky bez alt textu (7)', en: 'Images without alt text (7)' },
  access: { source: 'rule', cs: 'Odkazy bez textu (3)', en: 'Links without text (3)' },
  mobile: { source: 'rule', cs: 'Stránka není nastavená pro mobily', en: 'The page isn’t set up for phones' },
  speed: { source: 'rule', cs: 'Obrázky se načítají všechny najednou', en: 'All images load at once' },
  legal: { source: 'rule', cs: 'Nenašli jsme obchodní podmínky', en: 'No terms and conditions found' },
  social: { source: 'rule', cs: 'Sdílený odkaz nemá obrázek ani titulek', en: 'Shared links have no image or title' },
}

export const AGENT_TILES: readonly AgentTile[] = SWARM_AGENTS.map((a) => {
  const f = FINDING[a.id]
  return {
    id: a.id,
    name: a.name,
    role: { cs: ROLE_CS[a.id] ?? a.role, en: a.role, de: ROLE_DE[a.id] ?? a.role, ru: ROLE_RU[a.id] ?? a.role },
    finding: { cs: f?.cs ?? '', en: f?.en ?? '', de: FINDING_DE_RU[a.id]?.de ?? f?.en ?? '', ru: FINDING_DE_RU[a.id]?.ru ?? f?.en ?? '' },
    source: f?.source ?? 'ai',
  }
})

/** The tile's colour: the same hue turn the /qgent stage gives this agent's cursor (agentHue). */
export { agentHue, agentIndex } from './agents.ts'
