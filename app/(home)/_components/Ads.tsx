import Image from 'next/image'
import { COST } from '@/content/home'
import { links, t } from '@/content/home-i18n'
import { Pill } from '@/components/cream/bits'
import { Clip } from './Clip'
import { RibbonSheet } from '@/components/cream/Ribbon'
import { Section } from './Section'

/** Yellow sheet: what the Ads tool makes. Every picture is a real output of it (our own ads). */
export function Ads() {
  const LINKS = links()
  return (
    <Section id="ads" paper="yellow" torn={21} className="cm-ads"
      back={<RibbonSheet id="a1" points={[[-40, 1090, 20], [200, 1130, 23], [480, 1080, 10], [760, 960, 9], [980, 800, 19], [1240, 640, 23], [1500, 420, 10], [1740, 230, 18], [2060, 160, 22]]} />}>
      <div className="cm-text">
        <h2>{t('One photo. Ads that')} <em>{t('sell.')}</em></h2>
        <p>{t('Start with a single picture of the product. You get photo ads, video ads, a presenter who talks about it and the words that go with them, in the sizes each feed wants.')}</p>
        <Pill href={LINKS.ads}>{t('Create ads')}</Pill>
        <p className="cm-fine">{t(`A photo ad costs ${COST.adPhoto} credit, plus ${COST.adPrep} for preparing the set. The price of a video shows before you start it.`)}</p>
      </div>
      <div className="cm-wall">
        <figure className="snap">
          <Image src="/qads/community/photo-keyboard.webp" alt={t('Photo ad of a mechanical keyboard in warm light')} width={611} height={1080} sizes="280px" />
          <figcaption>{t('one keyboard')}</figcaption>
        </figure>
        <figure className="reel a"><Clip src="/qads/community/video-keyboard.mp4" poster="/qads/community/video-keyboard.webp" label={t('Video ad of the same keyboard')} width={405} height={720} /><figcaption>{t('Video ad')}</figcaption></figure>
        <figure className="reel b"><Clip src="/qads/demo/branka-zamek.mp4" poster="/qads/demo/branka-zamek.webp" label={t('An AI presenter showing a smart lock')} width={432} height={768} /><figcaption>{t('Presenter')}</figcaption></figure>
        <figure className="reel c"><Clip src="/qads/community/video-wheel.mp4" poster="/qads/community/video-wheel.webp" label={t('Video ad of a racing wheel')} width={405} height={720} /><figcaption>{t('Studio look')}</figcaption></figure>
      </div>
      <p className="cm-fine foot">{t('Made with the Ads tool. The presenter is AI-generated.')}</p>
    </Section>
  )
}
