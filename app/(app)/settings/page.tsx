import { auth, currentUser } from '@clerk/nextjs/server'
import { SignOutButton } from '@clerk/nextjs'
import { getBalance } from '@/lib/credits'
import Link from 'next/link'
import { LiquidHeading } from '@ad/ui/liquid'

export const metadata = { title: 'Settings — Quante' }

const cardSt: React.CSSProperties = {
  borderRadius: 12,
  border: '1px solid rgb(var(--q-ink-rgb) / .07)',
  background: 'var(--q-s1)',
  boxShadow: '0 0 0 1px rgb(var(--q-ink-rgb) / .06), 0 4px 20px rgba(0,0,0,.3)',
  overflow: 'hidden',
}

const cardHeaderSt: React.CSSProperties = {
  padding: '10px 18px',
  borderBottom: '1px solid rgb(var(--q-ink-rgb) / .06)',
  fontSize: 10,
  fontFamily: 'var(--q-mono)',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '.07em',
  color: 'var(--q-fg4)',
}


export default async function SettingsPage() {
  const { userId } = await auth()
  if (!userId) return null

  // getBalance reads the latest ledger row by seq (created_at can be out of write order).
  const [user, balance] = await Promise.all([currentUser(), getBalance(userId)])
  const email = user?.emailAddresses[0]?.emailAddress ?? '—'
  const createdAt = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : '—'

  return (
    <div className="q-settings-wrap">

      <div style={{ marginBottom: 16 }}>
        <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', margin: '0 0 8px' }}>account</p>
        <LiquidHeading as="h1" className="q-h1" stageClassName="q-h1-stage">Settings</LiquidHeading>
        <p style={{ fontSize: 13, color: 'var(--q-fg3)', margin: 0 }}>Manage your account and preferences.</p>
      </div>

      {/* Account */}
      <div style={cardSt}>
        <p style={cardHeaderSt}>Account</p>
        <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>Email</p>
            <p style={{ fontSize: 14, fontFamily: 'var(--q-mono)', color: 'var(--q-fg)', margin: 0, fontWeight: 500 }}>{email}</p>
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>User ID</p>
            <p style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: 'var(--q-fg3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>{userId}</p>
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>Member since</p>
            <p style={{ fontSize: 13, color: 'var(--q-fg3)', margin: 0 }}>{createdAt}</p>
          </div>
        </div>
      </div>

      {/* Credits */}
      <div style={cardSt}>
        <p style={cardHeaderSt}>Credits</p>
        <div className="q-settings-row">
          <div>
            <p style={{ fontSize: 'clamp(32px, 8.5vw, 48px)', fontWeight: 700, fontFamily: 'var(--q-mono)', letterSpacing: '-.04em', color: 'var(--q-fg)', lineHeight: 1, margin: '0 0 4px', textShadow: '0 0 40px rgb(var(--q-acc-rgb) / .4)' }}>{balance}</p>
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>credits remaining</p>
            {balance < 10 && (
              <p style={{ fontSize: 11, color: 'var(--q-warn-text)', marginTop: 5 }}>Low balance</p>
            )}
          </div>
          <Link
            href="/billing"
            style={{
              fontSize: 12, fontWeight: 600, padding: '10px 16px', borderRadius: 8,
              border: '1px solid rgb(var(--q-acc-rgb) / .3)', background: 'rgb(var(--q-acc-rgb) / .08)',
              color: 'var(--q-acc-text)', textDecoration: 'none', flexShrink: 0,
              transition: 'background 0.12s',
            }}
          >
            Buy credits →
          </Link>
        </div>
      </div>

      {/* Sign out */}
      <div style={cardSt}>
        <div className="q-settings-row">
          <div>
            <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--q-fg)', margin: '0 0 3px' }}>Sign out</p>
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>Sign out of your Quante account</p>
          </div>
          <SignOutButton redirectUrl="/login">
            <button style={{
              fontSize: 12, fontWeight: 500, padding: '10px 16px', borderRadius: 8, cursor: 'pointer',
              border: '1px solid rgb(var(--q-ink-rgb) / .09)', background: 'transparent',
              color: 'var(--q-fg3)', flexShrink: 0,
            }}>
              Sign out
            </button>
          </SignOutButton>
        </div>
      </div>

      {/* Danger zone */}
      <div style={{ ...cardSt, border: '1px solid rgb(var(--q-danger-rgb) / .18)' }}>
        <p style={{ ...cardHeaderSt, color: 'rgb(var(--q-danger-rgb) / .6)' }}>Danger zone</p>
        <div className="q-settings-row">
          <div>
            <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--q-fg)', margin: '0 0 3px' }}>Delete account</p>
            <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>Permanently removes all projects, manifests, and data. Cannot be undone.</p>
          </div>
          <button
            disabled
            title="Contact support to delete your account"
            style={{
              fontSize: 12, fontWeight: 500, padding: '10px 16px', borderRadius: 8,
              border: '1px solid rgb(var(--q-danger-rgb) / .25)', background: 'transparent',
              color: 'rgb(var(--q-danger-rgb) / .45)', cursor: 'not-allowed', flexShrink: 0,
            }}
          >
            Delete
          </button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--q-fg4)', padding: '0 18px 14px', margin: 0 }}>
          To delete your account, contact <a href="mailto:support@quantecode.com" style={{ color: 'var(--q-acc-text)', textDecoration: 'none' }}>support@quantecode.com</a>.
        </p>
      </div>

    </div>
  )
}
