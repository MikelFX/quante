'use client'
import { useEffect, useRef, useState } from 'react'
import type { Locale } from '@/content/assetra/modules'

// The self-repairing build, full width under the hero (owner 2026-12-11: „pás přes celou šířku hned
// pod herem, kde log zčervená, opraví se a zezelená v čitelné velikosti“ — what template builders
// don't have). What it shows is how Quante works today: a build that fails is read, fixed and built
// again, up to `fixes` times, for free; when it still fails the credits come back (CLAUDE.md §5,
// pricing table „Automatické opravy buildu: zdarma“). The log is an illustration of one such run on
// the sample store HLÍNA, labelled as such. It plays only while on screen; with reduced motion or
// animations off it shows the whole run at once, ending green.

type Phase = 'build' | 'fail' | 'fix' | 'ok'
interface Line { at: number; kind: 'cmd' | 'dim' | 'err' | 'fix' | 'del' | 'add' | 'ok'; text: string }

const COPY = {
  cs: {
    lbl: 'Samoopravný build',
    title: 'Když se obchod nesestaví, Quante ho opraví',
    text: (fixes: number) => `Quante přečte chybu, opraví kód a sestaví obchod znovu, až ${fixes}× a zdarma. Když to nevyjde ani tak, kredity za stavbu se vrátí. Šablonové buildery nic takového nemají, protože nepíšou kód.`,
    sample: 'Ukázka průběhu na obchodě HLÍNA',
    status: { build: 'Sestavuji…', fail: 'Build selhal', fix: 'Opravuji', ok: 'Obchod běží' } as Record<Phase, string>,
    fixLine: (fixes: number) => `oprava 1 / ${fixes} · zdarma`,
    read: '→ Quante čte chybu: pole se jmenuje price, ne cena',
    failed: 'Build selhal',
    done: '✓ Build hotový · obchod HLÍNA běží',
  },
  en: {
    lbl: 'Self-repairing build',
    title: 'When a store won’t build, Quante fixes it',
    text: (fixes: number) => `Quante reads the error, fixes the code and builds the store again, up to ${fixes} times, for free. If it still fails, the credits for the build come back. Template builders have nothing like it, because they don’t write code.`,
    sample: 'A sample run on the HLÍNA store',
    status: { build: 'Building…', fail: 'Build failed', fix: 'Fixing', ok: 'Store is live' } as Record<Phase, string>,
    fixLine: (fixes: number) => `fix 1 / ${fixes} · free`,
    read: '→ Quante reads the error: the field is price, not cena',
    failed: 'Build failed',
    done: '✓ Build done · the HLÍNA store is live',
  },
  de: {
    lbl: 'Selbstreparierender Build',
    title: 'Lässt sich ein Shop nicht bauen, repariert Quante ihn',
    text: (fixes: number) => `Quante liest den Fehler, korrigiert den Code und baut den Shop erneut, bis zu ${fixes}-mal und kostenlos. Klappt es trotzdem nicht, bekommen Sie die Credits für den Aufbau zurück. Vorlagen-Baukästen haben nichts Vergleichbares, weil sie keinen Code schreiben.`,
    sample: 'Ein Beispiellauf am Shop HLÍNA',
    status: { build: 'Baue…', fail: 'Build fehlgeschlagen', fix: 'Repariere', ok: 'Shop ist live' } as Record<Phase, string>,
    fixLine: (fixes: number) => `Korrektur 1 / ${fixes} · gratis`,
    read: '→ Quante liest den Fehler: Das Feld heißt price, nicht cena',
    failed: 'Build fehlgeschlagen',
    done: '✓ Build fertig · der Shop HLÍNA ist live',
  },
  ru: {
    lbl: 'Сборка, которая чинит себя сама',
    title: 'Если магазин не собирается, Quante его исправит',
    text: (fixes: number) => `Quante читает ошибку, исправляет код и собирает магазин заново, до ${fixes} раз и бесплатно. Если не получится и так, кредиты за построение вернутся. У конструкторов на шаблонах такого нет, потому что они не пишут код.`,
    sample: 'Пример сборки магазина HLÍNA',
    status: { build: 'Собираю…', fail: 'Сборка упала', fix: 'Исправляю', ok: 'Магазин работает' } as Record<Phase, string>,
    fixLine: (fixes: number) => `исправление 1 / ${fixes} · бесплатно`,
    read: '→ Quante читает ошибку: поле называется price, а не cena',
    failed: 'Сборка упала',
    done: '✓ Сборка готова · магазин HLÍNA работает',
  },
}

/** The run, in ms from the start; the phase changes at the marked lines. */
function script(c: (typeof COPY)['cs'], fixes: number): Line[] {
  return [
    { at: 0, kind: 'cmd', text: '$ next build' },
    { at: 500, kind: 'dim', text: '  Creating an optimized production build …' },
    { at: 1700, kind: 'err', text: "✗ Type error: Property 'cena' does not exist on type 'Product'." },
    { at: 1800, kind: 'dim', text: '    app/produkty/[slug]/page.tsx:42:18' },
    { at: 2000, kind: 'err', text: `  ${c.failed}` },
    { at: 3300, kind: 'fix', text: c.read },
    { at: 3700, kind: 'fix', text: `  ${c.fixLine(fixes)}` },
    { at: 4300, kind: 'del', text: '- <b>{product.cena} Kč</b>' },
    { at: 4500, kind: 'add', text: '+ <b>{formatPrice(product.price)}</b>' },
    { at: 5600, kind: 'cmd', text: '$ next build' },
    { at: 6800, kind: 'ok', text: '✓ Compiled successfully' },
    { at: 7300, kind: 'ok', text: c.done },
  ]
}
const PHASES: [number, Phase][] = [[0, 'build'], [1700, 'fail'], [3300, 'fix'], [6800, 'ok']]
const END = 7300
const LOOP = END + 4200

export function BuildRepair({ locale = 'cs', fixes }: { locale?: Locale; fixes: number }) {
  const c = COPY[locale]
  const lines = script(c, fixes)
  const root = useRef<HTMLElement | null>(null)
  // Server render and still mode: the whole run, ending green.
  const [t, setT] = useState(END)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
    if (still()) return
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting && !still()), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!playing) return
    let start = performance.now()
    const id = window.setInterval(() => {
      let now = performance.now() - start
      if (now > LOOP) { start = performance.now(); now = 0 }
      setT(now)
    }, 100)
    return () => window.clearInterval(id)
  }, [playing])

  const phase = [...PHASES].reverse().find(([at]) => t >= at)![1]
  return (
    <section className="q-br" ref={root} aria-labelledby="q-br-h">
      <div className="w q-br-in">
        <div className="q-br-copy">
          <span className="lbl">{c.lbl}</span>
          <h2 id="q-br-h">{c.title}</h2>
          <p>{c.text(fixes)}</p>
        </div>
        <figure className="q-br-log" data-phase={phase}>
          <figcaption>
            <span className="q-br-dots" aria-hidden="true"><i /><i /><i /></span>
            <span>{c.sample}</span>
            <b className="q-br-st" aria-live="off">{c.status[phase]}</b>
          </figcaption>
          {/* The log is a picture of a run: screen readers get the summary above, not every line. */}
          <pre aria-hidden="true">
            {lines.map((l, i) => (
              <span key={i} className={`q-br-l k-${l.kind}`} data-on={t >= l.at ? '' : undefined}>{l.text}{'\n'}</span>
            ))}
          </pre>
        </figure>
      </div>
    </section>
  )
}
