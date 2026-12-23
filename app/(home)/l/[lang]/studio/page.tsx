import { SAMPLES } from '@/content/home'
import { links, t, tx } from '@/content/home-i18n'
import { homePageLang } from '@/lib/home-lang'
import { BRIEFS, COMPARE, IN_THE_STORE, N, PAGE_META } from '@/content/tools'
import { appHref } from '@/lib/domains'
import { loadFounderOverview } from '@/lib/founders/store'
import { Arrow, Pill } from '@/components/cream/bits'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from '../../../_components/Section'
import { BriefFlip } from '../../../_components/tools/BriefFlip'
import { BriefLoop } from '../../../_components/tools/BriefLoop'
import { ToolName, ToolPage } from '../../../_components/tools/Shared'
import { homeMetadata } from '../../../metadata'

export const generateMetadata = homeMetadata({ path: '/studio', ...PAGE_META['/studio'] })
// The founders' counter comes from the database.
export const revalidate = 600

const SIZE: Record<string, [string, number, number]> = {
  mamut: ['/home/stores/mamut-wide.webp', 1440, 900], axiom: ['/home/stores/axiom-wide.webp', 1440, 900], seve: ['/home/stores/seve-wide.webp', 1440, 900],
  koen: ['/home/stores/koen-wide.webp', 1440, 900], ardmore: ['/home/stores/ardmore-wide.webp', 1440, 900],
}
const flips = () => tx(SAMPLES).map((s) => ({ id: s.id, tab: s.tab, name: s.name, url: s.url, brief: t(BRIEFS[s.id]), img: SIZE[s.id][0], w: SIZE[s.id][1], h: SIZE[s.id][2] }))
const PACKED = ['Products', 'Prices', 'Photos', 'Videos', 'Copy', 'Colors', 'Fonts'] as const
const MARK = { y: 'Yes', p: 'Partly', n: 'No' } as const
const DRAW = { y: 'M4 13l6 6L21 5', p: 'M4 12h16', n: 'M6 6l12 12M18 6 6 18' } as const

export default async function StudioPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await homePageLang(params)
  const LINKS = links()
  const founders = await loadFounderOverview()
  return (
    <ToolPage lang={lang} path="/studio" here="/studio" faq="yellow" bag="orange">
      <Section id="top" paper="peach" torn={61} className="cm-top cm-st"
        back={<RibbonSheet id="s1" points={[[-40, 980, 20], [160, 1050, 23], [420, 1120, 11], [760, 1110, 9], [1100, 1150, 20], [1460, 1130, 23], [1760, 1010, 11], [1920, 800, 9], [2060, 700, 20]]} />}>
        <div className="cm-text">
          <ToolName id="studio" name="Studio" />
          <h1>{t('Say what you sell.')}{' '}<em>{t('Get the store.')}</em></h1>
          <p>{t('Write a few lines about your shop. Studio designs it, writes it, fills the shelves and hands you a working store with a cart and a checkout.')}</p>
          <div className="cm-act">
            <Pill href={LINKS.studio}>{t('Build a store')}</Pill>
            <Pill href="#import" kind="plain">{t('Bring my old one')}</Pill>
          </div>
          <p className="cm-fine">{t(`${N.store} credits for a whole store. You get ${N.free} free when you sign up.`)}</p>
        </div>
        <BriefLoop />
      </Section>

      <Section id="briefs" paper="cream" torn={5} className="cm-st2">
        <div className="cm-head side">
          <h2>{t('Under every store,')}{' '}<em>{t('a few lines.')}</em></h2>
          <p>{t('Five sample shops and the brief behind each. Pull the notepaper aside.')}</p>
        </div>
        <BriefFlip items={flips()} />
        <p className="cm-fine">{t('Our own sample stores, made in Studio to show the range. They are not customers.')}</p>
      </Section>

      <Section id="inside" paper="green" torn={12} className="cm-st3"
        back={<RibbonSheet id="s2" points={[[2050, 180, 20], [1860, 260, 23], [1640, 460, 11], [1440, 700, 9], [1200, 900, 20], [900, 1010, 23], [560, 980, 11], [260, 1060, 18], [-40, 1160, 20]]} />}>
        <div className="cm-slip">
          <header><b>{t('One store')}</b><span>{t('from Studio')}</span></header>
          <ul>{IN_THE_STORE.map((x) => <li key={x}><span>{t(x)}</span><i /><b>{t('yes')}</b></li>)}</ul>
          <p className="sum"><span>{t('Total')}</span><b>{t(`${N.store} credits`)}</b></p>
          <p className="cm-fine">{t(`Thank you. Come back for edits: ${N.chat} credit each in the chat, free by hand.`)}</p>
        </div>
        <div className="cm-text">
          <h2>{t('It’s all')}{' '}<em>{t('on the receipt.')}</em></h2>
          <p>{t('No plug-ins to hunt for and no theme to buy. The store comes with everything it needs to take an order, and the code is yours to download.')}</p>
          <p className="cm-own"><b>{t(`${N.code} credits`)}</b> {t('for the whole source code, once per store.')}<br /><b>{t(`${N.hostMonth} USD a month`)}</b> {t('if you’d rather have us run it. The first month is free.')}</p>
          <a className="cm-link" href="/pricing">{t('See all pricing')}</a>
        </div>
      </Section>

      <Section id="import" paper="pink" torn={23} className="cm-st4">
        <div className="cm-text">
          <h2>{t('Already have a shop?')}{' '}<em>{t('Bring it along.')}</em></h2>
          <p>{t('Type its address. Studio reads the products, prices, photos and words, packs them and builds you a new store from them.')}</p>
          <form className="cm-line" action={appHref('/qscan')} method="get">
            <label className="cm-vh" htmlFor="cm-old">{t('Address of your shop')}</label>
            <input id="cm-old" name="url" type="text" inputMode="url" autoComplete="url" autoCapitalize="off" spellCheck={false} placeholder={t('myoldshop.com')} required maxLength={2048} />
            <input type="hidden" name="lang" value={lang} />
            <button className="cm-pill" type="submit"><span>{t('Read my shop')}</span><Arrow /></button>
          </form>
          <p className="cm-fine">{t(`Reading a shop is free, up to ${N.scans} a day. The new store costs ${N.store} credits. Bring only a shop that’s yours, or content you may use.`)}</p>
        </div>
        <div className="cm-pack" aria-hidden="true">
          <div className="old"><span><i /><i /><i /></span><p>{t('My old shop')}</p><u /><u /><u /><b /><b /><b /></div>
          <ul>{PACKED.map((x) => <li key={x}>{t(x)}</li>)}</ul>
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG that moves by itself */}
          <img src="/home/bag-orange.svg" alt="" width={356} height={340} loading="lazy" />
        </div>
      </Section>

      <Section id="repair" paper="black" torn={34} className="cm-st5">
        <div className="cm-text">
          <h2>{t('If it breaks,')}{' '}<em>{t('it fixes itself.')}</em></h2>
          <p>{t(`A store is real code, and code sometimes trips. Studio reads the error, repairs it and tries again. Up to ${N.fixes} times, for free. If it still won’t stand up, your credits come back.`)}</p>
          <p className="cm-fine">{t('The log is an example, shortened.')}</p>
        </div>
        <ol className="cm-log" aria-label={t('An example of a build that repaired itself')}>
          <li><u>{t('Building the store')}</u><span>{t('31 files')}</span></li>
          <li className="bad"><u>{t('It tripped')}</u><span>{t('the product card asks for a price that isn’t there')}</span></li>
          <li><u>{t(`Repair 1 of ${N.fixes}`)}</u><span>{t('price added to two products')}</span></li>
          <li className="ok"><u>{t('The store stands')}</u><span>{t('nothing charged for the repair')}</span></li>
        </ol>
      </Section>

      <Section id="difference" paper="blue" torn={9} className="cm-st6">
        <div className="cm-head">
          <h2>{t('Not a theme.')}{' '}<em>{t('Not a page builder.')}</em></h2>
        </div>
        <table className="cm-vs">
          <thead><tr><td /><th scope="col">{t('Theme')}</th><th scope="col">{t('Page builder')}</th><th scope="col">Studio</th></tr></thead>
          <tbody>
            {tx(COMPARE).map((r) => (
              <tr key={r.k}>
                <th scope="row">{r.k}</th>
                {r.cells.map(([m, text], i) => <td key={i} className={m === 'n' ? 'no' : m}><svg viewBox="0 0 24 24" role="img" aria-label={t(MARK[m])}><path d={DRAW[m]} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{text}</span></td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="cm-fine">{t('A general comparison of common kinds of solution, not of particular companies.')}</p>
        {founders.setUp && (!founders.full || founders.stores.length > 0) && (
          <aside className="cm-first" id="founders">
            <div>
              <h3>{t(`The first ${founders.seats} stores`)}</h3>
              <p>{t('There are no customer reviews here yet, so the first ones get something back:')}{' '}{founders.perkMonths > 0 && <><b>{t(`${founders.perkMonths} months of free hosting`)}</b> {t('and')}{' '}</>}{t('a place on this page, with a link to the store.')}</p>
            </div>
            <ol role="img" aria-label={t(`${founders.taken} of ${founders.seats} places taken`)}>{Array.from({ length: founders.seats }, (_, i) => <li key={i} className={i < founders.taken ? 'taken' : undefined} />)}</ol>
            <div className="r"><b>{t(founders.full ? 'All places taken' : founders.left === 1 ? 'One place left' : `${founders.left} places left`)}</b>{!founders.full && <Pill href={appHref(`/founders?lang=${lang}`)} kind="plain" small>{t('Apply with your store')}</Pill>}</div>
            {founders.stores.length > 0 && <ul>{founders.stores.map((s) => <li key={s.url}><a className="cm-link" href={s.url} target="_blank" rel="noopener">{s.name}</a> {s.text}</li>)}</ul>}
          </aside>
        )}
      </Section>
    </ToolPage>
  )
}
