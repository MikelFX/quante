'use client'
import { useId, useMemo, useState } from 'react'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import { approxCzk, usd, usdEn } from '@/content/assetra/quante-pricing'
import { CALC_LIMITS, CALC_PRESETS, CALC_SECONDS, calculate, type CalcInput, type CalcLine } from '@/lib/quante-calc'

// „E-shop a tři videa = tento balíček“ (owner 2026-12-10). Every number from lib/quante-calc.ts,
// which reads the charging code; the holiday bonus (promoPercent) comes from the server's clock.
const COPY = {
  cs: {
    title: 'Kolik budu potřebovat?',
    presetsLbl: 'Rychlá volba',
    presets: { store3videos: 'E-shop a 3 videa', storePhotos: 'E-shop a 12 fotek', moveReview: 'Převod a kontrola', adsOnly: 'Jen reklamy' } as Record<string, string>,
    rows: { stores: 'E-shopy (nový nebo převedený)', edits: 'Úpravy v chatu', photos: 'Reklamní fotky', videos: 'Reklamní videa', reviews: 'Kontroly 20 agenty' } as Record<CalcLine['key'], string>,
    seconds: 'Délka', quality: 'Kvalita', preview: 'Náhled 720p', final: 'Finál 1080p',
    useFree: (n: number) => `Započítat ${n} kreditů zdarma pro nový účet`,
    less: 'Méně', more: 'Více',
    total: 'Celkem', credits: (n: number) => (n === 1 ? '1 kredit' : n >= 2 && n <= 4 ? `${n} kredity` : `${n} kreditů`),
    freeCovers: 'Pokryjí to kredity zdarma, nic nekupujete.',
    nothing: 'Vyberte, co chcete udělat.',
    buy: (count: number, label: string, credits: string) => `${count > 1 ? `${count} × ` : ''}${label} (${credits})`,
    suits: 'Stačí vám',
    afterFree: (n: number) => `po odečtení ${n} zdarma`,
    cta: 'Koupit kredity',
    fine: 'Počítáme z cen v aplikaci, i s přípravou reklam. Videa jsou svislá 9:16, každé zvlášť.',
  },
  en: {
    title: 'How much will I need?',
    presetsLbl: 'Quick pick',
    presets: { store3videos: 'A store and 3 videos', storePhotos: 'A store and 12 photos', moveReview: 'Move and review', adsOnly: 'Ads only' } as Record<string, string>,
    rows: { stores: 'Stores (new or moved over)', edits: 'Chat edits', photos: 'Ad photos', videos: 'Ad videos', reviews: 'Reviews by 20 agents' } as Record<CalcLine['key'], string>,
    seconds: 'Length', quality: 'Quality', preview: 'Preview 720p', final: 'Final 1080p',
    useFree: (n: number) => `Count the ${n} free credits of a new account`,
    less: 'Fewer', more: 'More',
    total: 'Total', credits: (n: number) => (n === 1 ? '1 credit' : `${n} credits`),
    freeCovers: 'Your free credits cover it — nothing to buy.',
    nothing: 'Pick what you want to do.',
    buy: (count: number, label: string, credits: string) => `${count > 1 ? `${count} × ` : ''}${label} (${credits})`,
    suits: 'You need',
    afterFree: (n: number) => `after the ${n} free`,
    cta: 'Buy credits',
    fine: 'Worked out from the app’s prices, ad preparation included. Videos are vertical 9:16, each one separate.',
  },
}

const KEYS: CalcLine['key'][] = ['stores', 'edits', 'photos', 'videos', 'reviews']
const START: Partial<CalcInput> = CALC_PRESETS[0].input

export function PriceCalc({ locale = 'cs', promoPercent = 0, freeCredits }: { locale?: Locale; promoPercent?: number; freeCredits: number }) {
  const c = COPY[locale]
  const id = useId()
  const [input, setInput] = useState<Partial<CalcInput>>({ ...START, useFree: true })
  const [preset, setPreset] = useState<string | null>(CALC_PRESETS[0].id)
  const r = useMemo(() => calculate(input, { promoPercent }), [input, promoPercent])
  const set = (patch: Partial<CalcInput>) => { setPreset(null); setInput((i) => ({ ...i, ...patch })) }
  const val = (k: CalcLine['key']) => Number(input[k] ?? 0)
  const line = (k: CalcLine['key']) => r.lines.find((l) => l.key === k)?.credits ?? 0
  const price = (cents: number) => (locale === 'en' ? `${usdEn(cents)} USD` : `${usd(cents)} USD`)

  return (
    <section className="pc glass" aria-labelledby={`${id}-h`}>
      <div className="pc-head">
        <h3 id={`${id}-h`}>{c.title}</h3>
        <div className="pc-presets" role="group" aria-label={c.presetsLbl}>
          {CALC_PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => { setPreset(p.id); setInput({ ...p.input, useFree: input.useFree !== false }) }}>
              {c.presets[p.id]}
            </button>
          ))}
        </div>
      </div>
      <div className="pc-body">
        <ul className="pc-rows">
          {KEYS.map((k) => (
            <li key={k}>
              <span className="pc-l">{c.rows[k]}</span>
              <span className="pc-step">
                <button type="button" aria-label={`${c.rows[k]}: ${c.less}`} disabled={val(k) <= 0} onClick={() => set({ [k]: val(k) - 1 })}>−</button>
                <output aria-live="polite">{val(k)}</output>
                <button type="button" aria-label={`${c.rows[k]}: ${c.more}`} disabled={val(k) >= CALC_LIMITS[k]} onClick={() => set({ [k]: val(k) + 1 })}>+</button>
              </span>
              <b className="pc-c">{line(k) ? c.credits(line(k)) : '–'}</b>
              {k === 'videos' && val('videos') > 0 && (
                <span className="pc-opts">
                  <span role="group" aria-label={c.seconds}>
                    {CALC_SECONDS.map((s) => (
                      <button key={s} type="button" aria-pressed={(input.videoSeconds ?? 5) === s} onClick={() => set({ videoSeconds: s })}>{s} s</button>
                    ))}
                  </span>
                  <span role="group" aria-label={c.quality}>
                    {(['preview', 'final'] as const).map((q) => (
                      <button key={q} type="button" aria-pressed={(input.videoQuality ?? 'preview') === q} onClick={() => set({ videoQuality: q })}>{c[q]}</button>
                    ))}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="pc-out" aria-live="polite">
          <p className="pc-total"><span>{c.total}</span><b>{c.credits(r.total)}</b></p>
          <label className="pc-free">
            <input type="checkbox" checked={input.useFree !== false} onChange={(e) => setInput((i) => ({ ...i, useFree: e.target.checked }))} />
            <span>{c.useFree(freeCredits)}</span>
          </label>
          {r.total === 0 ? (
            <p className="pc-res">{c.nothing}</p>
          ) : !r.pack ? (
            <p className="pc-res pc-ok">{c.freeCovers}</p>
          ) : (
            <>
              <p className="pc-res">
                <small>{c.suits}{r.free ? ` (${c.afterFree(r.free)})` : ''}</small>
                <strong>{c.buy(r.pack.count, r.pack.label, c.credits(r.pack.credits))}</strong>
                <span>{price(r.pack.priceCents)}{locale === 'cs' ? ` ≈ ${approxCzk(r.pack.priceCents / 100)}` : ''}</span>
              </p>
              <a className="btn pri pc-go" href={quanteApp.billing}>{c.cta}</a>
            </>
          )}
        </div>
      </div>
      <p className="pc-fine">{c.fine}</p>
    </section>
  )
}
