// Words of the onboarding wizard (/start) in Czech, English, German and Russian (2026-12-16) (owner 2026-12-10: „Z české stránky
// se začíná anglicky“). The ids, routing and limits stay in lib/onboarding/model.ts; only words
// live here. The language comes from lib/quante-lang.ts (the Quante page the visitor read last).
import type { AdKind, GoalId, PersonaId } from '@/lib/onboarding/model'
import { ruCredits, type SiteLang } from '@/lib/site-lang'

interface StartCopy {
  persona: Record<PersonaId, { label: string; text: string }>
  goal: Record<GoalId, { label: string; text: string }>
  kind: Record<AdKind, { label: string; text: string }>
  examples: Record<PersonaId, { product: string; brief: string }>
  titles: [string, string]
  detail: Record<GoalId, string>
  cta: Record<GoalId, string> & { adPlan: string; adCharacter: string; fallback: string }
  account: (credits: number) => string
  next: {
    adPlan: string; ad: string; scan: string; new: string; edit: string; review: string
  }
  skipDashboard: string
  close: string
  step: (n: number, of: number) => string
  takingYou: (module: string) => string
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
      business: { label: 'A small business owner', text: 'I sell products or services and want more customers.' },
      creator: { label: 'A creator or freelancer', text: 'I make content or work for my own clients.' },
      agency: { label: 'An agency', text: 'We build stores and run ads for many brands.' },
    },
    goal: {
      ads: { label: 'Make ads for a product', text: 'Ad videos and photos, an AI creator who presents it, or a 30-day plan.' },
      scan: { label: 'Bring my existing store over', text: 'Paste its address — we copy products, photos and copy into a new, better store.' },
      new: { label: 'Build a new online store', text: 'Describe what you sell and Quante builds the whole store with checkout.' },
      edit: { label: 'Change how my store looks', text: 'Click any text or block on your store and edit it in place.' },
      review: { label: 'Let AI check my store', text: 'Qgent reviews copy, products and trust signals and suggests fixes.' },
    },
    kind: {
      ad: { label: 'Ad video + photos', text: 'From one product photo' },
      character: { label: 'AI creator', text: 'A person who talks about it' },
      plan: { label: '30-day plan', text: 'What to post and when' },
    },
    examples: {
      business: { product: 'Organic face serum 30 ml', brief: 'Fresh roasted coffee beans from our roastery in Brno, subscriptions and gift boxes.' },
      creator: { product: 'Handmade ceramic mug', brief: 'Prints of my travel photography, A3 and A4, shipped rolled in a tube.' },
      agency: { product: 'Client’s bestseller', brief: 'A store for a client: natural cosmetics, 20 products, Czech and English.' },
    },
    titles: ['What describes you best?', 'What do you want to do first?'],
    detail: {
      ads: 'What should the ad sell?',
      scan: 'Where is your store now?',
      new: 'What will your store sell?',
      edit: 'Which store do you want to change?',
      review: 'Which store should Qgent check?',
    },
    cta: { ads: 'Open Qads', adPlan: 'Open the plan', adCharacter: 'Open Character', scan: 'Scan my store', new: 'Start building', edit: 'Open the editor', review: 'Open Qgent', fallback: 'Continue' },
    account: (n) => `First a free account — you get ${n} credits after verifying your email. `,
    next: {
      adPlan: 'Qads reads your store’s products and suggests ads and a posting calendar.',
      ad: 'Next you add one product photo and press Generate — the price is shown before anything is spent.',
      scan: 'Scanning is free. You tick that the store is yours and Qscan reads it.',
      new: 'Quante asks one or two questions about your brief, then builds the store.',
      edit: 'The visual editor runs on a computer. Changes stay a draft until you publish.',
      review: 'The review runs when you press it there; its price is shown first.',
    },
    skipDashboard: 'Skip to the dashboard',
    close: 'Close',
    step: (n, of) => `Step ${n} of ${of}`,
    takingYou: (m) => `Taking you to ${m}…`,
    creatingAccount: 'Creating your account first…',
    back: 'Back',
    forStore: 'For a store you already have here',
    kindLabel: 'Kind of ad',
    planFor: 'Plan ads for',
    product: 'Product',
    goodAt: 'What makes it good?',
    optional: 'optional',
    descPh: 'Who it is for, what it does, the price…',
    storeAddress: 'Store address',
    urlPh: 'yourstore.com',
    urlBad: 'That doesn’t look like a web address — try e.g. yourstore.cz',
    platforms: 'Shopify · WooCommerce · Shoptet · any website',
    describe: 'Describe it in a sentence or two',
    useExample: 'Use the example',
    yourStores: 'Your stores',
    createAndGo: 'Create account & continue',
    haveAccount: 'Already have an account?',
    signIn: 'Sign in',
    noStore: 'You don’t have a store here yet — go back and build or import one first.',
    untitled: 'Untitled store',
  },
  cs: {
    persona: {
      business: { label: 'Mám firmu nebo e-shop', text: 'Prodávám produkty nebo služby a chci víc zákazníků.' },
      creator: { label: 'Tvořím nebo jsem na volné noze', text: 'Dělám obsah nebo pracuji pro své klienty.' },
      agency: { label: 'Jsme agentura', text: 'Stavíme e-shopy a reklamy pro víc značek.' },
    },
    goal: {
      ads: { label: 'Reklamy na produkt', text: 'Reklamní videa a fotky, AI tvůrce, který produkt představí, nebo plán na 30 dní.' },
      scan: { label: 'Převést můj e-shop', text: 'Zadáte adresu a Qscan z produktů, fotek a textů postaví nový, lepší obchod.' },
      new: { label: 'Nový e-shop', text: 'Popíšete, co prodáváte, a Quante postaví celý obchod i s pokladnou.' },
      edit: { label: 'Upravit vzhled obchodu', text: 'Kliknete na text nebo blok v obchodě a upravíte ho přímo na místě.' },
      review: { label: 'Nechat AI zkontrolovat obchod', text: 'Qgent projde texty, produkty a důvěryhodnost a navrhne opravy.' },
    },
    kind: {
      ad: { label: 'Video a fotky', text: 'Z jedné fotky produktu' },
      character: { label: 'AI tvůrce', text: 'Postava, která o produktu mluví' },
      plan: { label: 'Plán na 30 dní', text: 'Co a kdy zveřejnit' },
    },
    examples: {
      business: { product: 'Přírodní pleťové sérum 30 ml', brief: 'Čerstvě praženou kávu z naší pražírny v Brně, i jako předplatné a dárkové balíčky.' },
      creator: { product: 'Ručně točený hrnek', brief: 'Tisky mých cestovatelských fotek ve formátu A3 a A4, posílané srolované v tubě.' },
      agency: { product: 'Nejprodávanější produkt klienta', brief: 'E-shop pro klienta: přírodní kosmetika, 20 produktů, česky a anglicky.' },
    },
    titles: ['Co vás nejlépe vystihuje?', 'Co chcete udělat jako první?'],
    detail: {
      ads: 'Co má reklama prodávat?',
      scan: 'Kde je váš e‑shop teď?',
      new: 'Co bude váš e‑shop prodávat?',
      edit: 'Který obchod chcete upravit?',
      review: 'Který obchod má Qgent zkontrolovat?',
    },
    cta: { ads: 'Otevřít Qads', adPlan: 'Otevřít plán', adCharacter: 'Otevřít Character', scan: 'Naskenovat e-shop', new: 'Začít stavět', edit: 'Otevřít editor', review: 'Otevřít Qgent', fallback: 'Pokračovat' },
    account: (n) => `Nejdřív účet zdarma: po ověření e-mailu dostanete ${n} kreditů. `,
    next: {
      adPlan: 'Qads přečte produkty vašeho obchodu a navrhne reklamy i kalendář příspěvků.',
      ad: 'Pak přidáte jednu fotku produktu a stisknete Generovat. Cenu uvidíte dřív, než se cokoli utratí.',
      scan: 'Sken je zdarma. Potvrdíte, že je obchod váš, a Qscan ho přečte.',
      new: 'Quante se k zadání zeptá na jednu dvě věci a pak obchod postaví.',
      edit: 'Vizuální editor běží na počítači. Změny zůstanou konceptem, dokud je nezveřejníte.',
      review: 'Kontrola proběhne, až ji tam spustíte. Cenu uvidíte předem.',
    },
    skipDashboard: 'Přeskočit na přehled',
    close: 'Zavřít',
    step: (n, of) => `Krok ${n} z ${of}`,
    takingYou: (m) => `Otevírám ${m}…`,
    creatingAccount: 'Nejdřív založíme účet…',
    back: 'Zpět',
    forStore: 'Pro obchod, který už tu máte',
    kindLabel: 'Druh reklamy',
    planFor: 'Plán reklam pro',
    product: 'Produkt',
    goodAt: 'Čím je dobrý?',
    optional: 'nepovinné',
    descPh: 'Pro koho je, co umí, cena…',
    storeAddress: 'Adresa e-shopu',
    urlPh: 'vas-eshop.cz',
    urlBad: 'Tohle nevypadá jako webová adresa. Zkuste třeba vas-eshop.cz',
    platforms: 'Shopify · WooCommerce · Shoptet · jakýkoli web',
    describe: 'Popište ho jednou dvěma větami',
    useExample: 'Použít příklad',
    yourStores: 'Vaše obchody',
    createAndGo: 'Založit účet a pokračovat',
    haveAccount: 'Už účet máte?',
    signIn: 'Přihlásit se',
    noStore: 'Zatím tu nemáte žádný obchod. Vraťte se a nejdřív si ho postavte nebo převeďte.',
    untitled: 'Obchod bez názvu',
  },
  de: {
    persona: {
      business: { label: 'Ich habe ein Unternehmen oder einen Shop', text: 'Ich verkaufe Produkte oder Dienstleistungen und möchte mehr Kunden.' },
      creator: { label: 'Creator oder Freelancer', text: 'Ich mache Inhalte oder arbeite für eigene Kunden.' },
      agency: { label: 'Wir sind eine Agentur', text: 'Wir bauen Shops und Werbung für mehrere Marken.' },
    },
    goal: {
      ads: { label: 'Werbung für ein Produkt', text: 'Werbevideos und -fotos, ein KI-Creator, der das Produkt vorstellt, oder ein 30-Tage-Plan.' },
      scan: { label: 'Meinen Shop umziehen', text: 'Adresse eingeben – Qscan baut aus Produkten, Fotos und Texten einen neuen, besseren Shop.' },
      new: { label: 'Neuer Onlineshop', text: 'Beschreiben Sie, was Sie verkaufen, und Quante baut den ganzen Shop samt Kasse.' },
      edit: { label: 'Aussehen des Shops ändern', text: 'Klicken Sie auf einen Text oder Block im Shop und bearbeiten Sie ihn direkt.' },
      review: { label: 'Shop von der KI prüfen lassen', text: 'Qgent prüft Texte, Produkte und Vertrauenssignale und schlägt Korrekturen vor.' },
    },
    kind: {
      ad: { label: 'Video und Fotos', text: 'Aus einem Produktfoto' },
      character: { label: 'KI-Creator', text: 'Eine Person, die über das Produkt spricht' },
      plan: { label: '30-Tage-Plan', text: 'Was wann posten' },
    },
    examples: {
      business: { product: 'Natürliches Gesichtsserum 30 ml', brief: 'Frisch gerösteter Kaffee aus unserer Rösterei in Brünn, auch im Abo und als Geschenkbox.' },
      creator: { product: 'Handgedrehte Keramiktasse', brief: 'Drucke meiner Reisefotos in A3 und A4, gerollt in einer Röhre verschickt.' },
      agency: { product: 'Bestseller des Kunden', brief: 'Ein Shop für einen Kunden: Naturkosmetik, 20 Produkte, Deutsch und Englisch.' },
    },
    titles: ['Was beschreibt Sie am besten?', 'Was möchten Sie zuerst tun?'],
    detail: {
      ads: 'Was soll die Werbung verkaufen?',
      scan: 'Wo ist Ihr Shop jetzt?',
      new: 'Was wird Ihr Shop verkaufen?',
      edit: 'Welchen Shop möchten Sie ändern?',
      review: 'Welchen Shop soll Qgent prüfen?',
    },
    cta: { ads: 'Qads öffnen', adPlan: 'Plan öffnen', adCharacter: 'Character öffnen', scan: 'Shop scannen', new: 'Bauen starten', edit: 'Editor öffnen', review: 'Qgent öffnen', fallback: 'Weiter' },
    account: (n) => `Zuerst ein kostenloses Konto: Nach Bestätigung der E-Mail erhalten Sie ${n} Credits. `,
    next: {
      adPlan: 'Qads liest die Produkte Ihres Shops und schlägt Anzeigen und einen Posting-Kalender vor.',
      ad: 'Dann fügen Sie ein Produktfoto hinzu und drücken auf „Generate“. Den Preis sehen Sie, bevor etwas ausgegeben wird.',
      scan: 'Der Scan ist kostenlos. Sie bestätigen, dass der Shop Ihnen gehört, und Qscan liest ihn.',
      new: 'Quante stellt ein, zwei Fragen zu Ihrer Beschreibung und baut dann den Shop.',
      edit: 'Der visuelle Editor läuft am Computer. Änderungen bleiben ein Entwurf, bis Sie sie veröffentlichen.',
      review: 'Die Prüfung startet, wenn Sie sie dort auslösen. Den Preis sehen Sie vorher.',
    },
    skipDashboard: 'Zum Dashboard springen',
    close: 'Schließen',
    step: (n, of) => `Schritt ${n} von ${of}`,
    takingYou: (m) => `${m} wird geöffnet…`,
    creatingAccount: 'Zuerst legen wir Ihr Konto an…',
    back: 'Zurück',
    forStore: 'Für einen Shop, den Sie hier schon haben',
    kindLabel: 'Art der Werbung',
    planFor: 'Werbeplan für',
    product: 'Produkt',
    goodAt: 'Was macht es gut?',
    optional: 'optional',
    descPh: 'Für wen, was es kann, der Preis…',
    storeAddress: 'Shop-Adresse',
    urlPh: 'ihr-shop.de',
    urlBad: 'Das sieht nicht wie eine Webadresse aus. Versuchen Sie z. B. ihr-shop.de',
    platforms: 'Shopify · WooCommerce · Shoptet · jede Website',
    describe: 'Beschreiben Sie ihn in ein, zwei Sätzen',
    useExample: 'Beispiel verwenden',
    yourStores: 'Ihre Shops',
    createAndGo: 'Konto anlegen und weiter',
    haveAccount: 'Schon ein Konto?',
    signIn: 'Anmelden',
    noStore: 'Sie haben hier noch keinen Shop. Gehen Sie zurück und bauen oder übernehmen Sie zuerst einen.',
    untitled: 'Shop ohne Namen',
  },
  ru: {
    persona: {
      business: { label: 'У меня бизнес или интернет-магазин', text: 'Продаю товары или услуги и хочу больше клиентов.' },
      creator: { label: 'Автор или фрилансер', text: 'Создаю контент или работаю на своих клиентов.' },
      agency: { label: 'Мы агентство', text: 'Делаем магазины и рекламу для нескольких брендов.' },
    },
    goal: {
      ads: { label: 'Реклама товара', text: 'Рекламные видео и фото, ИИ-автор, который представит товар, или план на 30 дней.' },
      scan: { label: 'Перенести мой магазин', text: 'Укажите адрес — Qscan соберёт из товаров, фото и текстов новый, лучший магазин.' },
      new: { label: 'Новый интернет-магазин', text: 'Опишите, что продаёте, и Quante построит весь магазин вместе с оплатой.' },
      edit: { label: 'Изменить вид магазина', text: 'Нажмите на текст или блок в магазине и правьте его прямо на месте.' },
      review: { label: 'Проверить магазин с ИИ', text: 'Qgent просмотрит тексты, товары и признаки доверия и предложит исправления.' },
    },
    kind: {
      ad: { label: 'Видео и фото', text: 'Из одного фото товара' },
      character: { label: 'ИИ-автор', text: 'Персонаж, который рассказывает о товаре' },
      plan: { label: 'План на 30 дней', text: 'Что и когда публиковать' },
    },
    examples: {
      business: { product: 'Натуральная сыворотка для лица 30 мл', brief: 'Свежеобжаренный кофе из нашей обжарочной в Брно, также по подписке и в подарочных наборах.' },
      creator: { product: 'Керамическая кружка ручной работы', brief: 'Принты моих фотографий из путешествий, A3 и A4, отправляем свёрнутыми в тубусе.' },
      agency: { product: 'Хит продаж клиента', brief: 'Магазин для клиента: натуральная косметика, 20 товаров, на русском и английском.' },
    },
    titles: ['Что вам ближе всего?', 'С чего хотите начать?'],
    detail: {
      ads: 'Что должна продавать реклама?',
      scan: 'Где сейчас ваш магазин?',
      new: 'Что будет продавать ваш магазин?',
      edit: 'Какой магазин хотите изменить?',
      review: 'Какой магазин проверить Qgent?',
    },
    cta: { ads: 'Открыть Qads', adPlan: 'Открыть план', adCharacter: 'Открыть Character', scan: 'Сканировать магазин', new: 'Начать сборку', edit: 'Открыть редактор', review: 'Открыть Qgent', fallback: 'Продолжить' },
    account: (n) => `Сначала бесплатный аккаунт: после подтверждения почты вы получите ${ruCredits(n)}. `,
    next: {
      adPlan: 'Qads прочитает товары вашего магазина и предложит рекламу и календарь публикаций.',
      ad: 'Затем добавьте одно фото товара и нажмите «Generate». Цену вы увидите до того, как что-то будет потрачено.',
      scan: 'Скан бесплатный. Вы подтверждаете, что магазин ваш, и Qscan его прочитает.',
      new: 'Quante задаст один-два вопроса по описанию, а потом построит магазин.',
      edit: 'Визуальный редактор работает на компьютере. Изменения остаются черновиком, пока вы их не опубликуете.',
      review: 'Проверка начнётся, когда вы запустите её там. Цену увидите заранее.',
    },
    skipDashboard: 'Перейти в панель',
    close: 'Закрыть',
    step: (n, of) => `Шаг ${n} из ${of}`,
    takingYou: (m) => `Открываю ${m}…`,
    creatingAccount: 'Сначала создадим аккаунт…',
    back: 'Назад',
    forStore: 'Для магазина, который уже есть здесь',
    kindLabel: 'Вид рекламы',
    planFor: 'План рекламы для',
    product: 'Товар',
    goodAt: 'Чем он хорош?',
    optional: 'необязательно',
    descPh: 'Для кого, что умеет, цена…',
    storeAddress: 'Адрес магазина',
    urlPh: 'vash-magazin.ru',
    urlBad: 'Это не похоже на веб-адрес. Попробуйте, например, vash-magazin.ru',
    platforms: 'Shopify · WooCommerce · Shoptet · любой сайт',
    describe: 'Опишите его одним-двумя предложениями',
    useExample: 'Взять пример',
    yourStores: 'Ваши магазины',
    createAndGo: 'Создать аккаунт и продолжить',
    haveAccount: 'Уже есть аккаунт?',
    signIn: 'Войти',
    noStore: 'У вас здесь ещё нет магазина. Вернитесь и сначала постройте или перенесите его.',
    untitled: 'Магазин без названия',
  },
}
