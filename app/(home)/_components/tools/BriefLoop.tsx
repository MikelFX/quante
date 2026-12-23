'use client'
import { useHomeT } from '@/content/home-i18n/client'
import Image from 'next/image'
import { useClock } from './useClock'

// The hero of /studio: a brief types itself, the store puts itself together, then one more sentence
// changes it. Two made-up shops, so it is plain that the brief decides. A drawing in HTML, not a
// recording; the words beside it say what happens.
interface Shop { id: string; brief: string; ask: string; name: string; nav: readonly string[]; h: string; em: string; sub: string; cta: string; hero: string; goods: readonly { img: string; name: string; price: string }[] }
const SHOPS: readonly Shop[] = [
  {
    id: 'hlina', brief: 'Hand-thrown mugs and bowls from a small pottery. Calm, warm, lots of air.', ask: 'Darker, please. Like the workshop in the evening.',
    name: 'Hlína', nav: ['Mugs', 'Bowls', 'Vases'], h: 'Made slowly.', em: 'Used daily.', sub: 'Stoneware in three quiet glazes, thrown by hand.', cta: 'Shop the kiln', hero: '/samples/hlina-mlha-foto.webp',
    goods: [{ img: '/samples/prod/cup-1.webp', name: 'Mist mug', price: '€28' }, { img: '/samples/prod/bowl-1.webp', name: 'Daily bowl', price: '€34' }, { img: '/samples/prod/vase-0.webp', name: 'Stem vase', price: '€46' }],
  },
  {
    id: 'zrno', brief: 'Coffee roasted to order. For people who own a scale. Bold, quick to buy, a bit cheeky.', ask: 'Make it orange. And bigger. It’s coffee.',
    name: 'zrno.', nav: ['Beans', 'Gear', 'Gifts'], h: 'Wake up', em: 'properly.', sub: 'Roasted on Tuesday, at your door by Friday.', cta: 'Get beans', hero: '/web-eshop/kava-3.webp',
    goods: [{ img: '/web-eshop/kava-0.webp', name: 'Ethiopia', price: '€13' }, { img: '/web-eshop/kava-2.webp', name: 'Kenya', price: '€14' }, { img: '/web-eshop/kava-1.webp', name: 'Colombia', price: '€12' }],
  },
]
const T = { type: 2600, build: 3000, step: 420, ask: 7600, typed: 9400, changed: 10000, end: 13600 }
const cut = (s: string, k: number) => s.slice(0, Math.round(s.length * Math.min(1, Math.max(0, k))))

export function BriefLoop() {
  const { t: tr, tx } = useHomeT()
  const { ref, t } = useClock<HTMLElement>(T.end * SHOPS.length, 7000)
  const s = tx(SHOPS[Math.min(SHOPS.length - 1, Math.floor(t / T.end))])
  const at = t % T.end
  const step = at < T.build ? 0 : Math.min(7, 1 + Math.floor((at - T.build) / T.step))
  const brief = cut(s.brief, at / T.type)
  const asking = at >= T.ask
  return (
    <figure className="cm-loop" ref={ref} role="img" aria-label={tr('A drawing of Studio at work: a short brief is typed, a store appears piece by piece, and one more sentence changes its look.')}>
      <div aria-hidden="true" className={`cm-loop-in ${s.id}${at >= T.changed ? ' changed' : ''}`} data-step={step}>
        <div className="cm-browser">
          <span><i /><i /><i /><em>{s.id === 'hlina' ? 'hlina.shop' : 'zrno.shop'}</em></span>
          <div className="shop">
            <header><b>{s.name}</b>{s.nav.map((n) => <span key={n}>{n}</span>)}<u>{tr('Cart')}</u></header>
            <div className="top">
              <div><p className="h">{s.h}<br /><em>{s.em}</em></p><p className="sub">{s.sub}</p><u className="cta">{s.cta}</u></div>
              <Image key={s.hero} src={s.hero} alt="" width={480} height={480} sizes="320px" priority />
            </div>
            <ul>{s.goods.map((g) => <li key={g.name}><Image src={g.img} alt="" width={480} height={320} sizes="200px" /><span>{g.name}</span><b>{g.price}</b></li>)}</ul>
          </div>
          {step === 0 && <p className="wait">{tr('your store goes here')}</p>}
        </div>
        <p className="say one"><small>{tr('You')}</small>{brief}{at < T.type && <i />}</p>
        <p className={`say two${asking ? ' on' : ''}`}><small>{tr('You, a minute later')}</small>{asking ? cut(s.ask, (at - T.ask) / (T.typed - T.ask)) : ' '}{asking && at < T.typed && <i />}</p>
      </div>
    </figure>
  )
}
