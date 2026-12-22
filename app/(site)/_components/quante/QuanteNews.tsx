import { InView, SectionLabel, SectionTitle, Sub } from '@ad/ui'
import type { Locale } from '@/content/assetra/modules'
import { appHref } from '@/lib/domains'
import { loadQuanteNews, type NewsItem } from '@/lib/quante-news'
import { NUMBER_LOCALE } from '@/lib/site-lang'

// „Co je nového“ on the overview (CLAUDE.md §13zv): the three newest published changelog entries,
// read from the database at render time (the page revalidates every 10 minutes), each linking to
// its place on /changelog. No entries (no database, empty table) = no section.
const COPY = {
  cs: {
    lbl: 'Novinky',
    title: 'Quante roste každý týden',
    sub: 'Tři poslední novinky z našeho changelogu.',
    more: 'Všechny novinky',
    read: 'Číst dál',
  },
  en: {
    lbl: 'What’s new',
    title: 'Quante grows every week',
    sub: 'The three newest entries of our changelog.',
    more: 'All updates',
    read: 'Read more',
  },
  de: {
    lbl: 'Neuigkeiten',
    title: 'Quante wächst jede Woche',
    sub: 'Die drei neuesten Einträge aus unserem Changelog. Die Einträge sind auf Englisch.',
    more: 'Alle Neuigkeiten',
    read: 'Weiterlesen',
  },
  ru: {
    lbl: 'Новости',
    title: 'Quante растёт каждую неделю',
    sub: 'Три последние записи из нашего журнала изменений. Записи на английском.',
    more: 'Все новости',
    read: 'Читать дальше',
  },
} as const

const DATE = (iso: string, locale: Locale) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(NUMBER_LOCALE[locale], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

// `items` = already loaded by the overview (it numbers the sections after this one by whether news exist).
export async function QuanteNews({ locale = 'cs', num, items: given }: { locale?: Locale; num: string; items?: NewsItem[] }) {
  const items = given ?? (await loadQuanteNews(locale))
  if (!items.length) return null
  const c = COPY[locale]
  const all = appHref('/changelog')
  return (
    <InView className="sec qov" id="novinky">
      <div className="w">
      <SectionLabel num={num}>{c.lbl}</SectionLabel>
      <SectionTitle liquid={false}>{c.title}</SectionTitle>
      <Sub>{c.sub}</Sub>
      <ol className="q-nw">
        {items.map((n) => (
          <li key={`${n.date}-${n.slug ?? n.title}`} className="q-nw-item glass" lang={n.lang !== locale ? n.lang : undefined}>
            <time dateTime={n.date}>{DATE(n.date, locale)}</time>
            <h3>{n.title}</h3>
            {n.summary && <p>{n.summary}</p>}
            <a className="q-nw-go" href={n.slug ? `${all}#${encodeURIComponent(n.slug)}` : all}>
              {c.read}<span className="vh"> – {n.title}</span><span aria-hidden="true">→</span>
            </a>
          </li>
        ))}
      </ol>
      <p className="q-nw-all"><a className="q-nw-go" href={all}>{c.more}<span aria-hidden="true">→</span></a></p>
      </div>
    </InView>
  )
}
