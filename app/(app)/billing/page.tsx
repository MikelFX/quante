import { auth } from '@clerk/nextjs/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRecord, hasAgencyPlan } from '@/lib/tier'
import { AGENCY_FEATURES, AGENCY_SUMMARY } from '@/lib/agency-plan'
import { CREDIT_PACKS, isStripeConfigured, stripe } from '@/lib/stripe'
import { AGENCY_ANNUAL_USD, AGENCY_MONTHLY_USD, CREDIT_COSTS, annualSavingsPercent } from '@/lib/config'
import { CREDIT_PROMO, isCreditPromoActive } from '@/lib/credit-packs'
import { PromoCountdown } from '@/components/promo/PromoCountdown'
import { PurchaseButtons } from './PurchaseButtons'
import { AgencyPortalButton } from './AgencyPortalButton'
import { AgencyUpgradeButton } from './AgencyUpgradeButton'
import { siteHref } from '@/lib/domains'
import './billing.css'
import { ensureWelcomeGrant } from '@/app/api/credits/welcome-grant'
import { getBalance } from '@/lib/credits'

interface LedgerEntry {
  id: string
  delta: number
  reason: string
  balance_after: number
  created_at: string
}

const REASON_LABELS: Record<string, string> = {
  welcome_grant:  'Welcome credits',
  generate:       'New store',
  iterate:        'Change by chat',
  section:        'New section',
  export:         'Code export',
  purchase:       'Credit pack',
  refund:         'Refund',
  qgent_swarm:    'Audit',
  qgent_review:   'Code review',
  qgent_apply:    'Code fix',
}

const STATUS_COLOR: Record<string, string> = { active: 'green', trialing: 'blue', past_due: 'yellow' }

const weekday = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })

function timeAgo(dateStr: string): string {
  const mins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function buildSparkline(history: LedgerEntry[]): number[] {
  const days: Record<string, number> = {}
  const now = Date.now()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * 86400000)
    days[d.toISOString().slice(0, 10)] = 0
  }
  for (const e of history) {
    if (e.delta < 0) {
      const day = e.created_at.slice(0, 10)
      if (day in days) days[day] += Math.abs(e.delta)
    }
  }
  return Object.values(days)
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Not known'
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

interface Props {
  searchParams: Promise<{ success?: string; cancelled?: string; credits?: string; agency_success?: string }>
}

export const metadata = { title: 'Credits and billing' }

export default async function BillingPage({ searchParams }: Props) {
  const params = await searchParams
  const { userId } = await auth()
  if (!userId) return null

  const supabase = await createClient()
  const record = await getUserRecord(userId)
  const isAgency = hasAgencyPlan(record)
  const stripeReady = isStripeConfigured()

  // Project count for agency
  const { count: projectCount } = isAgency
    ? await supabase.from('projects').select('*', { count: 'exact', head: true })
        .eq('user_id', userId).neq('status', 'archived')
    : { count: 0 }

  // ── Agency view ─────────────────────────────────────────────────────────────
  if (isAgency) {
    // Yearly or monthly: read from the subscription itself (best effort; monthly when unknown).
    let yearly = false
    if (stripeReady && record.stripe_subscription_id) {
      try {
        const sub = await stripe.subscriptions.retrieve(record.stripe_subscription_id)
        yearly = sub.items.data[0]?.price?.recurring?.interval === 'year'
      } catch { /* show monthly */ }
    }

    return (
      <div className="q-billing-wrap">
        <header><h1 className="q-h1">Credits <em>and billing</em></h1></header>

        {params.agency_success && (
          <div className="q-note" data-c="ok" style={{ margin: 0 }}>
            The Agency plan is on: unlimited stores, and generations, edits and ads without credits (fair use).
          </div>
        )}

        <section className="q-card q-pad bl-agency" id="agency">
          <div className="q-row">
            <div>
              <p style={{ display: 'flex', gap: 8, margin: '0 0 14px' }}>
                <span className="q-tag">Agency</span>
                <span className="q-tag" data-c={STATUS_COLOR[record.subscription_status ?? '']}>{(record.subscription_status ?? 'unknown').replace('_', ' ')}</span>
              </p>
              <p className="bl-price">
                ${(yearly ? AGENCY_ANNUAL_USD : AGENCY_MONTHLY_USD).toLocaleString('en-US')} <small>{yearly ? 'a year' : 'a month'}</small>
              </p>
            </div>
            <AgencyPortalButton stripeReady={stripeReady} />
          </div>
          <dl className="bl-facts">
            <div><dt>Next payment</dt><dd>{formatDate(record.current_period_end)}</dd></div>
            <div><dt>Active stores</dt><dd>{projectCount ?? 0}, no limit</dd></div>
          </dl>
        </section>

        <section>
          <h2 className="q-h2">What is included</h2>
          <ul className="bl-list q-card">
            {AGENCY_FEATURES.map(({ text, soon }) => (
              <li key={text}><span>{text}</span>{soon && <span className="q-tag" data-c="yellow">Coming soon</span>}</li>
            ))}
          </ul>
        </section>
      </div>
    )
  }

  // ── Credit / Free view ───────────────────────────────────────────────────────
  // Same one-time welcome grant as the dashboard / balance endpoint (idempotent). Runs
  // before the ledger reads so a freshly verified user sees their credits here too, and
  // tells us when the grant is still waiting on a verified email.
  const grant = await ensureWelcomeGrant(userId)
  const verificationRequired = grant.status === 'verification_required'

  // Balance comes from getBalance (latest row by seq — created_at is transaction-start
  // time and can be out of write order under concurrent ledger writes).
  const loadHistory = async (): Promise<LedgerEntry[]> => {
    const bySeq = await supabase
      .from('credit_ledger')
      .select('id, delta, reason, balance_after, created_at')
      .eq('user_id', userId)
      .order('seq', { ascending: false })
      .limit(50)
    if (!bySeq.error) return (bySeq.data ?? []) as LedgerEntry[]
    // seq column missing (migration-credits-v2.sql not applied yet) — fall back.
    const byTime = await supabase
      .from('credit_ledger')
      .select('id, delta, reason, balance_after, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(50)
    return (byTime.data ?? []) as LedgerEntry[]
  }

  const [balance, history] = await Promise.all([getBalance(userId), loadHistory()])
  const sparkline = buildSparkline(history)
  const sparkMax = Math.max(...sparkline, 1)
  const totalUsed = history.filter(e => e.delta < 0).reduce((s, e) => s + Math.abs(e.delta), 0)
  const isLow = balance < 10

  return (
    <div className="q-billing-wrap">
      <header><h1 className="q-h1">Credits <em>and billing</em></h1></header>

      {params.success && (
        <div className="q-note" data-c="ok" style={{ margin: 0 }}>Payment received. {params.credits} credits were added to your account.</div>
      )}
      {params.cancelled && (
        <div className="q-note" style={{ margin: 0 }}>Payment cancelled. Nothing was charged.</div>
      )}

      {/* Balance + a week of use */}
      <section className="q-card q-pad bl-balance">
        <div>
          <p className="bl-num">{balance}</p>
          <p className="bl-unit">credits to use</p>
          {verificationRequired
            ? <p className="q-sub">Verify your email to receive your {CREDIT_COSTS.welcome_grant} free credits.</p>
            : isLow && <p className="q-sub">Running low. A new store takes {CREDIT_COSTS.generate}.</p>}
        </div>
        <figure className="bl-week">
          <div className="bl-bars" role="img" aria-label={`Credits used in the last seven days: ${sparkline.map((n) => n).join(', ')}`}>
            {sparkline.map((n, i) => (
              <div key={i}><b>{n || ''}</b><i style={{ height: n === 0 ? 4 : Math.max(8, Math.round((n / sparkMax) * 92)) }} data-zero={n === 0 || undefined} /><span>{weekday(6 - i)}</span></div>
            ))}
          </div>
          <figcaption>{totalUsed > 0 ? `${totalUsed} credits used lately` : 'No credits used yet'}</figcaption>
        </figure>
      </section>

      {/* Credit packs */}
      <section>
        <h2 className="q-h2">Buy credits</h2>
        <p className="q-sub" style={{ margin: '6px 0 18px' }}>Pay once. Credits stay yours for as long as you have the account.</p>
        {isCreditPromoActive() && (
          <div className="q-note" data-c="warn">
            <b>Holiday offer: every pack gets {CREDIT_PROMO.percent} % of its base credits on top.</b>{' '}
            Same price, more credits. <PromoCountdown endsAt={CREDIT_PROMO.endsAt} locale="en" />
          </div>
        )}
        {!stripeReady && (
          <div className="q-note">Payments are not set up here. Add <code>STRIPE_SECRET_KEY</code> to turn them on.</div>
        )}
        <PurchaseButtons packs={CREDIT_PACKS} stripeReady={stripeReady} />
      </section>

      {/* Agency */}
      <section id="agency" className="q-card q-pad bl-agency" style={{ scrollMarginTop: 80 }}>
        <div className="q-row" style={{ alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 320px' }}>
            <p style={{ margin: '0 0 12px' }}><span className="q-tag">Two months free with the yearly plan, {annualSavingsPercent(AGENCY_MONTHLY_USD, AGENCY_ANNUAL_USD)} % less</span></p>
            <h2 className="q-h2">Agency, for people who build for clients</h2>
            <p className="q-sub" style={{ margin: '10px 0 0', color: 'var(--q-fg2)' }}>
              {AGENCY_SUMMARY} <a href={siteHref('/agencies')}>What is included</a>
            </p>
          </div>
          <AgencyUpgradeButton stripeReady={stripeReady} />
        </div>
      </section>

      <div className="bl-two">
        <section>
          <h2 className="q-h2">What costs what</h2>
          <ul className="bl-list q-card">
            {[
              ['A new store', CREDIT_COSTS.generate],
              ['A change by chat', CREDIT_COSTS.iterate],
              ['A new section', CREDIT_COSTS.section],
              ['A component of its own', CREDIT_COSTS.custom_component],
              ['The code as a ZIP, once per store', CREDIT_COSTS.export],
              ['Audit by 20 agents', CREDIT_COSTS.qgent_swarm],
            ].map(([action, cost]) => <li key={action}><span>{action}</span><b>{cost}</b></li>)}
          </ul>
          <p className="q-sub" style={{ marginTop: 14 }}><a href={siteHref('/pricing')}>The whole price list</a></p>
        </section>

        <section>
          <h2 className="q-h2">History</h2>
          {history.length === 0 ? (
            <div className="q-card q-empty"><p className="q-sub">Nothing yet.</p></div>
          ) : (
            <ul className="bl-list q-card">
              {history.slice(0, 25).map((entry) => (
                <li key={entry.id}>
                  <span>{REASON_LABELS[entry.reason] ?? entry.reason.replace(/_/g, ' ')}<small>{timeAgo(entry.created_at)}, balance {entry.balance_after}</small></span>
                  <b data-in={entry.delta > 0 || undefined}>{entry.delta > 0 ? `+${entry.delta}` : `−${Math.abs(entry.delta)}`}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
