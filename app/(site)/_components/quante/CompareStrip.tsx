import type { Locale } from '@/content/assetra/modules'

// „Šablona vs. builder vs. Quante“ (owner 2026-12-18: „Hero neříká, čím se Quante liší od šablonových
// builderů; tři úzké sloupce se samoopravným buildem, Qads a stažitelným kódem jako rozdílovými
// řádky“). Right under the hero, one screen: four rows, three narrow columns. The columns are kinds of
// solution, never named companies; every Quante cell is something the code does today (numbers come
// from the charging code: `fixes` = MAX_AUTO_FIX_ATTEMPTS, `exportCost` = CREDIT_COSTS.export). The
// Quante column is a neutral plate, not green: green stays on the one action per screen (§13zm).

type Mark = 'yes' | 'part' | 'no'
interface Row { k: string; cells: [Mark, string][] }

interface Copy {
  lbl: string
  title: string
  note: string
  cols: [string, string, string]
  marks: Record<Mark, string>
  rows: (fixes: number, exportCost: number) => Row[]
}

const COPY: Record<Locale, Copy> = {
  cs: {
    lbl: 'Rozdíl',
    title: 'Šablona, builder, nebo Quante',
    note: 'Obecné srovnání běžných řešení, ne konkrétních firem.',
    cols: ['Šablona', 'Builder', 'Quante'],
    marks: { yes: 'ano', part: 'částečně', no: 'ne' },
    rows: (fixes, exportCost) => [
      { k: 'Vzhled obchodu', cells: [['part', 'Hotový motiv, jaký mají i jiní'], ['part', 'Výběr z galerie šablon'], ['yes', 'Navrhne podle vašeho zadání']] },
      { k: 'Když se obchod nesestaví', cells: [['no', 'Opravujete sami nebo programátor'], ['no', 'Kód nevidíte ani neopravíte'], ['yes', `Samoopravný build, až ${fixes}× zdarma`]] },
      { k: 'Reklamní videa', cells: [['no', 'Jiný nástroj'], ['part', 'Jiný nástroj nebo doplněk'], ['yes', 'Qads ve stejné aplikaci']] },
      { k: 'Zdrojový kód', cells: [['part', 'Máte ho, úpravy jsou na vás'], ['no', 'Zůstává na platformě'], ['yes', `Stáhnete celý projekt za ${exportCost} kreditů`]] },
    ],
  },
  en: {
    lbl: 'The difference',
    title: 'A template, a builder, or Quante',
    note: 'A general comparison of common kinds of solution, not of particular companies.',
    cols: ['Template', 'Builder', 'Quante'],
    marks: { yes: 'yes', part: 'partly', no: 'no' },
    rows: (fixes, exportCost) => [
      { k: 'How the store looks', cells: [['part', 'A ready theme others use too'], ['part', 'Pick from a gallery of templates'], ['yes', 'Designed from your brief']] },
      { k: 'When the store won’t build', cells: [['no', 'You or a developer fix it'], ['no', 'You can’t see or fix the code'], ['yes', `Self-repairing build, up to ${fixes}× free`]] },
      { k: 'Ad videos', cells: [['no', 'Another tool'], ['part', 'Another tool or an add-on'], ['yes', 'Qads in the same app']] },
      { k: 'Source code', cells: [['part', 'Yours, but changes are up to you'], ['no', 'Stays on the platform'], ['yes', `Download the whole project for ${exportCost} credits`]] },
    ],
  },
  de: {
    lbl: 'Der Unterschied',
    title: 'Vorlage, Baukasten oder Quante',
    note: 'Ein allgemeiner Vergleich üblicher Lösungen, nicht bestimmter Firmen.',
    cols: ['Vorlage', 'Baukasten', 'Quante'],
    marks: { yes: 'ja', part: 'teilweise', no: 'nein' },
    rows: (fixes, exportCost) => [
      { k: 'Aussehen des Shops', cells: [['part', 'Fertiges Theme, das auch andere nutzen'], ['part', 'Auswahl aus einer Vorlagengalerie'], ['yes', 'Entworfen nach Ihrem Briefing']] },
      { k: 'Wenn sich der Shop nicht baut', cells: [['no', 'Sie oder ein Entwickler reparieren'], ['no', 'Code nicht sichtbar, nicht reparierbar'], ['yes', `Selbstreparierender Build, bis zu ${fixes}× gratis`]] },
      { k: 'Werbevideos', cells: [['no', 'Ein anderes Tool'], ['part', 'Anderes Tool oder Add-on'], ['yes', 'Qads in derselben App']] },
      { k: 'Quellcode', cells: [['part', 'Gehört Ihnen, Änderungen machen Sie'], ['no', 'Bleibt auf der Plattform'], ['yes', `Ganzes Projekt für ${exportCost} Credits herunterladen`]] },
    ],
  },
  ru: {
    lbl: 'Разница',
    title: 'Шаблон, конструктор или Quante',
    note: 'Общее сравнение типичных решений, а не конкретных компаний.',
    cols: ['Шаблон', 'Конструктор', 'Quante'],
    marks: { yes: 'да', part: 'частично', no: 'нет' },
    rows: (fixes, exportCost) => [
      { k: 'Внешний вид магазина', cells: [['part', 'Готовая тема, как у других'], ['part', 'Выбор из галереи шаблонов'], ['yes', 'Дизайн по вашему заданию']] },
      { k: 'Если магазин не собирается', cells: [['no', 'Чините сами или с программистом'], ['no', 'Код не видно и не исправить'], ['yes', `Сборка чинит себя, до ${fixes} раз бесплатно`]] },
      { k: 'Рекламные видео', cells: [['no', 'Другой инструмент'], ['part', 'Другой инструмент или дополнение'], ['yes', 'Qads в том же приложении']] },
      { k: 'Исходный код', cells: [['part', 'Ваш, но правки на вас'], ['no', 'Остаётся на платформе'], ['yes', `Скачать весь проект за ${exportCost} кредитов`]] },
    ],
  },
}

const SIGN: Record<Mark, string> = { yes: '✓', part: '~', no: '–' }

export function CompareStrip({ locale = 'cs', fixes, exportCost }: { locale?: Locale; fixes: number; exportCost: number }) {
  const c = COPY[locale]
  const rows = c.rows(fixes, exportCost)
  return (
    <section className="q-cmp" aria-labelledby="q-cmp-h">
      <div className="w q-cmp-in">
        <div className="q-cmp-copy">
          <span className="lbl">{c.lbl}</span>
          <h2 id="q-cmp-h">{c.title}</h2>
          <p>{c.note}</p>
        </div>
        <table className="q-cmp-t">
          <caption className="vh">{c.title}</caption>
          <thead>
            <tr>
              <td className="q-cmp-k" />
              {c.cols.map((col, i) => (
                <th key={col} scope="col" data-q={i === 2 ? '' : undefined}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k}>
                <th scope="row" className="q-cmp-k">{r.k}</th>
                {r.cells.map(([mark, text], i) => (
                  <td key={i} data-mark={mark} data-q={i === 2 ? '' : undefined}>
                    <i aria-hidden="true">{SIGN[mark]}</i>
                    <span className="vh">{c.marks[mark]}: </span>
                    {text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
