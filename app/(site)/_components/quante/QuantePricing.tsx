import Link from 'next/link'
import { Button, SectionLabel, SectionTitle, Sub } from '@ad/ui'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import {
  approxCzk, czkRate, promoDays, quanteFree, quanteOffers, quantePriceTable, quantePricingFor,
} from '@/content/assetra/quante-pricing'
import { agencyHref, moduleHref } from '@/content/assetra/modules'
import { PriceCalc } from './PriceCalc'
import { PriceTableToggle } from './PriceTableToggle'
import { FREE_VIDEO_SECONDS } from '@/lib/free-credits'
import { isCreditPromoActive } from '@/lib/credit-packs'
import { PromoCountdown } from '@/components/promo/PromoCountdown'
import { PromoGate } from '@/components/promo/PromoGate'
import { uiCopy } from './ui-copy'
import { faqJsonLd, quanteFaq } from '@/content/assetra/quante-faq'
import { CREDIT_COSTS } from '@/lib/config'
import { PRICING_TABLE_COPY } from './pricing-copy'
import { splitPriceValue } from '@/lib/quante-price-row'

/** Quante pricing: credit packs, what things cost and hosting — all read from the code. Agency lives
 *  on its own page (AgencyPage.tsx); here only a line leads there.
 *  Discounts (2026-12-05) are real only: the permanent pack bonus, the holiday offer with its
 *  fixed end (shown only while it runs). No invented "was" prices. */
export function QuantePricing({ num = '03', locale = 'cs' }: { num?: string; locale?: Locale }) {
  const p = quantePricingFor(locale)
  const tc = PRICING_TABLE_COPY[locale]
  const faq = quanteFaq(locale)
  const storeCost = CREDIT_COSTS.generate
  const hostMonthly = locale === 'en' ? String(quanteOffers.hostingMonthlyUsd) : String(quanteOffers.hostingMonthlyUsd).replace('.', ',')
  const t = uiCopy(locale)
  const o = quanteOffers
  const promoNow = isCreditPromoActive()
  const f = quanteFree
  return (
    <>
      <SectionLabel num={num}>{t.pricingLbl}</SectionLabel>
      <SectionTitle liquid={false}>{t.pricingTitle}</SectionTitle>
      <Sub>{t.pricingSub(p.welcomeCredits)}</Sub>

      {/* Same content, less text and on one grid (owner 2026-12-18: „ne tolik textu, aspoň ať je to
          srovnané“): three equal columns, „nebo“ sits on the divider so the values share a baseline. */}
      <div className="pz-free glass" aria-labelledby="pz-free-h">
        <h3 id="pz-free-h">{t.freeTitle(f.credits)}</h3>
        <ul>
          {f.store.fits && <li><b>{t.freeStore(f.store.edits)}</b><span>{t.freeStoreNote(f.store.cost)}</span></li>}
          {f.photos > 0 && <li><em>{t.freeOr}</em><b>{t.freePhotos(f.photos)}</b><span>{t.freePhotosNote(f.photoPrep)}</span></li>}
          {f.preview.fits && <li><em>{t.freeOr}</em><b>{t.freePreview(FREE_VIDEO_SECONDS)}</b><span>{t.freePreviewNote(f.preview.cost)}</span></li>}
        </ul>
        {!f.final.fits && <p>{t.freeNoFinal(FREE_VIDEO_SECONDS, f.final.cost, f.credits)}</p>}
      </div>

      <PriceCalc locale={locale} promoPercent={promoNow ? o.promo.percent : 0} />

      {/* One table instead of three cards (owner 2026-12-18: „balíčky, dolary, Kč a bonus rozházené po
          stránce“): pack, credits with every bonus, ≈ how many stores, price. A real <table> with
          plain-text prices — no rolling digits a reader or crawler reads as „0123456789“. Every cell is
          one big number and ONE line under it; the note that repeats on every row sits in the header. */}
      <div className="pzt glass hr-edge">
        <PromoGate initial={promoNow}>
          <p className="pzt-promo">
            <span className="pz-px" aria-hidden />
            <b>{t.promoName}</b>
            <span className="pzt-promo-t">{t.promoBar(o.promo.percent)}</span>
            <PromoCountdown endsAt={o.promo.endsAt} locale={locale} className="pz-count" />
          </p>
        </PromoGate>
        <table>
          <caption className="sr-only">{tc.caption}</caption>
          <thead>
            <tr>
              <th scope="col">{tc.pack}</th>
              <th scope="col">{tc.credits}</th>
              <th scope="col"><a href="#faq-eshopy">{tc.stores}</a><small>{tc.storesNote(storeCost)}</small></th>
              <th scope="col">{tc.price}</th>
              <th scope="col"><span className="sr-only">{tc.buy}</span></th>
            </tr>
          </thead>
          <tbody>
            {p.packs.map((pack) => (
              <tr key={pack.id} data-pack={pack.id} className={pack.popular ? 'pzt-hot' : undefined}>
                <th scope="row">
                  <span className="pzt-name">{pack.label}</span>
                  {/* Only the popular pack carries a word; the calculator writes „✓ Stačí vám“ into any of them. */}
                  <span className={pack.popular ? 'pzt-tag hot' : 'pzt-tag'} data-pack-tag>{pack.popular ? t.popular : ''}</span>
                </th>
                <td data-l={tc.credits}>
                  <PromoGate initial={promoNow} fallback={<b className="pzt-big">{pack.standard}</b>}>
                    <b className="pzt-big">{pack.promoTotal}</b>
                  </PromoGate>
                  {/* base + permanent bonus + the offer's share of the base, as one sum */}
                  <span className="pzt-sub">
                    {pack.bonus || promoNow ? <>{pack.baseCredits}</> : <>{t.creditsWord}</>}
                    {pack.bonus ? <> + {pack.bonus}&nbsp;<em title={t.bonusIncl(pack.bonus)}>{t.bonusShort}</em></> : null}
                    <PromoGate initial={promoNow}>
                      {' '}+ <em className="pzt-offer" title={t.promoMore(pack.promoBonus, o.promo.percent, pack.baseCredits)}>{pack.promoBonus}&nbsp;{t.promoShort}</em>
                    </PromoGate>
                  </span>
                </td>
                <td data-l={tc.stores}>
                  <PromoGate initial={promoNow} fallback={<b className="pzt-big">≈&nbsp;{pack.stores}</b>}>
                    <b className="pzt-big">≈&nbsp;{pack.promoStores}</b>
                  </PromoGate>
                </td>
                <td data-l={tc.price}>
                  <b className="pzt-big">{pack.price}&nbsp;USD</b>
                  <span className="pzt-sub">
                    {locale === 'cs' && <span className="pzt-czk">{t.approx}&nbsp;{pack.czk}</span>}
                    <PromoGate initial={promoNow} fallback={<span className="pzt-pc">{pack.perCredit}&nbsp;{t.perCreditShort}</span>}>
                      <span className="pzt-pc" title={t.perCreditPromo}><s>{pack.perCredit}</s> {pack.promoPerCredit}&nbsp;{t.perCreditShort}</span>
                    </PromoGate>
                  </span>
                </td>
                <td className="pzt-buy">
                  <Button href={quanteApp.billing} variant={pack.popular ? 'pri' : 'gl'} arrow={pack.popular} magnetic={false}>{t.promoCta}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button href={quanteApp.billing} variant="pri" arrow magnetic={false} className="pzt-cta">{t.promoCta}</Button>
      </div>

      {/* Hosting as one slim strip under the packs (it was a tall side pane, half of it empty). */}
      <aside className="pzt-host glass" aria-labelledby="pzt-host-h">
        <div className="pzt-host-p">
          <h3 id="pzt-host-h">{t.hosting}</h3>
          <p className="pzt-big">{hostMonthly}&nbsp;USD<small>{tc.perMonth}</small></p>
          {locale === 'cs' && <p className="pzt-sub">{t.approx}&nbsp;{approxCzk(o.hostingMonthlyUsd)} {tc.perMonth}</p>}
        </div>
        <ul>
          <li>{tc.hostYear(p.hosting.annualUsd, p.hosting.savePct)}</li>
          <li>{tc.hostTrial}</li>
          <li>{tc.hostNoCredits}</li>
        </ul>
        <a className="pzt-more" href="#faq-hosting">{tc.hostMore} ↓</a>
      </aside>

      {/* Agency has its own page (owner 2026-12-16: the pricing jumped from a 9.99 USD pack straight to
          699 USD a month and scared newcomers) — here only one quiet line leads there. */}
      <p className="pz-agency-line">
        <b>{t.agencyLine}</b> <span>{t.agencyLineText}</span>{' '}
        <Link href={agencyHref(locale)}>{t.agencyLineCta}<span aria-hidden="true"> →</span></Link>
      </p>

      {/* Every price once, grouped by module (owner 2026-12-10: a dense table, not 16 title rows); folded
          on phones (2026-12-11). The words are the Terms' rows; here each is split into the price (right,
          bold) and its detail under it, and „při chybě se vrací“ is one ↺ with a legend (2026-12-18). */}
      <PriceTableToggle label={t.priceTableAll}>
        <p className="qpt-legend"><span aria-hidden="true">↺</span> {tc.refund}</p>
        <div className="qpt" role="table" aria-label={t.priceTableLabel}>
          {quantePriceTable(locale, { agency: false }).map((g) => (
            <div className="qpt-g" role="rowgroup" key={g.slug}>
              <div className="qpt-h" role="row">
                <span role="columnheader">{g.slug === 'plans' ? g.name : <a href={moduleHref({ slug: g.slug }, locale)}>{g.name}</a>}</span>
              </div>
              {g.rows.map((r) => {
                const v = splitPriceValue(r.value)
                return (
                  <div className="qpt-r" role="row" key={r.label}>
                    <span role="cell">{r.label}</span>
                    <span role="cell" className="qpt-v">
                      <b>{v.main}{v.refund && <span className="qpt-rf" title={tc.refund}><span aria-hidden="true">↺</span><span className="sr-only">, {tc.refund}</span></span>}</b>
                      {v.note && <small>{v.note}</small>}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </PriceTableToggle>
      <div className="pzf" aria-labelledby="pzf-h">
        <h3 id="pzf-h">{tc.faqTitle}</h3>
        {faq.map((f) => (
          <details key={f.id} id={f.id}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd(faq) }} />
      </div>
      {/* one block of fine print instead of two paragraphs */}
      <p className="fine pz-fine">
        {locale === 'cs' && <span>{t.czkFine(czkRate.rate, czkRate.asOf)}</span>}
        <PromoGate initial={promoNow}>
          <span>{t.promoFine(...promoDays(locale))}</span>
        </PromoGate>
      </p>
    </>
  )
}
