// Words of the founders' program (CLAUDE.md §13zza) in the four site languages. Numbers (places, the
// perk) are never typed here: they come from lib/founders/model.ts FOUNDERS and the database. The
// approved stores are shown on assetradigital.agency/studio (app/(home)/studio/page.tsx).
import { ruPlural, type SiteLang } from '@/lib/site-lang'

const csMonths = (n: number) => `${n} ${n === 1 ? 'měsíc' : n >= 2 && n <= 4 ? 'měsíce' : 'měsíců'}`
const enMonths = (n: number) => `${n} month${n === 1 ? '' : 's'}`
const deMonths = (n: number) => `${n} ${n === 1 ? 'Monat' : 'Monate'}`
const ruMonths = (n: number) => `${n} ${ruPlural(n, 'месяц', 'месяца', 'месяцев')}`

type Status = 'pending' | 'approved' | 'rejected' | 'withdrawn'

export interface FounderCopy {
  /** The title, its second half in italics. */
  title: (seats: number) => readonly [string, string]
  sub: (perk: number) => string
  left: (left: number, seats: number) => string
  full: (seats: number) => string
  seatsAria: (taken: number, seats: number) => string
  /** Shown with an approved application: until when its store is hosted for free (a formatted date). */
  until: (date: string) => string
  get: string
  gets: (perk: number) => string[]
  rules: string
  ruleList: string[]
  apply: string
  signIn: string
  signInText: string
  noStore: string
  noStoreCta: string
  store: string
  pick: string
  sentence: string
  sentenceHint: string
  note: string
  consent: string
  send: string
  sending: string
  status: Record<Status, string>
  statusText: Record<Status, string>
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
    title: (s) => ['Prvních', `${s} obchodů.`],
    sub: (p) => `Recenze zákazníků zatím nemáme, tak hledáme ty první. Ukážeme váš obchod na svém webu${p > 0 ? ` a dáme mu ${csMonths(p)} hostingu zdarma` : ''}.`,
    left: (l, s) => `Volná místa: ${l} z ${s}`,
    full: (s) => `Všech ${s} míst je obsazeno`,
    seatsAria: (t, s) => `Obsazeno ${t} z ${s} míst`,
    until: (d) => `Hosting zdarma máte do ${d}.`,
    get: 'Co dostanete',
    gets: (p) => [
      'Místo na stránce o Studiu na assetradigital.agency, s odkazem na váš obchod.',
      ...(p > 0 ? [`${csMonths(p)} hostingu zdarma pro ten obchod. Když už hosting platíte, další platba se o tu dobu posune.`] : []),
      'Pořadové číslo mezi prvními obchody. To už vám nikdo nevezme.',
    ],
    rules: 'Co k tomu potřebujeme',
    ruleList: [
      'Obchod, který vznikl ve Studiu a běží naživo.',
      'Souhlas, že ukážeme jeho název, adresu a jednu větu o něm.',
      'Pár dní na přihlášku. Každou čteme sami.',
      'Odejít můžete kdykoli a obchod z webu hned zmizí. Hosting, který jste dostali, vám zůstane.',
    ],
    apply: 'Přihláška',
    signIn: 'Přihlásit se',
    signInText: 'Přihlaste se do účtu, ve kterém máte obchod. Přihláška je na minutu.',
    noStore: 'Zatím nemáte obchod, který běží naživo. Postavte ho, spusťte a vraťte se sem.',
    noStoreCta: 'Postavit obchod',
    store: 'Který obchod',
    pick: 'Vyberte obchod',
    sentence: 'Jedna věta o obchodě',
    sentenceHint: 'Bude pod jeho názvem, 10 až 160 znaků. Třeba co prodáváte a komu.',
    note: 'Vzkaz pro nás, nemusíte nic psát',
    consent: 'Souhlasím, že AssetraDigital ukáže na assetradigital.agency název, adresu a tuto větu o mém obchodě. Souhlas zruším tím, že z programu odejdu.',
    send: 'Odeslat přihlášku',
    sending: 'Odesílám',
    status: { pending: 'Čteme ji', approved: 'Jste mezi prvními', rejected: 'Tentokrát ne', withdrawn: 'Odešli jste' },
    statusText: {
      pending: 'Přihlášku máme. Jakmile ji schválíme, obchod se objeví na stránce o Studiu.',
      approved: 'Váš obchod je na stránce o Studiu.',
      rejected: 'Tuhle přihlášku jsme nepřijali. Můžete poslat novou, třeba s jiným obchodem.',
      withdrawn: 'Dokud jsou volná místa, můžete se přihlásit znovu.',
    },
    withdraw: 'Odejít z programu',
    withdrawSure: 'Opravdu odejít? Obchod hned zmizí z našeho webu a místo se uvolní.',
    again: 'Poslat novou přihlášku',
    closed: 'Všechna místa jsou obsazená. Děkujeme.',
    notOpen: 'Program se teprve rozjíždí. Zkuste to prosím později.',
    errors: {
      pick_store: 'Vyberte obchod.', consent: 'Bez souhlasu obchod ukázat nemůžeme.', text: 'Napište o obchodě větu, aspoň 10 znaků.',
      not_live: 'Tenhle obchod ještě neběží naživo.', full: 'Poslední místo mezitím někdo obsadil.', already: 'Jednu přihlášku už u nás máte.',
      not_set_up: 'Program se teprve rozjíždí. Zkuste to prosím později.', slow_down: 'Moc pokusů za sebou. Zkuste to za minutu.',
      sign_in: 'Nejdřív se přihlaste.', save_failed: 'Neuložilo se to. Zkuste to prosím znovu.', network: 'Nejde se spojit se serverem. Zkontrolujte připojení.',
    },
    loading: 'Načítám',
    back: 'Zpátky na Studio',
  },
  en: {
    title: (s) => ['The first', `${s} stores.`],
    sub: (p) => `We have no customer reviews yet, so we are looking for the first ones. We show your store on our site${p > 0 ? ` and give it ${enMonths(p)} of free hosting` : ''}.`,
    left: (l, s) => `Places left: ${l} of ${s}`,
    full: (s) => `All ${s} places are taken`,
    seatsAria: (t, s) => `${t} of ${s} places taken`,
    until: (d) => `Your free hosting runs until ${d}.`,
    get: 'What you get',
    gets: (p) => [
      'A place on the Studio page at assetradigital.agency, with a link to your store.',
      ...(p > 0 ? [`${enMonths(p)} of free hosting for that store. If you already pay for hosting, the next payment moves by that long.`] : []),
      'A number among the first stores. Nobody can take that from you.',
    ],
    rules: 'What we need',
    ruleList: [
      'A store that was made in Studio and is live.',
      'Your consent to show its name, address and one sentence about it.',
      'A few days. We read every application ourselves.',
      'You can leave any time and the store disappears from our site at once. Hosting you already got stays yours.',
    ],
    apply: 'Your application',
    signIn: 'Sign in',
    signInText: 'Sign in to the account that has the store. The application takes a minute.',
    noStore: 'You have no live store yet. Build one, put it live and come back.',
    noStoreCta: 'Build a store',
    store: 'Which store',
    pick: 'Pick a store',
    sentence: 'One sentence about it',
    sentenceHint: 'It goes under the name, 10 to 160 characters. Say what you sell and to whom.',
    note: 'A note for us, you can leave it empty',
    consent: 'I agree that AssetraDigital shows the name, address and this sentence about my store at assetradigital.agency. I can take it back by leaving the program.',
    send: 'Send',
    sending: 'Sending',
    status: { pending: 'We are reading it', approved: 'You are in', rejected: 'Not this time', withdrawn: 'You left' },
    statusText: {
      pending: 'We have your application. Once we approve it, the store appears on the Studio page.',
      approved: 'Your store is on the Studio page.',
      rejected: 'We did not accept this one. You can send another, maybe with a different store.',
      withdrawn: 'While there are places left, you can apply again.',
    },
    withdraw: 'Leave the program',
    withdrawSure: 'Leave the program? The store disappears from our site at once and somebody else can take the place.',
    again: 'Apply again',
    closed: 'All places are taken. Thank you.',
    notOpen: 'The program is only getting started. Please try again later.',
    errors: {
      pick_store: 'Pick a store.', consent: 'Without your consent we cannot show the store.', text: 'Write a sentence about the store, at least 10 characters.',
      not_live: 'This store is not live yet.', full: 'Somebody just took the last place.', already: 'You already have an application with us.',
      not_set_up: 'The program is only getting started. Please try again later.', slow_down: 'Too many tries. Wait a minute.',
      sign_in: 'Sign in first.', save_failed: 'It was not saved. Please try again.', network: 'We could not reach the server. Check your connection.',
    },
    loading: 'Loading',
    back: 'Back to Studio',
  },
  de: {
    title: (s) => ['Die ersten', `${s} Shops.`],
    sub: (p) => `Kundenbewertungen haben wir noch keine, also suchen wir die ersten. Wir zeigen Ihren Shop auf unserer Website${p > 0 ? ` und schenken ihm ${deMonths(p)} kostenloses Hosting` : ''}.`,
    left: (l, s) => `Freie Plätze: ${l} von ${s}`,
    full: (s) => `Alle ${s} Plätze sind vergeben`,
    seatsAria: (t, s) => `${t} von ${s} Plätzen vergeben`,
    until: (d) => `Ihr kostenloses Hosting läuft bis ${d}.`,
    get: 'Was Sie bekommen',
    gets: (p) => [
      'Einen Platz auf der Studio-Seite von assetradigital.agency, mit Link zu Ihrem Shop.',
      ...(p > 0 ? [`${deMonths(p)} kostenloses Hosting für diesen Shop. Wenn Sie schon für Hosting zahlen, verschiebt sich die nächste Zahlung um diese Zeit.`] : []),
      'Eine Nummer unter den ersten Shops. Die nimmt Ihnen niemand mehr.',
    ],
    rules: 'Was wir brauchen',
    ruleList: [
      'Einen Shop, der im Studio entstanden ist und live läuft.',
      'Ihr Einverständnis, Namen, Adresse und einen Satz über ihn zu zeigen.',
      'Ein paar Tage. Wir lesen jede Anmeldung selbst.',
      'Sie können jederzeit aussteigen, der Shop verschwindet dann sofort von unserer Website. Das Hosting, das Sie schon haben, bleibt Ihnen.',
    ],
    apply: 'Ihre Anmeldung',
    signIn: 'Einloggen',
    signInText: 'Loggen Sie sich in das Konto ein, in dem Ihr Shop ist. Die Anmeldung dauert eine Minute.',
    noStore: 'Sie haben noch keinen Shop, der live läuft. Bauen Sie einen, schalten Sie ihn live und kommen Sie zurück.',
    noStoreCta: 'Shop bauen',
    store: 'Welcher Shop',
    pick: 'Shop auswählen',
    sentence: 'Ein Satz über den Shop',
    sentenceHint: 'Er steht unter dem Namen, 10 bis 160 Zeichen. Zum Beispiel, was Sie wem verkaufen.',
    note: 'Eine Nachricht an uns, wenn Sie mögen',
    consent: 'Ich bin einverstanden, dass AssetraDigital auf assetradigital.agency Namen, Adresse und diesen Satz über meinen Shop zeigt. Ich widerrufe das, indem ich aussteige.',
    send: 'Anmeldung senden',
    sending: 'Wird gesendet',
    status: { pending: 'Wir lesen sie', approved: 'Sie sind dabei', rejected: 'Diesmal nicht', withdrawn: 'Ausgestiegen' },
    statusText: {
      pending: 'Ihre Anmeldung ist da. Sobald wir sie freigeben, erscheint der Shop auf der Studio-Seite.',
      approved: 'Ihr Shop steht auf der Studio-Seite.',
      rejected: 'Diese Anmeldung haben wir nicht angenommen. Sie können eine neue senden, vielleicht mit einem anderen Shop.',
      withdrawn: 'Solange Plätze frei sind, können Sie sich wieder anmelden.',
    },
    withdraw: 'Aussteigen',
    withdrawSure: 'Wirklich aussteigen? Der Shop verschwindet sofort von unserer Website und der Platz wird frei.',
    again: 'Neue Anmeldung senden',
    closed: 'Alle Plätze sind vergeben. Danke.',
    notOpen: 'Das Programm startet gerade erst. Bitte versuchen Sie es später noch einmal.',
    errors: {
      pick_store: 'Wählen Sie einen Shop aus.', consent: 'Ohne Ihr Einverständnis können wir den Shop nicht zeigen.', text: 'Schreiben Sie einen Satz über den Shop, mindestens 10 Zeichen.',
      not_live: 'Dieser Shop läuft noch nicht live.', full: 'Den letzten Platz hat gerade jemand genommen.', already: 'Eine Anmeldung von Ihnen haben wir schon.',
      not_set_up: 'Das Programm startet gerade erst. Bitte versuchen Sie es später noch einmal.', slow_down: 'Zu viele Versuche. Warten Sie eine Minute.',
      sign_in: 'Bitte zuerst einloggen.', save_failed: 'Das wurde nicht gespeichert. Bitte versuchen Sie es noch einmal.', network: 'Der Server ist nicht erreichbar. Prüfen Sie Ihre Verbindung.',
    },
    loading: 'Wird geladen',
    back: 'Zurück zum Studio',
  },
  ru: {
    title: (s) => ['Первые', `${s} ${ruPlural(s, 'магазин', 'магазина', 'магазинов')}.`],
    sub: (p) => `Отзывов клиентов у нас пока нет, поэтому ищем первые. Покажем ваш магазин на своём сайте${p > 0 ? ` и дадим ему ${ruMonths(p)} бесплатного хостинга` : ''}.`,
    left: (l, s) => `Свободных мест: ${l} из ${s}`,
    full: (s) => `Все места заняты: ${s} из ${s}`,
    seatsAria: (t, s) => `Занято мест: ${t} из ${s}`,
    until: (d) => `Бесплатный хостинг до ${d}.`,
    get: 'Что вы получите',
    gets: (p) => [
      'Место на странице Studio на сайте assetradigital.agency, со ссылкой на ваш магазин.',
      ...(p > 0 ? [`${ruMonths(p)} бесплатного хостинга для этого магазина. Если вы уже платите за хостинг, следующий платёж сдвинется на это время.`] : []),
      'Номер среди первых магазинов. Его у вас уже никто не отнимет.',
    ],
    rules: 'Что нужно от вас',
    ruleList: [
      'Магазин, который сделан в Studio и уже работает.',
      'Согласие показать его название, адрес и одно предложение о нём.',
      'Несколько дней. Каждую заявку мы читаем сами.',
      'Выйти можно в любой момент, магазин сразу исчезнет с нашего сайта. Хостинг, который вы уже получили, останется у вас.',
    ],
    apply: 'Ваша заявка',
    signIn: 'Войти',
    signInText: 'Войдите в аккаунт, где находится магазин. Заявка займёт минуту.',
    noStore: 'У вас пока нет работающего магазина. Постройте его, запустите и возвращайтесь.',
    noStoreCta: 'Построить магазин',
    store: 'Какой магазин',
    pick: 'Выберите магазин',
    sentence: 'Одно предложение о нём',
    sentenceHint: 'Оно будет под названием, от 10 до 160 символов. Например, что вы продаёте и кому.',
    note: 'Сообщение для нас, можно не писать',
    consent: 'Я согласен(на), что AssetraDigital покажет на assetradigital.agency название, адрес и это предложение о моём магазине. Согласие отзывается выходом из программы.',
    send: 'Отправить',
    sending: 'Отправляем',
    status: { pending: 'Мы её читаем', approved: 'Вы среди первых', rejected: 'Не в этот раз', withdrawn: 'Вы вышли' },
    statusText: {
      pending: 'Заявка у нас. Как только одобрим, магазин появится на странице Studio.',
      approved: 'Ваш магазин на странице Studio.',
      rejected: 'Эту заявку мы не приняли. Можно отправить новую, например с другим магазином.',
      withdrawn: 'Пока есть свободные места, можно подать заявку снова.',
    },
    withdraw: 'Выйти из программы',
    withdrawSure: 'Точно выйти? Магазин сразу исчезнет с нашего сайта, а место освободится.',
    again: 'Отправить новую заявку',
    closed: 'Все места заняты. Спасибо.',
    notOpen: 'Программа только запускается. Попробуйте позже.',
    errors: {
      pick_store: 'Выберите магазин.', consent: 'Без вашего согласия мы не можем показать магазин.', text: 'Напишите о магазине предложение, не меньше 10 символов.',
      not_live: 'Этот магазин ещё не запущен.', full: 'Последнее место только что заняли.', already: 'Ваша заявка у нас уже есть.',
      not_set_up: 'Программа только запускается. Попробуйте позже.', slow_down: 'Слишком много попыток. Подождите минуту.',
      sign_in: 'Сначала войдите.', save_failed: 'Не сохранилось. Попробуйте ещё раз.', network: 'Нет связи с сервером. Проверьте подключение.',
    },
    loading: 'Загружаем',
    back: 'Назад к Studio',
  },
}
