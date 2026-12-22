import { auth, currentUser } from '@clerk/nextjs/server'
import { SignOutButton } from '@clerk/nextjs'
import { getBalance } from '@/lib/credits'
import Link from 'next/link'
import { contact } from '@/content/assetra/site'

export const metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const { userId } = await auth()
  if (!userId) return null

  // getBalance reads the latest ledger row by seq (created_at can be out of write order).
  const [user, balance] = await Promise.all([currentUser(), getBalance(userId)])
  const facts: Array<[string, string]> = [
    ['Email', user?.emailAddresses[0]?.emailAddress ?? 'Not known'],
    ['Member since', user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Not known'],
    ['Account number', userId],
  ]

  return (
    <div className="q-settings-wrap">
      <h1 className="q-h1">Settings</h1>

      <section className="q-card q-pad">
        <h2 className="q-h2">Your account</h2>
        <dl className="q-facts">
          {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>

      <section className="q-card q-pad q-row" style={{ background: 'var(--q-yellow)' }}>
        <div>
          <h2 className="q-h2">{balance} credits</h2>
          <p className="q-sub" style={{ marginTop: 4, color: 'var(--q-fg2)' }}>{balance < 10 ? 'Running low.' : 'Ready to use in every tool.'}</p>
        </div>
        <Link href="/billing" className="q-btn">Buy credits</Link>
      </section>

      <section className="q-card q-pad q-row">
        <div>
          <h2 className="q-h2">Sign out</h2>
          <p className="q-sub" style={{ marginTop: 4 }}>On this device only.</p>
        </div>
        <SignOutButton redirectUrl="/login">
          <button type="button" className="q-btn q-btn-gl">Sign out</button>
        </SignOutButton>
      </section>

      <section className="q-card q-pad">
        <h2 className="q-h2">Delete the account</h2>
        <p className="q-sub" style={{ marginTop: 8, color: 'var(--q-fg2)' }}>
          Removes every store, ad and version for good. Write to us at <a href={`mailto:${contact.email ?? ''}`} style={{ color: 'var(--q-fg)', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}>{contact.email}</a> from the
          email of this account and we will do it.
        </p>
      </section>
    </div>
  )
}
