// Content Creator ↔ Ads — the words of „Použít jako reklamu“, of what the ad brought and of „another
// one like this“, in Czech and English (same keys, tested). No price is typed here.
import { formatMoney } from '@/lib/attribution/model'
import type { AdNetwork } from '@/lib/qads/ad-link'
import type { AdNumbers } from '@/lib/creator/ad'
import type { QuanteLang } from '@/lib/quante-lang'

const cs = {
  use: 'Použít jako reklamu',
  useLead: 'Příspěvek se objeví v Ads mezi vašimi reklamami. Dostane vlastní odkaz, podle kterého uvidíte návštěvy, objednávky a tržby.',
  draftNote: 'Tohle je náhled ve 480p. Pro reklamu nejdřív vytvořte finál 1080p, bude ostrý.',
  shop: 'Obchod', otherShop: 'Jiný web nebo obchod', product: 'Produkt', otherProduct: 'Něco jiného', productPh: 'Co reklama prodává',
  concept: 'Patří k nápadu z plánu v Ads', noConcept: 'K žádnému',
  keep: 'Soubory reklamy zůstanou uložené, dokud ji z Ads neodeberete.',
  send: 'Dát do Ads', sending: 'Dávám do Ads…', cancel: 'Zrušit', change: 'Změnit obchod nebo produkt', save: 'Uložit', saving: 'Ukládám…',
  inAds: 'Reklama v Ads', sells: 'Prodává: {product}',
  visits: 'Návštěvy', orders: 'Objednávky', revenue: 'Tržby',
  few: 'Zatím málo dat. Od {n} návštěv z odkazu se dá říct, jak se reklamě daří.',
  none: 'Zatím nic. Čísla se objeví, jakmile někdo přijde přes odkaz níže.',
  enough: 'Počítají se návštěvy a objednávky, které přišly přes odkaz této reklamy.',
  notReady: 'Počítání objednávek z reklam se právě zapíná. Odkaz už můžete použít.',
  link: 'Odkaz do reklamy', linkNote: 'Reklamu na síť nahrajete sami: stáhněte soubor a do políčka pro adresu webu vložte tenhle odkaz.',
  network: 'Kde poběží', networks: { meta: 'Facebook a Instagram', tiktok: 'TikTok', google: 'Google', sklik: 'Sklik', other: 'Jinde' } as Record<AdNetwork, string>,
  where: {
    meta: 'V Meta Ads Manageru u reklamy do pole Adresa webu.', tiktok: 'V TikTok Ads Manageru u reklamy do pole Cílová adresa.', google: 'V Google Ads u reklamy do pole Konečná adresa URL.',
    sklik: 'Ve Skliku u reklamy do pole Cílová adresa.', other: 'Tam, kam má reklama lidi poslat.',
  } as Record<AdNetwork, string>,
  leads: 'Kam vede', toProduct: 'Stránka produktu', toHome: 'Úvod obchodu', toOther: 'Jiná adresa', addressPh: 'Např. www.vasobchod.cz/hrnek', addressBad: 'Tohle není adresa webu.',
  ownShopOnly: 'Objednávky umíme spočítat jen u obchodů ze Studia.',
  copy: 'Kopírovat odkaz', copied: 'Zkopírováno', openAds: 'Otevřít v Ads',
  remove: 'Odebrat z Ads', removeSure: 'Odebrat z Ads? Uložené soubory reklamy smažeme a její čísla tu zmizí. Objednávky v obchodě zůstanou.', removeYes: 'Ano, odebrat', removeNo: 'Nechat',
  keptAsAd: 'Tyhle soubory zůstávají uložené, protože je používáte jako reklamu.',
  another: 'Udělat další podle téhle', anotherNote: 'Otevře se nová tvorba se stejným vzhledem i nastavením. Změníte jen produkt nebo text.',
  likeTitle: 'Další podle předchozího', likeNote: 'Vzhled, formát a délka jsou stejné. Napište, co má být jinak, třeba jiný produkt nebo jiný nadpis.', likeNoFiles: 'Původní soubor už je smazaný, nahrajte prosím nový.', likeStop: 'Začít od nuly',
  sameLook: 'Stejný vzhled', fromEarlier: 'Z předchozího příspěvku',
  tag: 'V Ads',
  best: 'Prodává nejlépe', kitAds: '{n}× v reklamě', kitFew: 'málo dat',
  gone: 'Soubory už jsou smazané, do Ads je dát nejde.', noShop: 'Obchod jsme nenašli.', noProduct: 'Napište, co reklama prodává.', error: 'Nepovedlo se to. Zkuste to prosím znovu.',
}

const en: typeof cs = {
  use: 'Use as an ad',
  useLead: 'The piece shows up in Ads among your ads. It gets its own link, so you see the visits, orders and revenue it brings.',
  draftNote: 'This is the 480p preview. For an ad make the 1080p final first, it will be sharp.',
  shop: 'Store', otherShop: 'Another website or store', product: 'Product', otherProduct: 'Something else', productPh: 'What the ad sells',
  concept: 'Belongs to an idea from Plan', noConcept: 'None',
  keep: 'The files of the ad stay stored until you remove it from Ads.',
  send: 'Put into Ads', sending: 'Putting into Ads…', cancel: 'Cancel', change: 'Change the store or product', save: 'Save', saving: 'Saving…',
  inAds: 'Ad in Ads', sells: 'Sells: {product}',
  visits: 'Visits', orders: 'Orders', revenue: 'Revenue',
  few: 'Too little data yet. From {n} visits through the link it says something about how the ad does.',
  none: 'Nothing yet. The numbers appear once somebody comes through the link below.',
  enough: 'These are the visits and orders that came through this ad’s link.',
  notReady: 'Counting orders from ads is being switched on. The link already works.',
  link: 'Link for the ad', linkNote: 'You upload the ad to the network yourself: download the file and put this link into the field for the website address.',
  network: 'Where it runs', networks: { meta: 'Facebook and Instagram', tiktok: 'TikTok', google: 'Google', sklik: 'Sklik', other: 'Elsewhere' },
  where: {
    meta: 'In Meta Ads Manager, in the ad’s Website URL field.', tiktok: 'In TikTok Ads Manager, in the ad’s Destination URL field.', google: 'In Google Ads, in the ad’s Final URL field.',
    sklik: 'In Sklik, in the ad’s Final URL field.', other: 'Wherever the ad should send people.',
  },
  leads: 'Where it leads', toProduct: 'Product page', toHome: 'Store home page', toOther: 'Another address', addressPh: 'E.g. www.yourstore.com/mug', addressBad: 'This is not a website address.',
  ownShopOnly: 'We can only count orders of stores made in Studio.',
  copy: 'Copy link', copied: 'Copied', openAds: 'Open in Ads',
  remove: 'Remove from Ads', removeSure: 'Remove from Ads? The stored files of the ad are deleted and its numbers disappear here. The orders in your store stay.', removeYes: 'Yes, remove', removeNo: 'Keep',
  keptAsAd: 'These files stay stored because you use them as an ad.',
  another: 'Make another one like this', anotherNote: 'Opens a new piece with the same look and settings. You only change the product or the text.',
  likeTitle: 'Another one like the earlier piece', likeNote: 'The look, format and length are the same. Write what should differ, for example another product or another headline.', likeNoFiles: 'The original file is already deleted, please upload a new one.', likeStop: 'Start from scratch',
  sameLook: 'Same look', fromEarlier: 'From the earlier piece',
  tag: 'In Ads',
  best: 'Sells best', kitAds: '{n}× in an ad', kitFew: 'too little data',
  gone: 'The files are already deleted, they can’t go into Ads.', noShop: 'We could not find the store.', noProduct: 'Write what the ad sells.', error: 'It did not work. Please try again.',
}

export const ADS_COPY = { cs, en }
export type AdsCopy = typeof cs
export const adsCopy = (l: QuanteLang): AdsCopy => ADS_COPY[l]

/** 1 návštěva, 3 návštěvy, 40 návštěv. */
const word = (n: number, lang: QuanteLang, w: readonly [string, string, string], e: readonly [string, string]) => (lang === 'en' ? (n === 1 ? e[0] : e[1]) : n === 1 ? w[0] : n > 1 && n < 5 ? w[1] : w[2])
const locale = (lang: QuanteLang) => (lang === 'cs' ? 'cs-CZ' : 'en-GB')
export const visitsOf = (n: number, lang: QuanteLang) => `${n.toLocaleString(locale(lang))} ${word(n, lang, ['návštěva', 'návštěvy', 'návštěv'], ['visit', 'visits'])}`
export const ordersOf = (n: number, lang: QuanteLang) => `${n.toLocaleString(locale(lang))} ${word(n, lang, ['objednávka', 'objednávky', 'objednávek'], ['order', 'orders'])}`
export const moneyOf = (x: AdNumbers, lang: QuanteLang) => x.revenue.map((m) => formatMoney(m.cents, m.currency, locale(lang))).join(' + ')
/** „40 návštěv, 3 objednávky, 1 470 Kč“ — the parts that are there. */
export const numbersLine = (x: AdNumbers, lang: QuanteLang) => [visitsOf(x.visits, lang), ordersOf(x.orders, lang), moneyOf(x, lang)].filter(Boolean).join(', ')
