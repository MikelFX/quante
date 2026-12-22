import Image from 'next/image'
import { AGENCY, COST, LINKS, NEXT, PACKS, PLANS } from '@/content/home'
import { Pill } from '@/components/cream/bits'
import { CreditRows, creditsFine } from './Credits'
import { BagLead, Ribbon, RibbonInk } from '@/components/cream/Ribbon'
import { Badge } from './Section'

const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const Tick = () => <svg className="cm-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 9.5A9 9 0 1 1 16 4M8 11.5l3.8 3.8L21 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>

/** The top of /pricing: the two paths, one next to the other (owner's mockup, 2026-12-22). */
export function Pricing() {
  return (
    <section className="cm-price" id="pricing">
      <svg className="cm-rib wide" viewBox="0 0 2000 700" aria-hidden="true">
        <RibbonInk id="ri" h={700} />
        <g transform="translate(-62 4)">
          <image href="/home/bag.svg" x="352" y="34" width="248" height="237" />
          <Ribbon id="r1" ink="ri" delay={0.2} dur={1.1} fade={{ a: [276, 392], b: [360, 300] }} points={[[573, 131, 8], [598, 164, 18], [594, 206, 22], [552, 240, 10], [470, 262, 9], [380, 292, 20], [312, 342, 24], [276, 400, 14]]} />
        </g>
        <Ribbon id="r2" ink="ri" delay={0.8} dur={1.3} fade={{ a: [1440, 190], b: [1530, 250] }} points={[[1450, 214, 2], [1512, 238, 6], [1556, 296, 11], [1562, 350, 13], [1530, 424, 10], [1480, 480, 7], [1420, 528, 1.5]]} />
      </svg>
      <svg className="cm-doodle wide" viewBox="0 0 2000 700" aria-hidden="true" {...LINE}>
        <path d="M483 78l7-26M500 82l20-18M510 96l22-8" />
        <path d="M154 216h17M162 206v20M109 412h17M117 402v20M1790 190h17M1798 180v20" />
        <g transform="translate(1648 384) rotate(8 30 34) scale(.7)"><path strokeWidth="3.4" d="M44 3 52 37 84 34 58 55 70 91 42 68 15 93 25 58 2 41 34 38Z" /></g>
      </svg>
      <div className="cm-in">
        <BagLead id="r3" />
        <div className="cm-head">
          <Badge>Pricing — no surprises</Badge>
          <h1>Simple pricing<i>.</i> <em>Pick <span>your path<svg viewBox="0 0 480 34" preserveAspectRatio="none" aria-hidden="true"><path d="M3 31C130 8 310 0 477 16 330 11 150 17 5 34z" /></svg></span><i>.</i></em></h1>
          <p>We build it for you — or give you the tools to build it yourself. <small>One-time or monthly, you own everything.</small></p>
        </div>
        <div className="cm-paths">
          <div className="cm-path done" id="done-for-you">
            <b className="tag">Done for you</b>
            <h2>We build it <em>for you.</em></h2>
            <p>Tell us what you need. Our AI builds it, we polish it, you launch it. <span className="nb">One-time</span> payment, owned by you.</p>
            <p className="ok"><Tick />No subscription. No lock-in.</p>
            <ul className="cm-plans">
              {PLANS.map((p) => (
                <li key={p.id} className={p.hot ? 'hot' : undefined}>
                  {p.hot && <b className="tag">Most popular</b>}
                  <h3>{p.name}</h3>
                  <span>{p.who}</span>
                  <p className="n"><b>{p.price}</b> CZK<small>/ one-time</small></p>
                  <ul>{p.items.map((x, i) => <li key={x}><Tick />{p.id !== 'starter' && i === 0 ? <b>{x}</b> : x}</li>)}</ul>
                  <Pill href={LINKS.contact} kind={p.hot ? 'go' : 'plain'} small data-talk="store" data-message={`I’m interested in the ${p.name} package (${p.price} CZK). `}>Start with {p.name}</Pill>
                </li>
              ))}
            </ul>
            <p className="cm-fine">Delivered as your property. Need something other than a store? <a className="cm-link" href={LINKS.custom}>Custom AI work</a></p>
            <ul className="cm-next">{NEXT.map((n) => <li key={n.h}><b>{n.h}</b>{n.t}</li>)}</ul>
          </div>
          <div className="cm-path self" id="tools">
            <Badge>Self-serve</Badge>
            <h2>Or use the <em>tools.</em></h2>
            <p>Build it yourself in minutes. Pay only for what you use, with credits.</p>
            <div className="cm-credit">
              <h3>Credits, pay as you go</h3>
              <CreditRows />
              <dl>{PACKS.map((p) => <div key={p.credits}><dt>{p.credits} credits</dt><dd>{p.price} USD</dd></div>)}</dl>
            </div>
            <div className="cm-free">
              <Image src="/home/coin.webp" alt="" width={640} height={704} sizes="130px" />
              <p><b>{COST.free} free credits <em>to get started</em></b></p>
              <Pill href={LINKS.start} small>Start for free</Pill>
            </div>
            <div className="cm-agency" id="agency">
              <div>
                <b className="tag ink">For agencies</b>
                <h3>Agency</h3>
                <p>For studios that build stores for clients.</p>
              </div>
              <div className="r">
                <p className="n"><b>{AGENCY.price}</b> USD<small>/ month</small></p>
                <Pill href={LINKS.agency} kind="plain" small>Go Agency</Pill>
              </div>
              <ul>{AGENCY.items.map((x) => <li key={x}><Tick />{x}</li>)}</ul>
            </div>
          </div>
        </div>
        <p className="cm-fine foot">Own everything you build. Prices in CZK and USD as shown. {creditsFine} {AGENCY.fine}</p>
      </div>
    </section>
  )
}
