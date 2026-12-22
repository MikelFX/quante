'use client'

// Content Creator studio: upload → intent → format + design → the price from /api/creator/quote →
// Create. While somebody fills the form, our studio scene next to it plays the picked design on their
// own upload; an open piece takes the whole page (JobPanel). Uploads go straight to storage through a
// signed URL (no Vercel body limit), then the server checks the bytes (/api/creator/upload/confirm).
// `initialLike` = „another one like this“: the form opens the way that earlier piece was made.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CreatorResults } from '@/lib/creator/ad'
import { appHref } from '@/lib/domains'
import { CREATOR_FORMATS, FORMAT_IDS, INPUT_LIMITS, SAME_LOOK, type FormatId, type OutputKind } from '@/lib/creator/model'
import { creatorCopy, creditWord, creditsOf } from './copy'
import { adsCopy, numbersLine } from './copy-ads'
import { designCopy, fill, presetWords } from './copy-design'
import type { SavedDesign } from './drafts'
import { api } from './designs/useAssets'
import { DesignStrip, type PickDesign } from './DesignStrip'
import { serverText } from './errors'
import { JobPanel, when } from './JobPanel'
import type { Listing } from './library/ListingDialog'
import { BACKDROPS } from './samples'
import { Stage } from './Stage'

type Lang = 'cs' | 'en'
type FileState = { key: string; name: string; type: string; kind: 'video' | 'image' | 'file'; status: 'uploading' | 'checking' | 'ready' | 'error'; path?: string; preview?: string; error?: string; duration?: number }
interface HistoryRow { id: string; rootId: string; versions: number; status: string; format: FormatId; kind: OutputKind; intent: string; designName: string | null; ad: boolean; thumb: string | null; keepUntil: string | null }
/** GET /api/creator/jobs/[id]/like */
interface Like {
  id: string; format: FormatId; kind: OutputKind; seconds: number; slides: number; language: 'cs' | 'en' | 'sk' | 'de'; intent: string
  design: Pick<PickDesign, 'name' | 'kit' | 'assets' | 'fee'> | null
  files: { path: string; kind: 'video' | 'image' | 'file'; mime: string; duration: number | null; url: string | null }[]
}

const kindOf = (type: string): FileState['kind'] | null =>
  (INPUT_LIMITS.video.mimes as readonly string[]).includes(type) ? 'video' : (INPUT_LIMITS.image.mimes as readonly string[]).includes(type) ? 'image' : (INPUT_LIMITS.file.mimes as readonly string[]).includes(type) ? 'file' : null

export function CreatorStudio({ lang, signedIn, initialJob, initialDesign, initialShare, initialLike }: { lang: Lang; signedIn: boolean; initialJob: string | null; initialDesign: string | null; initialShare: string | null; initialLike: string | null }) {
  const t = creatorCopy(lang)
  const a = adsCopy(lang)
  const [files, setFiles] = useState<FileState[]>([])
  const [intent, setIntent] = useState('')
  const [format, setFormat] = useState<FormatId>('reel')
  const [kind, setKind] = useState<OutputKind>('video')
  const [seconds, setSeconds] = useState(CREATOR_FORMATS.reel.seconds.def)
  const [slides, setSlides] = useState(CREATOR_FORMATS.carousel.slides.def)
  const [saved, setDesigns] = useState<PickDesign[]>([])
  const [like, setLike] = useState<Like | null>(null)
  const [design, setDesign] = useState<string>(initialDesign ?? (initialShare ? `share:${initialShare}` : ''))
  const [captionLang, setCaptionLang] = useState<'cs' | 'en' | 'sk' | 'de'>(lang)
  const [consent, setConsent] = useState(false)
  const [quote, setQuote] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; buy?: boolean } | null>(null)
  const [jobId, setJobId] = useState<string | null>(signedIn ? initialJob : null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [results, setResults] = useState<CreatorResults | null>(null)
  const [drag, setDrag] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const fmt = CREATOR_FORMATS[format]
  const hasVideo = files.some((f) => f.kind === 'video')
  const ready = files.length > 0 && files.every((f) => f.status === 'ready') && files.some((f) => f.kind !== 'file')
  const designs = useMemo(() => (like?.design ? [{ ...like.design, key: SAME_LOOK, name: a.sameLook, from: like.design.name || a.fromEarlier }, ...saved] : saved), [like, saved, a])
  const picked = designs.find((x) => x.key === design)
  const fee = picked?.fee ?? 0
  const shot = files.find((f) => f.preview && f.status !== 'error')
  const src = shot?.preview
  const moving = shot?.kind === 'video'
  const bg = useMemo(() => (src ? { src, video: moving } : BACKDROPS[0]), [src, moving])

  // The format decides which outputs exist; keep the picked values inside its limits.
  function pickFormat(id: FormatId) {
    const f = CREATOR_FORMATS[id]
    setFormat(id)
    if (!f.kinds.includes(kind)) setKind(f.kinds[0])
    if (f.seconds.max) setSeconds((s) => Math.min(f.seconds.max, Math.max(f.seconds.min, s)))
  }

  useEffect(() => {
    if (!signedIn) return
    const id = setTimeout(async () => {
      const r = await api<{ credits: number }>('/api/creator/quote', 'POST', { step: 'create', format, kind, seconds, slides, hasVideo })
      setQuote(r.ok ? r.data.credits : null)
    }, 200)
    return () => clearTimeout(id)
  }, [signedIn, format, kind, seconds, slides, hasVideo])

  const loadHistory = useCallback(async () => {
    const r = await api<{ items: HistoryRow[] }>('/api/creator/jobs')
    if (!r.ok) return
    setHistory(r.data.items)
    if (!r.data.items.some((x) => x.ad)) return
    const brought = await api<CreatorResults>('/api/creator/results')
    if (brought.ok) setResults(brought.data)
  }, [])

  // The earlier piece's own settings, look and (while they are kept) its uploads.
  useEffect(() => {
    if (!signedIn || !initialLike) return
    api<Like>(`/api/creator/jobs/${encodeURIComponent(initialLike)}/like`).then((r) => {
      if (!r.ok) { setError({ text: t.error }); return }
      const x = r.data
      setLike(x)
      setFormat(x.format); setKind(x.kind); setCaptionLang(x.language); setIntent(x.intent)
      if (x.kind === 'video') setSeconds(x.seconds)
      if (x.format === 'carousel') setSlides(x.slides)
      if (x.design) setDesign(SAME_LOOK)
      setFiles(x.files.map((f) => ({ key: f.path, name: `${f.kind === 'video' ? t.video : f.kind === 'image' ? t.photo : 'PDF'}`, type: f.mime, kind: f.kind, status: 'ready', path: f.path, preview: f.kind === 'file' ? undefined : f.url ?? undefined, duration: f.duration ?? undefined })))
    })
  }, [signedIn, initialLike, t])

  function forgetLike() {
    setLike(null); setDesign((was) => (was === SAME_LOOK ? '' : was))
    window.history.replaceState(null, '', '?make=1')
  }

  useEffect(() => {
    if (!signedIn) return
    const own = (x: SavedDesign, key: string, from: string): PickDesign => ({ key, name: x.name, from, kit: x.kit, assets: x.assets, fee: 0 })
    Promise.all([
      api<{ own: SavedDesign[]; presets: SavedDesign[] }>('/api/creator/designs'),
      api<{ items: Listing[] }>('/api/creator/library?mine=1'),
      initialShare ? api<{ design: SavedDesign }>(`/api/creator/designs/shared/${encodeURIComponent(initialShare)}`) : null,
      initialDesign?.startsWith('lib:') ? api<{ item: Listing }>(`/api/creator/library/${encodeURIComponent(initialDesign.slice(4))}`) : null,
    ]).then(([mine, lib, shared, one]) => {
      const bought = lib.ok ? lib.data.items : []
      // The author's own listing is usable too, but it is not among the designs one has got.
      if (one?.ok && (one.data.item.own || one.data.item.has) && !bought.some((x) => x.id === one.data.item.id)) bought.unshift(one.data.item)
      const list = [
        ...(shared?.ok ? [own(shared.data.design, `share:${initialShare}`, t.dShared)] : []),
        ...(mine.ok ? mine.data.own.map((x) => own(x, x.id, t.myDesigns)) : []),
        ...bought.map((x): PickDesign => ({ key: `lib:${x.id}`, name: x.name, from: t.libraryDesigns, kit: x.kit, assets: x.assets, fee: x.priceType === 'per_use' && !x.own ? x.price : 0 })),
        ...(mine.ok ? mine.data.presets.map((x) => own({ ...x, name: presetWords(designCopy(lang), x)[0] }, x.id, t.presets)) : []),
      ]
      setDesigns(list)
      setDesign((was) => (was === SAME_LOOK || list.some((x) => x.key === was) ? was : ''))
    })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on mount; the state is set after the fetch resolves
    loadHistory()
  }, [signedIn, loadHistory, initialShare, initialDesign, t, lang])

  function open(id: string | null) {
    setJobId(id)
    window.history.replaceState(null, '', id ? `?job=${id}` : '?make=1')
    window.scrollTo({ top: 0 })
    loadHistory()
  }

  async function addFiles(list: FileList | File[]) {
    setError(null)
    const room = INPUT_LIMITS.perJob - files.length
    await Promise.all(Array.from(list).slice(0, Math.max(0, room)).map(async (file) => {
      const k = kindOf(file.type)
      const key = `${Date.now()}-${Math.random()}`
      if (!k) { setFiles((fs) => [...fs, { key, name: file.name, type: file.type, kind: 'file', status: 'error', error: t.dropHint }]); return }
      const preview = k === 'file' ? undefined : URL.createObjectURL(file)
      setFiles((fs) => [...fs, { key, name: file.name, type: file.type, kind: k, status: 'uploading', preview }])
      const patch = (p: Partial<FileState>) => setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, ...p } : f)))
      const start = await api<{ path: string; uploadUrl: string }>('/api/creator/upload', 'POST', { type: file.type, size: file.size })
      if (!start.ok) { patch({ status: 'error', error: serverText(lang, start.error) ?? t.error }); return }
      const put = await fetch(start.data.uploadUrl, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file }).catch(() => null)
      if (!put?.ok) { patch({ status: 'error', error: t.error }); return }
      patch({ status: 'checking' })
      const done = await api<{ path: string; duration?: number }>('/api/creator/upload/confirm', 'POST', { path: start.data.path })
      patch(done.ok ? { status: 'ready', path: done.data.path, duration: done.data.duration } : { status: 'error', error: serverText(lang, done.error) ?? t.error })
    }))
  }

  function removeFile(key: string) {
    const f = files.find((x) => x.key === key)
    if (f?.preview?.startsWith('blob:')) URL.revokeObjectURL(f.preview)
    setFiles((fs) => fs.filter((x) => x.key !== key))
  }

  async function create() {
    if (!ready || !consent || intent.trim().length < 3) { setError({ text: t.fillIn }); return }
    setBusy(true); setError(null)
    const designRef = design.startsWith('share:') ? { shareToken: design.slice(6) } : design ? { designId: design } : {}
    const r = await api<{ jobId: string }>('/api/creator/jobs', 'POST', {
      inputs: files.filter((f) => f.status === 'ready').map((f) => f.path), intent, format, kind, seconds, slides, language: captionLang, consent, ...designRef, ...(like ? { like: like.id } : {}),
    })
    setBusy(false)
    if (!r.ok) {
      setError(r.code === 'insufficient_credits' ? { text: t.insufficient, buy: true } : { text: r.code === 'not_ready' ? t.notReady : serverText(lang, r.error) ?? t.error })
      return
    }
    open(r.data.jobId)
  }

  const brought = (rootId: string) => {
    const x = results?.pieces.find((p) => p.rootId === rootId)?.numbers
    return x && (x.visits || x.orders) ? `${a.tag}: ${numbersLine(x, lang)}` : a.tag
  }

  if (jobId) return <JobPanel key={jobId} id={jobId} lang={lang} onOpen={open} onNew={() => open(null)} aside={<Stage lang={lang} kit={picked?.kit} assets={picked?.assets} name={picked?.name} bg={bg} />} />

  return (
    <>
      <div className="cr-grid">
        <div>
          <header className="cr-head">
            <h1>{t.title}</h1>
            <p>{t.lead}</p>
          </header>
          {!signedIn ? (
            <section className="cr-card cr-signin">
              <p>{t.signInNote}</p>
              <a className="cm-pill" href={appHref(`/login?redirect_url=${encodeURIComponent('/creator?make=1')}`)}>{t.signIn}</a>
              <a className="cr-link" href="/creator/library">{t.moreDesigns}</a>
            </section>
          ) : (
            <section className="cr-card cr-compose" aria-label={t.intent}>
              {like && (
                <div className="cr-like">
                  <p><b>{a.likeTitle}</b> {a.likeNote}{like.files.length ? '' : ` ${a.likeNoFiles}`}</p>
                  <button type="button" className="cr-link" onClick={forgetLike}>{a.likeStop}</button>
                </div>
              )}
              <div
                className={`cr-drop${drag ? ' on' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
              >
                <p className="cr-drop-t">{t.drop}</p>
                <button type="button" className="cm-pill plain sm" onClick={() => inputRef.current?.click()} disabled={files.length >= INPUT_LIMITS.perJob}>{t.dropOr}</button>
                <input ref={inputRef} type="file" hidden multiple aria-label={t.drop} accept={[...INPUT_LIMITS.video.mimes, ...INPUT_LIMITS.image.mimes, ...INPUT_LIMITS.file.mimes].join(',')} onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }} />
                <p className="cr-hint">{t.dropHint}</p>
              </div>
              {files.length > 0 && (
                <ul className="cr-files">
                  {files.map((f) => (
                    <li key={f.key} data-status={f.status}>
                      {f.kind === 'video' && f.preview ? <video src={f.preview} muted playsInline preload="metadata" /> : f.kind === 'image' && f.preview ? <img src={f.preview} alt="" /> : <span className="cr-pdf">PDF</span>}
                      <span className="cr-fname">{f.name}</span>
                      <span className="cr-fstat" role="status">{f.status === 'uploading' ? t.uploading : f.status === 'checking' ? t.checking : f.status === 'error' ? f.error : '✓'}</span>
                      <button type="button" onClick={() => removeFile(f.key)} aria-label={`${t.remove}: ${f.name}`}>×</button>
                    </li>
                  ))}
                </ul>
              )}

              <label className="cr-label" htmlFor="cr-intent">{t.intent}</label>
              <textarea id="cr-intent" className="cr-field" rows={3} maxLength={1500} value={intent} onChange={(e) => setIntent(e.target.value)} placeholder={t.intentPh} />

              <DesignStrip lang={lang} list={designs} value={design} onChange={setDesign} />

              <fieldset className="cr-set">
                <legend className="cr-label">{t.format}</legend>
                <div className="cr-formats">
                  {FORMAT_IDS.map((id) => {
                    const f = CREATOR_FORMATS[id]
                    return (
                      <label key={id} className="cr-fmt" data-on={format === id || undefined}>
                        <input type="radio" name="cr-format" value={id} checked={format === id} onChange={() => pickFormat(id)} />
                        <i style={{ aspectRatio: `${f.width} / ${f.height}` }} aria-hidden />
                        <b>{t.formats[id][0]}</b>
                        <small>{t.formats[id][1]}</small>
                      </label>
                    )
                  })}
                </div>
              </fieldset>

              <div className="cr-row">
                {fmt.kinds.length > 1 && (
                  <fieldset className="cr-set">
                    <legend className="cr-label">{t.kind}</legend>
                    <div className="cr-seg">
                      {fmt.kinds.map((k) => <label key={k} data-on={kind === k || undefined}><input type="radio" name="cr-kind" checked={kind === k} onChange={() => setKind(k)} />{k === 'video' ? t.video : t.photo}</label>)}
                    </div>
                  </fieldset>
                )}
                {kind === 'video' && fmt.seconds.max > 0 && (
                  <div className="cr-set">
                    <label className="cr-label" htmlFor="cr-sec">{t.length}: {seconds} {t.seconds}</label>
                    <input id="cr-sec" type="range" min={fmt.seconds.min} max={fmt.seconds.max} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} />
                  </div>
                )}
                {format === 'carousel' && (
                  <div className="cr-set">
                    <label className="cr-label" htmlFor="cr-slides">{t.slides}: {slides}</label>
                    <input id="cr-slides" type="range" min={fmt.slides.min} max={fmt.slides.max} value={slides} onChange={(e) => setSlides(Number(e.target.value))} />
                  </div>
                )}
                <div className="cr-set">
                  <label className="cr-label" htmlFor="cr-lang">{t.language}</label>
                  <select id="cr-lang" className="cr-field" value={captionLang} onChange={(e) => setCaptionLang(e.target.value as typeof captionLang)}>
                    {(['cs', 'en', 'sk', 'de'] as const).map((l) => <option key={l} value={l}>{t.langs[l]}</option>)}
                  </select>
                </div>
              </div>

              <label className="cr-consent">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>{t.consent}</span>
              </label>

              <div className="cr-go">
                <p className="cr-price" aria-live="polite">
                  {quote != null && <><span>{t.price}</span> <b>{quote + fee}</b> {creditWord(quote + fee, lang)}</>}
                  <small>{quote != null && fee > 0 ? `${fill(t.designFee, { c: creditsOf(fee, lang) })} ` : ''}{t.priceNote}</small>
                </p>
                <button type="button" className="cm-pill" onClick={create} disabled={busy || !ready || !consent || intent.trim().length < 3}>{t.create}</button>
              </div>
              {error && <p className="cr-error" role="alert">{error.text} {error.buy && <a href={appHref('/billing')}>{t.buyCredits}</a>}</p>}
            </section>
          )}
        </div>
        <div className="cr-side"><Stage lang={lang} kit={picked?.kit} assets={picked?.assets} name={picked?.name} format={format} video={kind === 'video'} bg={bg} /></div>
      </div>

      {history.length > 0 && (
        <section className="cr-history" aria-labelledby="cr-hist">
          <h2 id="cr-hist">{t.history}</h2>
          <ul>
            {history.map((h) => (
              <li key={h.rootId}>
                <button type="button" onClick={() => open(h.id)}>
                  {h.thumb ? <img src={h.thumb} alt="" /> : <span className="cr-thumb" data-status={h.status} aria-hidden />}
                  <span><b>{t.formats[h.format][0]}</b> · {t.status[h.status as keyof typeof t.status] ?? h.status}{h.versions > 1 ? ` · ${h.versions}×` : ''}
                    <small>{h.intent}</small>
                    {h.ad && <small className="cr-adline">{brought(h.rootId)}</small>}
                    {h.status === 'completed' && (h.keepUntil || !h.ad) && <small>{h.keepUntil ? fill(t.keepShort, { when: when(h.keepUntil, lang) }) : t.goneShort}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
