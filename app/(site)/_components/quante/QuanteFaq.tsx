import { InView, SectionLabel, SectionTitle } from '@ad/ui'
import type { Locale } from '@/content/assetra/modules'
import { faqJsonLd, homeFaq } from '@/content/assetra/quante-faq'

// „Časté otázky“ on the overview, right above the closing call to action (owner 2026-12-21: „FAQ dolů
// na hlavní stránku… zachytí lidi, kteří ceník nikdy neotevřou“). Six questions from the one FAQ source
// (content/assetra/quante-faq.ts: credits, subscription, failed builds, the code, hosting, domains);
// the FAQPage JSON-LD is printed here once, from the same six — never a second copy on the page.
const COPY = {
  cs: { lbl: 'Otázky', title: 'Co lidé chtějí vědět předem' },
  en: { lbl: 'Questions', title: 'What people ask before they start' },
  de: { lbl: 'Fragen', title: 'Was man vorher wissen will' },
  ru: { lbl: 'Вопросы', title: 'О чём спрашивают перед стартом' },
} as const

export function QuanteFaq({ locale = 'cs', num }: { locale?: Locale; num: string }) {
  const c = COPY[locale]
  const faq = homeFaq(locale)
  return (
    <InView className="sec qov q-faq" id="otazky">
      <div className="w">
        <SectionLabel num={num}>{c.lbl}</SectionLabel>
        <SectionTitle liquid={false}>{c.title}</SectionTitle>
        <div className="pzf q-faq-list">
          {faq.map((f) => (
            <details key={f.id} id={f.id}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd(faq) }} />
      </div>
    </InView>
  )
}
