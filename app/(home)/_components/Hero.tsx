import Image from 'next/image'
import { links, t } from '@/content/home-i18n'
import { Pill, Star } from '@/components/cream/bits'
import { Ribbon, RibbonInk } from '@/components/cream/Ribbon'
import { Phone } from './Phone'
import { PhoneLife } from './PhoneLife'
import { HeroCheck } from './SiteCheck'

// The hero is drawn on a 2000-wide sheet (home.css: --u = one hundredth of it), so every object, word
// and ribbon keeps its place whatever the screen. Phones get their own sheet, 780 wide, under the words.
const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const Plus = ({ x, y, s = 9 }: { x: number; y: number; s?: number }) => <path d={`M${x - s} ${y}h${s * 2}M${x} ${y - s * 1.2}v${s * 2.4}`} />

export function Hero() {
  const LINKS = links()
  return (
    <section className="cm-hero" id="top">
      <PhoneLife />
      <div className="cm-sheet">
        <svg className="cm-rib wide" viewBox="0 0 2000 1240" aria-hidden="true">
          <RibbonInk id="hi" />
          <Ribbon id="h1" ink="hi" delay={0.25} dur={1.3} fade={{ a: [48, 660], b: [80, 540] }} points={[[291, 254, 10], [314, 282, 25], [326, 332, 25], [310, 392, 24], [262, 446, 21], [196, 482, 9], [132, 520, 19], [82, 574, 24], [56, 624, 20], [46, 664, 12]]} />
          <Ribbon id="h3" ink="hi" delay={0.7} dur={1.5} fade={{ a: [1540, 205], b: [830, 700], ends: 'both' }} points={[[1545, 207, 5], [1440, 238, 9], [1300, 312, 15], [1190, 408, 12], [1096, 502, 5], [990, 590, 4], [900, 652, 4], [828, 694, 2]]} />
          <Ribbon id="h2" ink="hi" delay={0.9} dur={2.4} fade={{ a: [960, 700], b: [1230, 700] }} points={[[1020, 366, 1.5], [1150, 270, 2.5], [1330, 190, 3.5], [1540, 160, 4], [1720, 194, 5], [1850, 290, 9], [1914, 402, 17], [1912, 540, 19], [1846, 696, 13], [1740, 850, 7], [1640, 980, 10], [1530, 1084, 21], [1390, 1156, 23], [1250, 1176, 15], [1120, 1148, 6], [1020, 1100, 3], [955, 1060, 1.5]]} />
        </svg>
        <svg className="cm-rib slim" viewBox="0 0 780 1610" aria-hidden="true">
          <RibbonInk id="hs" w={780} h={1610} />
          <Ribbon id="m1" ink="hs" delay={0.25} dur={2.6} fade={{ a: [700, 1600], b: [600, 1500] }} points={[[744, 194, 9], [768, 240, 20], [772, 320, 23], [748, 420, 13], [736, 520, 9], [752, 640, 17], [744, 740, 22], [660, 812, 15], [500, 838, 7], [320, 850, 12], [150, 890, 22], [48, 980, 24], [22, 1100, 12], [44, 1230, 9], [110, 1360, 20], [230, 1462, 24], [380, 1512, 13], [540, 1530, 8], [660, 1570, 12], [716, 1610, 10]]} />
        </svg>

        <div className="cm-obj phone" style={{ '--d': '-2.2' } as React.CSSProperties}>
          <Phone id="hero" alt={t('A sample toy store running on a phone')} priority sizes="(max-width: 860px) 54vw, 25vw" />
        </div>
        <div className="cm-obj ads" style={{ '--d': '1.6' } as React.CSSProperties}>
          <Image src="/home/card-ads.webp" alt="" width={760} height={580} sizes="(max-width: 860px) 45vw, 20vw" priority />
        </div>
        <div className="cm-obj coin" style={{ '--d': '3.2' } as React.CSSProperties}>
          <Image src="/home/coin.webp" alt={t('12 free credits')} width={640} height={704} sizes="(max-width: 860px) 36vw, 16vw" priority />
        </div>
        <div className="cm-obj audit" style={{ '--d': '2.4' } as React.CSSProperties}>
          <Image src="/home/card-audit.webp" alt="" width={760} height={710} sizes="(max-width: 860px) 42vw, 18vw" priority />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG that moves by itself */}
        <img className="cm-bag" src="/home/bag.svg" alt="" width={356} height={340} />

        <svg className="cm-doodle wide" viewBox="0 0 2000 1240" aria-hidden="true" {...LINE}>
          <Plus x={41} y={412} /><Plus x={212} y={596} /><Plus x={343} y={792} s={11} />
          <path d="M213 690l1 3M218 698l1 1" />
          <g transform="translate(-10 -104)"><path d="M650 336c46-6 78 22 66 52-8 20-30 20-28 4 3-24 44-36 66-10 22 14 34 34 40 60" strokeDasharray="13 10" />
          <path d="M780 432l15 19 5-24" /></g>
          <path transform="translate(0 -112)" d="M1352 424 1367 385 1392 446 1416 401 1408 445 1437 450 1410 471" />
          <path d="M1468 1075c30 2 66-20 66-44 0-16-20-14-18 2 3 20 46 14 68-14" />
          <path d="M577 1048c2 8 4 10 12 11-8 2-10 5-11 13-2-8-5-10-13-11 8-2 10-5 12-13z" />
          <g transform="translate(1906 712) scale(.86) rotate(3 40 48)"><path d="M44 3 52 37 84 34 58 55 70 91 42 68 15 93 25 58 2 41 34 38Z" /></g>
          <g transform="translate(468 930) scale(.56) rotate(-9)"><path strokeWidth="4" d="M40 6 52 30 78 24 64 46 84 66 56 66 48 94 36 70 8 80 22 54 2 38 30 34Z" /></g>
        </svg>
        <svg className="cm-doodle slim" viewBox="0 0 780 1610" aria-hidden="true" {...LINE} strokeWidth={3}>
          <Plus x={520} y={64} /><Plus x={52} y={1420} s={11} /><Plus x={744} y={1290} /><Plus x={74} y={880} />
          <g transform="translate(676 1440) scale(.78)"><path d="M44 3 52 37 84 34 58 55 70 91 42 68 15 93 25 58 2 41 34 38Z" /></g>
          <path d="M40 1300c22-20 40-4 26 12-12 12-24-4-8-16 20-14 44-10 56 6" />
        </svg>

        <div className="cm-say">
          <h1>
            <span>{t('We build it for you.')}</span> <em>{t('Or give you the tools.')}</em>
          </h1>
          <p><Star />{t('Websites, stores, ads and audits — one account, one credits balance.')}</p>
          <div className="cm-act">
            <Pill href={LINKS.contact} data-talk="store">{t('Build my store')}</Pill>
            <Pill href="#tools" kind="plain">{t('Try the tools')}</Pill>
          </div>
          <HeroCheck />
        </div>
      </div>
    </section>
  )
}
