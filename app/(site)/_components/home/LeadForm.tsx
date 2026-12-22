'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { Button, ChipGroup, Field, TextArea } from '@ad/ui'
import { useWebT } from '@/content/assetra/i18n/client'
import { PICK_NEED_EVENT, PREFILL_EVENT, takePrefill, type LeadPrefill, type NeedPick } from '../qgent/prefill'

type State = '' | 'sending' | 'done' | 'error'

/** „Odeslat poptávku“ — stores the lead (POST /api/leads) and notifies AssetraDigital. */
export function LeadForm({ needs }: { needs: readonly { value: string; label: string }[] }) {
  const { t } = useWebT()
  const needValues = needs.map((n) => n.value)
  const [jmeno, setJmeno] = useState('')
  const [kontakt, setKontakt] = useState('')
  const [potreba, setPotreba] = useState('')
  const [zprava, setZprava] = useState('')
  const [web, setWeb] = useState('') // honeypot — people never see or fill it
  const [shownAt] = useState(() => Date.now())
  const [state, setState] = useState<State>('')
  const [error, setError] = useState('')
  const [via, setVia] = useState<'' | 'qgent' | 'napad' | 'produkt' | 'pro' | 'audit'>('')

  // Qgent hands over name / contact / need after the visitor confirmed it in the panel —
  // either right now (event) or before this page was open (sessionStorage).
  useEffect(() => {
    const apply = (p: LeadPrefill | null) => {
      if (!p) return
      if (p.jmeno) setJmeno(p.jmeno)
      if (p.kontakt) setKontakt(p.kontakt)
      if (needValues.includes(p.potreba)) setPotreba(p.potreba)
      if (p.zprava) setZprava(p.zprava)
      setVia(p.via ?? 'qgent')
      setState((s) => (s === 'done' ? s : ''))
    }
    const onPrefill = () => {
      apply(takePrefill())
      // The ideas calculator fills the message, so the contact is what is still missing.
      requestAnimationFrame(() => {
        const contactField = document.querySelector<HTMLInputElement>('.frm input[name="kontakt"]')
        const target = contactField && !contactField.value ? contactField : document.querySelector<HTMLTextAreaElement>('.frm textarea[name="zprava"]')
        target?.focus({ preventScroll: true })
      })
    }
    apply(takePrefill())
    window.addEventListener(PREFILL_EVENT, onPrefill)
    return () => window.removeEventListener(PREFILL_EVENT, onPrefill)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A package card's „Probrat projekt“ picks the need and starts the message (never overwrites one).
  useEffect(() => {
    const onPick = (e: Event) => {
      const p = (e as CustomEvent<NeedPick>).detail
      if (!p) return
      if (needValues.includes(p.potreba)) setPotreba(p.potreba)
      if (p.zprava) setZprava((z) => (z.trim() ? z : p.zprava))
      if (p.via) setVia(p.via)
      setState((s) => (s === 'done' ? s : ''))
      // „Chci podobné“ starts the message: the visitor goes on writing where it ends.
      if (p.via) {
        requestAnimationFrame(() => {
          const box = document.querySelector<HTMLTextAreaElement>('.frm textarea[name="zprava"]')
          if (!box) return
          box.focus({ preventScroll: true })
          box.setSelectionRange(box.value.length, box.value.length)
        })
      }
    }
    window.addEventListener(PICK_NEED_EVENT, onPick)
    return () => window.removeEventListener(PICK_NEED_EVENT, onPick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (state === 'sending' || state === 'done') return
    if (kontakt.trim().length < 3) {
      setState('error')
      setError(t('Vyplňte prosím telefon nebo e-mail, ať se vám můžeme ozvat.'))
      return
    }
    setState('sending')
    setError('')
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jmeno, kontakt, potreba, zprava, web, ms: Date.now() - shownAt, ...(via ? { via } : {}) }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(t(data.error || 'Poptávku se nepodařilo odeslat. Zkuste to prosím znovu.'))
      setState('done')
    } catch (err) {
      setState('error')
      setError(err instanceof Error ? err.message : t('Poptávku se nepodařilo odeslat. Zkuste to prosím znovu.'))
    }
  }

  const label = t(state === 'sending' ? 'Odesílám…' : state === 'done' ? 'Odesláno' : 'Odeslat poptávku')

  return (
    <form className="frm glass beam rv" style={{ animationDelay: '.2s' }} onSubmit={submit} noValidate>
      <Field label={t('Jméno a firma')} name="jmeno" autoComplete="organization" placeholder={t('Jana Nováková, Pekárna Lipová')} maxLength={120} value={jmeno} onChange={(e) => setJmeno(e.target.value)} />
      <Field label={t('Kontakt')} name="kontakt" autoComplete="email" placeholder={t('Telefon nebo e-mail')} maxLength={160} required aria-required="true" value={kontakt} onChange={(e) => setKontakt(e.target.value)} />
      <ChipGroup legend={t('Co potřebujete')} options={[...needs]} value={potreba} onChange={setPotreba} />
      <TextArea label={t('Pár slov k zadání')} name="zprava" placeholder={t('Co prodáváte, co máte teď a co chcete změnit')} maxLength={4000} value={zprava} onChange={(e) => setZprava(e.target.value)} />
      <div className="hpot" aria-hidden="true">
        <label>Web<input type="text" name="web" tabIndex={-1} autoComplete="off" value={web} onChange={(e) => setWeb(e.target.value)} /></label>
      </div>
      {via === 'qgent' && state !== 'done' && <p className="frm-note">{t('Předvyplnil asistent Qgent. Zkontrolujte údaje a poptávku odešlete.')}</p>}
      {via === 'napad' && state !== 'done' && <p className="frm-note">{t('Nápad a odhad z kalkulačky jsou ve zprávě. Doplňte kontakt a poptávku odešlete.')}</p>}
      <Button type="submit" variant="pri" arrow disabled={state === 'sending' || state === 'done'}>{label}</Button>
      <p className="frm-note">
        {t('Údaje použijeme jen k odpovědi na poptávku. Více v')} <Link href="/ochrana-osobnich-udaju">{t('ochraně osobních údajů')}</Link>.
      </p>
      <div aria-live="polite">
        {state === 'done' && <p className="sent">{t('Poptávka odeslaná. Děkujeme, ozveme se vám.')}</p>}
        {state === 'error' && <p className="frm-err" role="alert">{error}</p>}
      </div>
    </form>
  )
}
