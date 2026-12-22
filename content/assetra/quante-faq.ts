// The short pricing FAQ on the Quante overview (owner 2026-12-18: „propadají kredity, co zahrnuje
// hosting, vlastní doména, export ZIP“). Every answer says only what the code and the Terms do:
// credits never expire while the account exists and are refunded when an action fails (Terms §4),
// build fixes are free and a store that won't build after MAX_AUTO_FIX_ATTEMPTS gets its credits back,
// hosting is per store with the first month free once per account (lib/hosting/gate.ts), an expired
// store gets a maintenance page and nothing is deleted (/api/cron/hosting), connecting an own domain
// charges nothing (/api/domains/connect), the ZIP is paid once per store (/api/export).
// Every number comes from lib/config.ts. Rendered as <details> and as FAQPage JSON-LD from the same data.

import { CREDIT_COSTS, HOSTING_ANNUAL_USD, HOSTING_MONTHLY_USD, MAX_AUTO_FIX_ATTEMPTS, annualSavingsPercent } from '@/lib/config'
import { ruCredits, type SiteLang } from '@/lib/site-lang'

export interface FaqItem { id: string; q: string; a: string }

const G = CREDIT_COSTS.generate
const E = CREDIT_COSTS.export
const W = CREDIT_COSTS.welcome_grant
const FIX = MAX_AUTO_FIX_ATTEMPTS
const SAVE = annualSavingsPercent(HOSTING_MONTHLY_USD, HOSTING_ANNUAL_USD)
const comma = (x: number) => String(x).replace('.', ',')

const kr = (n: number) => (n === 1 ? '1 kredit' : n >= 2 && n <= 4 ? `${n} kredity` : `${n} kreditů`)
const cr = (n: number) => (n === 1 ? '1 credit' : `${n} credits`)
const de = (n: number) => (n === 1 ? '1 Credit' : `${n} Credits`)

export function quanteFaq(lang: SiteLang): FaqItem[] {
  switch (lang) {
    case 'cs':
      return [
        { id: 'faq-kredity', q: 'Propadají kredity?', a: `Ne. Kredity nepropadají, dokud máte účet, jen je nelze převést na jiný účet. ${kr(W)} zdarma po registraci se za peníze nevracejí.` },
        { id: 'faq-eshopy', q: 'Kolik e-shopů mi balíček vystačí?', a: `Vygenerování jednoho e-shopu stojí ${kr(G)}, proto sloupec „E-shopů“ dělí kredity balíčku ${G}. Každá úprava v chatu stojí ${kr(CREDIT_COSTS.iterate)}, takže s úpravami vyjde e-shopů méně.` },
        { id: 'faq-chyba', q: 'Co když se e-shop nepovede?', a: `Kredity se strhnou předem. Automatické opravy buildu jsou zdarma, a když se obchod nepodaří sestavit ani po ${FIX} opravách, kredity se vrátí. Vrací se i za každou jinou akci, která se nepovede.` },
        { id: 'faq-hosting', q: 'Co zahrnuje hosting?', a: `Ostrý provoz jednoho obchodu na adrese Quante se zabezpečeným HTTPS, zveřejňování změn bez kreditů a připojení vlastní domény. Stojí ${comma(HOSTING_MONTHLY_USD)} USD měsíčně, nebo ${HOSTING_ANNUAL_USD} USD ročně (ušetříte ${SAVE} %), první měsíc je zdarma jednou na účet. Když předplatné skončí, obchod se pozastaví a návštěvníci uvidí stránku údržby. Nic se nemaže a po obnovení předplatného obchod znovu běží.` },
        { id: 'faq-domena', q: 'Můžu mít vlastní doménu?', a: 'Ano. Obchod na hostingu Quante připojíte k doméně, kterou už máte: ve Studiu v části Publish zadáte doménu a u svého registrátora nastavíte DNS záznam, který Studio ukáže. Připojení nestojí nic navíc.' },
        { id: 'faq-zip', q: 'Můžu si stáhnout kód?', a: `Ano. Celý obchod stáhnete jako ZIP s projektem Next.js za ${kr(E)}, jednou za obchod, každé další stažení je zdarma. Spustíte ho příkazy npm install a npm run dev a nasadíte kamkoli, třeba na Vercel. Hosting Quante pak nepotřebujete; platby kartou se zapnou, až doplníte vlastní klíče Stripe.` },
        { id: 'faq-predplatne', q: 'Musím platit předplatné?', a: 'Ne. Kredity kupujete jednorázově, když je potřebujete. Předplatné je jen hosting, a to jen když chcete obchod provozovat u nás.' },
      ]
    case 'de':
      return [
        { id: 'faq-kredity', q: 'Verfallen Credits?', a: `Nein. Credits verfallen nicht, solange Ihr Konto besteht; übertragen lassen sie sich nicht. Die ${de(W)} gratis nach der Registrierung werden nicht in Geld erstattet.` },
        { id: 'faq-eshopy', q: 'Für wie viele Shops reicht ein Paket?', a: `Einen Shop zu generieren kostet ${de(G)}, deshalb teilt die Spalte „Shops“ die Credits des Pakets durch ${G}. Jede Änderung im Chat kostet ${de(CREDIT_COSTS.iterate)}, mit Änderungen sind es also weniger Shops.` },
        { id: 'faq-chyba', q: 'Was, wenn ein Shop nicht gelingt?', a: `Credits werden im Voraus abgebucht. Automatische Build-Korrekturen sind gratis, und wenn sich der Shop auch nach ${FIX} Korrekturen nicht bauen lässt, bekommen Sie die Credits zurück. Das gilt für jede Aktion, die fehlschlägt.` },
        { id: 'faq-hosting', q: 'Was umfasst das Hosting?', a: `Den Live-Betrieb eines Shops unter einer Quante-Adresse mit HTTPS, das Veröffentlichen von Änderungen ohne Credits und das Verbinden einer eigenen Domain. Es kostet ${comma(HOSTING_MONTHLY_USD)} USD im Monat oder ${HOSTING_ANNUAL_USD} USD im Jahr (Sie sparen ${SAVE} %), der erste Monat ist einmal pro Konto gratis. Endet das Abo, wird der Shop pausiert und Besucher sehen eine Wartungsseite. Nichts wird gelöscht; mit einem neuen Abo läuft der Shop wieder.` },
        { id: 'faq-domena', q: 'Kann ich meine eigene Domain nutzen?', a: 'Ja. Einen Shop auf dem Quante-Hosting verbinden Sie mit einer Domain, die Sie schon haben: im Studio unter Publish die Domain eingeben und beim Registrar den DNS-Eintrag setzen, den das Studio anzeigt. Das Verbinden kostet nichts extra.' },
        { id: 'faq-zip', q: 'Kann ich den Code herunterladen?', a: `Ja. Den ganzen Shop laden Sie als ZIP mit einem Next.js-Projekt für ${de(E)} herunter, einmal pro Shop, jeder weitere Download ist gratis. Sie starten ihn mit npm install und npm run dev und können ihn überall hosten, etwa auf Vercel. Das Quante-Hosting brauchen Sie dann nicht; Kartenzahlungen funktionieren, sobald Sie Ihre eigenen Stripe-Schlüssel eintragen.` },
        { id: 'faq-predplatne', q: 'Brauche ich ein Abo?', a: 'Nein. Credits kaufen Sie einmalig, wenn Sie sie brauchen. Ein Abo ist nur das Hosting, und nur wenn Sie den Shop bei uns betreiben möchten.' },
      ]
    case 'ru':
      return [
        { id: 'faq-kredity', q: 'Сгорают ли кредиты?', a: `Нет. Кредиты не сгорают, пока у вас есть аккаунт, но передать их на другой аккаунт нельзя. ${ruCredits(W)} бесплатно после регистрации деньгами не возвращаются.` },
        { id: 'faq-eshopy', q: 'На сколько магазинов хватит пакета?', a: `Создание одного магазина стоит ${ruCredits(G)}, поэтому столбец «Магазинов» делит кредиты пакета на ${G}. Каждая правка в чате стоит ${ruCredits(CREDIT_COSTS.iterate)}, так что с правками магазинов выйдет меньше.` },
        { id: 'faq-chyba', q: 'Что, если магазин не получится?', a: `Кредиты списываются заранее. Автоматические исправления сборки бесплатны, а если магазин не собирается и после ${FIX} исправлений, кредиты возвращаются. Так же и за любое другое действие, которое не удалось.` },
        { id: 'faq-hosting', q: 'Что входит в хостинг?', a: `Работа одного магазина на адресе Quante с HTTPS, публикация изменений без кредитов и подключение своего домена. Стоит ${comma(HOSTING_MONTHLY_USD)} USD в месяц или ${HOSTING_ANNUAL_USD} USD в год (экономия ${SAVE} %), первый месяц бесплатно один раз на аккаунт. Когда подписка заканчивается, магазин приостанавливается и посетители видят страницу техработ. Ничего не удаляется, после продления магазин снова работает.` },
        { id: 'faq-domena', q: 'Можно ли свой домен?', a: 'Да. Магазин на хостинге Quante подключается к домену, который у вас уже есть: в Studio в разделе Publish укажите домен и добавьте у регистратора DNS-запись, которую покажет Studio. Подключение ничего не стоит.' },
        { id: 'faq-zip', q: 'Можно ли скачать код?', a: `Да. Весь магазин скачивается как ZIP с проектом Next.js за ${ruCredits(E)}, один раз на магазин, каждое следующее скачивание бесплатно. Запуск: npm install и npm run dev, разместить можно где угодно, например на Vercel. Хостинг Quante тогда не нужен; оплата картой заработает, когда вы добавите свои ключи Stripe.` },
        { id: 'faq-predplatne', q: 'Нужна ли подписка?', a: 'Нет. Кредиты покупаются разово, когда нужны. Подписка — только хостинг, и только если вы хотите держать магазин у нас.' },
      ]
    default:
      return [
        { id: 'faq-kredity', q: 'Do credits expire?', a: `No. Credits don’t expire while your account exists; they can’t be moved to another account. The ${cr(W)} you get free at sign-up are not refunded in money.` },
        { id: 'faq-eshopy', q: 'How many stores does a pack cover?', a: `Generating one store costs ${cr(G)}, so the “Stores” column divides the pack’s credits by ${G}. Each chat edit costs ${cr(CREDIT_COSTS.iterate)}, so with edits you get fewer stores.` },
        { id: 'faq-chyba', q: 'What if a store fails?', a: `Credits are charged up front. Automatic build fixes are free, and if the store still won’t build after ${FIX} fixes, the credits come back. The same goes for any other action that fails.` },
        { id: 'faq-hosting', q: 'What does hosting include?', a: `Running one store live on a Quante address with HTTPS, publishing changes without credits and connecting your own domain. It costs ${HOSTING_MONTHLY_USD} USD a month or ${HOSTING_ANNUAL_USD} USD a year (save ${SAVE}%), and the first month is free once per account. When the subscription ends, the store is paused and visitors see a maintenance page. Nothing is deleted; subscribe again and the store is back.` },
        { id: 'faq-domena', q: 'Can I use my own domain?', a: 'Yes. Connect a store on Quante hosting to a domain you already own: enter it in the Studio under Publish and add the DNS record the Studio shows at your registrar. Connecting costs nothing extra.' },
        { id: 'faq-zip', q: 'Can I download the code?', a: `Yes. Download the whole store as a ZIP with a Next.js project for ${cr(E)}, once per store; every later download is free. Run it with npm install and npm run dev and deploy it anywhere, Vercel for example. You don’t need Quante hosting then; card payments switch on once you add your own Stripe keys.` },
        { id: 'faq-predplatne', q: 'Do I need a subscription?', a: 'No. You buy credits once, when you need them. The only subscription is hosting, and only if you want to run the store with us.' },
      ]
  }
}

/** schema.org FAQPage for the same questions (JSON-LD, `<` escaped so it can sit in a script tag). */
/** The questions the overview asks right above its closing call to action (owner 2026-12-21: „5–6 otázek
 *  nad závěrečným CTA … kredity, vlastnictví kódu, hosting, domény“), in the order a newcomer asks them.
 *  „How many stores does a pack make“ stays with the price table it explains (its fine print). */
export const HOME_FAQ_IDS = ['faq-predplatne', 'faq-kredity', 'faq-chyba', 'faq-zip', 'faq-hosting', 'faq-domena'] as const

export function homeFaq(lang: SiteLang): FaqItem[] {
  const all = quanteFaq(lang)
  return HOME_FAQ_IDS.map((id) => all.find((f) => f.id === id)).filter((f): f is FaqItem => !!f)
}

export function faqJsonLd(items: FaqItem[]): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }).replace(/</g, '\\u003c')
}
