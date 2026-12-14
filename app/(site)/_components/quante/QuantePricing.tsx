import { Button, SectionLabel, SectionTitle, SlotNumber, Sub } from '@ad/ui'
import { quanteApp, type Locale } from '@/content/assetra/modules'
import {
  approxCzk, creditsEn, czkRate, kredity, promoFirstDayCs, promoFirstDayEn, promoLastDayCs, promoLastDayEn,
  quanteFree, quanteOffers, quantePriceTable, quantePricing, quantePricingEn,
} from '@/content/assetra/quante-pricing'
import { moduleHref } from '@/content/assetra/modules'
import { PriceCalc } from './PriceCalc'
import { AgencyCalc } from './AgencyCalc'
import { PriceTableToggle } from './PriceTableToggle'
import { FREE_VIDEO_SECONDS } from '@/lib/free-credits'
import { isCreditPromoActive } from '@/lib/credit-packs'
import { PromoCountdown } from '@/components/promo/PromoCountdown'
import { PromoGate } from '@/components/promo/PromoGate'
import { AgencyCta } from './AgencyCta'
import { uiCopy } from './ui-copy'

const thousands = (n: number, locale: Locale) => n.toLocaleString(locale === 'en' ? 'en-US' : 'cs-CZ').replace(/[\s\u00a0\u202f]/g, '\u00a0')

/** Quante pricing: credit packs, what things cost, hosting and Agency — all read from the code.
 *  Discounts (2026-12-05) are real only: the permanent pack bonus, the holiday offer with its
 *  fixed end (shown only while it runs) and the yearly Agency price. No invented "was" prices. */
export function QuantePricing({ num = '03', locale = 'cs' }: { num?: string; locale?: Locale }) {
  const p = locale === 'en' ? quantePricingEn : quantePricing
  const credits = locale === 'en' ? creditsEn : kredity
  const t = uiCopy(locale)
  const o = quanteOffers
  const promoNow = isCreditPromoActive()
  const f = quanteFree
  // Approximate Kč next to USD: on the Czech pages only (an English reader thinks in USD).
  const kc = (usdAmount: number) => (locale === 'cs' ? <span className="pz-kc"> ({t.approx}&nbsp;{approxCzk(usdAmount)})</span> : null)
  return (
    <>
      <SectionLabel num={num}>{t.pricingLbl}</SectionLabel>
      <SectionTitle liquid={false}>{t.pricingTitle}</SectionTitle>
      <Sub>{t.pricingSub(p.welcomeCredits)}</Sub>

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

      <PromoGate initial={promoNow}>
        <div className="pz-head glass">
          <span className="pz-px" aria-hidden />
          <b>{t.promoName}</b>
          <span>{t.promoBar(o.promo.percent)}</span>
          <PromoCountdown endsAt={o.promo.endsAt} locale={locale} className="pz-count" />
        </div>
      </PromoGate>

      <div className="plans">
        {p.packs.map((pack, i) => (
          <article className={pack.popular ? 'plan glass spot pz-plan hr-edge' : 'plan glass spot pz-plan'} key={pack.id} data-pack={pack.id}>
            <PromoGate initial={promoNow}>
              <span className="pz-ribbon">{t.promoTag(o.promo.percent)}</span>
            </PromoGate>
            <div className="plh">
              <PromoGate initial={promoNow} fallback={<h3>{credits(pack.standard)}</h3>}>
                <h3>{credits(pack.promoTotal)}</h3>
              </PromoGate>
              <span className={pack.popular ? 'hot' : undefined}>{pack.popular ? t.popular : t.pack}</span>
            </div>
            <div className="pz-math">
              <PromoGate initial={promoNow} fallback={
                pack.bonus ? <span>{pack.baseCredits} + <em>{pack.bonus}</em> {t.creditsWord}</span> : <span>{pack.baseCredits} {t.creditsWord}</span>
              }>
                <span>
                  <s>{pack.standard}</s> → <strong>{pack.promoTotal}</strong> {t.creditsWord}
                </span>
                <em className="pz-chip">{t.promoMore(pack.promoBonus)}</em>
              </PromoGate>
              {pack.bonus ? <em className="pz-chip pz-chip-ok">{t.bonusForever(pack.bonus)}</em> : null}
            </div>
            <div className="price">
              <b><SlotNumber value={pack.price} base={0.1 * (i + 1)} /></b>
              <PromoGate initial={promoNow} fallback={<span>USD<br />{pack.perCredit} {t.perCredit}</span>}>
                <span>USD<br /><s>{pack.perCredit}</s> {pack.promoPerCredit} {t.perCreditPromo}</span>
              </PromoGate>
            </div>
            {locale === 'cs' && <p className="pz-czk">{t.approx}&nbsp;{pack.czk}</p>}
            <Button href={quanteApp.billing} variant={pack.popular ? 'pri' : 'gl'} arrow={pack.popular}>{t.promoCta}</Button>
          </article>
        ))}
      </div>

      <article className="pz-agency glass spot">
        <div>
          <span className="pz-save">−{o.agencySavePct} %</span>
          <h3>{t.agencyYearTitle}</h3>
          <p className="pz-agency-price">{t.agencyYear(thousands(o.agencyAnnualUsd, locale), o.agencyMonthsFree)}{kc(o.agencyAnnualUsd)}</p>
          <p className="pz-agency-vs">{t.agencyVsMonthly(p.agency.monthlyUsd)} · <strong style={{ whiteSpace: 'nowrap' }}>{t.agencySave(thousands(o.agencySaveUsd, locale))}</strong></p>
        </div>
        <AgencyCta locale={locale} />
      </article>

      {/* When Agency pays off (owner 2026-12-14): a month with credits + hosting against Agency. */}
      <AgencyCalc locale={locale} />

      {/* Every price once, grouped by module (owner 2026-12-10: a dense table, not 16 title rows); folded on phones (2026-12-11). */}
      <PriceTableToggle label={t.priceTableAll}>
        <div className="qpt" role="table" aria-label={t.priceTableLabel}>
          {quantePriceTable(locale).map((g) => (
            <div className="qpt-g" role="rowgroup" key={g.slug}>
              <div className="qpt-h" role="row">
                <span role="columnheader">{g.slug === 'plans' ? g.name : <a href={moduleHref({ slug: g.slug }, locale)}>{g.name}</a>}</span>
              </div>
              {g.rows.map((r) => (
                <div className="qpt-r" role="row" key={r.label}>
                  <span role="cell">{r.label}</span>
                  <b role="cell">{r.value}</b>
                </div>
              ))}
            </div>
          ))}
        </div>
      </PriceTableToggle>
      <p className="fine">{t.pricingFine(p.agency.fairUse)}</p>
      {locale === 'cs' && <p className="fine">{t.czkFine(czkRate.rate, czkRate.asOf)}</p>}
      <PromoGate initial={promoNow}>
        <p className="fine">{locale === 'en' ? t.promoFine(promoFirstDayEn(), promoLastDayEn()) : t.promoFine(promoFirstDayCs(), promoLastDayCs())}</p>
      </PromoGate>
    </>
  )
}
