'use client'

import { useEffect, useState } from 'react'
import { useMotionAllowed } from '@ad/ui'
import { useWebT } from '@/content/assetra/i18n/client'

// The hero's sample shop: a browser with a coffee e-shop (product photos rendered in Blender), a phone with today's orders and a
// "paid" notification. Every 3.6 s a new order arrives (design: renderVals() tick).

const NAMES = ['Jana N.', 'Tomáš K.', 'Petra V.', 'Martin H.', 'Eva S.', 'Lukáš B.']
const AMOUNTS = [1290, 658, 2180, 947, 1590, 329]
const STATES: [string, string][] = [['Zaplaceno', 'o-s ok'], ['Zabaleno', 'o-s'], ['Odesláno', 'o-s'], ['Doručeno', 'o-s']]
// Product photos: our own Blender packshots (public/web-eshop/kava-N.webp, 2026-12-12), a made-up roastery.
const BAGS = [
  { n: 'Etiopie Guji', pr: '329 Kč', img: '/web-eshop/kava-0.webp' },
  { n: 'Kolumbie Huila', pr: '299 Kč', img: '/web-eshop/kava-1.webp' },
  { n: 'Keňa AA', pr: '359 Kč', img: '/web-eshop/kava-2.webp' },
  { n: 'Brazílie Cerrado', pr: '279 Kč', img: '/web-eshop/kava-3.webp' },
]

// Same output on the server and in every browser (no locale data involved): 18 420 Kč.
const kc = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Kč'

export function HeroStage() {
  const { t: tr } = useWebT()
  const [t, setT] = useState(0)
  const motion = useMotionAllowed()

  useEffect(() => {
    if (!motion) return
    const id = window.setInterval(() => {
      if (!document.hidden) setT((x) => x + 1)
    }, 3600)
    return () => window.clearInterval(id)
  }, [motion])

  const par = t % 2 ? 'a' : 'b'
  let total = 18420
  for (let i = 1; i <= Math.min(t, 400); i++) total += AMOUNTS[(2041 + i) % 6]
  const latest = 2041 + t

  return (
    <div className="stagew w">
      <div className="tilt">
        <div className="dev" aria-hidden="true">
          <div className="br">
            <div className="bt"><i /><i /><i /><span className="url">vas-eshop.cz</span></div>
            <div className="sh">
              <div className="sh-h">
                <span className="sh-logo">zrno.</span>
                <span className="sh-nav"><span>{tr('Káva')}</span><span>{tr('Příslušenství')}</span><span>{tr('O nás')}</span></span>
                <span className="cart">{tr('Košík')}<b>{2 + (t % 3)}</b></span>
              </div>
              <div className="sh-hero"><b>{tr('Výběrová káva z malé pražírny')}</b><span>{tr('Nakupovat')}</span></div>
              <div className="sh-g">
                {BAGS.map((p) => (
                  <div className="pt" key={p.n}>
                    <div className="tile"><img src={p.img} alt="" width={480} height={480} decoding="async" /></div>
                    <b>{tr(p.n)}</b>
                    <span>{p.pr}</span>
                    <span className="add">{tr('Do košíku')}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="ph">
            <div className="ph-s">
              <div className="ph-t">{tr('Objednávky')}<small>{tr('dnes')}</small></div>
              <div className="ph-k"><small>{tr('Tržby dnes')}</small><b>{kc(total)}</b></div>
              {STATES.map(([st, sc], r) => {
                const no = 2041 + t - r
                return (
                  <div className={r === 0 ? 'row n' + par : 'row'} key={no}>
                    <span className="o-n">#{no}</span>
                    <span>{NAMES[no % 6]}</span>
                    <span className="o-a">{kc(AMOUNTS[no % 6])}</span>
                    <span className={sc}>{tr(st)}</span>
                  </div>
                )
              })}
            </div>
          </div>
          <div className={'toast t' + par}>
            <i>✓</i>
            <div><b>{tr('Objednávka #{n} zaplacena').replace('{n}', String(latest))}</b><small>{kc(AMOUNTS[latest % 6])} · Comgate</small></div>
          </div>
          <div className="fc f1 glass"><i /><div>Comgate<small>{tr('platba přijata')}</small></div></div>
          <div className="fc f2 glass"><i /><div>Zásilkovna<small>{tr('štítek vytvořen')}</small></div></div>
          <div className="fc f3 glass"><i /><div>Fakturoid<small>{tr('faktura vystavena')}</small></div></div>
        </div>
      </div>
    </div>
  )
}
