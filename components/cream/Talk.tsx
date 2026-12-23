'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { LeadNeed } from '@/lib/assetra/lead'
import { Arrow } from './bits'
import { useHomeT } from '@/content/home-i18n/client'

// The inquiry form, opened on the spot by anything with `data-talk` (the link's own address, the form
// on /custom, is what works without JavaScript). Same endpoint and rules as the website's other form:
// POST /api/leads. The need is stored in Czech, as everywhere else.
const NEEDS: ReadonlyArray<{ id: string; label: string; need: LeadNeed }> = [
  { id: 'store', label: 'Online store', need: 'E-shop' },
  { id: 'site', label: 'Website', need: 'Firemní web' },
  { id: 'ai', label: 'AI for my work', need: 'AI řešení' },
  { id: 'app', label: 'Custom software', need: 'Software na míru' },
  { id: 'other', label: 'Something else', need: 'Něco jiného' },
]

export function Talk() {
  const { t, lang } = useHomeT()
  const box = useRef<HTMLDialogElement>(null)
  const opened = useRef(0)
  const [need, setNeed] = useState('store')
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [message, setMessage] = useState('')
  const [via, setVia] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState('')

  // Addresses of the former homepage (/#kontakt, /#ceny …) are out in e-mails and offers.
  useEffect(() => {
    const h = window.location.hash.slice(1)
    if (h === 'kontakt') {
      opened.current = performance.now()
      box.current?.showModal()
    } else if (['sluzby', 'ceny', 'pro-koho', 'napady', 'novy-web', 've-vyvoji', 'web-eshop', 'postup'].includes(h)) window.location.replace('/custom#' + h)
  }, [])

  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return
      const a = (e.target as Element).closest?.<HTMLElement>('[data-talk]')
      if (!a || !box.current?.showModal) return
      e.preventDefault()
      if (a.dataset.talk) setNeed(a.dataset.talk)
      // never over a message the visitor has already written
      if (a.dataset.message) setMessage((m) => (m && !/^(I’m interested in|Mám zájem o|Ich interessiere mich für|Меня интересует)/.test(m) ? m : a.dataset.message!))
      setVia(a.dataset.via ?? '')
      setErr('')
      setState((s) => (s === 'done' ? 'idle' : s))
      opened.current = performance.now()
      box.current.showModal()
    }
    document.addEventListener('click', click)
    return () => document.removeEventListener('click', click)
  }, [])

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const c = contact.trim()
    if (!/^\S+@\S+\.\S{2,}$/.test(c) && c.replace(/\D/g, '').length < 9) {
      setErr(t('Leave a full e-mail address or phone number so we can reply.'))
      return
    }
    setErr('')
    setState('busy')
    const web = new FormData(e.currentTarget).get('web')
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jmeno: name, kontakt: c, potreba: NEEDS.find((n) => n.id === need)?.need ?? '', zprava: message, web, ms: Math.round(performance.now() - opened.current), ...(via && { via }) }),
      })
      if (!res.ok) throw new Error(String(res.status))
      setState('done')
      setMessage('')
    } catch (x) {
      setState('idle')
      setErr(t((x as Error).message === '429' ? 'Too many messages from here just now. Please try again in a while.' : 'It didn’t go through. Please try again, or write to info@assetradigital.agency.'))
    }
  }

  return (
    <dialog ref={box} className="cm-talk" aria-labelledby="cm-talk-h" onClick={(e) => { if (e.target === box.current) box.current.close() }}>
      <div>
        <button type="button" className="x" aria-label={t('Close')} onClick={() => box.current?.close()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg></button>
        {state === 'done' ? (
          <div className="sent">
            {/* eslint-disable-next-line @next/next/no-img-element -- an SVG that moves by itself */}
            <img src="/home/bag-yellow.svg" alt="" width={200} height={191} />
            <h2 id="cm-talk-h">{t('Got it.')} <em>{t('Thank you.')}</em></h2>
            <p>{t('You’ll hear back within 24 hours.')}</p>
          </div>
        ) : (
          <form onSubmit={send} noValidate>
            <h2 id="cm-talk-h">{t('Tell us what')} <em>{t('you need.')}</em></h2>
            <fieldset>
              <legend className="cm-vh">{t('What do you need?')}</legend>
              {NEEDS.map((n) => <label key={n.id}><input type="radio" name="need" checked={need === n.id} onChange={() => setNeed(n.id)} /><span>{t(n.label)}</span></label>)}
            </fieldset>
            <label>{t('Your name')}<input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></label>
            <label>{t('E-mail or phone')}<input type="text" autoComplete="email" required aria-invalid={err ? true : undefined} value={contact} onChange={(e) => setContact(e.target.value)} maxLength={160} /></label>
            <label className="wide">{t('What should it do?')}<textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} placeholder={t('What you sell, who buys it, what you have today.')} /></label>
            <input className="cm-vh" type="text" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <p className="err" role="alert">{err}</p>
            <button className="cm-pill" type="submit" disabled={state === 'busy'}><span>{t(state === 'busy' ? 'Sending' : 'Send it')}</span><Arrow /></button>
            <p className="cm-fine">{t('You’ll hear back within 24 hours. We use your contact only to reply.')} <a href={`/ochrana-osobnich-udaju?lang=${lang}`}>{t('Privacy')}</a></p>
          </form>
        )}
      </div>
    </dialog>
  )
}
