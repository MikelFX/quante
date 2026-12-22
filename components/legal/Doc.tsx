// The frame of a legal text (Terms, Privacy, Cookies, Refunds) in the cream look (CLAUDE.md §13zzd):
// a serif title, when it applies, a list of its parts to jump to, and the text itself in one column.
// Styles: ./doc.css. The words belong to the pages; here is only the layout.
import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import './doc.css'

type PartProps = { title: string; children: ReactNode }

/** One part of the text; its heading is a target for the list of parts. */
export function Part({ title, children }: PartProps) {
  return (
    <section id={partId(title)}>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

/** "4. Prices, credits and billing" → "part-4". */
const partId = (title: string) => `part-${title.split('.')[0]}`

const parts = (node: ReactNode): ReactElement<PartProps>[] => Children.toArray(node).flatMap((c) => {
  if (!isValidElement<{ children?: ReactNode }>(c)) return []
  if (c.type === Fragment) return parts(c.props.children)
  return c.type === Part ? [c as ReactElement<PartProps>] : []
})

export function LegalPage({ title, meta, lang = 'en', contents = 'What is inside', aside, children }: { title: string; meta: ReactNode; lang?: string; contents?: string; aside?: ReactNode; children: ReactNode }) {
  const list = parts(children)
  return (
    <article className="ldoc" lang={lang}>
      <header>
        <h1 className="q-h1">{title}</h1>
        <p>{meta}</p>
        {aside}
      </header>
      <nav aria-label={contents}>
        <ol>{list.map((p) => <li key={p.props.title}><a href={`#${partId(p.props.title)}`}>{p.props.title}</a></li>)}</ol>
      </nav>
      <div className="ldoc-text">{children}</div>
    </article>
  )
}
