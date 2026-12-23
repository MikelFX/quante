import Image from 'next/image'
import { cr, links, t, tx } from '@/content/home-i18n'
import { homePageLang } from '@/lib/home-lang'
import { LOOKS, MONTH, N, PLAN_STEPS, PAGE_META } from '@/content/tools'
import { Pill } from '@/components/cream/bits'
import { Clip } from '../../../_components/Clip'
import { Ribbon, RibbonInk, RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from '../../../_components/Section'
import { AdMachine } from '../../../_components/tools/AdMachine'
import { CaptionClip } from '../../../_components/tools/CaptionClip'
import { ToolName, ToolPage } from '../../../_components/tools/Shared'
import { homeMetadata } from '../../../metadata'

export const generateMetadata = homeMetadata({ path: '/ads', ...PAGE_META['/ads'] })

export default async function AdsPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await homePageLang(params)
  const LINKS = links()
  return (
    <ToolPage lang={lang} path="/ads" here="/ads" faq="peach" bag="green">
      <Section id="top" paper="yellow" torn={14} className="cm-top cm-ad">
        <div className="cm-head">
          <ToolName id="ads" name="Ads" />
          <h1>{t('One photo goes in.')}{' '}<em>{t('The ads come out.')}</em></h1>
          <p>{t('Photos and videos for every feed, a presenter who talks about your product, and the words that go with it.')}</p>
          <div className="cm-act"><Pill href={LINKS.ads}>{t('Make an ad')}</Pill><Pill href="/pricing" kind="plain">{t('See the prices')}</Pill></div>
        </div>
        <AdMachine />
        <p className="cm-fine">{t('Everything on the strip was made with Ads. The presenter is AI-generated.')}</p>
      </Section>

      <Section id="looks" paper="cream" torn={31} className="cm-ad2">
        <div className="cm-head side">
          <h2>{t('Hang it')}{' '}<em>{t('your way.')}</em></h2>
          <p>{t('Pick a look and Ads keeps to it: light, setting, camera and mood. In 9:16, 4:5, 1:1 and 16:9, up to four versions at a time.')}</p>
        </div>
        <div className="cm-line-up" data-loop>
          <svg className="cord" viewBox="0 0 2000 260" preserveAspectRatio="none" aria-hidden="true">
            <RibbonInk id="ali" h={260} />
            <Ribbon id="al" ink="ali" points={[[-40, 40, 12], [260, 92, 16], [620, 128, 10], [1000, 138, 9], [1400, 122, 15], [1740, 86, 16], [2040, 30, 11]]} />
          </svg>
          <ul>
            {tx(LOOKS).map((l) => (
              <li key={l.name}>
                <figure>
                  {l.clip ? <Clip src={l.clip} poster={l.img} label={l.alt} width={l.w} height={l.h} /> : l.img ? <Image src={l.img} alt={l.alt} width={l.w} height={l.h} sizes="260px" /> : <span className="none" aria-hidden="true"><i /></span>}
                  <figcaption><b>{l.name}</b><span>{l.text}</span></figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="presenter" paper="pink" torn={8} className="cm-ad3"
        back={<RibbonSheet id="p1" points={[[-40, 210, 20], [180, 150, 23], [420, 230, 11], [600, 520, 9], [720, 860, 20], [980, 1080, 23], [1320, 1120, 11], [1680, 1020, 9], [2060, 1090, 20]]} />}>
        <figure className="reel">
          <Clip src="/qads/demo/branka-aplikace.mp4" poster="/qads/demo/branka-aplikace.webp" label={t('An AI presenter talks about an app for smart locks')} width={432} height={768} />
          <figcaption>{t('AI-generated presenter')}</figcaption>
        </figure>
        <div className="cm-text">
          <h2>{t('She never forgets')}{' '}<em>{t('her lines.')}</em></h2>
          <p>{t('Describe who should talk about your product. Ads makes the person, writes what they say and films it, voice included. Keep the same face for every ad after that.')}</p>
          <ul className="faces">
            <li><Image src="/qads/demo/postava.webp" alt={t('AI-generated presenter, a young woman')} width={160} height={160} /></li>
            <li><Image src="/qads/demo/postava-2.webp" alt={t('AI-generated presenter, another woman')} width={160} height={160} /></li>
            <li className="you">{t('or yours')}</li>
          </ul>
          <ul className="cost">
            <li><b>{cr(N.person)}</b> {t('for the person')}</li>
            <li><b>{cr(N.talkShort)}</b> {t('for 10 seconds of talking')}</li>
            <li><b>{cr(N.talkLong)}</b> {t('for 15 seconds')}</li>
          </ul>
          <p className="cm-fine">{t('In English, German, Czech or Slovak. The person doesn’t exist, and the label says so.')}</p>
        </div>
      </Section>

      <Section id="voice" paper="black" torn={37} className="cm-ad4">
        <div className="cm-text">
          <h2>{t('Every word,')}{' '}<em>{t('right on time.')}</em></h2>
          <p>{t('Add a narrator, music and captions that light up as each word is spoken. The last seconds turn into a card with your product and one clear button.')}</p>
          <p className="cm-own"><b>{cr(N.voice)}</b> {t('for the voice, the music and the captions together.')}</p>
        </div>
        <CaptionClip />
        <p className="cm-fine foot">{t('The clip is our own. The captions follow the same rules as in a finished ad.')}</p>
      </Section>

      <Section id="plan" paper="green" torn={16} className="cm-ad5">
        <div className="cm-text">
          <h2>{t('Thirty days,')}{' '}<em>{t('sorted.')}</em></h2>
          <p>{t('Ads looks at your store and at what similar shops run in Meta’s public Ad Library, then plans what to post, where and on which day.')}</p>
          <ol>{tx(PLAN_STEPS).map((s) => <li key={s.h}><b>{s.h}</b><span>{s.t}</span></li>)}</ol>
          <p className="cm-own"><b>{cr(N.plan)}</b> {t('for a plan. Download it into your calendar.')}</p>
        </div>
        <figure className="cm-cal">
          <figcaption>{t('A sample month')}</figcaption>
          <ol>{MONTH.map((d, i) => <li key={i} className={d?.[0]}>{i + 1}{d && <b>{t(d[1])}</b>}</li>)}</ol>
        </figure>
        <p className="trail"><b>{t('Each ad has its own link.')}</b> {t('When someone orders in your store, you see which ad sent them.')}</p>
      </Section>
    </ToolPage>
  )
}
