'use client'

import { useState, useEffect } from 'react'
import { validateIco } from '@/lib/ico-validator'
import { missingBusinessInfo } from '@/lib/store-health'
import {
  EMPTY_BUSINESS_INFO,
  type BusinessInfo,
  type PaymentsInfo,
  type ShippingInfo,
} from '@/types/business'

// Which fieldset(s) to render — lets Admin -> Settings' sub-tabs each mount
// just their own slice of this panel instead of the old single long scroll.
// All state/handlers stay defined unconditionally (hooks can't be conditional);
// only the returned JSX is filtered by section.
export type MerchantPanelSection = 'business' | 'payments' | 'shipping' | 'market' | 'emails'

// Keeps the 'Failed to save' prefix (the status lines colour themselves red on it) and
// appends the server's reason (400 invalid value, 429 rate limit, …) when there is one.
async function saveErrorText(res: Response): Promise<string> {
  const data = await res.json().catch(() => null) as { error?: string } | null
  return data?.error ? `Failed to save: ${data.error}` : 'Failed to save'
}

interface Props {
  projectId: string
  onBalanceRefresh: () => void
  section: MerchantPanelSection
}

// 2026-08-21: This panel used to read/write app/(app)/project/[id]/StudioClient.tsx's
// `currentManifest`, which is a permanent `null` stub left over from the code-gen
// architecture pivot ("Legacy compatibility stubs — keep panels from crashing during
// transition"). That made every Save button here a silent no-op for every code-gen
// store: `if (!manifest) return` fired on every click, no error shown. Even wiring a
// live manifest_versions fetch wouldn't have fixed it — ShopManifestSchema requires
// brand/design/catalog/pages/nav/footer/seo, none of which exist for a pure code-gen
// project, so a partial save would fail validation anyway.
//
// Fix: business/payments/shipping now live on project_secrets (merchant_json /
// payments_json / shipping_json — see supabase/migration-business-info.sql), read and
// written via the existing /api/project/secrets route, entirely independent of the
// legacy ShopManifest. This panel owns its own fetch + state instead of depending on a
// prop from the parent.
export function MerchantPanel({ projectId, onBalanceRefresh, section }: Props) {
  void onBalanceRefresh // kept for prop-compatibility with existing call sites; unused here
  const [loaded, setLoaded] = useState(false)
  // Never show an empty form over saved data: a Save would wipe it.
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [form, setForm] = useState<BusinessInfo>(EMPTY_BUSINESS_INFO)
  const [icoError, setIcoError] = useState('')
  const [aresLoading, setAresLoading] = useState(false)
  const [aresMsg, setAresMsg] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState('')

  // Storefront market & language — drives the checkout/cart/legal-page/cookie-banner
  // copy and currency/date formatting on the deployed store (lib/i18n.ts), separate
  // from the merchant's own business/tax country below. Defaults to what the AI set
  // at generation time; saving here overrides it and seeds future generations too
  // (see supabase/migration-store-market.sql).
  const [marketCountry, setMarketCountry] = useState('')
  const [marketLanguage, setMarketLanguage] = useState('')
  const [isSavingMarket, setIsSavingMarket] = useState(false)
  const [marketMsg, setMarketMsg] = useState('')
  const [emailFrom, setEmailFrom] = useState('')
  const [isSavingEmail, setIsSavingEmail] = useState(false)
  const [emailFromMsg, setEmailFromMsg] = useState('')
  const [isSendingTest, setIsSendingTest] = useState(false)
  const [testEmailMsg, setTestEmailMsg] = useState('')

  // Payment methods
  const [payComgate, setPayComgate] = useState(false)
  const [payGopay, setPayGopay] = useState(false)
  const [payCod, setPayCod] = useState(false)
  const [payCodFee, setPayCodFee] = useState(0)
  const [payBankTransfer, setPayBankTransfer] = useState(true)

  // Shipping — CZ/SK carrier presets (most common case today) plus a generic
  // flat-rate fallback for every other market (Wave 1.5).
  const [shipZasilkovna, setShipZasilkovna] = useState(false)
  const [shipZasilkovnaPrice, setShipZasilkovnaPrice] = useState(79)
  const [shipPpl, setShipPpl] = useState(false)
  const [shipPplPrice, setShipPplPrice] = useState(159)
  const [shipDpd, setShipDpd] = useState(false)
  const [shipDpdPrice, setShipDpdPrice] = useState(149)
  const [shipBalikovna, setShipBalikovna] = useState(false)
  const [shipBalikovnaPrice, setShipBalikovnaPrice] = useState(89)
  const [shipCustomLabel, setShipCustomLabel] = useState('')
  const [shipCustomPrice, setShipCustomPrice] = useState(0)
  const [shipOsobni, setShipOsobni] = useState(false)
  const [freeShippingFrom, setFreeShippingFrom] = useState(0)
  const [isSavingPayShip, setIsSavingPayShip] = useState(false)
  const [payShipMsg, setPayShipMsg] = useState('')

  // Per-project payment gateway credentials
  const [comgateMerchantId, setComgateMerchantId] = useState('')
  const [comgateSecret, setComgateSecret] = useState('')
  const [hasComgateSecret, setHasComgateSecret] = useState(false)
  const [gopayGoId, setGopayGoId] = useState('')
  const [gopayClientId, setGopayClientId] = useState('')
  const [gopayClientSecret, setGopayClientSecret] = useState('')
  const [hasGopaySecret, setHasGopaySecret] = useState(false)
  const [paypalClientId, setPaypalClientId] = useState('')
  const [paypalClientSecret, setPaypalClientSecret] = useState('')
  const [hasPaypalSecret, setHasPaypalSecret] = useState(false)
  const [isSavingGateways, setIsSavingGateways] = useState(false)
  const [gatewaysMsg, setGatewaysMsg] = useState('')
  // Sandbox mode for the merchant's OWN gateway credentials (project_secrets.payment_test_mode).
  // Off by default, matching the server (only an explicit `true` enables sandbox, and new
  // rows default to false). While on, gateway payments are not real: orders get
  // payment_status 'test_paid', never 'paid'.
  const [paymentTestMode, setPaymentTestMode] = useState(false)

  useEffect(() => {
    fetch(`/api/project/secrets?projectId=${projectId}`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() })
      .then((d) => {
        setLoadFailed(false)
        if (d.resendFromEmail) setEmailFrom(d.resendFromEmail)
        if (d.comgateMerchantId) setComgateMerchantId(d.comgateMerchantId)
        setHasComgateSecret(!!d.hasComgateSecret)
        if (d.gopayGoId) setGopayGoId(d.gopayGoId)
        if (d.gopayClientId) setGopayClientId(d.gopayClientId)
        setHasGopaySecret(!!d.hasGopaySecret)
        if (d.paypalClientId) setPaypalClientId(d.paypalClientId)
        setHasPaypalSecret(!!d.hasPaypalSecret)
        if (d.marketCountry) setMarketCountry(d.marketCountry)
        if (d.marketLanguage) setMarketLanguage(d.marketLanguage)
        // GET reports only an explicit `true` as test mode (no row / null → live), the same
        // rule lib/payments/project-providers.ts applies.
        setPaymentTestMode(d.paymentTestMode === true)

        const m = d.merchant as BusinessInfo | null
        if (m) setForm({ ...EMPTY_BUSINESS_INFO, ...m })

        const p = d.payments as PaymentsInfo | null
        if (p) {
          setPayComgate(p.providers?.includes('comgate') ?? false)
          setPayGopay(p.providers?.includes('gopay') ?? false)
          setPayCod(p.cod?.enabled ?? false)
          setPayCodFee(p.cod?.fee ?? 0)
          setPayBankTransfer(p.bankTransfer?.enabled ?? true)
        }

        const s = d.shipping as ShippingInfo | null
        if (s) {
          const z = s.methods?.find((x) => x.id === 'zasilkovna')
          if (z) { setShipZasilkovna(true); setShipZasilkovnaPrice(z.price) }
          const ppl = s.methods?.find((x) => x.id === 'ppl')
          if (ppl) { setShipPpl(true); setShipPplPrice(ppl.price) }
          const dpd = s.methods?.find((x) => x.id === 'dpd')
          if (dpd) { setShipDpd(true); setShipDpdPrice(dpd.price) }
          const bal = s.methods?.find((x) => x.id === 'balikovna')
          if (bal) { setShipBalikovna(true); setShipBalikovnaPrice(bal.price) }
          const custom = s.methods?.find((x) => x.id === 'custom')
          if (custom) { setShipCustomLabel(custom.label); setShipCustomPrice(custom.price) }
          setShipOsobni(s.pickupEnabled ?? false)
          setFreeShippingFrom(s.freeShippingFrom ?? 0)
        }
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoaded(true))
  }, [projectId, attempt])

  function setField<K extends keyof BusinessInfo>(key: K, val: BusinessInfo[K]) {
    setForm((prev) => ({ ...prev, [key]: val }))
  }

  const isCz = form.country === 'CZ' || form.country === ''

  async function lookupAres() {
    const ico = form.taxId.replace(/\s/g, '')
    if (!validateIco(ico)) { setIcoError('This IČO is not right. Check the digits.'); return }
    setIcoError('')
    setAresLoading(true)
    setAresMsg('')
    try {
      const res = await fetch(`/api/ares?ico=${ico}`)
      if (!res.ok) { setAresMsg((await res.json()).error ?? 'ARES does not know this IČO.'); return }
      const data = await res.json()
      setForm((prev) => ({
        ...prev,
        name: data.obchodni_nazev || prev.name,
        vatId: data.dic || prev.vatId,
        street: data.sidlo?.ulice || prev.street,
        city: data.sidlo?.mesto || prev.city,
        postalCode: data.sidlo?.psc || prev.postalCode,
        country: 'CZ',
      }))
      setAresMsg('Filled in from ARES.')
    } catch {
      setAresMsg('Error: ARES did not answer. Try again.')
    } finally {
      setAresLoading(false)
    }
  }

  function icoBlur() {
    if (!isCz) { setIcoError(''); return }
    const ico = form.taxId.replace(/\s/g, '')
    if (ico && !validateIco(ico)) setIcoError('This IČO is not right. Check the digits.')
    else setIcoError('')
  }

  async function saveMerchant() {
    if (isCz) {
      const ico = form.taxId.replace(/\s/g, '')
      if (ico && !validateIco(ico)) { setIcoError('This IČO is not right. Check the digits.'); return }
    }
    setIsSaving(true)
    setSaveMsg('')
    try {
      const res = await fetch('/api/project/secrets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, merchant_json: form }),
      })
      if (!res.ok) { setSaveMsg(await saveErrorText(res)); return }
      // Half a form is saved too, and says what the checklist on Home still waits for.
      const missing = missingBusinessInfo(form)
      setSaveMsg(missing.length ? `Saved. Still missing: ${missing.join(', ')}.` : 'Saved')
      if (!missing.length) setTimeout(() => setSaveMsg(''), 2500)
    } catch {
      setSaveMsg('Failed to save')
    } finally {
      setIsSaving(false)
    }
  }

  async function saveMarket() {
    setIsSavingMarket(true)
    setMarketMsg('')
    try {
      const res = await fetch('/api/project/secrets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, market_country: marketCountry || null, market_language: marketLanguage || null }),
      })
      if (!res.ok) { setMarketMsg(await saveErrorText(res)); return }
      setMarketMsg('Saved. The next change in Studio uses it.')
      setTimeout(() => setMarketMsg(''), 3500)
    } catch {
      setMarketMsg('Failed to save')
    } finally {
      setIsSavingMarket(false)
    }
  }

  async function saveEmailFrom() {
    setIsSavingEmail(true)
    setEmailFromMsg('')
    try {
      const res = await fetch('/api/project/secrets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, resend_from_email: emailFrom || null }),
      })
      if (!res.ok) { setEmailFromMsg(await saveErrorText(res)); return }
      setEmailFromMsg(emailFrom ? 'Saved' : 'Saved. E-mails go from our address again.')
      setTimeout(() => setEmailFromMsg(''), 3000)
    } catch {
      setEmailFromMsg('Failed to save')
    } finally {
      setIsSavingEmail(false)
    }
  }

  async function sendTestEmail() {
    setIsSendingTest(true)
    setTestEmailMsg('')
    try {
      const res = await fetch('/api/quante/email-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      })
      const data = await res.json()
      if (!res.ok) { setTestEmailMsg(data.error ?? 'It did not go through.'); return }
      setTestEmailMsg(`Sent to ${data.sentTo}.`)
    } catch {
      setTestEmailMsg('Failed to send')
    } finally {
      setIsSendingTest(false)
    }
  }

  async function savePaymentsShipping() {
    setIsSavingPayShip(true)
    setPayShipMsg('')
    try {
      const providers: Array<'comgate' | 'gopay'> = [
        ...(payComgate ? (['comgate'] as const) : []),
        ...(payGopay ? (['gopay'] as const) : []),
      ]
      const payments: PaymentsInfo = {
        providers,
        cod: { enabled: payCod, fee: payCodFee },
        bankTransfer: { enabled: payBankTransfer, qr: true },
      }
      const methods: ShippingInfo['methods'] = [
        ...(shipZasilkovna ? [{ id: 'zasilkovna', label: 'Zásilkovna / Packeta', price: shipZasilkovnaPrice }] : []),
        ...(shipPpl ? [{ id: 'ppl', label: 'PPL — home delivery', price: shipPplPrice }] : []),
        ...(shipDpd ? [{ id: 'dpd', label: 'DPD — home delivery', price: shipDpdPrice }] : []),
        ...(shipBalikovna ? [{ id: 'balikovna', label: 'Balíkovna', price: shipBalikovnaPrice }] : []),
        ...(shipCustomLabel.trim() ? [{ id: 'custom', label: shipCustomLabel.trim(), price: shipCustomPrice }] : []),
      ]
      const shipping: ShippingInfo = {
        methods,
        pickupEnabled: shipOsobni,
        freeShippingFrom,
      }
      // Only what this page shows: saving a delivery must not switch bank transfer on.
      const res = await fetch('/api/project/secrets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, ...(section === 'payments' ? { payments_json: payments } : { shipping_json: shipping }) }),
      })
      if (!res.ok) { setPayShipMsg(await saveErrorText(res)); return }
      setPayShipMsg('Saved')
      setTimeout(() => setPayShipMsg(''), 2500)
    } catch {
      setPayShipMsg('Failed to save')
    } finally {
      setIsSavingPayShip(false)
    }
  }

  async function saveGatewayCredentials() {
    setIsSavingGateways(true)
    setGatewaysMsg('')
    try {
      const body: Record<string, string | boolean | null> = {
        comgate_merchant_id: comgateMerchantId.trim() || null,
        gopay_go_id: gopayGoId.trim() || null,
        gopay_client_id: gopayClientId.trim() || null,
        paypal_client_id: paypalClientId.trim() || null,
        payment_test_mode: paymentTestMode,
      }
      // Secrets are write-only — only send when the user typed a new value
      if (comgateSecret.trim()) body.comgate_secret = comgateSecret.trim()
      if (gopayClientSecret.trim()) body.gopay_client_secret = gopayClientSecret.trim()
      if (paypalClientSecret.trim()) body.paypal_client_secret = paypalClientSecret.trim()

      const res = await fetch('/api/project/secrets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, ...body }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setGatewaysMsg(d.error ?? 'Failed to save')
        return
      }
      if (comgateSecret.trim()) { setHasComgateSecret(true); setComgateSecret('') }
      if (gopayClientSecret.trim()) { setHasGopaySecret(true); setGopayClientSecret('') }
      if (paypalClientSecret.trim()) { setHasPaypalSecret(true); setPaypalClientSecret('') }
      setGatewaysMsg('Saved')
      setTimeout(() => setGatewaysMsg(''), 3000)
    } catch {
      setGatewaysMsg('Failed to save')
    } finally {
      setIsSavingGateways(false)
    }
  }

  if (!loaded) return <div className="st-ghosts" aria-label="Loading"><i /><i /></div>
  if (loadFailed) return (
    <div className="q-note q-row" data-c="err">
      <span>Your settings did not load.</span>
      <button onClick={() => { setLoaded(false); setAttempt((n) => n + 1) }} className="q-btn q-btn-gl q-btn-s">Try again</button>
    </div>
  )

  // One line under a button: green when it worked, red when it did not.
  const said = (msg: string, bad = msg.includes('Failed')) => msg && <p role="status" className="q-note" data-c={bad ? 'err' : 'ok'}>{msg}</p>
  const secret = (name: string, saved: boolean, value: string, onChange: (v: string) => void) => (
    <label className="q-field">
      <span>{name} {saved && <em className="st-saved">saved</em>}</span>
      <input className="q-in" type="password" value={value} onChange={(e) => onChange(e.target.value)} placeholder={saved ? 'Type a new one to replace it' : ''} autoComplete="new-password" />
    </label>
  )
  const plain = (name: string, value: string, onChange: (v: string) => void) => (
    <label className="q-field">{name}<input className="q-in" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" /></label>
  )

  const savePayShipButton = (
    <div className="st-end">
      <button onClick={savePaymentsShipping} disabled={isSavingPayShip} className="q-btn">{isSavingPayShip ? 'Saving…' : 'Save'}</button>
      {said(payShipMsg)}
    </div>
  )

  if (section === 'market') {
    return (
      <section className="st-card">
        <h2 className="q-h3">What your store speaks</h2>
        <p className="st-dim">The language it is written in, and the country for prices, dates and addresses. We guess both from your brief. Change them here if we guessed wrong.</p>
        <div className="st-two">
          <label className="q-field">Country
            <select className="q-in" value={marketCountry} onChange={(e) => setMarketCountry(e.target.value)}>
              <option value="">As we guessed</option>
              <option value="US">United States</option>
              <option value="GB">United Kingdom</option>
              <option value="CZ">Czechia</option>
              <option value="SK">Slovakia</option>
              <option value="DE">Germany</option>
              <option value="FR">France</option>
              <option value="CA">Canada</option>
              <option value="AU">Australia</option>
              <option value="OTHER">Another country</option>
            </select>
          </label>
          <label className="q-field">Main language
            <select className="q-in" value={marketLanguage} onChange={(e) => setMarketLanguage(e.target.value)}>
              <option value="">As we guessed</option>
              <option value="en">English</option>
              <option value="cs">Čeština</option>
              <option value="sk">Slovenčina</option>
              <option value="de">Deutsch</option>
              <option value="fr">Français</option>
            </select>
          </label>
        </div>
        <button onClick={saveMarket} disabled={isSavingMarket} className="q-btn q-btn-s" style={{ justifySelf: 'start' }}>{isSavingMarket ? 'Saving…' : 'Save'}</button>
        {said(marketMsg)}
      </section>
    )
  }

  if (section === 'emails') {
    return (
      <div className="st-pair">
        <section className="st-card">
          <h2 className="q-h3">Who the e-mails come from</h2>
          <p className="st-dim">Your customers get order and shipping e-mails under your store&apos;s name, from our address. Your own address works once its domain is connected to this store.</p>
          <label className="q-field">Your address, if you want
            <input className="q-in" type="email" value={emailFrom} onChange={(e) => setEmailFrom(e.target.value)} placeholder="orders@yourshop.com" />
          </label>
          <button onClick={saveEmailFrom} disabled={isSavingEmail} className="q-btn q-btn-s" style={{ justifySelf: 'start' }}>{isSavingEmail ? 'Saving…' : 'Save'}</button>
          {said(emailFromMsg)}
        </section>
        <section className="st-card" data-c="yellow">
          <h2 className="q-h3">See it for yourself</h2>
          <p className="st-dim">We send you the e-mail a customer gets after an order, to the address you sign in with.</p>
          <button onClick={sendTestEmail} disabled={isSendingTest} className="q-btn q-btn-gl q-btn-s" style={{ justifySelf: 'start' }}>{isSendingTest ? 'Sending…' : 'Send me a test'}</button>
          {said(testEmailMsg, !testEmailMsg.startsWith('Sent to'))}
        </section>
      </div>
    )
  }

  if (section === 'business') {
    return (
      <>
        <p className="q-sub">Your legal pages and invoices are written from this, so fill it in before you sell.</p>
        <section className="st-card">
          <h2 className="q-h3">Who sells</h2>
          <div className="st-two">
            <label className="q-field">Country
              <select className="q-in" value={form.country} onChange={(e) => setField('country', e.target.value)}>
                <option value="">Pick a country</option>
                <option value="CZ">Czechia</option>
                <option value="SK">Slovakia</option>
                <option value="US">United States</option>
                <option value="GB">United Kingdom</option>
                <option value="DE">Germany</option>
                <option value="OTHER">Another country</option>
              </select>
            </label>
            <div className="st-ask">
              <label className="q-field">{isCz ? 'IČO' : 'Company number'}
                <input
                  className="q-in"
                  value={form.taxId}
                  onChange={(e) => { setField('taxId', isCz ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value); setIcoError('') }}
                  onBlur={icoBlur}
                  placeholder={isCz ? '12345678' : 'Registration number or EIN'}
                  maxLength={isCz ? 8 : undefined}
                  aria-invalid={!!icoError}
                />
              </label>
              {isCz && (
                <button onClick={lookupAres} disabled={aresLoading || form.taxId.length < 8} title="Reads your details from the Czech business register" className="q-btn q-btn-gl q-btn-s">
                  {aresLoading ? 'Looking…' : 'Fill in from ARES'}
                </button>
              )}
            </div>
          </div>
          {icoError && <p className="q-note" data-c="err">{icoError}</p>}
          {said(aresMsg, aresMsg.includes('Error') || aresMsg.includes('does not know'))}
          <div className="st-two">
            <label className="q-field">Name of the business<input className="q-in" value={form.name} onChange={(e) => setField('name', e.target.value)} /></label>
            <label className="q-field">VAT number<input className="q-in" value={form.vatId ?? ''} onChange={(e) => setField('vatId', e.target.value)} placeholder={isCz ? 'CZ12345678' : ''} /></label>
          </div>
          <label className="st-check"><input type="checkbox" checked={form.vatRegistered} onChange={(e) => setField('vatRegistered', e.target.checked)} />I pay VAT</label>
        </section>

        <div className="st-pair">
          <section className="st-card">
            <h2 className="q-h3">Address</h2>
            <label className="q-field">Street and number<input className="q-in" value={form.street} onChange={(e) => setField('street', e.target.value)} /></label>
            <div className="st-two">
              <label className="q-field">City<input className="q-in" value={form.city} onChange={(e) => setField('city', e.target.value)} /></label>
              <label className="q-field">Postal code<input className="q-in" value={form.postalCode} onChange={(e) => setField('postalCode', e.target.value)} maxLength={10} /></label>
            </div>
          </section>
          <section className="st-card">
            <h2 className="q-h3">How people reach you</h2>
            <label className="q-field">E-mail<input className="q-in" type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} placeholder="info@yourshop.com" /></label>
            <label className="q-field">Phone<input className="q-in" type="tel" value={form.phone} onChange={(e) => setField('phone', e.target.value)} /></label>
          </section>
        </div>

        <section className="st-card">
          <h2 className="q-h3">Bank account</h2>
          <p className="st-dim">Customers who pay by bank transfer see it after the order.</p>
          <label className="q-field">IBAN or account number<input className="q-in" value={form.bankAccount ?? ''} onChange={(e) => setField('bankAccount', e.target.value)} /></label>
        </section>

        <div className="st-end">
          <button onClick={saveMerchant} disabled={isSaving} className="q-btn">{isSaving ? 'Saving…' : 'Save'}</button>
          {said(saveMsg)}
        </div>

        {/* Always live at /terms, /privacy, /cookies, /contact: written from the data above. */}
        <section className="st-card" data-c="lilac">
          <h2 className="q-h3">Your legal pages write themselves</h2>
          <p className="st-dim">
            {form.name ? 'Terms, privacy, cookies and contact are in your store and follow what you save here.' : 'Save your details and terms, privacy, cookies and contact fill in by themselves.'}
            {' '}Take them as a good start: you answer for them, so let a lawyer read them.
          </p>
        </section>
      </>
    )
  }

  if (section === 'payments') {
    return (
      <>
        <section className="st-card">
          <h2 className="q-h3">How people can pay</h2>
          <ul className="st-ways">
            <li data-on><b>Card, Apple Pay, Google Pay</b><p>Works from the first day, nothing to set up. We take the money and send it to your bank, see Payouts.</p><span className="q-tag" data-c="green">Always on</span></li>
            <li data-on={payBankTransfer || undefined}><label className="st-check"><input type="checkbox" checked={payBankTransfer} onChange={(e) => setPayBankTransfer(e.target.checked)} />Bank transfer</label><p>With a QR code. The money goes straight to your account.</p></li>
            <li data-on={payCod || undefined}>
              <label className="st-check"><input type="checkbox" checked={payCod} onChange={(e) => setPayCod(e.target.checked)} />Cash on delivery</label>
              <p>The carrier collects it for you.</p>
              {payCod && <label className="st-fee">Extra charge<input className="q-in" type="number" min={0} value={payCodFee} onChange={(e) => setPayCodFee(Number(e.target.value))} /></label>}
            </li>
            {isCz && (
              <>
                <li data-on={payComgate || undefined}><label className="st-check"><input type="checkbox" checked={payComgate} onChange={(e) => setPayComgate(e.target.checked)} />Comgate</label><p>Cards and Czech bank buttons, with your own Comgate account below.</p></li>
                <li data-on={payGopay || undefined}><label className="st-check"><input type="checkbox" checked={payGopay} onChange={(e) => setPayGopay(e.target.checked)} />GoPay</label><p>Cards and bank transfers, with your own GoPay account below.</p></li>
              </>
            )}
          </ul>
          {savePayShipButton}
        </section>

        <h2 className="q-h2">Your own payment accounts</h2>
        <p className="q-sub">Only if you already have one. The money then goes straight to you. Passwords are stored encrypted and never shown again.</p>
        <div className="st-pair">
          {isCz && (
            <>
              <section className="st-card">
                <h3 className="q-h3">Comgate</h3>
                {plain('Merchant ID', comgateMerchantId, setComgateMerchantId)}
                {secret('Secret', hasComgateSecret, comgateSecret, setComgateSecret)}
              </section>
              <section className="st-card">
                <h3 className="q-h3">GoPay</h3>
                <div className="st-two">
                  {plain('GoID', gopayGoId, setGopayGoId)}
                  {plain('Client ID', gopayClientId, setGopayClientId)}
                </div>
                {secret('Client secret', hasGopaySecret, gopayClientSecret, setGopayClientSecret)}
              </section>
            </>
          )}
          <section className="st-card">
            <h3 className="q-h3">PayPal</h3>
            {plain('Client ID', paypalClientId, setPaypalClientId)}
            {secret('Client secret', hasPaypalSecret, paypalClientSecret, setPaypalClientSecret)}
          </section>
          <section className="st-card" data-c={paymentTestMode ? 'yellow' : undefined}>
            <h3 className="q-h3">Try it without money</h3>
            <label className="st-check"><input type="checkbox" checked={paymentTestMode} onChange={(e) => setPaymentTestMode(e.target.checked)} />Test mode</label>
            <p className="st-dim">{paymentTestMode ? 'Payments through your own accounts are not real now. Use their sandbox logins and switch this off before you sell.' : 'For the sandbox logins of your accounts. Orders are marked as tests and no money moves.'}</p>
          </section>
        </div>
        <div className="st-end">
          <button onClick={saveGatewayCredentials} disabled={isSavingGateways} className="q-btn q-btn-gl">{isSavingGateways ? 'Saving…' : 'Save my accounts'}</button>
          {said(gatewaysMsg, gatewaysMsg !== 'Saved')}
        </div>
      </>
    )
  }

  return (
    <section className="st-card">
      <h2 className="q-h3">How you send it, and for how much</h2>
      {!isCz && <p className="st-dim">These four deliver in Czechia and Slovakia. For anywhere else use your own delivery below.</p>}
      <ul className="st-ways">
        {[
          { id: 'zasilkovna', label: 'Packeta (Zásilkovna)', enabled: shipZasilkovna, setEnabled: setShipZasilkovna, price: shipZasilkovnaPrice, setPrice: setShipZasilkovnaPrice },
          { id: 'ppl', label: 'PPL to the door', enabled: shipPpl, setEnabled: setShipPpl, price: shipPplPrice, setPrice: setShipPplPrice },
          { id: 'dpd', label: 'DPD to the door', enabled: shipDpd, setEnabled: setShipDpd, price: shipDpdPrice, setPrice: setShipDpdPrice },
          { id: 'balikovna', label: 'Balíkovna', enabled: shipBalikovna, setEnabled: setShipBalikovna, price: shipBalikovnaPrice, setPrice: setShipBalikovnaPrice },
        ].map((m) => (
          <li key={m.id} data-on={m.enabled || undefined}>
            <label className="st-check"><input type="checkbox" checked={m.enabled} onChange={(e) => m.setEnabled(e.target.checked)} />{m.label}</label>
            {m.enabled && <label className="st-fee">Price<input className="q-in" type="number" min={0} value={m.price} onChange={(e) => m.setPrice(Number(e.target.value))} /></label>}
          </li>
        ))}
        <li data-on={shipOsobni || undefined}><label className="st-check"><input type="checkbox" checked={shipOsobni} onChange={(e) => setShipOsobni(e.target.checked)} />Pick up at your place, free</label></li>
      </ul>
      <div className="st-two">
        <label className="q-field">Your own delivery<input className="q-in" value={shipCustomLabel} onChange={(e) => setShipCustomLabel(e.target.value)} placeholder="Standard shipping" /></label>
        <label className="q-field">Its price<input className="q-in" type="number" min={0} value={shipCustomPrice} onChange={(e) => setShipCustomPrice(Number(e.target.value))} /></label>
      </div>
      <label className="q-field" style={{ maxWidth: 260 }}>Free from this order value (0 = never)<input className="q-in" type="number" min={0} value={freeShippingFrom} onChange={(e) => setFreeShippingFrom(Number(e.target.value))} /></label>
      {savePayShipButton}
    </section>
  )
}
