'use client'

import { useState } from 'react'
import { Button, ParticleZone, SectionLabel, SectionTitle, Segmented, SlotNumber } from '@ad/ui'
import { subscriptionTotal, type pricing as PricingData } from '@/content/assetra/site'
import { useWebT } from '@/content/assetra/i18n/client'

/** Ceník: subscription (0 Kč upfront) vs one-off; prices spin in like a slot machine. */
/** `pricing` comes translated from the page (content/assetra/site.ts). */
export function Pricing({ pricing, ctaHref = '#kontakt', num = '03' }: { pricing: typeof PricingData; ctaHref?: string; num?: string }) {
  const { t, tf } = useWebT()
  const [mode, setMode] = useState<'sub' | 'one'>('sub')
  const { subscription: sub, oneOff } = pricing
  return (
    <>
      <div className="prh">
        <div>
          <SectionLabel num={num}>{pricing.label}</SectionLabel>
          <SectionTitle>{pricing.title}</SectionTitle>
        </div>
        <ParticleZone className="pz-s" shapes={['0 Kč', '990', '2 490']} />
        <Segmented
          className="rv"
          label={t('Způsob platby')}
          value={mode}
          onChange={setMode}
          options={[{ value: 'sub', label: t('Předplatné') }, { value: 'one', label: t('Jednorázově') }]}
        />
      </div>
      {mode === 'sub' ? (
        <div className="pp">
          <div className="zero"><b>{sub.upfront}</b><span>{t('předem')}<br />{tf('minimálně {n} měsíců', { n: sub.minMonths })}</span></div>
          <div className="plans">
            {sub.plans.map((p, i) => (
              <article className={p.hot ? 'plan glass beam spot' : 'plan glass spot'} key={p.name}>
                <div className="plh"><h3>{p.name}</h3><span className={p.hot ? 'hot' : undefined}>{t('předplatné')}</span></div>
                <div className="price"><b><SlotNumber value={p.monthly} base={0.1 * (i + 1)} /></b><span>{t('Kč měsíčně')}</span></div>
                <p className="ptot">{tf('celkem {total} Kč za {n} měsíců', { total: subscriptionTotal(p.monthly, sub.minMonths), n: sub.minMonths })}</p>
                <ul className="inc">{p.includes.map((x) => <li key={x}>{x}</li>)}</ul>
                <Button href={ctaHref} variant={p.hot ? 'pri' : 'gl'} arrow={p.hot}>{t('Domluvit konzultaci')}</Button>
              </article>
            ))}
          </div>
          <p className="fine">{tf('Minimální délka předplatného je {n} měsíců.', { n: sub.minMonths })}</p>
          {/* the rules of the monthly plan in plain words — the same as the terms' „Paušál“ article (content/assetra/legal.ts) */}
          <div className="pterms glass">
            <h3>{t('Jak předplatné končí')}</h3>
            <dl>
              <div><dt>{tf('Po {n} měsících', { n: sub.minMonths })}</dt><dd>{t('Předplatné běží dál měsíc po měsíci. Vy i my ho pak můžeme kdykoli vypovědět s výpovědní dobou 1 měsíc.')}</dd></div>
              <div><dt>{t('Dřívější ukončení')}</dt><dd>{tf('Končíte dřív než po {n} měsících? Doplatíte zbývající měsíce, nejvýš ale rozdíl mezi jednorázovou cenou díla ve smlouvě a tím, co jste už zaplatili. Neplatí to, když smlouvu porušíme my.', { n: sub.minMonths })}</dd></div>
              <div><dt>{t('Odkup kódu')}</dt><dd>{tf('Kód tím odkoupíte: jednorázová cena začíná u webu na {web} Kč a u e-shopu na {eshop} Kč, zaplacené měsíce se odečtou. Po uhrazení všech plateb vám do 30 dní předáme zdrojový kód, data a přístupy.', { web: oneOff.web, eshop: oneOff.eshop })}</dd></div>
            </dl>
            <p className="pterms-src">{t('Přesné znění:')} <a href="/obchodni-podminky#pausal">{t('Obchodní podmínky, článek Paušál')}</a></p>
          </div>
        </div>
      ) : (
        <div className="pp">
          <ul className="plist">
            <li><span className="n">{t('Web')}</span><i /><b>{t('od')} <SlotNumber value={oneOff.web} base={0.1} /> {t('Kč')}</b></li>
            <li><span className="n">{t('E-shop')}</span><i /><b>{t('od')} <SlotNumber value={oneOff.eshop} base={0.2} /> {t('Kč')}</b></li>
            {oneOff.management && <li><span className="n">{t('Správa')}</span><i /><b>{tf('od {price} měsíčně', { price: oneOff.management })}</b></li>}
            {oneOff.hourly && <li><span className="n">{t('Práce navíc')}</span><i /><b>{tf('{price} za hodinu', { price: oneOff.hourly })}</b></li>}
          </ul>
        </div>
      )}
      {/* no VAT wording until VAT is decided (owner 2026-12-16: no [placeholder] left on the website) */}
      {pricing.vat && <p className="fine">{tf('Ceny jsou uvedeny {vat}.', { vat: pricing.vat })}</p>}
    </>
  )
}
