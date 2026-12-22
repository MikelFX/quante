'use client'

// Content Creator studio: upload → intent → format + design → the price from /api/creator/quote →
// Create → progress (reading, prompt, creating, checking) → the result with cover, caption, prompt,
// versions, a new version from a short wish or an edited prompt, and the 1080p final of a video.
// Uploads go straight to storage through a signed URL (no Vercel body limit), then the server
// checks the bytes (/api/creator/upload/confirm).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { appHref } from '@/lib/domains'
import { CREATOR_FORMATS, FORMAT_IDS, INPUT_LIMITS, type FormatId, type OutputKind } from '@/lib/creator/model'
import { creatorCopy } from './copy'

type Lang = 'cs' | 'en'
type FileState = { key: string; name: string; type: string; kind: 'video' | 'image' | 'file'; status: 'uploading' | 'checking' | 'ready' | 'error'; path?: string; preview?: string; error?: string; duration?: number }
interface DesignOpt { id: string; name: string; preset: boolean; own: boolean; language: string }
interface JobView {
  id: string; rootId: string; version: number; step: string; status: string; format: FormatId; kind: OutputKind; seconds: number; slides: number
  intent: string; instruction: string | null; designName: string | null; designId: string | null
  analysis: { summary?: string; palette?: string; typography?: string; pace?: string } | null
  prompt: string | null; caption: string | null; hashtags: string[]; credits: number; error: string | null; retried: boolean
  media: string[]; cover: string | null; quality: string | null; mime: string | null; hasVideoInput: boolean; finalUntil: string | null; createdAt: string
}
interface VersionRow { id: string; version: number; step: string; status: string; instruction: string | null }
interface HistoryRow { id: string; rootId: string; versions: number; status: string; format: FormatId; kind: OutputKind; intent: string; designName: string | null; thumb: string | null }

const OPEN = ['queued', 'analyzing', 'generating', 'checking']
const kindOf = (type: string): FileState['kind'] | null =>
  (INPUT_LIMITS.video.mimes as readonly string[]).includes(type) ? 'video' : (INPUT_LIMITS.image.mimes as readonly string[]).includes(type) ? 'image' : (INPUT_LIMITS.file.mimes as readonly string[]).includes(type) ? 'file' : null

async function postJson<T>(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string; code?: string } }> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

export function CreatorStudio({ lang, signedIn, initialJob, initialDesign, initialShare }: { lang: Lang; signedIn: boolean; initialJob: string | null; initialDesign: string | null; initialShare: string | null }) {
  const t = creatorCopy(lang)
  const [files, setFiles] = useState<FileState[]>([])
  const [intent, setIntent] = useState('')
  const [format, setFormat] = useState<FormatId>('reel')
  const [kind, setKind] = useState<OutputKind>('video')
  const [seconds, setSeconds] = useState(CREATOR_FORMATS.reel.seconds.def)
  const [slides, setSlides] = useState(CREATOR_FORMATS.carousel.slides.def)
  const [designs, setDesigns] = useState<{ own: DesignOpt[]; presets: DesignOpt[] } | null>(null)
  const [design, setDesign] = useState<string>(initialDesign ?? (initialShare ? `share:${initialShare}` : ''))
  const [captionLang, setCaptionLang] = useState<'cs' | 'en' | 'sk' | 'de'>(lang)
  const [consent, setConsent] = useState(false)
  const [quote, setQuote] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; buy?: boolean } | null>(null)
  const [jobId, setJobId] = useState<string | null>(initialJob)
  const [history, setHistory] = useState<HistoryRow[] | null>(null)
  const [drag, setDrag] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const fmt = CREATOR_FORMATS[format]
  const hasVideo = files.some((f) => f.kind === 'video')
  const ready = files.length > 0 && files.every((f) => f.status === 'ready') && files.some((f) => f.kind !== 'file')

  // The format decides which outputs exist; keep the picked values inside its limits.
  function pickFormat(id: FormatId) {
    const f = CREATOR_FORMATS[id]
    setFormat(id)
    if (!f.kinds.includes(kind)) setKind(f.kinds[0])
    if (f.seconds.max) setSeconds((s) => Math.min(f.seconds.max, Math.max(f.seconds.min, s)))
  }

  useEffect(() => {
    const id = setTimeout(async () => {
      const r = await postJson<{ credits: number }>('/api/creator/quote', { step: 'create', format, kind, seconds, slides, hasVideo })
      setQuote(r.ok ? r.data.credits : null)
    }, 200)
    return () => clearTimeout(id)
  }, [format, kind, seconds, slides, hasVideo])

  const loadHistory = useCallback(async () => {
    if (!signedIn) return
    const res = await fetch('/api/creator/jobs').catch(() => null)
    const data = await res?.json().catch(() => null)
    setHistory(data?.items ?? [])
  }, [signedIn])

  useEffect(() => {
    if (!signedIn) return
    fetch('/api/creator/designs').then((r) => r.json()).then((d) => setDesigns({ own: d.own ?? [], presets: d.presets ?? [] })).catch(() => setDesigns({ own: [], presets: [] }))
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on mount; the state is set after the fetch resolves
    loadHistory()
  }, [signedIn, loadHistory])

  async function addFiles(list: FileList | File[]) {
    setError(null)
    const room = INPUT_LIMITS.perJob - files.length
    for (const file of Array.from(list).slice(0, Math.max(0, room))) {
      const k = kindOf(file.type)
      const key = `${Date.now()}-${Math.random()}`
      if (!k) { setFiles((fs) => [...fs, { key, name: file.name, type: file.type, kind: 'file', status: 'error', error: t.dropHint }]); continue }
      const preview = k === 'file' ? undefined : URL.createObjectURL(file)
      setFiles((fs) => [...fs, { key, name: file.name, type: file.type, kind: k, status: 'uploading', preview }])
      const patch = (p: Partial<FileState>) => setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, ...p } : f)))
      try {
        const start = await postJson<{ path: string; uploadUrl: string }>('/api/creator/upload', { type: file.type, size: file.size })
        if (!start.ok) { patch({ status: 'error', error: start.data.error ?? t.error }); continue }
        const put = await fetch(start.data.uploadUrl, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file })
        if (!put.ok) { patch({ status: 'error', error: t.error }); continue }
        patch({ status: 'checking' })
        const done = await postJson<{ path: string; duration?: number }>('/api/creator/upload/confirm', { path: start.data.path })
        if (!done.ok) { patch({ status: 'error', error: done.data.error ?? t.error }); continue }
        patch({ status: 'ready', path: done.data.path, duration: done.data.duration })
      } catch {
        patch({ status: 'error', error: t.error })
      }
    }
  }

  function removeFile(key: string) {
    setFiles((fs) => {
      const f = fs.find((x) => x.key === key)
      if (f?.preview) URL.revokeObjectURL(f.preview)
      return fs.filter((x) => x.key !== key)
    })
  }

  async function create() {
    if (!ready || !consent || intent.trim().length < 3) { setError({ text: t.fillIn }); return }
    setBusy(true); setError(null)
    const designRef = design.startsWith('share:') ? { shareToken: design.slice(6) } : design ? { designId: design } : {}
    const r = await postJson<{ jobId: string; credits: number; balance?: number }>('/api/creator/jobs', {
      inputs: files.filter((f) => f.status === 'ready').map((f) => f.path), intent, format, kind, seconds, slides, language: captionLang, consent, ...designRef,
    })
    setBusy(false)
    if (!r.ok) {
      setError({ text: r.data.code === 'insufficient_credits' ? t.insufficient : r.status === 503 ? t.notReady : r.data.error ?? t.error, buy: r.data.code === 'insufficient_credits' })
      return
    }
    setJobId(r.data.jobId)
    history && loadHistory()
    requestAnimationFrame(() => document.getElementById('cr-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  if (!signedIn) {
    return (
      <section className="cr-card cr-signin">
        <p>{t.signInNote}</p>
        <a className="cm-pill" href={appHref(`/login?redirect_url=${encodeURIComponent('/creator')}`)}>{t.signIn}</a>
      </section>
    )
  }

  return (
    <div className="cr-grid">
      <section className="cr-card cr-compose" aria-label={t.intent}>
        <div
          className={`cr-drop${drag ? ' on' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
        >
          <p className="cr-drop-t">{t.drop}</p>
          <button type="button" className="cm-pill plain sm" onClick={() => inputRef.current?.click()} disabled={files.length >= INPUT_LIMITS.perJob}>{t.dropOr}</button>
          <input ref={inputRef} type="file" hidden multiple accept={[...INPUT_LIMITS.video.mimes, ...INPUT_LIMITS.image.mimes, ...INPUT_LIMITS.file.mimes].join(',')} onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }} />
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
                {fmt.kinds.map((k) => (
                  <label key={k} data-on={kind === k || undefined}><input type="radio" name="cr-kind" checked={kind === k} onChange={() => setKind(k)} />{k === 'video' ? t.video : t.photo}</label>
                ))}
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
        </div>

        <div className="cr-row">
          <div className="cr-set">
            <label className="cr-label" htmlFor="cr-design">{t.design}</label>
            <select id="cr-design" className="cr-field" value={design} onChange={(e) => setDesign(e.target.value)}>
              <option value="">{t.noDesign}</option>
              {initialShare && <option value={`share:${initialShare}`}>{t.dShared}</option>}
              {designs?.own.length ? <optgroup label={t.myDesigns}>{designs.own.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup> : null}
              {designs?.presets.length ? <optgroup label={t.presets}>{designs.presets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup> : null}
            </select>
            <a className="cr-link" href="/creator/designs">{t.manageDesigns}</a>
          </div>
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
            {quote != null && <><span>{t.price}</span> <b>{quote}</b> {t.credits}</>}
            <small>{t.priceNote}</small>
          </p>
          <button type="button" className="cm-pill" onClick={create} disabled={busy || !ready || !consent || intent.trim().length < 3} aria-disabled={busy}>{t.create}</button>
        </div>
        {error && (
          <p className="cr-error" role="alert">{error.text} {error.buy && <a href={appHref('/billing')}>{t.buyCredits}</a>}</p>
        )}
      </section>

      <div id="cr-result" className="cr-side">
        {jobId ? <JobPanel key={jobId} id={jobId} lang={lang} onOpen={(id) => { setJobId(id); loadHistory() }} /> : (
          <section className="cr-card cr-history">
            <h2>{t.history}</h2>
            {history === null ? null : history.length === 0 ? <p className="cr-muted">{t.empty}</p> : (
              <ul>
                {history.map((h) => (
                  <li key={h.rootId}>
                    <button type="button" onClick={() => setJobId(h.id)}>
                      {h.thumb ? <img src={h.thumb} alt="" /> : <span className="cr-thumb" aria-hidden />}
                      <span><b>{t.formats[h.format][0]}</b>, {(t.status[h.status as keyof typeof t.status] ?? h.status).toLowerCase()}{h.versions > 1 ? ` (${h.versions}×)` : ''}<small>{h.intent}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

function JobPanel({ id, lang, onOpen }: { id: string; lang: Lang; onOpen: (id: string) => void }) {
  const t = creatorCopy(lang)
  const [job, setJob] = useState<JobView | null>(null)
  const [versions, setVersions] = useState<VersionRow[]>([])
  const [missing, setMissing] = useState(false)
  const [wish, setWish] = useState('')
  const [prompt, setPrompt] = useState<string | null>(null)
  const [prices, setPrices] = useState<{ iterate?: number; rerender?: number; final?: number }>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/creator/jobs/${id}`).catch(() => null)
    if (!res?.ok) { setMissing(true); return null }
    const d = await res.json()
    setJob(d.job); setVersions(d.versions ?? [])
    return d.job as JobView
  }, [id])

  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      const j = await load()
      if (!stop && j && OPEN.includes(j.status)) timer = setTimeout(tick, 4000)
    }
    tick()
    return () => { stop = true; clearTimeout(timer) }
  }, [load])

  useEffect(() => {
    if (!job || job.status !== 'completed') return
    const base = { format: job.format, kind: job.kind, seconds: job.seconds, slides: job.slides, hasVideo: job.hasVideoInput }
    Promise.all((['iterate', 'rerender', 'final'] as const).map((step) => postJson<{ credits: number }>('/api/creator/quote', { ...base, step })))
      .then(([a, b, c]) => setPrices({ iterate: a.data.credits, rerender: b.data.credits, final: c.data.credits }))
  }, [job])

  const stage = useMemo(() => (job ? { queued: 0, analyzing: job.step === 'rerender' || job.step === 'final' ? 2 : 0, generating: 2, checking: 3 }[job.status as 'queued'] ?? 4 : 0), [job])

  async function next(url: string, body: unknown) {
    setMsg(null)
    const r = await postJson<{ jobId: string }>(url, body)
    if (!r.ok) { setMsg(r.data.code === 'insufficient_credits' ? t.insufficient : r.data.error ?? t.error); return }
    setWish(''); setPrompt(null)
    onOpen(r.data.jobId)
  }

  function saveAsDesign() {
    if (!job) return
    const a = job.analysis ?? {}
    const style = [a.palette, a.typography, a.pace].filter(Boolean).join('. ')
    sessionStorage.setItem('creator:design:draft', JSON.stringify({ name: job.designName ? `${job.designName} 2` : t.formats[job.format][0], style, captionStyle: job.caption ? job.caption.slice(0, 200) : '' }))
    window.location.assign('/creator/designs?new=1')
  }

  if (missing) return <section className="cr-card"><p className="cr-error">{t.error}</p></section>
  if (!job) return <section className="cr-card cr-wait" aria-busy="true" />

  const open = OPEN.includes(job.status)
  const fmt = CREATOR_FORMATS[job.format]
  return (
    <section className="cr-card cr-job" aria-live="polite">
      <header className="cr-job-h">
        <h2>{t.formats[job.format][0]} <small>{t.version} {job.version}{job.quality === 'draft' ? ', 480p' : job.quality === 'final' ? ', 1080p' : ''}</small></h2>
        {job.designName && <span className="cr-tag">{job.designName}</span>}
      </header>

      {open && (
        <div className="cr-stages">
          <ol>{t.stages.map((s, i) => <li key={s} data-state={i < stage ? 'done' : i === stage ? 'now' : undefined}>{s}</li>)}</ol>
          <p className="cr-muted">{t.working}</p>
        </div>
      )}

      {job.status === 'failed' && (
        <p className="cr-error" role="alert">{t.failed}{job.error ? `: ${job.error}` : ''}. {t.refunded}</p>
      )}

      {job.status === 'completed' && (
        <>
          <div className="cr-media" style={{ '--ar': `${fmt.width} / ${fmt.height}` } as React.CSSProperties}>
            {job.kind === 'video' && job.media[0] ? (
              <video src={job.media[0]} poster={job.cover ?? undefined} controls playsInline />
            ) : (
              <div className="cr-slides">{job.media.map((m, i) => <img key={m} src={m} alt={`${t.photo} ${i + 1}`} />)}</div>
            )}
          </div>
          <div className="cr-actions">
            {job.media.map((m, i) => <a key={m} className="cm-pill plain sm" href={m} download>{t.download}{job.media.length > 1 ? ` ${i + 1}` : ''}</a>)}
            {job.cover && job.kind === 'video' && <a className="cm-pill plain sm" href={job.cover} download>{t.downloadCover}</a>}
            <button type="button" className="cm-pill plain sm" onClick={saveAsDesign}>{t.saveDesign}</button>
          </div>
          <p className="cr-ai">{t.aiNote}{job.retried ? ` ${t.retryNote}` : ''}</p>

          {job.caption && (
            <div className="cr-block">
              <div className="cr-block-h"><h3>{t.caption}</h3>
                <button type="button" className="cr-link" onClick={() => { navigator.clipboard.writeText(`${job.caption}${job.hashtags.length ? `\n\n${job.hashtags.join(' ')}` : ''}`); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? t.copied : t.copy}</button>
              </div>
              <p className="cr-caption">{job.caption}</p>
              {job.hashtags.length > 0 && <p className="cr-tags">{job.hashtags.join(' ')}</p>}
            </div>
          )}

          <div className="cr-block">
            <label className="cr-label" htmlFor="cr-wish">{t.iterate}</label>
            <div className="cr-inline">
              <input id="cr-wish" className="cr-field" value={wish} maxLength={500} onChange={(e) => setWish(e.target.value)} placeholder={t.iteratePh} />
              <button type="button" className="cm-pill sm" disabled={wish.trim().length < 2} onClick={() => next(`/api/creator/jobs/${job.id}/iterate`, { instruction: wish })}>
                {t.iterateGo}{prices.iterate != null ? ` (${prices.iterate} ${t.credits})` : ''}
              </button>
            </div>
          </div>

          {job.finalUntil && (
            <div className="cr-block cr-final">
              <p>{t.finalNote} <small>{t.finalUntil} {new Date(job.finalUntil).toLocaleDateString(lang === 'cs' ? 'cs-CZ' : 'en-GB')}</small></p>
              <button type="button" className="cm-pill sm" onClick={() => next(`/api/creator/jobs/${job.id}/final`, {})}>{t.final}{prices.final != null ? ` (${prices.final} ${t.credits})` : ''}</button>
            </div>
          )}
        </>
      )}

      {job.prompt && (
        <details className="cr-block cr-prompt">
          <summary>{t.prompt}</summary>
          {prompt === null ? (
            <>
              <pre>{job.prompt}</pre>
              {job.status === 'completed' && job.step !== 'final' && <button type="button" className="cr-link" onClick={() => setPrompt(job.prompt)}>{t.editPrompt}</button>}
            </>
          ) : (
            <>
              <textarea className="cr-field" rows={14} maxLength={6000} value={prompt} onChange={(e) => setPrompt(e.target.value)} aria-label={t.prompt} />
              <div className="cr-inline">
                <button type="button" className="cm-pill sm" onClick={() => next(`/api/creator/jobs/${job.id}/iterate`, { prompt })}>{t.rerender}{prices.rerender != null ? ` (${prices.rerender} ${t.credits})` : ''}</button>
                <button type="button" className="cr-link" onClick={() => setPrompt(null)}>{t.dCancel}</button>
              </div>
            </>
          )}
        </details>
      )}

      {versions.length > 1 && (
        <div className="cr-block">
          <h3>{t.versions}</h3>
          <ol className="cr-versions">
            {versions.map((v) => (
              <li key={v.id}>
                <button type="button" aria-current={v.id === job.id ? 'true' : undefined} onClick={() => onOpen(v.id)}>
                  {t.version} {v.version}{v.step === 'final' ? ', 1080p' : ''}, {(t.status[v.status as keyof typeof t.status] ?? v.status).toLowerCase()}
                  {v.instruction ? <small>„{v.instruction}“</small> : null}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      {msg && <p className="cr-error" role="alert">{msg}</p>}
    </section>
  )
}
