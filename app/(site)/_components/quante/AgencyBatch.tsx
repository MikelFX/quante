import { Button, InView, SectionLabel, SectionTitle, Sub } from '@ad/ui'
import { agencyHref, type Locale } from '@/content/assetra/modules'
import { AGENCY_BATCH_CONCURRENCY, AGENCY_BATCH_SIZE } from '@/lib/config'
import { ruPlural } from '@/lib/site-lang'
import { AgencyBatchRun, type BatchWords } from './AgencyBatchRun'

// The agency offer on the overview (owner 2026-12-21: „20 e-shopů najednou je nejsilnější nabídka
// webu — zaslouží si vizuál dávky a vlastní CTA“). Every number comes from lib/config.ts and every
// promise is a line of lib/agency-plan.ts (batch of AGENCY_BATCH_SIZE, AGENCY_BATCH_CONCURRENCY at a
// time, stores without credits within fair use, hosting included, white-label export). No price here:
// the owner took the Agency price off the overview on 2026-12-16 — it lives on the Agency page, where
// the button leads.
type Copy = {
  lbl: string
  title: (n: number) => string
  text: (n: number, k: number) => string
  cta: string
  words: (n: number, k: number) => BatchWords
  names: string[]
}

/** Czech plural: 1 obchod, 2–4 obchody, 5+ obchodů (the numbers come from config, so the words follow them). */
const cz = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many)

const COPY: Record<Locale, Copy> = {
  cs: {
    lbl: 'Pro agentury',
    title: (n) => `${n} ${cz(n, 'obchod', 'obchody', 'obchodů')} z jednoho seznamu`,
    text: (n, k) => `Vložíte až ${n} zadání a Quante staví ${k} ${cz(k, 'obchod', 'obchody', 'obchodů')} současně. S plánem Agency jsou obchody bez kreditů (fair use), hosting je v ceně a export bez značky Quante.`,
    cta: 'Plán pro agentury',
    words: (n, k) => ({ building: 'Staví se', done: 'Hotovo', queued: 'Čeká', batch: `Dávka · ${n} zadání · ${k} současně`, sample: 'Ukázka průběhu dávky, zrychleno' }),
    names: ['Keramika', 'Káva', 'Kosmetika', 'Móda', 'Hračky', 'Čaj', 'Svíčky', 'Knihy', 'Kola', 'Šperky', 'Květiny', 'Víno', 'Nábytek', 'Pro mazlíčky', 'Sport', 'Elektronika', 'Papírnictví', 'Outdoor', 'Bylinky', 'Pekárna'],
  },
  en: {
    lbl: 'For agencies',
    title: (n) => `${n} stores from one list`,
    text: (n, k) => `Paste up to ${n} briefs and Quante builds ${k} stores at a time. On the Agency plan, stores cost no credits (fair use), hosting is included and the export carries no Quante branding.`,
    cta: 'The Agency plan',
    words: (n, k) => ({ building: 'Building', done: 'Done', queued: 'Queued', batch: `Batch · ${n} briefs · ${k} at a time`, sample: 'A sample batch run, sped up' }),
    names: ['Ceramics', 'Coffee', 'Cosmetics', 'Fashion', 'Toys', 'Tea', 'Candles', 'Books', 'Bikes', 'Jewellery', 'Flowers', 'Wine', 'Furniture', 'Pet supplies', 'Sport', 'Electronics', 'Stationery', 'Outdoor', 'Herbs', 'Bakery'],
  },
  de: {
    lbl: 'Für Agenturen',
    title: (n) => `${n} Shops aus einer Liste`,
    text: (n, k) => `Fügen Sie bis zu ${n} Briefings ein, Quante baut ${k} Shops gleichzeitig. Im Agency-Plan kosten Shops keine Credits (Fair Use), Hosting ist inklusive und der Export trägt kein Quante-Branding.`,
    cta: 'Zum Agency-Plan',
    words: (n, k) => ({ building: 'Im Bau', done: 'Fertig', queued: 'Wartet', batch: `Stapel · ${n} Briefings · ${k} gleichzeitig`, sample: 'Beispiellauf eines Stapels, beschleunigt' }),
    names: ['Keramik', 'Kaffee', 'Kosmetik', 'Mode', 'Spielzeug', 'Tee', 'Kerzen', 'Bücher', 'Fahrräder', 'Schmuck', 'Blumen', 'Wein', 'Möbel', 'Tierbedarf', 'Sport', 'Elektronik', 'Papeterie', 'Outdoor', 'Kräuter', 'Bäckerei'],
  },
  ru: {
    lbl: 'Для агентств',
    title: (n) => `${n} ${ruPlural(n, 'магазин', 'магазина', 'магазинов')} из одного списка`,
    text: (n, k) => `Вставьте до ${n} заданий, и Quante соберёт ${k} ${ruPlural(k, 'магазин', 'магазина', 'магазинов')} одновременно. С планом Agency магазины без кредитов (fair use), хостинг включён, экспорт без бренда Quante.`,
    cta: 'План Agency',
    words: (n, k) => ({ building: 'Строится', done: 'Готово', queued: 'Ждёт', batch: `Пакет · ${n} ${ruPlural(n, 'задание', 'задания', 'заданий')} · ${k} одновременно`, sample: 'Пример пакетной сборки, ускорено' }),
    names: ['Керамика', 'Кофе', 'Косметика', 'Одежда', 'Игрушки', 'Чай', 'Свечи', 'Книги', 'Велосипеды', 'Украшения', 'Цветы', 'Вино', 'Мебель', 'Для питомцев', 'Спорт', 'Электроника', 'Канцелярия', 'Туризм', 'Травы', 'Пекарня'],
  },
}

export function AgencyBatch({ locale = 'cs', num }: { locale?: Locale; num: string }) {
  const c = COPY[locale]
  const n = AGENCY_BATCH_SIZE
  const k = AGENCY_BATCH_CONCURRENCY
  return (
    <InView className="sec qov q-ab" id="agentury">
      <div className="w q-ab-in">
        <div className="q-ab-copy">
          <SectionLabel num={num}>{c.lbl}</SectionLabel>
          <SectionTitle liquid={false}>{c.title(n)}</SectionTitle>
          <Sub>{c.text(n, k)}</Sub>
          <Button href={agencyHref(locale)} variant="gl" arrow>{c.cta}</Button>
        </div>
        <AgencyBatchRun size={n} concurrency={k} names={c.names} words={c.words(n, k)} />
      </div>
    </InView>
  )
}
