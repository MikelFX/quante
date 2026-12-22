import Image from 'next/image'
import { LINKS, SAMPLES } from '@/content/home'
import { Pill } from '@/components/cream/bits'
import { BagLead, RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from './Section'
import { SellerTabs } from './SellerTabs'

/** Orange sheet: the same tools for very different shops. */
export function Sellers() {
  return (
    <Section id="stores" paper="orange" torn={3} className="cm-sellers">
      <div className="cm-head side">
        <h2>For <em>all</em> sellers.</h2>
        <p>Toys or chef’s knives, loud or quiet. Say what you sell and who buys it, and the store takes its shape from that.</p>
      </div>
      <SellerTabs samples={SAMPLES} />
      <p className="cm-fine">Sample stores, made with our own Studio to show the range. They are not customers.</p>
    </Section>
  )
}

const GOODS = [
  { img: 'cup-1', name: 'Mist mug', price: '€28' },
  { img: 'bowl-1', name: 'Daily bowl', price: '€34' },
  { img: 'vase-0', name: 'Stem vase', price: '€46' },
] as const

/** Pink sheet: one prompt becomes layout, copy and products. Hlína is a made-up pottery. */
export function Storefront() {
  return (
    <Section id="storefront" paper="pink" torn={8} className="cm-build" back={<RibbonSheet id="b1" hold="xMidYMax" points={[[392, 1012, 9], [440, 1050, 20], [560, 1110, 23], [760, 1130, 11], [1000, 1080, 9], [1240, 1130, 20], [1520, 1170, 23], [1780, 1080, 11], [1930, 900, 15], [2060, 800, 21]]}>
        <image href="/home/bag-pink.svg" x="170" y="915" width="250" height="239" />
      </RibbonSheet>}>
      <div className="cm-text">
        <h2>Build a storefront from <em>one prompt.</em></h2>
        <p>Write what you sell in a sentence or two. Layout, copy and products come back as a working store. Then keep talking to it until it feels like yours.</p>
        <Pill href={LINKS.studio}>Open Studio</Pill>
      </div>
      <div className="cm-desk">
        <blockquote className="cm-ask"><span>Your prompt</span>A calm little shop for hand-thrown mugs and bowls. Warm, minimal, lots of air.</blockquote>
        <div className="cm-made">
          <header><b>Hlína</b><span>Mugs</span><span>Bowls</span><span>Vases</span></header>
          <div className="top">
            <div><h3>Made slowly.<br /><em>Used daily.</em></h3><p>Stoneware thrown by hand, glazed in three quiet colors.</p><u>Shop the kiln</u></div>
            <Image src="/samples/hlina-mlha-foto.webp" alt="A hand-thrown mug from the sample store" width={300} height={396} sizes="260px" />
          </div>
          <ul>{GOODS.map((g) => <li key={g.img}><Image src={`/samples/prod/${g.img}.webp`} alt="" width={480} height={320} sizes="180px" /><span>{g.name}</span><b>{g.price}</b></li>)}</ul>
        </div>
        <span className="cm-tag layout">Layout<svg viewBox="0 0 60 44" aria-hidden="true"><path d="M1 1h58v42H1zM1 10h58M34 10v18M1 28h58M20 28v15M40 28v15" /></svg></span>
        <span className="cm-tag copy">Copy<svg viewBox="0 0 60 44" aria-hidden="true"><path d="M2 6h40M2 16h54M2 26h48M2 36h26" /></svg></span>
        <span className="cm-tag goods">Products<svg viewBox="0 0 60 44" aria-hidden="true"><path d="M2 8h16v16H2zM22 8h16v16H22zM42 8h16v16H42zM2 34h12M22 34h12M42 34h12" /></svg></span>
      </div>
      <BagLead id="b2" color="pink" />
    </Section>
  )
}

const PHONES = [
  { id: 'mamut', h: 1054, line: 'Loud, warm, friendly' },
  { id: 'axiom', h: 1153, line: 'Dark, sharp, exact' },
  { id: 'koen', h: 1064, line: 'Almost nothing at all' },
] as const

/** Green sheet: three samples that share nothing but the tool that made them. */
export function AnyBrand() {
  return (
    <Section id="brands" paper="green" torn={14} className="cm-brands"
      back={<RibbonSheet id="g1" points={[[2050, 300, 20], [1880, 360, 22], [1700, 520, 10], [1500, 640, 17], [1260, 640, 23], [1040, 560, 11], [820, 600, 9], [600, 760, 20], [380, 860, 23], [180, 800, 10], [-40, 840, 18]]} />}>
      <div className="cm-head">
        <h2>Any brand. <em>Any style.</em></h2>
        <p>The checkout underneath is the same solid engine. Everything a shopper sees is designed for the brand.</p>
      </div>
      <ul className="cm-phones">
        {PHONES.map((p) => {
          const s = SAMPLES.find((x) => x.id === p.id)!
          return (
            <li key={p.id}>
              <a href={s.url} target="_blank" rel="noopener">
                <Image src={`/home/phone-${p.id}.webp`} alt={`Sample store ${s.name} on a phone`} width={620} height={p.h} sizes="(max-width: 680px) 60vw, 320px" />
                <b>{s.name}</b>
                <span>{p.line}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
