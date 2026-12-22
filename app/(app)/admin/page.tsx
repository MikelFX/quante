import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/admin'
import { ChangelogAdmin, type ChangelogEntry } from './ChangelogAdmin'
import { StoreUpdatesAdmin } from './StoreUpdatesAdmin'
import { QboxAdmin } from './QboxAdmin'
import { SuppliersAdmin } from './SuppliersAdmin'
import { AuditAdmin } from './AuditAdmin'
import { ProInterestAdmin } from './ProInterestAdmin'
import { FoundersAdmin } from './FoundersAdmin'
import { DomainsAdmin } from './DomainsAdmin'
import { CreatorDesignsAdmin } from './CreatorDesignsAdmin'
import './admin.css'

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

const TONE: Record<string, string> = { active: 'green', trialing: 'blue', past_due: 'red' }

interface AgencyUser {
  id: string
  tier: string
  subscription_status: string | null
  current_period_end: string | null
  project_limit: number
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
}

export default async function AdminPage() {
  const { userId } = await auth()
  if (!userId) redirect('/login')

  // Shared gate: verified primary email in ADMIN_EMAILS (fails closed if unset).
  if (!(await requireAdmin())) redirect('/dashboard')

  const { data: agencyUsers } = await supabaseAdmin
    .from('users')
    .select('id, tier, subscription_status, current_period_end, project_limit, stripe_customer_id, stripe_subscription_id')
    .eq('tier', 'agency')
    .order('id')

  // Get project counts for each agency user
  const counts: Record<string, number> = {}
  if (agencyUsers && agencyUsers.length > 0) {
    const ids = (agencyUsers as AgencyUser[]).map((u) => u.id)
    for (const uid of ids) {
      const { count } = await supabaseAdmin
        .from('projects')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', uid)
        .neq('status', 'archived')
      counts[uid] = count ?? 0
    }
  }

  const users = (agencyUsers ?? []) as AgencyUser[]

  const { data: changelogRows, error: changelogError } = await supabaseAdmin
    .from('changelog_entries')
    .select('id, date, title, description, tags, published, deployment_id')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50)
  if (changelogError) console.error('[admin] changelog fetch failed:', changelogError)
  const changelogEntries = (changelogRows ?? []) as ChangelogEntry[]

  return (
    <div className="q-page-wrap am">
      <h1 className="q-h1">Admin</h1>
      <p className="q-lead">Only you see this page.</p>
      <nav className="am-chips" aria-label="On this page">
        {[['founders', 'Founders'], ['designs', 'Designs'], ['domains', 'Domains'], ['audits', 'Free audits'], ['pro', 'Pro plan'], ['suppliers', 'Suppliers'], ['sandbox', 'Sandbox'], ['agencies', 'Agencies'], ['updates', 'Store updates'], ['news', 'What’s new']].map(([id, name]) => <a key={id} href={`#${id}`} className="st-pick">{name}</a>)}
      </nav>

      <FoundersAdmin />
      <CreatorDesignsAdmin />
      <DomainsAdmin />
      <AuditAdmin />
      <ProInterestAdmin />
      <SuppliersAdmin />
      <QboxAdmin />

      <section id="agencies" className="q-card q-pad am-part">
        <header>
          <h2 className="q-h2">Agencies</h2>
          <p>{users.length} on the plan</p>
        </header>
        {users.length === 0 ? <p className="am-none">No agency has the plan yet.</p> : (
          <div className="am-wide">
            <table className="q-table">
              <thead><tr>{['Account', 'Plan', 'Stores', 'Next payment', 'Stripe'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><small>{u.id}</small></td>
                    <td><span className="q-tag" data-c={TONE[u.subscription_status ?? '']}>{u.subscription_status?.replace('_', ' ') ?? 'None'}</span></td>
                    <td>{counts[u.id] ?? 0}</td>
                    <td>{formatDate(u.current_period_end)}</td>
                    <td><small>{u.stripe_subscription_id}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <StoreUpdatesAdmin />
      <ChangelogAdmin entries={changelogEntries} />
    </div>
  )
}
