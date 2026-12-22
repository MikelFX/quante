// Content Creator — what somebody without an account sees: what it is, one button straight into the
// editor, and the studio scene with a design playing in it.
import { appHref } from '@/lib/domains'
import { creatorCopy } from './copy'
import { Stage } from './Stage'

export function Welcome({ lang }: { lang: 'cs' | 'en' }) {
  const t = creatorCopy(lang)
  return (
    <div className="cr-grid cr-hello">
      <div>
        <header className="cr-head">
          <h1>{t.wTitle} <em>{t.wTitleEm}</em></h1>
          <p>{t.wLead}</p>
        </header>
        <p className="cr-actions"><a className="cm-pill" href="/creator?start=1">{t.wStart}</a><a className="cr-link" href={appHref(`/login?redirect_url=${encodeURIComponent('/creator')}`)}>{t.wSignIn}</a></p>
        <p className="cr-hint">{t.wNote}</p>
        <ul className="cr-can">{t.wCan.map(([b, words]) => <li key={b}><b>{b}</b><span>{words}</span></li>)}</ul>
      </div>
      <div className="cr-side"><Stage lang={lang} /></div>
    </div>
  )
}
