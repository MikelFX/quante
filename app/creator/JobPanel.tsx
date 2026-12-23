'use client'

// Content Creator — one piece: its progress, then the result with the words on the screen (editable
// for free: our design sets them), caption, prompt, a new version, the 1080p final and the versions.
// Finished files are not stored; the panel says until when they can be downloaded. A piece used as an
// ad keeps the copies Ads has (AdBlock), so those are shown once its own files are gone.
import { useCallback, useEffect, useState } from 'react'
import { TEXT_MAX } from '@/lib/creator/kit'
import { CREATOR_FORMATS, type FormatId, type OutputKind } from '@/lib/creator/model'
import type { PieceAdView } from '@/lib/creator/ad'
import type { OverlayText } from '@/lib/creator/kit-text'
import { creditsChanged, loginHere } from '@/lib/client/session'
import { appHref } from '@/lib/domains'
import { AdBlock } from './AdBlock'
import { creatorCopy, creditsOf } from './copy'
import { adsCopy } from './copy-ads'
import { designCopy, errorText, fill } from './copy-design'
import { api } from './designs/useAssets'
import { serverText } from './errors'

type Lang = 'cs' | 'en'
interface JobView {
  id: string; rootId: string; version: number; step: string; status: string; format: FormatId; kind: OutputKind; seconds: number; slides: number
  intent: string; instruction: string | null; designName: string | null; designId: string | null
  analysis: { summary?: string; palette?: string; typography?: string; pace?: string } | null
  prompt: string | null; texts: OverlayText[]; caption: string | null; hashtags: string[]; credits: number; /** Given back, from the ledger; only for a piece that failed. */ refunded?: number; error: string | null; retried: boolean
  media: string[]; cover: string | null; quality: string | null; mime: string | null; hasVideoInput: boolean; keepUntil: string | null; gone: boolean; finalUntil: string | null; createdAt: string
}
interface VersionRow { id: string; version: number; step: string; status: string; instruction: string | null }

export const OPEN = ['queued', 'analyzing', 'generating', 'checking']
const owes = (j: JobView) => j.status === 'failed' && (j.refunded ?? 0) < j.credits
export const when = (iso: string, lang: Lang) => new Date(iso).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-GB', { weekday: 'long', hour: 'numeric', minute: '2-digit' })

function Texts({ job, lang, onDone }: { job: JobView; lang: Lang; onDone: (j: JobView) => void }) {
  const t = creatorCopy(lang)
  const d = designCopy(lang)
  const [words, setWords] = useState(() => job.texts.map((x) => x.text))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!job.texts.length) return null
  const changed = words.some((w, i) => w !== job.texts[i]?.text)
  async function save() {
    setBusy(true); setError(null)
    const r = await api<{ job: JobView }>(`/api/creator/jobs/${job.id}/texts`, 'PATCH', { texts: job.texts.map((x, i) => ({ ...x, text: words[i] })) })
    setBusy(false)
    if (!r.ok) { setError(r.code === 'gone' ? t.gone : errorText(d, r.code)); return }
    onDone(r.data.job)
  }
  return (
    <div className="cr-block">
      <h3>{t.texts}</h3>
      <p className="cr-hint">{t.textsNote}</p>
      <div className="cr-texts">
        {job.texts.map((x, i) => (
          <label key={i}><span>{t.textRoles[x.role]}{job.slides > 1 ? ` ${x.slide}` : ''}</span>
            <input className="cr-field" value={words[i]} maxLength={TEXT_MAX[x.role]} onChange={(e) => setWords((w) => w.map((y, j) => (j === i ? e.target.value : y)))} />
          </label>
        ))}
      </div>
      <div className="cr-actions"><button type="button" className="cm-pill plain sm" disabled={!changed || busy} onClick={save}>{busy ? t.textsSaving : t.textsSave}</button><span className="cr-hint">{t.textsEmpty}</span></div>
      {error && <p className="cr-error" role="alert">{error}</p>}
    </div>
  )
}

export function JobPanel({ id, lang, signedIn, onOpen, onNew, aside }: { id: string; lang: Lang; signedIn: boolean; onOpen: (id: string) => void; onNew: () => void; aside?: React.ReactNode }) {
  const t = creatorCopy(lang)
  const a = adsCopy(lang)
  const [job, setJob] = useState<JobView | null>(null)
  const [ad, setAd] = useState<PieceAdView | null>(null)
  const [versions, setVersions] = useState<VersionRow[]>([])
  const [missing, setMissing] = useState(false)
  const [out, setOut] = useState(!signedIn)
  const [wish, setWish] = useState('')
  const [prompt, setPrompt] = useState<string | null>(null)
  const [prices, setPrices] = useState<{ iterate?: number; rerender?: number; final?: number }>({})
  const [msg, setMsg] = useState<{ text: string; buy?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  /** 'gone' = there is no such piece; 'out' = signed out; null = no answer this time (the poll asks again). */
  const load = useCallback(async (): Promise<JobView | 'gone' | 'out' | null> => {
    const r = await api<{ job: JobView; versions?: VersionRow[] }>(`/api/creator/jobs/${id}`)
    if (!r.ok) {
      if (r.code === 'sign_in') { setOut(true); return 'out' }
      if (r.code !== 'not_found') return null
      setMissing(true)
      return 'gone'
    }
    setOut(false)
    setJob(r.data.job); setVersions(r.data.versions ?? [])
    return r.data.job
  }, [id, setJob, setVersions, setMissing, setOut])

  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      const j = await load()
      if (stop || j === 'gone') return
      // Signed out, or a refund not written yet: asked again, only slower.
      if (j === 'out' || (j && owes(j))) timer = setTimeout(tick, 15_000)
      else if (!j || OPEN.includes(j.status)) timer = setTimeout(tick, 4000)
    }
    tick()
    return () => { stop = true; clearTimeout(timer) }
  }, [load])

  const done = job?.status === 'completed'
  const refunded = job?.refunded ?? 0
  useEffect(() => { if (refunded) creditsChanged() }, [refunded])
  useEffect(() => {
    if (done) api<PieceAdView>(`/api/creator/jobs/${id}/ad`).then((r) => { if (r.ok) setAd(r.data) })
  }, [id, done])
  useEffect(() => {
    if (!job || !done) return
    const base = { format: job.format, kind: job.kind, seconds: job.seconds, slides: job.slides, hasVideo: job.hasVideoInput }
    Promise.all((['iterate', 'rerender', 'final'] as const).map((step) => api<{ credits: number }>('/api/creator/quote', 'POST', { ...base, step })))
      .then(([a, b, c]) => setPrices({ iterate: a.ok ? a.data.credits : undefined, rerender: b.ok ? b.data.credits : undefined, final: c.ok ? c.data.credits : undefined }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the price depends on the piece, not on its fresh links
  }, [id, done])

  async function next(url: string, body: unknown) {
    setMsg(null); setBusy(true)
    const r = await api<{ jobId: string }>(url, 'POST', body)
    setBusy(false)
    if (!r.ok) {
      if (r.code === 'sign_in') { setOut(true); return }
      setMsg(r.code === 'insufficient_credits' ? { text: t.insufficient, buy: true } : { text: r.code === 'inputs_gone' ? t.inputsGone : serverText(lang, r.error) ?? t.error })
      return
    }
    setWish(''); setPrompt(null)
    onOpen(r.data.jobId)
  }

  function saveAsDesign() {
    if (!job) return
    const look = job.analysis ?? {}
    const style = [look.palette, look.typography, look.pace].filter(Boolean).join('. ')
    sessionStorage.setItem('creator:design:draft', JSON.stringify({ name: job.designName ? `${job.designName} 2` : t.formats[job.format][0], ...(style.length >= 10 ? { style } : {}), captionStyle: job.caption ? job.caption.slice(0, 200) : '' }))
    window.location.assign('/creator?new=1')
  }

  const back = <button type="button" className="cr-link" onClick={onNew}>← {t.newPiece}</button>
  const signIn = out && (
    <div className="cr-card cr-signin" role="alert">
      <h2>{t.outTitle}</h2>
      <p>{t.outNote}</p>
      <button type="button" className="cm-pill" onClick={() => window.location.assign(loginHere())}>{t.outGo}</button>
    </div>
  )
  if (missing) return <section className="cr-card">{back}<p className="cr-error">{t.error}</p></section>
  if (!job) return signIn || <section className="cr-card cr-wait" aria-busy="true" />

  const open = OPEN.includes(job.status)
  const stage = job.status === 'checking' ? 3 : job.status === 'generating' ? 2 : job.step === 'rerender' || job.step === 'final' ? 2 : job.prompt ? 1 : 0
  const fmt = CREATOR_FORMATS[job.format]
  const price = (n?: number) => (n != null ? ` · ${creditsOf(n, lang)}` : '')
  const failed = serverText(lang, job.error)
  // `shown`: the piece's own files are still here. Otherwise the copies kept for its ad are.
  const shown = done && job.media.length > 0
  const media = shown ? job.media : done ? ad?.ad?.media ?? [] : []
  const cover = shown ? job.cover : ad?.ad?.cover ?? null
  return (
    <section className="cr-job">
      <header className="cr-job-h">
        {back}
        <h1>{t.formats[job.format][0]} <small>{t.version} {job.version}{job.quality === 'draft' ? ' · 480p' : job.quality === 'final' ? ' · 1080p' : ''}</small></h1>
        {job.designName && <span className="cr-tag">{job.designName}</span>}
      </header>
      {signIn}
      <div className="cr-job-g" data-shown={media.length > 0 || undefined} data-open={open || undefined}>
        {media.length > 0 && (
          <div className="cr-job-m" style={{ '--ar': `${fmt.width} / ${fmt.height}` } as React.CSSProperties}>
            <div className="cr-media">
              {job.kind === 'video' ? <video key={media[0]} src={media[0]} poster={cover ?? undefined} controls playsInline />
                : <div className="cr-slides">{media.map((m, i) => <img key={m} src={m} alt={`${t.photo} ${i + 1}`} />)}</div>}
            </div>
            <div className="cr-actions">
              {media.map((m, i) => <a key={m} className="cm-pill sm" href={m} download>{t.download}{media.length > 1 ? ` ${i + 1}` : ''}</a>)}
              {cover && job.kind === 'video' && <a className="cm-pill plain sm" href={cover} download>{t.downloadCover}</a>}
            </div>
            {shown ? job.keepUntil && <p className="cr-keep">{fill(t.keepNote, { when: when(job.keepUntil, lang) })}</p> : <p className="cr-keep">{a.keptAsAd}</p>}
            <p className="cr-ai">{t.aiNote}{job.retried ? ` ${t.retryNote}` : ''}</p>
          </div>
        )}
        <div className="cr-card cr-job-b">
          <div aria-live="polite">
            {open && (
              <div className="cr-stages">
                <ol>{t.stages.map((s, i) => <li key={s} data-state={i < stage ? 'done' : i === stage ? 'now' : undefined}>{s}</li>)}</ol>
                <p className="cr-muted">{t.working}</p>
              </div>
            )}
            {job.status === 'failed' && <p className="cr-error" role="alert">{t.failed}. {failed}</p>}
            {job.credits > 0 && <p className="cr-paid">{fill(open ? t.paidOpen : job.status !== 'failed' ? t.paid : owes(job) ? t.paidSoon : t.paidBack, { c: creditsOf(job.credits, lang), b: creditsOf(refunded, lang) })}</p>}
            {done && job.gone && !media.length && <p className="cr-keep">{t.gone}</p>}
          </div>

          {done && <AdBlock jobId={job.id} lang={lang} view={ad} files={shown} draft={job.quality === 'draft'} onView={setAd} />}

          {job.caption && (
            <div className="cr-block">
              <div className="cr-block-h"><h3>{t.caption}</h3>
                <button type="button" className="cr-link" onClick={() => { navigator.clipboard.writeText(`${job.caption}${job.hashtags.length ? `\n\n${job.hashtags.join(' ')}` : ''}`); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? t.copied : t.copy}</button>
              </div>
              <p className="cr-caption">{job.caption}</p>
              {job.hashtags.length > 0 && <p className="cr-tags">{job.hashtags.join(' ')}</p>}
            </div>
          )}

          {shown && <Texts key={job.texts.map((x) => x.text).join('|')} job={job} lang={lang} onDone={setJob} />}

          {job.finalUntil && (
            <div className="cr-block cr-final">
              <p>{t.finalNote} <small>{t.finalUntil} {new Date(job.finalUntil).toLocaleDateString(lang === 'cs' ? 'cs-CZ' : 'en-GB')}</small></p>
              <button type="button" className="cm-pill plain sm" disabled={busy} onClick={() => next(`/api/creator/jobs/${job.id}/final`, {})}>{t.final}{price(prices.final)}</button>
            </div>
          )}

          {shown && job.step !== 'final' && (
            <div className="cr-block">
              <label className="cr-label" htmlFor="cr-wish">{t.iterate}</label>
              <div className="cr-inline">
                <input id="cr-wish" className="cr-field" value={wish} maxLength={500} onChange={(e) => setWish(e.target.value)} placeholder={t.iteratePh} />
                <button type="button" className="cm-pill plain sm" disabled={busy || wish.trim().length < 2} onClick={() => next(`/api/creator/jobs/${job.id}/iterate`, { instruction: wish })}>{t.iterateGo}{price(prices.iterate)}</button>
              </div>
            </div>
          )}

          {job.prompt && (
            <details className="cr-block cr-prompt">
              <summary>{t.prompt}</summary>
              {prompt === null ? (
                <>
                  <pre>{job.prompt}</pre>
                  {shown && job.step !== 'final' && <button type="button" className="cr-link" onClick={() => setPrompt(job.prompt)}>{t.editPrompt}</button>}
                </>
              ) : (
                <>
                  <textarea className="cr-field" rows={14} maxLength={6000} value={prompt} onChange={(e) => setPrompt(e.target.value)} aria-label={t.prompt} />
                  <div className="cr-actions">
                    <button type="button" className="cm-pill plain sm" disabled={busy} onClick={() => next(`/api/creator/jobs/${job.id}/iterate`, { prompt })}>{t.rerender}{price(prices.rerender)}</button>
                    <button type="button" className="cr-link" onClick={() => setPrompt(null)}>{t.dCancel}</button>
                  </div>
                </>
              )}
            </details>
          )}

          {done && job.prompt && (
            <div className="cr-block">
              <a className="cm-pill plain sm" href={`/creator?make=1&like=${job.id}`}>{a.another}</a>
              <p className="cr-hint cr-under">{a.anotherNote}</p>
            </div>
          )}

          {versions.length > 1 && (
            <div className="cr-block">
              <h3>{t.versions}</h3>
              <ol className="cr-versions">
                {versions.map((v) => (
                  <li key={v.id}>
                    <button type="button" aria-current={v.id === job.id ? 'true' : undefined} onClick={() => onOpen(v.id)}>
                      <span>{t.version} {v.version}{v.step === 'final' ? ' · 1080p' : ''} · {t.status[v.status as keyof typeof t.status] ?? v.status}{v.instruction ? <small>{v.instruction}</small> : null}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {done && <div className="cr-block"><button type="button" className="cr-link" onClick={saveAsDesign}>{t.saveDesign}</button></div>}
          {msg && <p className="cr-error" role="alert">{msg.text} {msg.buy && <a href={appHref('/billing')}>{t.buyCredits}</a>}</p>}
          {!job.caption && job.status === 'failed' && <div className="cr-actions"><button type="button" className="cm-pill plain sm" onClick={onNew}>{t.newPiece}</button></div>}
        </div>
        {open && aside}
      </div>
    </section>
  )
}
