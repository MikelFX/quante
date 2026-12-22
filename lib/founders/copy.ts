// Words of the founders' program (CLAUDE.md §13zza) in the four site languages. Numbers (seats, the
// perk) are never typed here: they come from lib/founders/model.ts FOUNDERS and the database.
import { ruPlural, type SiteLang } from '@/lib/site-lang'

const csMonths = (n: number) => `${n} ${n === 1 ? 'měsíc' : n >= 2 && n <= 4 ? 'měsíce' : 'měsíců'}`
const enMonths = (n: number) => `${n} month${n === 1 ? '' : 's'}`
const deMonths = (n: number) => `${n} ${n === 1 ? 'Monat' : 'Monate'}`
const ruMonths = (n: number) => `${n} ${ruPlural(n, 'месяц', 'месяца', 'месяцев')}`

export interface FounderCopy {
  lbl: string
  title: (seats: number) => string
  text: (perk: number) => string
  left: (left: number, seats: number) => string
  full: (seats: number) => string
  seatsAria: (taken: number, seats: number) => string
  cta: string
  /** The January strip above the Quante header (lib/quante-strip.ts): its tag and its one sentence. */
  stripTag: string
  strip: (seats: number, perk: number) => string
  stripClose: string
  terms: string
  tag: (n: number) => string
  since: string
  /** Shown with an approved application: until when its store is hosted for free (a formatted date). */
  until: (date: string) => string
  // the /founders page
  pageTitle: (seats: number) => string
  pageSub: (perk: number) => string
  get: string
  gets: (perk: number) => string[]
  rules: string
  ruleList: string[]
  signIn: string
  signInText: string
  noStore: string
  noStoreCta: string
  store: string
  sentence: string
  sentenceHint: string
  note: string
  consent: string
  send: string
  sending: string
  status: Record<'pending' | 'approved' | 'rejected' | 'withdrawn', string>
  statusText: Record<'pending' | 'approved' | 'rejected' | 'withdrawn', string>
  withdraw: string
  withdrawSure: string
  again: string
  closed: string
  notOpen: string
  errors: Record<string, string>
  loading: string
  back: string
}

export const FOUNDER_COPY: Record<SiteLang, FounderCopy> = {
  cs: {
    lbl: 'Zakladatelé',
    title: (s) => `Prvních ${s} obchodů`,
    text: (p) => `Recenze zákazníků zatím nemáme, tak hledáme první. Postavte obchod v Quante, přihlaste ho a ukážeme ho tady vedle našich testovacích obchodů jako skutečnou referenci${p > 0 ? `. Obchod navíc dostane ${csMonths(p)} hostingu zdarma` : ''}.`,
    left: (l, s) => `Volná místa: ${l} z ${s}`,
    full: (s) => `Všech ${s} míst je obsazeno`,
    seatsAria: (t, s) => `Obsazeno ${t} z ${s} míst`,
    cta: 'Přihlásit obchod',
    stripTag: 'Program zakladatelů',
    stripClose: 'Skrýt lištu',
    strip: (s, p) => `Prvních ${s} obchodů postavených v Quante ukážeme na úvodní stránce${p > 0 ? ` a po schválení dostanou ${csMonths(p)} hostingu zdarma` : ''}.`,
    terms: 'Obchod musí běžet na Q-LIVE. Ukážeme jeho název, odkaz a jednu větu, kterou napíšete. Každou přihlášku schvalujeme ručně a z programu můžete kdykoli odstoupit.',
    tag: (n) => `Zakladatel č. ${n}`,
    since: 'Zakladatel od',
    until: (d) => `Hosting zdarma do ${d}.`,
    pageTitle: (s) => `Prvních ${s} obchodů v Quante`,
    pageSub: (p) => `Program zakladatelů: vaše e-shopy budou první skutečné reference Quante.${p > 0 ? ` Po schválení má váš obchod ${csMonths(p)} hostingu zdarma.` : ''}`,
    get: 'Co dostanete',
    gets: (p) => [
      'Místo na úvodní stránce quantecode.com vedle našich ukázkových obchodů, s odkazem na váš e-shop.',
      ...(p > 0 ? [`${csMonths(p)} hostingu zdarma pro přihlášený obchod. Bezplatné období se prodlouží, a pokud už hosting platíte, další platba se posune o ${csMonths(p)}.`] : []),
      'Štítek „Zakladatel“ s pořadím, které vám zůstane.',
    ],
    rules: 'Podmínky',
    ruleList: [
      'Obchod je postavený v Quante a běží na Q-LIVE.',
      'Souhlasíte, že ukážeme jeho název, adresu a jednu větu o něm.',
      'Přihlášku schvalujeme ručně, obvykle do několika dní.',
      'Odstoupit můžete kdykoli a obchod z úvodu hned zmizí. Hosting zdarma, který jste už dostali, vám zůstane.',
    ],
    signIn: 'Přihlásit se a pokračovat',
    signInText: 'Přihlášku podáte z účtu, ve kterém máte obchod.',
    noStore: 'Zatím nemáte obchod na Q-LIVE. Postavte ho a spusťte, pak se sem vraťte.',
    noStoreCta: 'Postavit obchod',
    store: 'Který obchod',
    sentence: 'Jedna věta o obchodě',
    sentenceHint: 'Ukážeme ji pod názvem, 10 až 160 znaků. Například co prodáváte a komu.',
    note: 'Poznámka jen pro nás (nepovinné)',
    consent: 'Souhlasím, že AssetraDigital ukáže na quantecode.com název, adresu a tuto větu o mém obchodě jako referenci. Souhlas můžu kdykoli odvolat odstoupením.',
    send: 'Odeslat přihlášku',
    sending: 'Odesílám…',
    status: { pending: 'Čeká na schválení', approved: 'Schváleno', rejected: 'Zamítnuto', withdrawn: 'Odstoupeno' },
    statusText: {
      pending: 'Přihlášku máme. Jakmile ji schválíme, obchod se objeví na úvodní stránce.',
      approved: 'Váš obchod je mezi zakladateli a ukazujeme ho na quantecode.com.',
      rejected: 'Tuto přihlášku jsme nepřijali. Můžete poslat novou, třeba s jiným obchodem.',
      withdrawn: 'Z programu jste odstoupili. Pokud jsou volná místa, můžete se přihlásit znovu.',
    },
    withdraw: 'Odstoupit z programu',
    withdrawSure: 'Opravdu odstoupit? Obchod hned zmizí z úvodní stránky a místo se uvolní.',
    again: 'Poslat novou přihlášku',
    closed: 'Všechna místa jsou obsazená. Děkujeme všem zakladatelům.',
    notOpen: 'Program se právě spouští. Zkuste to prosím za chvíli.',
    errors: {
      pick_store: 'Vyberte obchod.', consent: 'Bez souhlasu se zobrazením obchod ukázat nemůžeme.', text: 'Napište větu o obchodě (aspoň 10 znaků).',
      not_live: 'Tento obchod neběží na Q-LIVE.', full: 'Mezitím se obsadilo poslední místo.', already: 'Jednu přihlášku už máte.',
      not_set_up: 'Program se právě spouští. Zkuste to prosím za chvíli.', slow_down: 'Moc pokusů za sebou, zkuste to za minutu.',
      sign_in: 'Nejdřív se přihlaste.', save_failed: 'Uložení se nepovedlo, zkuste to znovu.', network: 'Server neodpovídá, zkuste to znovu.',
    },
    loading: 'Načítám…',
    back: 'Zpět na Quante',
  },
  en: {
    lbl: 'Founders',
    title: (s) => `The first ${s} stores`,
    text: (p) => `We have no customer reviews yet, so we are looking for the first ones. Build a store in Quante, apply, and we show it here next to our test stores as a real reference${p > 0 ? `. The store also gets ${enMonths(p)} of free hosting` : ''}.`,
    left: (l, s) => `Seats left: ${l} of ${s}`,
    full: (s) => `All ${s} seats are taken`,
    seatsAria: (t, s) => `${t} of ${s} seats taken`,
    cta: 'Apply with your store',
    stripTag: 'Founders’ program',
    stripClose: 'Hide this strip',
    strip: (s, p) => `We show the first ${s} stores built in Quante on our home page${p > 0 ? `, and once approved they get ${enMonths(p)} of free hosting` : ''}.`,
    terms: 'The store must be live on Q-LIVE. We show its name, link and one sentence you write. We approve every application by hand, and you can leave the program at any time.',
    tag: (n) => `Founder no. ${n}`,
    since: 'Founder since',
    until: (d) => `Free hosting until ${d}.`,
    pageTitle: (s) => `The first ${s} stores in Quante`,
    pageSub: (p) => `The founders’ program: your stores become Quante’s first real references.${p > 0 ? ` Once approved, your store gets ${enMonths(p)} of free hosting.` : ''}`,
    get: 'What you get',
    gets: (p) => [
      'A place on the quantecode.com homepage next to our sample stores, linking to your store.',
      ...(p > 0 ? [`${enMonths(p)} of free hosting for that store. Its free period gets longer, and if you already pay for hosting, the next charge moves ${enMonths(p)} later.`] : []),
      'A “Founder” badge with your number, which stays yours.',
    ],
    rules: 'Terms',
    ruleList: [
      'The store is built in Quante and live on Q-LIVE.',
      'You agree that we show its name, address and one sentence about it.',
      'We approve applications by hand, usually within a few days.',
      'You can leave at any time and the store leaves the homepage at once. Free hosting you already got stays yours.',
    ],
    signIn: 'Sign in to continue',
    signInText: 'Apply from the account that owns the store.',
    noStore: 'You have no store live on Q-LIVE yet. Build it, put it live, then come back.',
    noStoreCta: 'Build a store',
    store: 'Which store',
    sentence: 'One sentence about the store',
    sentenceHint: 'Shown under its name, 10 to 160 characters. For example what you sell and to whom.',
    note: 'A note just for us (optional)',
    consent: 'I agree that AssetraDigital shows the name, address and this sentence about my store on quantecode.com as a reference. I can take this back at any time by leaving the program.',
    send: 'Send the application',
    sending: 'Sending…',
    status: { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Not accepted', withdrawn: 'Left the program' },
    statusText: {
      pending: 'We have your application. Once we approve it, the store appears on the homepage.',
      approved: 'Your store is one of the founders and shows on quantecode.com.',
      rejected: 'We did not accept this application. You can send a new one, for example with another store.',
      withdrawn: 'You left the program. While seats are free you can apply again.',
    },
    withdraw: 'Leave the program',
    withdrawSure: 'Leave the program? The store leaves the homepage at once and the seat becomes free.',
    again: 'Send a new application',
    closed: 'All seats are taken. Thank you to all our founders.',
    notOpen: 'The program is just starting. Please try again in a moment.',
    errors: {
      pick_store: 'Pick a store.', consent: 'Without your consent we cannot show the store.', text: 'Write a sentence about the store (at least 10 characters).',
      not_live: 'This store is not live on Q-LIVE.', full: 'The last seat was just taken.', already: 'You already have an application.',
      not_set_up: 'The program is just starting. Please try again in a moment.', slow_down: 'Too many tries, try again in a minute.',
      sign_in: 'Sign in first.', save_failed: 'Could not save, please try again.', network: 'The server does not answer, please try again.',
    },
    loading: 'Loading…',
    back: 'Back to Quante',
  },
  de: {
    lbl: 'Gründer',
    title: (s) => `Die ersten ${s} Shops`,
    text: (p) => `Kundenbewertungen haben wir noch keine, also suchen wir die ersten. Bauen Sie einen Shop in Quante, melden Sie ihn an, und wir zeigen ihn hier neben unseren Testshops als echte Referenz${p > 0 ? `. Dazu bekommt der Shop ${deMonths(p)} kostenloses Hosting` : ''}.`,
    left: (l, s) => `Freie Plätze: ${l} von ${s}`,
    full: (s) => `Alle ${s} Plätze sind vergeben`,
    seatsAria: (t, s) => `${t} von ${s} Plätzen vergeben`,
    cta: 'Shop anmelden',
    stripTag: 'Gründerprogramm',
    stripClose: 'Leiste ausblenden',
    strip: (s, p) => `Die ersten ${s} mit Quante gebauten Shops zeigen wir auf unserer Startseite${p > 0 ? `, nach der Freigabe bekommen sie ${deMonths(p)} Hosting gratis` : ''}.`,
    terms: 'Der Shop muss auf Q-LIVE laufen. Wir zeigen Namen, Link und einen Satz, den Sie schreiben. Jede Anmeldung prüfen wir von Hand, und Sie können jederzeit aussteigen.',
    tag: (n) => `Gründer Nr. ${n}`,
    since: 'Gründer seit',
    until: (d) => `Kostenloses Hosting bis ${d}.`,
    pageTitle: (s) => `Die ersten ${s} Shops in Quante`,
    pageSub: (p) => `Das Gründerprogramm: Ihre Shops werden die ersten echten Referenzen von Quante.${p > 0 ? ` Nach der Freigabe hat Ihr Shop ${deMonths(p)} kostenloses Hosting.` : ''}`,
    get: 'Was Sie bekommen',
    gets: (p) => [
      'Einen Platz auf der Startseite von quantecode.com neben unseren Beispielshops, mit Link zu Ihrem Shop.',
      ...(p > 0 ? [`${deMonths(p)} kostenloses Hosting für diesen Shop. Der kostenlose Zeitraum verlängert sich, und wenn Sie schon für Hosting zahlen, verschiebt sich die nächste Zahlung um ${deMonths(p)}.`] : []),
      'Das Abzeichen „Gründer“ mit Ihrer Nummer, die Ihnen bleibt.',
    ],
    rules: 'Bedingungen',
    ruleList: [
      'Der Shop ist mit Quante gebaut und läuft auf Q-LIVE.',
      'Sie sind einverstanden, dass wir Namen, Adresse und einen Satz über ihn zeigen.',
      'Wir prüfen Anmeldungen von Hand, meist innerhalb weniger Tage.',
      'Sie können jederzeit aussteigen, der Shop verschwindet sofort von der Startseite. Bereits erhaltenes kostenloses Hosting bleibt Ihnen.',
    ],
    signIn: 'Anmelden und weiter',
    signInText: 'Melden Sie sich mit dem Konto an, dem der Shop gehört.',
    noStore: 'Sie haben noch keinen Shop auf Q-LIVE. Bauen Sie ihn, schalten Sie ihn live und kommen Sie zurück.',
    noStoreCta: 'Shop bauen',
    store: 'Welcher Shop',
    sentence: 'Ein Satz über den Shop',
    sentenceHint: 'Steht unter dem Namen, 10 bis 160 Zeichen. Zum Beispiel, was Sie wem verkaufen.',
    note: 'Eine Notiz nur für uns (optional)',
    consent: 'Ich bin einverstanden, dass AssetraDigital Namen, Adresse und diesen Satz über meinen Shop auf quantecode.com als Referenz zeigt. Ich kann das jederzeit durch Aussteigen widerrufen.',
    send: 'Anmeldung senden',
    sending: 'Wird gesendet…',
    status: { pending: 'Wartet auf Freigabe', approved: 'Freigegeben', rejected: 'Nicht angenommen', withdrawn: 'Ausgestiegen' },
    statusText: {
      pending: 'Ihre Anmeldung ist da. Sobald wir sie freigeben, erscheint der Shop auf der Startseite.',
      approved: 'Ihr Shop gehört zu den Gründern und wird auf quantecode.com gezeigt.',
      rejected: 'Diese Anmeldung haben wir nicht angenommen. Sie können eine neue senden, etwa mit einem anderen Shop.',
      withdrawn: 'Sie sind ausgestiegen. Solange Plätze frei sind, können Sie sich erneut anmelden.',
    },
    withdraw: 'Aus dem Programm aussteigen',
    withdrawSure: 'Wirklich aussteigen? Der Shop verschwindet sofort von der Startseite und der Platz wird frei.',
    again: 'Neue Anmeldung senden',
    closed: 'Alle Plätze sind vergeben. Danke an alle Gründer.',
    notOpen: 'Das Programm startet gerade. Bitte versuchen Sie es gleich noch einmal.',
    errors: {
      pick_store: 'Wählen Sie einen Shop.', consent: 'Ohne Ihre Zustimmung können wir den Shop nicht zeigen.', text: 'Schreiben Sie einen Satz über den Shop (mindestens 10 Zeichen).',
      not_live: 'Dieser Shop läuft nicht auf Q-LIVE.', full: 'Der letzte Platz wurde gerade vergeben.', already: 'Sie haben bereits eine Anmeldung.',
      not_set_up: 'Das Programm startet gerade. Bitte versuchen Sie es gleich noch einmal.', slow_down: 'Zu viele Versuche, bitte in einer Minute erneut.',
      sign_in: 'Bitte zuerst anmelden.', save_failed: 'Speichern fehlgeschlagen, bitte erneut versuchen.', network: 'Der Server antwortet nicht, bitte erneut versuchen.',
    },
    loading: 'Wird geladen…',
    back: 'Zurück zu Quante',
  },
  ru: {
    lbl: 'Основатели',
    title: (s) => `Первые ${s} магазинов`,
    text: (p) => `Отзывов клиентов у нас пока нет, поэтому ищем первые. Постройте магазин в Quante, подайте заявку, и мы покажем его здесь рядом с нашими тестовыми магазинами как настоящий пример${p > 0 ? `. А ещё магазин получит ${ruMonths(p)} бесплатного хостинга` : ''}.`,
    left: (l, s) => `Свободных мест: ${l} из ${s}`,
    full: (s) => `Все ${s} мест заняты`,
    seatsAria: (t, s) => `Занято ${t} из ${s} мест`,
    cta: 'Подать заявку',
    stripTag: 'Программа основателей',
    stripClose: 'Скрыть полосу',
    strip: (s, p) => `Первые ${s} магазинов, построенных в Quante, мы покажем на главной${p > 0 ? `, а после одобрения они получат ${ruMonths(p)} бесплатного хостинга` : ''}.`,
    terms: 'Магазин должен работать на Q-LIVE. Мы покажем его название, ссылку и одно предложение, которое вы напишете. Каждую заявку проверяем вручную, выйти из программы можно в любой момент.',
    tag: (n) => `Основатель № ${n}`,
    since: 'Основатель с',
    until: (d) => `Бесплатный хостинг до ${d}.`,
    pageTitle: (s) => `Первые ${s} магазинов в Quante`,
    pageSub: (p) => `Программа основателей: ваши магазины станут первыми настоящими примерами Quante.${p > 0 ? ` После одобрения у вашего магазина будет ${ruMonths(p)} бесплатного хостинга.` : ''}`,
    get: 'Что вы получите',
    gets: (p) => [
      'Место на главной странице quantecode.com рядом с нашими демо-магазинами, со ссылкой на ваш магазин.',
      ...(p > 0 ? [`${ruMonths(p)} бесплатного хостинга для этого магазина. Бесплатный период продлится, а если вы уже платите за хостинг, следующий платёж сдвинется на ${ruMonths(p)}.`] : []),
      'Значок «Основатель» с вашим номером, который останется за вами.',
    ],
    rules: 'Условия',
    ruleList: [
      'Магазин построен в Quante и работает на Q-LIVE.',
      'Вы согласны, что мы покажем его название, адрес и одно предложение о нём.',
      'Заявки проверяем вручную, обычно за несколько дней.',
      'Выйти можно в любой момент, магазин сразу исчезнет с главной. Уже полученный бесплатный хостинг остаётся у вас.',
    ],
    signIn: 'Войти и продолжить',
    signInText: 'Подайте заявку из аккаунта, которому принадлежит магазин.',
    noStore: 'У вас пока нет магазина на Q-LIVE. Постройте его, запустите и возвращайтесь.',
    noStoreCta: 'Построить магазин',
    store: 'Какой магазин',
    sentence: 'Одно предложение о магазине',
    sentenceHint: 'Покажем под названием, от 10 до 160 символов. Например, что вы продаёте и кому.',
    note: 'Заметка только для нас (необязательно)',
    consent: 'Я согласен(на), что AssetraDigital покажет на quantecode.com название, адрес и это предложение о моём магазине как пример. Согласие можно отозвать в любой момент, выйдя из программы.',
    send: 'Отправить заявку',
    sending: 'Отправляю…',
    status: { pending: 'Ждёт одобрения', approved: 'Одобрено', rejected: 'Не принято', withdrawn: 'Вы вышли' },
    statusText: {
      pending: 'Заявка у нас. Как только одобрим, магазин появится на главной.',
      approved: 'Ваш магазин среди основателей и показан на quantecode.com.',
      rejected: 'Эту заявку мы не приняли. Можно отправить новую, например с другим магазином.',
      withdrawn: 'Вы вышли из программы. Пока есть свободные места, можно подать заявку снова.',
    },
    withdraw: 'Выйти из программы',
    withdrawSure: 'Точно выйти? Магазин сразу исчезнет с главной, место освободится.',
    again: 'Отправить новую заявку',
    closed: 'Все места заняты. Спасибо всем основателям.',
    notOpen: 'Программа только запускается. Попробуйте чуть позже.',
    errors: {
      pick_store: 'Выберите магазин.', consent: 'Без вашего согласия мы не можем показать магазин.', text: 'Напишите предложение о магазине (не меньше 10 символов).',
      not_live: 'Этот магазин не работает на Q-LIVE.', full: 'Последнее место только что заняли.', already: 'У вас уже есть заявка.',
      not_set_up: 'Программа только запускается. Попробуйте чуть позже.', slow_down: 'Слишком много попыток, попробуйте через минуту.',
      sign_in: 'Сначала войдите.', save_failed: 'Не удалось сохранить, попробуйте ещё раз.', network: 'Сервер не отвечает, попробуйте ещё раз.',
    },
    loading: 'Загрузка…',
    back: 'Назад в Quante',
  },
}
