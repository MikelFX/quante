import { FAQ, LINKS } from '@/content/home'
import { Section } from './Section'

const ld = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
}

/** `only` = a shorter set for another page; the structured data stays on the homepage alone. */
export function Faq({ only }: { only?: readonly string[] }) {
  const list = only ? FAQ.filter((f) => only.includes(f.id)) : FAQ
  return (
    <Section id="faq" paper="orange" torn={41} className="cm-faq">
      <div className="cm-text">
        <h2>Good <em>questions.</em></h2>
        <p>Something else on your mind? <a className="cm-link" href={LINKS.contact} data-talk="other">Ask it directly</a></p>
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG that moves by itself */}
        <img className="cm-bag" src="/home/bag-yellow.svg" alt="" width={356} height={340} loading="lazy" />
      </div>
      <div className="cm-qs">
        {list.map((f, i) => (
          <details key={f.id} name="faq" open={i === 0}>
            <summary>{f.q}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg></summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
      {!only && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />}
    </Section>
  )
}
