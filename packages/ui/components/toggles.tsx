'use client'

import { setMotion, useMotionSetting } from '../motion'

type Lang = 'cs' | 'en' | 'de' | 'ru'

const T = {
  cs: { motionOff: 'Vypnout animace', motionOn: 'Zapnout animace' },
  en: { motionOff: 'Turn animations off', motionOn: 'Turn animations on' },
  de: { motionOff: 'Animationen ausschalten', motionOn: 'Animationen einschalten' },
  ru: { motionOff: 'Выключить анимацию', motionOn: 'Включить анимацию' },
} as const

/** Animations on / off. Applies to CSS animations and scroll effects. */
export function MotionToggle({ lang = 'cs' }: { lang?: Lang }) {
  const on = useMotionSetting()
  const label = on ? T[lang].motionOff : T[lang].motionOn
  return (
    <button className="ib" type="button" aria-pressed={!on} aria-label={label} title={label} onClick={() => setMotion(!on)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        {on ? <path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0" /> : <path d="M3 12h18" />}
      </svg>
    </button>
  )
}
