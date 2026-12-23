import { t } from '@/content/home-i18n'
import Image from 'next/image'
import { Clip } from '../Clip'

// The scene over /ads: a photo drops into a machine and a strip of ads comes out of its side. Every
// frame on the strip is a real output of the Ads tool (our own ads). The strip glides by CSS only and
// repeats itself: the second run is stills without words (aria-hidden).
const FRAMES = [
  { ratio: 9 / 16, w: 405, h: 720, img: '/qads/community/video-keyboard.webp', clip: '/qads/community/video-keyboard.mp4', tag: '9:16', alt: 'Video ad of a mechanical keyboard' },
  { ratio: 1, w: 1080, h: 1080, img: '/qads/community/photo-lighter.webp', tag: '1:1', alt: 'Photo ad of a lighter' },
  { ratio: 9 / 16, w: 432, h: 768, img: '/qads/demo/branka-zamek.webp', clip: '/qads/demo/branka-zamek.mp4', tag: '9:16', alt: 'An AI presenter with a smart lock' },
  { ratio: 4 / 5, w: 611, h: 1080, img: '/qads/community/photo-keyboard.webp', tag: '4:5', alt: 'Photo ad of a mechanical keyboard' },
  { ratio: 9 / 16, w: 405, h: 720, img: '/qads/community/video-wheel.webp', clip: '/qads/community/video-wheel.mp4', tag: '9:16', alt: 'Video ad of a racing wheel' },
] as const

const Strip = ({ echo }: { echo?: boolean }) => (
  <ul aria-hidden={echo || undefined}>
    {FRAMES.map((f) => (
      <li key={f.img} style={{ aspectRatio: String(f.ratio) }}>
        {'clip' in f && !echo
          ? <Clip src={f.clip} poster={f.img} label={t(f.alt)} width={f.w} height={f.h} />
          : <Image src={f.img} alt={echo ? '' : t(f.alt)} width={f.w} height={f.h} sizes="280px" />}
        <u data-echo={f.tag} aria-hidden="true" />
      </li>
    ))}
  </ul>
)

export function AdMachine() {
  return (
    <figure className="cm-mach" data-loop>
      <div className="photo" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG */}
        <img src="/home/bag-pink.svg" alt="" width={356} height={340} />
        <i data-echo="your photo" />
      </div>
      <div className="strip"><div><Strip /><Strip echo /></div></div>
      <svg viewBox="0 0 580 480" aria-hidden="true" stroke="#0d0c0b" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        <g className="puff" fill="#fffaf1"><circle cx="92" cy="66" r="17" /><circle cx="70" cy="34" r="12" /><circle cx="96" cy="10" r="8" /></g>
        <path d="M74 150V104h42v46" fill="#b3d3f6" /><path d="M64 104h62" strokeWidth="13" />
        <path d="M150 440l-16 32h64l-6-32M400 440l-6 32h64l-16-32" fill="#0d0c0b" />
        <rect x="24" y="142" width="510" height="304" rx="46" fill="#ff7436" />
        <path d="M28 366c80 22 150-20 250 2s170 12 254-10v42c0 26-20 43-46 43H70c-26 0-42-18-42-43z" fill="#e0317f" strokeWidth="0" />
        <rect x="24" y="142" width="510" height="304" rx="46" fill="none" />
        <path d="M158 88h252l-34 58H192z" fill="#fbdc7b" /><path d="M146 88h276" strokeWidth="15" />
        <circle cx="150" cy="268" r="76" fill="#fffaf1" />
        <path className="gear" d="M150 208Q160 258 210 268 160 278 150 328 140 278 90 268 140 258 150 208Z" fill="#fbdc7b" />
        <circle cx="150" cy="268" r="76" fill="none" />
        <path d="M112 226c8-11 18-18 30-21" stroke="#fff" strokeWidth="8" />
        <g className="lamps"><circle cx="276" cy="206" r="16" fill="#8fd29a" /><circle cx="326" cy="206" r="16" fill="#fbdc7b" /><circle cx="376" cy="206" r="16" fill="#fffaf1" /></g>
        <path d="M262 264h180" strokeWidth="9" /><rect className="knob" x="318" y="244" width="34" height="40" rx="11" fill="#b3d3f6" />
        <rect x="262" y="306" width="180" height="58" rx="16" fill="#fffaf1" />
        <text x="352" y="348" textAnchor="middle" stroke="none" fill="#0d0c0b" fontSize="40" fontFamily="var(--cm-serif), Georgia, serif" fontStyle="italic" fontWeight="500">Ads</text>
        <rect x="496" y="152" width="58" height="284" rx="18" fill="#0d0c0b" />
      </svg>
    </figure>
  )
}
