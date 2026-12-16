import type { ReactNode } from 'react'
import { InView, SectionLabel, SectionTitle, Todo } from '@ad/ui'
import { legalFacts, type LegalDocument } from '@/content/assetra/legal'
import { L, t } from '@/content/assetra/i18n'
import { webLang } from '@/lib/web-lang'

/**
 * A company document from content/assetra/legal.ts. Unknown facts render as visible
 * [placeholders] (never invented); `{{_…}}` blanks of the sample contract render as fill-in lines.
 */
function fill(text: string): ReactNode[] {
  return text.split(/(\{\{[^}]+\}\})/g).map((part, i) => {
    const m = part.match(/^\{\{([?_]?)([^}]+)\}\}$/)
    if (!m) return part
    const [, kind, key] = m
    if (kind === '_') return <span key={i} className="doc-blank">{key}</span>
    if (kind === '?') return <Todo key={i}>[{t(key)}]</Todo>
    const fact = legalFacts[key]
    return fact?.value ?? <Todo key={i}>[{t(fact?.label ?? key)}]</Todo>
  })
}

/** Outside Czech the page is a translation and says so: the Czech text is the binding one. */
export function LegalDoc({ doc: d0 }: { doc: LegalDocument }) {
  const lang = webLang()
  const doc = L(d0)
  return (
    <InView className="doc-page" initial>
      <div className="w">
        <SectionLabel num="§">{t('Dokumenty')}</SectionLabel>
        <SectionTitle as="h1">{doc.title}</SectionTitle>
        <p className="sub">{doc.lead}</p>
        {lang !== 'cs' && (
          <p className="doc-meta doc-binding" lang={lang}>
            {t('Toto je překlad. Závazné je české znění')}{' '}
            <a href={`/${d0.slug}?lang=cs`} hrefLang="cs" lang="cs">{d0.title}</a>.
          </p>
        )}
        <article className="doc-body doc-legal glass rv">
          {doc.effective && <p className="doc-meta">{t('Účinné od')} {fill(doc.effective)}</p>}
          {doc.sections.map((s, i) => (
            <section key={s.h} id={d0.sections[i]?.id}>
              <h2>{doc.signatures ? s.h : `${i + 1}. ${s.h}`}</h2>
              {s.p?.map((t, j) => <p key={j}>{fill(t)}</p>)}
              {s.ol && <ol>{s.ol.map((t, j) => <li key={j}>{fill(t)}</li>)}</ol>}
              {s.ul && <ul>{s.ul.map((t, j) => <li key={j}>{fill(t)}</li>)}</ul>}
              {s.after?.map((t, j) => <p key={j}>{fill(t)}</p>)}
            </section>
          ))}
          {doc.signatures && (
            <div className="doc-signs">
              <div><span className="doc-blank">{t('místo, datum')}</span><span className="doc-line" /><b>{t('Poskytovatel')}</b></div>
              <div><span className="doc-blank">{t('místo, datum')}</span><span className="doc-line" /><b>{t('Objednatel')}</b></div>
            </div>
          )}
        </article>
      </div>
    </InView>
  )
}
