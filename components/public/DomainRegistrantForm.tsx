'use client'

// Registrant contact form — shown right before a domain purchase (Studio's
// Publish panel today, the marketing /domains page once that's wired up).
// This is a legal WHOIS record, not a nice-to-have: without it registerDomain()
// on the server refuses to run, and /api/domains/purchase refuses to even
// create a Stripe session. Client-side validation here is just for instant
// feedback — the server re-validates independently and is the real gate.

import { useState } from 'react'
import { type DomainRegistrant, emptyRegistrant, validateRegistrant, COUNTRY_OPTIONS } from '@/lib/domain-registrant'

export interface DomainRegistrantFormProps {
  domain: string
  price: number
  submitting: boolean
  onCancel: () => void
  onSubmit: (registrant: DomainRegistrant) => void
}

export default function DomainRegistrantForm({
  domain, price, submitting, onCancel, onSubmit,
}: DomainRegistrantFormProps) {
  const [registrant, setRegistrant] = useState<DomainRegistrant>(emptyRegistrant())
  const [touched, setTouched] = useState(false)

  const error = validateRegistrant(registrant, domain)
  const tld = domain.split('.').slice(1).join('.').toLowerCase()

  function set<K extends keyof DomainRegistrant>(key: K, value: string) {
    setRegistrant((r) => ({ ...r, [key]: value }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (error) return
    onSubmit(registrant)
  }

  const field = (label: string, key: keyof DomainRegistrant, placeholder?: string) => (
    <label className="q-field">
      {label}
      <input className="q-in" value={registrant[key]} placeholder={placeholder} onChange={(e) => set(key, e.target.value)} />
    </label>
  )

  return (
    <form onSubmit={handleSubmit} className="st-form" style={{ padding: 0 }}>
      <div>
        <h2 className="q-h2">Who will own {domain}?</h2>
        <p className="st-dim" style={{ marginTop: 6 }}>The domain registry needs it: the person or company below owns the domain, not us. ${price.toFixed(2)} a year, paid now.</p>
      </div>
      <div className="st-two">{field('First name', 'firstName')}{field('Last name', 'lastName')}</div>
      {field('Address', 'address1', 'Street and number')}
      <div className="st-two">{field('City', 'city')}{field('State or province', 'stateProvince')}</div>
      <div className="st-two">
        {field('Postal code', 'postalCode')}
        <label className="q-field">
          Country
          <select className="q-in" value={registrant.country} onChange={(e) => set('country', e.target.value)}>
            <option value="">Select…</option>
            {COUNTRY_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
          </select>
        </label>
      </div>
      <div className="st-two">{field('Phone', 'phone', '+420.777123456')}{field('E-mail', 'email', 'you@example.com')}</div>

      {tld === 'eu' && <p className="st-dim">A .eu domain needs an owner from the EU or the EEA: a citizen, a resident or an organisation.</p>}
      {touched && error && <p className="q-note" data-c="err">{error}</p>}

      <div className="q-row">
        <button type="button" onClick={onCancel} disabled={submitting} className="q-btn q-btn-gl">Cancel</button>
        <button type="submit" disabled={submitting} className="q-btn">{submitting ? 'One moment…' : `Pay $${price.toFixed(2)}`}</button>
      </div>
    </form>
  )
}
