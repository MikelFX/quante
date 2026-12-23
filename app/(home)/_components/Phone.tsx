import type { CSSProperties, ReactNode } from 'react'
import Image from 'next/image'
import { FLAT, PHONES, type PhoneId, type PhoneSpec } from './phones'

const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties

const Status = () => (
  <span className="status">
    <time data-clock>9:41</time>
    <svg viewBox="0 0 78 14" fill="currentColor">
      <rect x="0" y="8.4" width="3.2" height="4.6" rx=".9" /><rect x="4.9" y="6" width="3.2" height="7" rx=".9" /><rect x="9.8" y="3.2" width="3.2" height="9.8" rx=".9" /><rect x="14.7" y=".6" width="3.2" height="12.4" rx=".9" />
      <path d="M32.5 3.3c2.7 0 5.1 1 6.9 2.7l1.3-1.3A11.8 11.8 0 0 0 32.5 1.4c-3.2 0-6.1 1.2-8.2 3.3l1.3 1.3a9.9 9.9 0 0 1 6.9-2.7Zm0 4c1.6 0 3 .6 4.1 1.6l1.3-1.3a7.7 7.7 0 0 0-10.8 0l1.3 1.3c1.1-1 2.5-1.6 4.1-1.6Zm2.6 3.1a3.7 3.7 0 0 0-5.2 0l2.6 2.6 2.6-2.6Z" />
      <rect x="48.5" y="1.1" width="23.6" height="11.8" rx="3.7" fill="none" stroke="currentColor" strokeOpacity=".4" /><path d="M73.7 5v4.2c.9-.4 1.4-1.2 1.4-2.1s-.5-1.7-1.4-2.1Z" fillOpacity=".45" /><rect x="50.1" y="2.7" width="17" height="8.6" rx="2.3" />
    </svg>
  </span>
)

/** The body, and what every screen has in it: status bar, island, home indicator, the cover glass. */
function Shell({ body, spec, alt, sizes, priority, style, children }: { body: string; spec: Pick<PhoneSpec, 'turn' | 'crop' | 'ink' | 'top'>; alt: string; sizes: string; priority?: boolean; style?: CSSProperties; children: ReactNode }) {
  const [x, y, w, h] = spec.crop
  const [rx, ry, rz] = spec.turn
  return (
    <span className="cm-ph" data-ink={spec.ink} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}
      style={{ ...vars({ '--cx': x, '--cy': y, '--cw': w, '--ch': h, '--rx': `${-rx}deg`, '--ry': `${ry}deg`, '--rz': `${-rz}deg`, '--top': spec.top }), ...style }}>
      <span className="cm-ph-frame" aria-hidden="true">
        <Image className="body" src={`/home/run/${body}-body.webp`} alt="" width={Math.round(w * 1.25)} height={Math.round(h * 1.25)} sizes={sizes} priority={priority} fetchPriority={priority ? 'high' : undefined} />
        <span className="cm-ph-screen">
          {children}
          <Status />
          <span className="island"><i /></span>
          <span className="home" />
        </span>
        <span className="cm-ph-glass" />
      </span>
    </span>
  )
}

/** A phone with the store running in it: the store's own header and page, which scrolls and is shopped
 *  by itself (home.css: cm-tour) while the phone is on screen (PhoneLife). */
export function Phone({ id, alt, sizes, priority }: { id: PhoneId; alt: string; sizes: string; priority?: boolean }) {
  const p = PHONES[id]
  const [s0, s1, s2, s3] = p.stops
  return (
    <Shell body={id} spec={p} alt={alt} sizes={sizes} priority={priority}
      style={vars({ '--bb': p.badge[0], '--bf': p.badge[1], '--s0': s0, '--s1': s1, '--s2': s2, '--s3': s3, '--tx': p.tap[0], '--ty': p.tap[1], '--wait': `${p.delay}s` })}>
      <span className="page" style={vars({ '--h': p.page })}>
        <Image src={`/home/run/${id}-page.webp`} alt="" width={600} height={Math.round((600 * p.page) / 390)} unoptimized priority={priority} />
        {p.after && <Image className="after" src={p.after.src} alt="" width={684} height={104} unoptimized style={vars({ '--ax': p.after.at[0], '--ay': p.after.at[1], '--aw': p.after.at[2], '--ah': p.after.at[3] })} />}
        <i className="tap" />
      </span>
      <span className="bar"><Image src={`/home/run/${id}-bar.webp`} alt="" width={780} height={122} unoptimized priority={priority} /><b>1</b></span>
    </Shell>
  )
}

/** The same phone seen straight on, with the top of a store on it. */
export function PhoneStill({ store, top, ink, sizes }: { store: string; top: string; ink: PhoneSpec['ink']; sizes: string }) {
  return (
    <Shell body="flat" spec={{ turn: [0, 0, 0], crop: FLAT, ink, top }} alt="" sizes={sizes}>
      <span className="shot"><Image src={`/home/stores/${store}-phone.webp`} alt="" width={390} height={818} sizes={sizes} /></span>
    </Shell>
  )
}
