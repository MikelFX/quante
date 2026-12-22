import Image from 'next/image'
import { LINKS, TOOLS, type ToolId } from '@/content/home'
import { QUESTIONS, type ToolPath } from '@/content/tools'
import { Arrow } from '@/components/cream/bits'
import { Footer } from '@/components/cream/Footer'
import { Nav } from '@/components/cream/Nav'
import { OffscreenRest } from '../OffscreenRest'
import { Section, type Paper } from '../Section'
import { Talk } from '@/components/cream/Talk'

const ICON = { studio: 429, ads: 429, audit: 434, edit: 460, sandbox: 409 } as const

/** Bar, page, questions, the other tools, footer. Each page brings its own scenes as `children`. */
export function ToolPage({ path, here, faq = 'cream', bag = 'yellow', children }: { path: ToolPath; here?: '/studio' | '/ads' | '/audit'; faq?: Paper; bag?: string; children: React.ReactNode }) {
  return (
    <>
      <Nav here={here} />
      <main className="cm-tool">
        {children}
        <Questions path={path} paper={faq} bag={bag} />
        <Others not={path} />
      </main>
      <Footer />
      <Talk />
      <OffscreenRest />
    </>
  )
}

/** The glass icon next to the tool's name, over the headline. */
export function ToolName({ id, name }: { id: ToolId; name: string }) {
  return (
    <p className="cm-name">
      <Image src={`/home/i-${id}.webp`} alt="" width={460} height={ICON[id]} sizes="76px" priority />
      <span>Assetra <b>{name}</b></span>
    </p>
  )
}

function Questions({ path, paper, bag }: { path: ToolPath; paper: Paper; bag: string }) {
  const list = QUESTIONS[path]
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: list.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }
  return (
    <Section id="faq" paper={paper} torn={43} className="cm-faq">
      <div className="cm-text">
        <h2>Before you <em>start.</em></h2>
        <p>Something else? <a className="cm-link" href={LINKS.contact} data-talk="other">Ask it directly</a></p>
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG that moves by itself */}
        <img className="cm-bag" src={`/home/bag-${bag}.svg`} alt="" width={356} height={340} loading="lazy" />
      </div>
      <div className="cm-qs">
        {list.map((f, i) => (
          <details key={f.q} name="faq" open={i === 0}>
            <summary>{f.q}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg></summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
    </Section>
  )
}

/** The tools this page is not about, as a row of small cards. */
function Others({ not }: { not: ToolPath }) {
  const others = TOOLS.filter((t) => t.page !== not)
  return (
    <Section id="more" paper={not === '/sandbox' ? 'lilac' : 'blue'} torn={18} className="cm-others">
      <h2>Same account, <em>same credits.</em></h2>
      <ul className={others.length > 4 ? 'all' : undefined}>
        {others.map((t) => (
          <li key={t.id} className={t.id}>
            <a href={t.page}>
              <Image src={`/home/i-${t.id}.webp`} alt="" width={460} height={ICON[t.id]} sizes="150px" />
              <b>{t.name}</b>
              <span>{t.line}</span>
              <Arrow />
            </a>
          </li>
        ))}
      </ul>
    </Section>
  )
}
