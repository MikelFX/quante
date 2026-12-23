import Image from 'next/image'
import { cr, links, t, tx } from '@/content/home-i18n'
import { homePageLang } from '@/lib/home-lang'
import { N, VERSIONS, PAGE_META } from '@/content/tools'
import { Pill } from '@/components/cream/bits'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from '../../../_components/Section'
import { Playground } from '../../../_components/tools/Playground'
import { ToolName, ToolPage } from '../../../_components/tools/Shared'
import { homeMetadata } from '../../../metadata'

export const generateMetadata = homeMetadata({ path: '/edit', ...PAGE_META['/edit'] })

const LOCKED = [
  { h: 'The cart', t: 'It has to add up.', d: 'M14 18h10l8 40h36l8-28H30M38 72a5 5 0 1 0 .1 0M62 72a5 5 0 1 0 .1 0' },
  { h: 'The checkout', t: 'It has to take the money.', d: 'M12 24h76v52H12zM12 40h76M22 62h22' },
  { h: 'The legal pages', t: 'They have to say what the law asks for.', d: 'M26 12h36l16 16v60H26zM62 12v16h16M38 46h28M38 60h28M38 74h16' },
] as const

export default async function EditPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await homePageLang(params)
  const LINKS = links()
  return (
    <ToolPage lang={lang} path="/edit" faq="pink" bag="lilac">
      <Section id="top" paper="lilac" torn={57} className="cm-top cm-ed">
        <div className="cm-head">
          <ToolName id="edit" name="Edit" />
          <h1>{t('See it. Click it.')}{' '}<em>{t('Change it.')}</em></h1>
          <p>{t('This is a small shop. Click anything in it.')}</p>
        </div>
        <Playground />
        <p className="cm-fine">{t('A playground, nothing is saved. In your own store it works the same way.')}</p>
        <div className="cm-act"><Pill href={LINKS.edit}>{t('Open my store')}</Pill></div>
      </Section>

      <Section id="ask" paper="cream" torn={11} className="cm-ed2"
        back={<RibbonSheet id="e1" points={[[2050, 130, 20], [1840, 80, 23], [1620, 160, 11], [1500, 380, 9], [1420, 700, 20], [1180, 1010, 23], [760, 1100, 11], [300, 1040, 9], [-40, 1120, 20]]} />}>
        <div className="cm-text">
          <h2>{t('Not sure what’s wrong?')}{' '}<em>{t('Point at it.')}</em></h2>
          <p>{t('Click the spot and say it in your own words. The AI sees what you see, finds the right place in the code and fixes just that.')}</p>
          <p className="cm-own"><b>{cr(N.askEdit)}</b> {t('for a change, and one press takes it back.')}</p>
        </div>
        <div className="cm-point">
          <figure className="was"><span className="fr"><Image src="/samples/prod/cup-0.webp" alt={t('A product photo that leaves gaps in its frame')} width={480} height={320} sizes="360px" /><i className="pin" aria-hidden="true" /></span><figcaption>{t('Before')}</figcaption></figure>
          <blockquote>{t('The photo doesn’t reach the edges.')}</blockquote>
          <figure className="now"><span className="fr"><Image src="/samples/prod/cup-0.webp" alt={t('The same photo filling its frame')} width={480} height={320} sizes="360px" /></span><figcaption>{t('After')}</figcaption></figure>
        </div>
      </Section>

      <Section id="versions" paper="green" torn={24} className="cm-ed3">
        <div className="cm-text">
          <h2>{t('Change your mind,')}{' '}<em>{t('then change it back.')}</em></h2>
          <p>{t('Every change is a new version and the old ones stay. Shoppers keep seeing the live one until you publish another.')}</p>
        </div>
        <ol className="cm-vers">
          {tx(VERSIONS).map((v) => <li key={v.what} className={v.state || undefined}><b>{v.what}</b><span>{v.when}, {v.by}</span>{v.state ? <u>{t(v.state === 'live' ? 'Live' : 'Draft')}</u> : <u className="back">{t('Go back')}</u>}</li>)}
        </ol>
      </Section>

      <Section id="locked" paper="black" torn={45} className="cm-ed4">
        <div className="cm-head">
          <h2>{t('Three things you')}{' '}<em>{t('can’t break.')}</em></h2>
          <p>{t('The rest of the store is yours to play with. These stay locked in the editor.')}</p>
        </div>
        <ul className="cm-lock">
          {tx(LOCKED).map((l) => (
            <li key={l.h}>
              <svg viewBox="0 0 100 100" aria-hidden="true"><path d={l.d} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <h3>{l.h}</h3><p>{l.t}</p>
              <svg className="pad" viewBox="0 0 60 70" aria-hidden="true" stroke="#0d0c0b" strokeWidth="4" strokeLinejoin="round"><path d="M16 32V20a14 14 0 0 1 28 0v12" fill="none" stroke="#faf6ee" strokeWidth="7" /><rect x="6" y="30" width="48" height="36" rx="9" fill="#fbdc7b" /><path d="M30 44v10" strokeWidth="6" strokeLinecap="round" /></svg>
            </li>
          ))}
        </ul>
      </Section>
    </ToolPage>
  )
}
