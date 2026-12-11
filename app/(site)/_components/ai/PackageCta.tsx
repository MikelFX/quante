'use client'

import { Button } from '@ad/ui'
import { pickNeed } from '../qgent/prefill'

/** „Probrat projekt“ on a package card: scrolls to the contact form and picks the need there. */
export function PackageCta({ label, need, message, hot }: { label: string; need: string; message: string; hot: boolean }) {
  return (
    <Button href="#kontakt" variant={hot ? 'pri' : 'gl'} arrow={hot} onClick={() => pickNeed({ potreba: need, zprava: message })}>
      {label}
    </Button>
  )
}
