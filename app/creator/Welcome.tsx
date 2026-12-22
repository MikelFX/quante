// Content Creator — what somebody without an account sees: what it is, one button straight into the
// editor, and the studio scene with a design playing in it.
import { appHref } from '@/lib/domains'
import { creatorCopy } from './copy'
import { Stage } from './Stage'
import { stockUrl } from '@/lib/creator/stock'

const PICTURES = ['s-tag', 's-flower', 's-sparkles', 's-bag']

export function Welcome({ lang }: { lang: 'cs' | 'en' }) {
  const t = creatorCopy(lang)
  return (
    <>
    <div className="cr-grid cr-hello">
      <div>
        <header className="cr-head">
          <h1>{t.wTitle} <em>{t.wTitleEm}</em></h1>
          <p>{t.wLead}</p>
        </header>
        <p className="cr-actions"><a className="cm-pill" href="/creator?start=1">{t.wStart}</a><a className="cr-link" href={appHref(`/login?redirect_url=${encodeURIComponent('/creator')}`)}>{t.wSignIn}</a></p>
        <p className="cr-hint">{t.wNote}</p>
      </div>
      <div className="cr-side"><Stage lang={lang} /></div>
    </div>
    <ul className="cr-can">{t.wCan.map(([b, words], i) => <li key={b}><img src={stockUrl(PICTURES[i])} width={96} height={96} alt="" loading="lazy" /><h2>{b}</h2><p>{words}</p></li>)}</ul>
    </>
  )
}
