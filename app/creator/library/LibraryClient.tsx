'use client'

// Content Creator — the design library: what other people offer (free or for credits) and our own
// presets, every one as a live preview. Anybody can look around; getting one needs an account.
import { useEffect, useRef, useState } from 'react'
import { SORTS, type SortBy } from '@/lib/creator/market'
import { DESIGN_CATEGORIES, type Design, type DesignCategory } from '@/lib/creator/model'
import { creatorCopy } from '../copy'
import { designCopy, presetWords } from '../copy-design'
import { DesignCard } from '../designs/DesignsClient'
import { api } from '../designs/useAssets'
import { ListingDialog, Price, type Listing } from './ListingDialog'

type Lang = 'cs' | 'en'
type Preset = Pick<Design, 'name' | 'description' | 'tone' | 'kit'> & { id: string }

export function LibraryClient({ lang, signedIn, open, presets }: { lang: Lang; signedIn: boolean; open: string | null; presets: Preset[] }) {
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<DesignCategory | ''>('')
  const [sort, setSort] = useState<SortBy>('uses')
  const [free, setFree] = useState(false)
  const [res, setRes] = useState<{ items: Listing[]; more: boolean; page: number } | null>(null)
  const [shown, setShown] = useState<string | null>(open)
  const run = useRef(0)
  const filtered = !!(q.trim() || category || free)

  const read = async (page: number) => {
    const mine = ++run.current
    const r = await api<{ items: Listing[]; more: boolean }>(`/api/creator/library?${new URLSearchParams({ q, sort, page: String(page), ...(category ? { category } : {}), ...(free ? { free: '1' } : {}) })}`)
    if (mine !== run.current) return
    setRes((was) => ({ items: [...(page && was ? was.items : []), ...(r.ok ? r.data.items : [])], more: r.ok && r.data.more, page }))
  }
  useEffect(() => {
    const id = setTimeout(() => read(0), 250)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` is these four values
  }, [q, category, sort, free])

  function show(id: string | null) {
    setShown(id)
    history.replaceState(null, '', id ? `?d=${id}` : location.pathname)
  }

  return (
    <div className="cr-lib">
      <div className="cr-find">
        <input className="cr-field" type="search" aria-label={d.search} placeholder={d.search} value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
        <select className="cr-field" aria-label={t.dCategory} value={category} onChange={(e) => setCategory(e.target.value as DesignCategory | '')}>
          <option value="">{d.all}</option>
          {DESIGN_CATEGORIES.map((c) => <option key={c} value={c}>{t.cats[c]}</option>)}
        </select>
        <select className="cr-field" aria-label={d.sort} value={sort} onChange={(e) => setSort(e.target.value as SortBy)}>{SORTS.map((s) => <option key={s} value={s}>{d.sorts[s]}</option>)}</select>
        <div className="cr-seg"><label data-on={free || undefined}><input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />{d.onlyFree}</label></div>
      </div>

      <div className="cr-lib-h"><h2>{d.byPeople}</h2></div>
      {res && res.items.length === 0 && (
        <div className="cr-none"><p>{filtered ? d.lNothing : d.lEmpty}</p>{!filtered && <a className="cm-pill sm" href="/creator/designs">{d.lOffer}</a>}</div>
      )}
      <ul className="cr-cards" aria-busy={!res}>
        {res?.items.map((x) => (
          <DesignCard key={x.id} design={x} lang={lang} meta={<p className="cr-meta">{d.by}: {x.author}{x.rating !== null ? ` · ★ ${x.rating}` : ''} · {x.uses} {d.usesN}</p>}>
            <div className="cr-actions">
              <Price item={x} d={d} lang={lang} />
              <button type="button" className="cm-pill plain sm" onClick={() => show(x.id)}>{d.details}</button>
            </div>
          </DesignCard>
        ))}
      </ul>
      {res?.more && <div className="cr-actions"><button type="button" className="cm-pill plain sm" onClick={() => read(res.page + 1)}>{d.more}</button></div>}

      {!filtered && (
        <>
          <div className="cr-lib-h"><h2>{d.fromAssetra}</h2></div>
          <ul className="cr-cards">
            {presets.map((x) => (
              <DesignCard key={x.id} design={{ ...x, name: presetWords(d, x)[0], assets: {} }} lang={lang} meta={<p className="cr-meta">{presetWords(d, x)[1]}</p>}>
                <div className="cr-actions"><b className="cr-tag free">{d.free}</b><a className="cm-pill plain sm" href={`/creator?make=1&design=${x.id}`}>{t.dUse}</a></div>
              </DesignCard>
            ))}
          </ul>
        </>
      )}
      {shown && <ListingDialog key={shown} id={shown} lang={lang} signedIn={signedIn} first={res?.items.find((x) => x.id === shown) ?? null} onClose={() => show(null)} onChange={(x) => setRes((was) => was && { ...was, items: was.items.map((i) => (i.id === x.id ? x : i)) })} />}
    </div>
  )
}
