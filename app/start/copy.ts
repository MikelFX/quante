// The words of /start in English, Czech, German and Russian. Ids, routing and limits stay in
// lib/onboarding/model.ts; the language is the one the visitor picked (lib/quante-lang.ts).
import type { AdKind, GoalId, PersonaId } from '@/lib/onboarding/model'
import { ruCredits, type SiteLang } from '@/lib/site-lang'

interface StartCopy {
  persona: Record<PersonaId, { label: string; text: string }>
  goal: Record<GoalId, { label: string; text: string }>
  kind: Record<AdKind, { label: string; text: string }>
  examples: Record<PersonaId, { product: string; brief: string }>
  titles: [string, string]
  detail: Record<GoalId, string>
  cta: Record<GoalId, string>
  account: (credits: number) => string
  /** The coin over the first question, signed-out visitors only: what a new account gets. */
  freeCoin: (credits: number) => string
  freeCoinWhen: string
  next: Record<GoalId | 'plan', string>
  skip: string
  close: string
  step: (n: number, of: number) => string
  going: string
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

export const START_COPY: Record<SiteLang, StartCopy> = {
  en: {
    persona: {
      business: { label: 'I have a business', text: 'I sell something and want more customers.' },
      creator: { label: 'I make things', text: 'I make content, or I work for clients of my own.' },
      agency: { label: 'We are an agency', text: 'We build stores and run ads for several brands.' },
    },
    goal: {
      ads: { label: 'Ads for a product', text: 'Videos and photos, a person who talks about it, or a plan for 30 days.' },
      scan: { label: 'Move my store here', text: 'Give us its address. We bring the products, photos and words over.' },
      new: { label: 'A new store', text: 'Say what you sell. We build the whole store, checkout included.' },
      edit: { label: 'Change how my store looks', text: 'Click a text or a picture in your store and change it right there.' },
      review: { label: 'Have my store checked', text: 'We read the words, the products and what makes people trust you, and suggest fixes.' },
    },
    kind: {
      ad: { label: 'Video and photos', text: 'From one photo of the product' },
      character: { label: 'A person', text: 'Somebody who talks about it' },
      plan: { label: 'A plan for 30 days', text: 'What to post and when' },
    },
    examples: {
      business: { product: 'Face serum, 30 ml', brief: 'Fresh coffee from our roastery in Brno, by the bag, by subscription and in gift boxes.' },
      creator: { product: 'Handmade mug', brief: 'Prints of my travel photos in A3 and A4, sent rolled in a tube.' },
      agency: { product: 'Your client’s bestseller', brief: 'A store for a client: natural cosmetics, 20 products, Czech and English.' },
    },
    titles: ['Who are you?', 'What do you need first?'],
    detail: { ads: 'What should the ad sell?', scan: 'Where is your store now?', new: 'What will you sell?', edit: 'Which store do you want to change?', review: 'Which store should we check?' },
    cta: { ads: 'Go to Ads', scan: 'Read my store', new: 'Start building', edit: 'Open the editor', review: 'Open the review' },
    freeCoin: (n) => `${n} credits free`,
    freeCoinWhen: 'when you sign up',
    account: (n) => `First you make a free account. You get ${n} credits once you confirm your e-mail. `,
    next: {
      plan: 'We read the products in your store and suggest ads and days to post them.',
      ads: 'Next you add one photo of the product. You see the price before you spend anything.',
      scan: 'Reading your store is free. You only confirm that it is yours.',
      new: 'We ask one or two questions about it, then we build the store.',
      edit: 'Nobody sees a change until you publish it.',
      review: 'It starts when you press it there. You see the price first.',
    },
    skip: 'Skip',
    close: 'Close',
    step: (n, of) => `Step ${n} of ${of}`,
    going: 'One moment, we are opening it.',
    creatingAccount: 'First, your account.',
    back: 'Back',
    forStore: 'For a store you already have here',
    kindLabel: 'Kind of ad',
    planFor: 'A plan for',
    product: 'Product',
    goodAt: 'What makes it good?',
    optional: 'you can skip this',
    descPh: 'Who it is for, what it does, the price…',
    storeAddress: 'The address of your store',
    urlPh: 'yourstore.com',
    urlBad: 'That does not look like a web address. Try something like yourstore.com',
    platforms: 'Shopify, WooCommerce, Shoptet or any other website.',
    describe: 'Say it in a sentence or two',
    useExample: 'Use the example',
    yourStores: 'Your stores',
    createAndGo: 'Make an account',
    haveAccount: 'Do you have an account?',
    signIn: 'Sign in',
    noStore: 'You have no store here yet. Go back and build one or move yours over first.',
    untitled: 'A store without a name',
  },
  cs: {
    persona: {
      business: { label: 'Mám firmu nebo e‑shop', text: 'Něco prodávám a chci víc zákazníků.' },
      creator: { label: 'Tvořím', text: 'Dělám obsah nebo pracuju pro své klienty.' },
      agency: { label: 'Jsme agentura', text: 'Stavíme obchody a reklamy pro víc značek.' },
    },
    goal: {
      ads: { label: 'Reklamy na produkt', text: 'Videa a fotky, člověk, který o produktu mluví, nebo plán na 30 dní.' },
      scan: { label: 'Přenést sem svůj e‑shop', text: 'Zadáte adresu a my přeneseme produkty, fotky i texty.' },
      new: { label: 'Nový e‑shop', text: 'Popíšete, co prodáváte, a my postavíme celý obchod i s pokladnou.' },
      edit: { label: 'Upravit vzhled obchodu', text: 'Kliknete na text nebo obrázek v obchodě a změníte ho přímo tam.' },
      review: { label: 'Zkontrolovat obchod', text: 'Projdeme texty, produkty i to, jestli obchod budí důvěru, a navrhneme opravy.' },
    },
    kind: {
      ad: { label: 'Video a fotky', text: 'Z jedné fotky produktu' },
      character: { label: 'Člověk', text: 'Někdo, kdo o produktu mluví' },
      plan: { label: 'Plán na 30 dní', text: 'Co a kdy zveřejnit' },
    },
    examples: {
      business: { product: 'Pleťové sérum 30 ml', brief: 'Čerstvě praženou kávu z naší pražírny v Brně, i jako předplatné a dárkové balíčky.' },
      creator: { product: 'Ručně točený hrnek', brief: 'Tisky mých fotek z cest ve formátu A3 a A4, posílané srolované v tubě.' },
      agency: { product: 'Nejprodávanější produkt klienta', brief: 'E‑shop pro klienta: přírodní kosmetika, 20 produktů, česky a anglicky.' },
    },
    titles: ['Kdo jste?', 'Co potřebujete jako první?'],
    detail: { ads: 'Co má reklama prodávat?', scan: 'Kde je váš e‑shop teď?', new: 'Co budete prodávat?', edit: 'Který obchod chcete upravit?', review: 'Který obchod máme zkontrolovat?' },
    cta: { ads: 'Přejít na reklamy', scan: 'Načíst můj obchod', new: 'Začít stavět', edit: 'Otevřít editor', review: 'Otevřít kontrolu' },
    freeCoin: (n) => `${n} kreditů zdarma`,
    freeCoinWhen: 'po registraci',
    account: (n) => `Nejdřív si založíte účet zdarma. Po potvrzení e‑mailu dostanete ${n} kreditů. `,
    next: {
      plan: 'Přečteme produkty ve vašem obchodě a navrhneme reklamy i dny, kdy je zveřejnit.',
      ads: 'Pak přidáte jednu fotku produktu. Cenu uvidíte dřív, než něco utratíte.',
      scan: 'Načtení obchodu je zdarma. Jen potvrdíte, že je váš.',
      new: 'Zeptáme se na jednu dvě věci a pak obchod postavíme.',
      edit: 'Změnu nikdo neuvidí, dokud ji nezveřejníte.',
      review: 'Spustí se, až ji tam zmáčknete. Cenu uvidíte předem.',
    },
    skip: 'Přeskočit',
    close: 'Zavřít',
    step: (n, of) => `Krok ${n} z ${of}`,
    going: 'Moment, už to otevíráme.',
    creatingAccount: 'Nejdřív váš účet.',
    back: 'Zpět',
    forStore: 'Pro obchod, který už tu máte',
    kindLabel: 'Druh reklamy',
    planFor: 'Plán pro',
    product: 'Produkt',
    goodAt: 'Čím je dobrý?',
    optional: 'nemusíte vyplnit',
    descPh: 'Pro koho je, co umí, kolik stojí…',
    storeAddress: 'Adresa vašeho e‑shopu',
    urlPh: 'vas-eshop.cz',
    urlBad: 'Tohle nevypadá jako webová adresa. Zkuste třeba vas-eshop.cz',
    platforms: 'Shopify, WooCommerce, Shoptet nebo jakýkoli jiný web.',
    describe: 'Napište to jednou dvěma větami',
    useExample: 'Použít příklad',
    yourStores: 'Vaše obchody',
    createAndGo: 'Založit účet',
    haveAccount: 'Už účet máte?',
    signIn: 'Přihlásit se',
    noStore: 'Zatím tu žádný obchod nemáte. Vraťte se a nejdřív si ho postavte nebo přeneste.',
    untitled: 'Obchod bez názvu',
  },
  de: {
    persona: {
      business: { label: 'Ich habe ein Geschäft', text: 'Ich verkaufe etwas und möchte mehr Kunden.' },
      creator: { label: 'Ich mache Dinge selbst', text: 'Ich mache Inhalte oder arbeite für eigene Kunden.' },
      agency: { label: 'Wir sind eine Agentur', text: 'Wir bauen Shops und Werbung für mehrere Marken.' },
    },
    goal: {
      ads: { label: 'Werbung für ein Produkt', text: 'Videos und Fotos, eine Person, die darüber spricht, oder ein Plan für 30 Tage.' },
      scan: { label: 'Mit meinem Shop umziehen', text: 'Geben Sie uns die Adresse. Wir holen Produkte, Fotos und Texte.' },
      new: { label: 'Ein neuer Shop', text: 'Sagen Sie, was Sie verkaufen. Wir bauen den ganzen Shop samt Kasse.' },
      edit: { label: 'Aussehen des Shops ändern', text: 'Klicken Sie im Shop auf einen Text oder ein Bild und ändern Sie es direkt dort.' },
      review: { label: 'Meinen Shop prüfen lassen', text: 'Wir lesen Texte und Produkte, prüfen, was Vertrauen schafft, und schlagen Verbesserungen vor.' },
    },
    kind: {
      ad: { label: 'Video und Fotos', text: 'Aus einem Foto des Produkts' },
      character: { label: 'Eine Person', text: 'Jemand, der darüber spricht' },
      plan: { label: 'Ein Plan für 30 Tage', text: 'Was wann veröffentlichen' },
    },
    examples: {
      business: { product: 'Gesichtsserum, 30 ml', brief: 'Frischer Kaffee aus unserer Rösterei in Brünn, auch im Abo und als Geschenkbox.' },
      creator: { product: 'Handgemachte Tasse', brief: 'Drucke meiner Reisefotos in A3 und A4, gerollt in einer Röhre verschickt.' },
      agency: { product: 'Der Bestseller Ihres Kunden', brief: 'Ein Shop für einen Kunden: Naturkosmetik, 20 Produkte, Deutsch und Englisch.' },
    },
    titles: ['Wer sind Sie?', 'Was brauchen Sie zuerst?'],
    detail: { ads: 'Was soll die Werbung verkaufen?', scan: 'Wo ist Ihr Shop jetzt?', new: 'Was werden Sie verkaufen?', edit: 'Welchen Shop möchten Sie ändern?', review: 'Welchen Shop sollen wir prüfen?' },
    cta: { ads: 'Zur Werbung', scan: 'Meinen Shop einlesen', new: 'Mit dem Bauen beginnen', edit: 'Editor öffnen', review: 'Prüfung öffnen' },
    freeCoin: (n) => `${n} Credits gratis`,
    freeCoinWhen: 'bei der Anmeldung',
    account: (n) => `Zuerst legen Sie ein kostenloses Konto an. Nach der Bestätigung Ihrer E‑Mail bekommen Sie ${n} Credits. `,
    next: {
      plan: 'Wir lesen die Produkte in Ihrem Shop und schlagen Anzeigen und passende Tage vor.',
      ads: 'Danach fügen Sie ein Foto des Produkts hinzu. Den Preis sehen Sie, bevor Sie etwas ausgeben.',
      scan: 'Das Einlesen ist kostenlos. Sie bestätigen nur, dass der Shop Ihnen gehört.',
      new: 'Wir stellen ein, zwei Fragen und bauen dann den Shop.',
      edit: 'Niemand sieht eine Änderung, bis Sie sie veröffentlichen.',
      review: 'Sie startet, wenn Sie dort klicken. Den Preis sehen Sie vorher.',
    },
    skip: 'Überspringen',
    close: 'Schließen',
    step: (n, of) => `Schritt ${n} von ${of}`,
    going: 'Einen Moment, wir öffnen es.',
    creatingAccount: 'Zuerst Ihr Konto.',
    back: 'Zurück',
    forStore: 'Für einen Shop, den Sie hier schon haben',
    kindLabel: 'Art der Werbung',
    planFor: 'Ein Plan für',
    product: 'Produkt',
    goodAt: 'Was macht es gut?',
    optional: 'können Sie auslassen',
    descPh: 'Für wen es ist, was es kann, der Preis…',
    storeAddress: 'Die Adresse Ihres Shops',
    urlPh: 'ihr-shop.de',
    urlBad: 'Das sieht nicht wie eine Webadresse aus. Versuchen Sie zum Beispiel ihr-shop.de',
    platforms: 'Shopify, WooCommerce, Shoptet oder jede andere Website.',
    describe: 'Sagen Sie es in ein, zwei Sätzen',
    useExample: 'Beispiel übernehmen',
    yourStores: 'Ihre Shops',
    createAndGo: 'Konto anlegen',
    haveAccount: 'Haben Sie schon ein Konto?',
    signIn: 'Anmelden',
    noStore: 'Sie haben hier noch keinen Shop. Gehen Sie zurück und bauen Sie zuerst einen oder ziehen Sie mit Ihrem um.',
    untitled: 'Shop ohne Namen',
  },
  ru: {
    persona: {
      business: { label: 'У меня свой бизнес', text: 'Я что-то продаю и хочу больше клиентов.' },
      creator: { label: 'Я создаю', text: 'Делаю контент или работаю на своих клиентов.' },
      agency: { label: 'Мы агентство', text: 'Делаем магазины и рекламу для нескольких брендов.' },
    },
    goal: {
      ads: { label: 'Реклама товара', text: 'Видео и фото, человек, который о нём расскажет, или план на 30 дней.' },
      scan: { label: 'Перенести сюда мой магазин', text: 'Укажите адрес, и мы перенесём товары, фото и тексты.' },
      new: { label: 'Новый магазин', text: 'Расскажите, что продаёте, и мы построим весь магазин вместе с оплатой.' },
      edit: { label: 'Изменить вид магазина', text: 'Нажмите на текст или картинку в магазине и измените прямо там.' },
      review: { label: 'Проверить мой магазин', text: 'Прочитаем тексты и товары, посмотрим, вызывает ли магазин доверие, и предложим правки.' },
    },
    kind: {
      ad: { label: 'Видео и фото', text: 'Из одного фото товара' },
      character: { label: 'Человек', text: 'Кто-то, кто рассказывает о товаре' },
      plan: { label: 'План на 30 дней', text: 'Что и когда публиковать' },
    },
    examples: {
      business: { product: 'Сыворотка для лица, 30 мл', brief: 'Свежий кофе из нашей обжарочной в Брно, в том числе по подписке и в подарочных наборах.' },
      creator: { product: 'Кружка ручной работы', brief: 'Принты моих фото из путешествий, A3 и A4, отправляем свёрнутыми в тубусе.' },
      agency: { product: 'Хит продаж клиента', brief: 'Магазин для клиента: натуральная косметика, 20 товаров, на русском и английском.' },
    },
    titles: ['Кто вы?', 'Что вам нужно сначала?'],
    detail: { ads: 'Что должна продавать реклама?', scan: 'Где сейчас ваш магазин?', new: 'Что вы будете продавать?', edit: 'Какой магазин хотите изменить?', review: 'Какой магазин проверить?' },
    cta: { ads: 'Перейти к рекламе', scan: 'Прочитать мой магазин', new: 'Начать строить', edit: 'Открыть редактор', review: 'Открыть проверку' },
    freeCoin: (n) => `${ruCredits(n)} бесплатно`,
    freeCoinWhen: 'при регистрации',
    account: (n) => `Сначала бесплатный аккаунт. После подтверждения почты вы получите ${ruCredits(n)}. `,
    next: {
      plan: 'Мы прочитаем товары в вашем магазине и предложим рекламу и дни для публикации.',
      ads: 'Потом вы добавите одно фото товара. Цену увидите до того, как что-то потратите.',
      scan: 'Прочитать магазин можно бесплатно. Вы только подтвердите, что он ваш.',
      new: 'Зададим один-два вопроса, а потом построим магазин.',
      edit: 'Никто не увидит изменений, пока вы их не опубликуете.',
      review: 'Она начнётся, когда вы нажмёте там. Цену увидите заранее.',
    },
    skip: 'Пропустить',
    close: 'Закрыть',
    step: (n, of) => `Шаг ${n} из ${of}`,
    going: 'Минутку, уже открываем.',
    creatingAccount: 'Сначала ваш аккаунт.',
    back: 'Назад',
    forStore: 'Для магазина, который уже есть здесь',
    kindLabel: 'Вид рекламы',
    planFor: 'План для',
    product: 'Товар',
    goodAt: 'Чем он хорош?',
    optional: 'можно пропустить',
    descPh: 'Для кого, что умеет, сколько стоит…',
    storeAddress: 'Адрес вашего магазина',
    urlPh: 'vash-magazin.com',
    urlBad: 'Это не похоже на адрес сайта. Попробуйте, например, vash-magazin.com',
    platforms: 'Shopify, WooCommerce, Shoptet или любой другой сайт.',
    describe: 'Расскажите одним-двумя предложениями',
    useExample: 'Взять пример',
    yourStores: 'Ваши магазины',
    createAndGo: 'Создать аккаунт',
    haveAccount: 'У вас уже есть аккаунт?',
    signIn: 'Войти',
    noStore: 'У вас здесь ещё нет магазина. Вернитесь и сначала постройте или перенесите его.',
    untitled: 'Магазин без названия',
  },
}
