'use client'

import { Button } from '@ad/ui'
import { pickNeed } from '../qgent/prefill'
import { useWebT } from '@/content/assetra/i18n/client'

/**
 * „Chci podobné“ on a product (owner 2026-12-14): scrolls to the contact form on the same page and
 * fills it in — the need and the first line of the message naming the product; the visitor writes on
 * and submits it themselves. The lead is stored with source 'produkt'. Every page that shows this
 * button also renders <Contact /> (#kontakt). Nothing is sent by the click.
 */
export function SimilarCta({ need, message, label, variant = 'pri', arrow = true, beam, via = 'produkt' }: {
  need: string
  message: string
  label?: string
  variant?: 'pri' | 'gl'
  arrow?: boolean
  beam?: boolean
  /** 'pro' = a personal page /pro/<firma> or the „Nový web místo zastaralého“ card (lead source 'pro');
   *  'audit' = the free website check (lead source 'audit'). */
  via?: 'produkt' | 'pro' | 'audit'
}) {
  const { t } = useWebT()
  return (
    <Button
      href="#kontakt"
      variant={variant}
      arrow={arrow}
      beam={beam}
      onClick={() => pickNeed({ potreba: need, zprava: message, via })}
    >
      {label ?? t('Chci podobné')}
    </Button>
  )
}
