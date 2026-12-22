'use client'

import { useState, useEffect } from 'react'
import { Bag } from '@/components/cream/Bag'
import type { MarketplaceListing } from './page'

interface ProjectOption { id: string; name: string }

function formatPrice(cents: number, currency: string): string {
  if (cents === 0) return 'Free'
  return new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100)
}

export function MarketplaceBrowser({
  initialListings,
  ownedListingIds,
  isSignedIn,
}: {
  initialListings: MarketplaceListing[]
  ownedListingIds: string[]
  isSignedIn: boolean
}) {
  const [owned, setOwned] = useState<Set<string>>(new Set(ownedListingIds))
  const [projects, setProjects] = useState<ProjectOption[]>([])
  const [activeListingId, setActiveListingId] = useState<string | null>(null)
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [isBuying, setIsBuying] = useState(false)
  const [buyError, setBuyError] = useState<string | null>(null)

  useEffect(() => {
    if (!isSignedIn) return
    fetch('/api/projects')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setProjects(Array.isArray(data) ? data.map((p) => ({ id: p.id, name: p.name })) : []))
      .catch(() => {})
  }, [isSignedIn])

  async function handleBuy(listingId: string) {
    if (!selectedProjectId) return
    setIsBuying(true)
    setBuyError(null)
    try {
      const res = await fetch('/api/marketplace/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, targetProjectId: selectedProjectId }),
      })
      const data = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) {
        if (res.status === 409) {
          // Already purchased — reflect it instead of leaving a dead Confirm button.
          setOwned((prev) => new Set(prev).add(listingId))
          setActiveListingId(null)
          return
        }
        setBuyError(
          data.error ??
          (res.status === 402 ? 'Paid ones are not for sale yet.' : `It was not added (${res.status}). Try it again.`)
        )
      } else {
        setOwned((prev) => new Set(prev).add(listingId))
        setActiveListingId(null)
      }
    } catch {
      setBuyError('It was not added. Check your connection and try again.')
    } finally {
      setIsBuying(false)
    }
  }

  if (initialListings.length === 0) {
    return (
      <div className="q-card q-empty">
        <span className="q-bag" aria-hidden><Bag size={96} color="blue" /></span>
        <h2 className="q-h2">The shelves are empty.</h2>
        <p className="q-sub">Nobody has shared anything yet.</p>
      </div>
    )
  }

  return (
    <div className="mk-grid">
      {initialListings.map((listing) => {
        // No payment path exists yet: the purchase endpoint only accepts free listings
        // (402 otherwise), so paid ones are shown but can't be bought. Fail closed on a
        // malformed price.
        const isPaid = !(Number.isFinite(listing.price_cents) && listing.price_cents === 0)
        return (
          <article key={listing.id} className="q-card q-pad">
            <div className="q-row">
              <span className="q-tag" data-c={listing.kind === 'component' ? 'lilac' : 'pink'}>{listing.kind === 'component' ? 'Part of a page' : 'Whole store'}</span>
              <b>{formatPrice(listing.price_cents, listing.currency)}</b>
            </div>
            <h2 className="q-h2">{listing.title}</h2>
            {listing.description && <p className="q-sub">{listing.description}</p>}

            {owned.has(listing.id) ? (
              <p className="q-tag" data-c="green">It is in your store</p>
            ) : isPaid ? (
              <p className="q-sub">Paid ones cannot be bought yet.</p>
            ) : !isSignedIn ? (
              <p className="q-sub">Sign in to add it to your store.</p>
            ) : activeListingId === listing.id ? (
              <>
                <label className="q-field">Which store?
                  <select value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)} className="q-in">
                    <option value="">Pick a store</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                {buyError && <p role="alert" className="q-note" data-c="err">{buyError}</p>}
                <div className="mk-acts">
                  <button type="button" onClick={() => handleBuy(listing.id)} disabled={!selectedProjectId || isBuying} className="q-btn q-btn-s">{isBuying ? 'Adding…' : 'Add it'}</button>
                  <button type="button" onClick={() => { setActiveListingId(null); setBuyError(null) }} className="q-btn q-btn-gl q-btn-s">Cancel</button>
                </div>
              </>
            ) : (
              <div className="mk-acts">
                <button type="button" onClick={() => { setActiveListingId(listing.id); setSelectedProjectId(''); setBuyError(null) }} className="q-btn q-btn-gl q-btn-s">Add to my store</button>
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
