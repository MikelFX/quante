'use client'
import { useEffect, useState } from 'react'
import { useHomeT } from '@/content/home-i18n/client'
import { CREDIT_PACKS, CREDIT_PROMO, isCreditPromoActive, packStandardCredits, promoBonusCredits } from '@/lib/credit-packs'

/** Whether the holiday offer runs right now. False on the server: the page is static, and nothing about
 *  the offer may stay in it after the offer has ended. */
export function usePromo(): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const check = () => setOn(isCreditPromoActive())
    check()
    const t = window.setInterval(check, 60_000)
    return () => window.clearInterval(t)
  }, [])
  return on
}

/** The credit packs with what the holiday offer adds to each of them while it runs. */
export function Packs() {
  const promo = usePromo()
  const { t, cr } = useHomeT()
  return (
    <>
      <dl>
        {CREDIT_PACKS.map((p) => (
          <div key={p.id}>
            <dt>{cr(packStandardCredits(p))}{promo && <i>+{promoBonusCredits(p)}</i>}</dt>
            <dd>{(p.priceCents / 100).toFixed(2)} USD</dd>
          </div>
        ))}
      </dl>
      {promo && <p className="cm-promo">{t(`Until 31 December: +${CREDIT_PROMO.percent} % of the pack’s base credits, same price.`)}</p>}
    </>
  )
}
