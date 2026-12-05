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
import { quanteHref } from '@/lib/domains'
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
  welcome_grant:  'Welcome grant',
  generate:       'Generate store',
  iterate:        'Iterate',
  section:        'Regenerate section',
  export:         'Export',
  purchase:       'Purchase',
  refund:         'Refund',
}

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
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

interface Props {
  searchParams: Promise<{ success?: string; cancelled?: string; credits?: string; agency_success?: string }>
}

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
    const statusColors: Record<string, string> = {
      active: 'var(--q-ok)',
      past_due: 'var(--q-warn)',
      canceled: 'var(--q-fg3)',
      trialing: 'var(--q-acc)',
    }
    const statusColor = statusColors[record.subscription_status ?? ''] ?? 'var(--q-fg3)'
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

        {/* Page header */}
        <div style={{ marginBottom: 4 }}>
          <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', margin: '0 0 8px' }}>billing</p>
          <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-.03em', color: 'var(--q-fg)', margin: 0 }}>Credits & Billing</h1>
        </div>

        {params.agency_success && (
          <div style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid rgb(var(--q-ok-rgb) / .3)', background: 'rgb(var(--q-ok-rgb) / .07)', fontSize: 13, color: 'var(--q-ok-text)' }}>
            Agency plan activated — unlimited stores, and generations, edits and Qads without credits (fair use).
          </div>
        )}

        {/* Subscription card */}
        <div style={{ borderRadius: 14, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'var(--q-s1)', boxShadow: '0 0 60px rgb(var(--q-acc-rgb) / .08)', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{
                  fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: '.07em',
                  padding: '2px 8px', borderRadius: 99,
                  background: 'rgb(var(--q-ok-rgb) / .12)',
                  color: 'var(--q-ok-text)', border: '1px solid rgb(var(--q-ok-rgb) / .25)',
                }}>
                  Agency
                </span>
                <span style={{
                  fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600,
                  textTransform: 'uppercase', letterSpacing: '.06em',
                  color: statusColor,
                }}>
                  {record.subscription_status ?? 'unknown'}
                </span>
              </div>
              <p style={{ fontSize: 28, fontWeight: 700, fontFamily: 'var(--q-mono)', letterSpacing: '-.03em', color: 'var(--q-fg)', margin: 0 }}>
                ${(yearly ? AGENCY_ANNUAL_USD : AGENCY_MONTHLY_USD).toLocaleString('en-US')}
                <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--q-fg3)', marginLeft: 4 }}>{yearly ? '/year' : '/month'}</span>
              </p>
            </div>
            <AgencyPortalButton stripeReady={stripeReady} />
          </div>

          <div className="billing-info-grid">
            <div style={{ background: 'rgb(var(--q-ink-rgb) / .03)', borderRadius: 8, padding: '10px 14px' }}>
              <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', margin: '0 0 4px' }}>
                Next billing
              </p>
              <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--q-fg)', margin: 0 }}>
                {formatDate(record.current_period_end)}
              </p>
            </div>
            <div style={{ background: 'rgb(var(--q-ink-rgb) / .03)', borderRadius: 8, padding: '10px 14px' }}>
              <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', margin: '0 0 4px' }}>
                Active stores
              </p>
              <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--q-fg)', margin: 0 }}>
                {projectCount ?? 0} · no limit
              </p>
            </div>
          </div>
        </div>

        {/* Features */}
        <section>
          <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', marginBottom: 12 }}>
            What{"'"}s included
          </p>
          <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'hidden' }}>
            {AGENCY_FEATURES.map(({ text, soon }, i, arr) => (
              <div key={text} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 16px', borderBottom: i < arr.length - 1 ? '1px solid rgb(var(--q-ink-rgb) / .05)' : 'none' }}>
                <span style={{ fontSize: 13, color: soon ? 'var(--q-fg3)' : 'var(--q-fg)' }}>{text}</span>
                <span style={{ fontSize: soon ? 11 : 13, color: soon ? 'var(--q-fg3)' : 'var(--q-ok-text)', fontFamily: 'var(--q-mono)', whiteSpace: 'nowrap' }}>{soon ? 'Coming soon' : '✓'}</span>
              </div>
            ))}
          </div>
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

      {/* Page header */}
      <div style={{ marginBottom: 4 }}>
        <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', margin: '0 0 8px' }}>billing</p>
        <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-.03em', color: 'var(--q-fg)', margin: 0 }}>Credits & Billing</h1>
      </div>

      {/* Notifications */}
      {params.success && (
        <div style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid rgb(var(--q-ok-rgb) / .3)', background: 'rgb(var(--q-ok-rgb) / .07)', fontSize: 13, color: 'var(--q-ok-text)' }}>
          Payment confirmed — {params.credits} credits added to your account.
        </div>
      )}
      {params.cancelled && (
        <div style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-ink-rgb) / .03)', fontSize: 13, color: 'var(--q-fg3)' }}>
          Payment cancelled. No credits were charged.
        </div>
      )}

      {/* Balance hero */}
      <div style={{ borderRadius: 14, border: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'var(--q-s1)', boxShadow: '0 0 60px rgb(var(--q-acc-rgb) / .08)', padding: '20px 22px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: isLow ? 'var(--q-warn)' : 'var(--q-acc)', boxShadow: isLow ? '0 0 8px rgb(var(--q-warn-rgb) / .6)' : '0 0 8px rgb(var(--q-acc-rgb) / .6)', flexShrink: 0, animation: 'dot-pulse 2.4s ease-in-out infinite' }} />
            <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg3)', margin: 0 }}>
              Credit balance
            </p>
          </div>
          <div style={{ textShadow: '0 0 40px rgb(var(--q-acc-rgb) / .4)' }}>
            <p style={{ fontSize: 'clamp(40px, 10.7vw, 64px)', fontWeight: 700, fontFamily: 'var(--q-mono)', letterSpacing: '-.04em', color: 'var(--q-fg)', lineHeight: 1, margin: '0 0 6px' }}>
              {balance}
            </p>
          </div>
          <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>credits remaining</p>
          {verificationRequired ? (
            <p style={{ fontSize: 11, color: 'var(--q-warn-text)', margin: '8px 0 0' }}>
              Verify your email to receive your {CREDIT_COSTS.welcome_grant} free credits.
            </p>
          ) : isLow && (
            <p style={{ fontSize: 11, color: 'var(--q-warn-text)', marginTop: 8, margin: '8px 0 0' }}>Low balance — top up to keep building.</p>
          )}
        </div>

        {/* Sparkline */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', margin: 0 }}>
            {totalUsed > 0 ? `−${totalUsed} used` : 'no usage yet'}
          </p>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 36 }}>
            {sparkline.map((val, i) => (
              <div
                key={i}
                style={{
                  width: 8, borderRadius: 3,
                  height: val === 0 ? 4 : Math.max(4, Math.round((val / sparkMax) * 36)),
                  background: val === 0 ? 'rgb(var(--q-ink-rgb) / .07)' : 'rgb(var(--q-acc-rgb) / .55)',
                  transition: 'height 0.3s',
                }}
              />
            ))}
          </div>
          <p style={{ fontSize: 10, color: 'var(--q-fg4)', margin: 0 }}>7-day usage</p>
        </div>
      </div>

      {/* Agency upsell */}
      <div id="agency" style={{ scrollMarginTop: 80, borderRadius: 12, border: '1px solid rgb(var(--q-ok-rgb) / .15)', background: 'rgb(var(--q-ok-rgb) / .04)', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-fg)', margin: '0 0 3px' }}>
            Agency plan — ${AGENCY_MONTHLY_USD}/month, or ${AGENCY_ANNUAL_USD.toLocaleString('en-US')}/year
            <span className="q-save">2 months free · save {annualSavingsPercent(AGENCY_MONTHLY_USD, AGENCY_ANNUAL_USD)} %</span>
          </p>
          <p style={{ fontSize: 12, color: 'var(--q-fg3)', margin: 0 }}>{AGENCY_SUMMARY}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <a href={quanteHref('/quante#cenik')} style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none', color: 'var(--q-ok-text)', whiteSpace: 'nowrap' }}>
            What&apos;s included →
          </a>
          <AgencyUpgradeButton stripeReady={stripeReady} />
        </div>
      </div>

      {/* Credit packs */}
      <section style={{ paddingTop: 4 }}>
        <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', marginBottom: 16 }}>Buy credits</p>
        {isCreditPromoActive() && (
          <div className="q-promo-note">
            <b>Holiday offer: +{CREDIT_PROMO.percent} % credits on every pack.</b>
            <span>Same price, more credits. <PromoCountdown endsAt={CREDIT_PROMO.endsAt} locale="en" /></span>
          </div>
        )}
        {!stripeReady && (
          <div style={{ marginBottom: 12, padding: '9px 12px', borderRadius: 7, border: '1px solid rgb(var(--q-warn-rgb) / .2)', background: 'rgb(var(--q-warn-rgb) / .05)', fontSize: 12, color: 'var(--q-warn-text)' }}>
            Stripe not configured — add <code style={{ fontFamily: 'var(--q-mono)', background: 'rgb(var(--q-ink-rgb) / .07)', padding: '1px 5px', borderRadius: 3 }}>STRIPE_SECRET_KEY</code> to enable purchases.
          </div>
        )}
        <PurchaseButtons packs={CREDIT_PACKS} stripeReady={stripeReady} />
      </section>

      {/* What costs what */}
      <section>
        <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', marginBottom: 12 }}>What costs what</p>
        <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'hidden' }}>
          {[
            ['Full generation',   `${CREDIT_COSTS.generate} cr`],
            ['Iteration / patch', `${CREDIT_COSTS.iterate} cr`],
            ['Regenerate section', `${CREDIT_COSTS.section} cr`],
            ['Custom component',  `${CREDIT_COSTS.custom_component} cr`],
            ['Export ZIP',        `${CREDIT_COSTS.export} cr · once per store`],
            ['Welcome grant',     `+${CREDIT_COSTS.welcome_grant} cr free`],
          ].map(([action, cost], i, arr) => (
            <div key={action} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', borderBottom: i < arr.length - 1 ? '1px solid rgb(var(--q-ink-rgb) / .05)' : 'none' }}>
              <span style={{ fontSize: 13, color: 'var(--q-fg)' }}>{action}</span>
              <span style={{ fontSize: 11, fontFamily: 'var(--q-mono)', color: cost.startsWith('+') ? 'var(--q-ok-text)' : 'var(--q-fg3)' }}>{cost}</span>
            </div>
          ))}
        </div>
      </section>

      {/* History */}
      <section>
        <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--q-fg4)', marginBottom: 12 }}>History</p>
        {history.length === 0 ? (
          <div style={{ borderRadius: 10, border: '1px dashed rgb(var(--q-ink-rgb) / .09)', padding: '2rem', textAlign: 'center' }}>
            <p style={{ fontSize: 13, color: 'var(--q-fg3)', margin: 0 }}>No transactions yet.</p>
          </div>
        ) : (
          <div style={{ borderRadius: 10, border: '1px solid rgb(var(--q-ink-rgb) / .07)', overflow: 'hidden' }}>
            <div className="billing-hist-row" style={{ padding: '8px 16px', borderBottom: '1px solid rgb(var(--q-ink-rgb) / .07)', background: 'rgb(var(--q-ink-rgb) / .02)' }}>
              <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg4)', margin: 0 }}>Action</p>
              <p style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg4)', margin: 0, textAlign: 'right' }}>Amount</p>
              <p className="billing-hist-hide" style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg4)', margin: 0, textAlign: 'right' }}>Balance</p>
              <p className="billing-hist-hide" style={{ fontSize: 10, fontFamily: 'var(--q-mono)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--q-fg4)', margin: 0, textAlign: 'right' }}>When</p>
            </div>
            {history.slice(0, 25).map((entry, idx) => (
              <div key={entry.id} className="billing-hist-row" style={{ padding: '10px 16px', borderBottom: idx < Math.min(history.length, 25) - 1 ? '1px solid rgb(var(--q-ink-rgb) / .04)' : 'none' }}>
                <span style={{ fontSize: 13, color: 'var(--q-fg)' }}>{REASON_LABELS[entry.reason] ?? entry.reason}</span>
                <span style={{ fontSize: 12, fontFamily: 'var(--q-mono)', color: entry.delta > 0 ? 'var(--q-ok-text)' : 'var(--q-fg3)', textAlign: 'right' }}>
                  {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                </span>
                <span className="billing-hist-hide" style={{ fontSize: 12, fontFamily: 'var(--q-mono)', color: 'var(--q-fg4)', textAlign: 'right' }}>{entry.balance_after}</span>
                <span className="billing-hist-hide" style={{ fontSize: 11, color: 'var(--q-fg4)', textAlign: 'right', whiteSpace: 'nowrap' }}>{timeAgo(entry.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
