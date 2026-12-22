// Consent page of the Sandbox (Qbox) MCP connector's OAuth sign-in (lib/qbox/oauth.ts). The MCP client (e.g.
// Claude after "Add custom connector") sends the person here; Allow posts to /api/qbox/oauth/authorize.
import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { Check } from 'lucide-react'
import { Brand } from '@/components/shell/Brand'
import { QboxNotSetUpError, betaMember } from '@/lib/qbox/store'
import { AUTHORIZE_PATH, oauthSecret, parseAuthorize } from '@/lib/qbox/oauth'
import { QBOX_PRICING } from '@/lib/qbox/limits'
import '@ad/ui/styles/assetra.css'
import '../../qads/qads.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'
import '../qbox.css'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Connect your agent', robots: { index: false, follow: false } }

type Search = Record<string, string | string[] | undefined>

function Shell({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="ad hr" lang="en">
      <div className="hq qz qz-page qb qb-ask">
        <Brand size={25} />
        <main className="qb-card qb-ask-c">
          <h1 className="qz-h1">{title}</h1>
          {children}
        </main>
      </div>
    </div>
  )
}

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Search> }) {
  const raw = await searchParams
  const q: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') q[k] = v
  const secret = oauthSecret(process.env)
  if (!secret) return <Shell title="Not open yet"><p>Signing in from other apps is not set up yet.</p></Shell>

  const p = parseAuthorize(secret, q)
  if (!p.ok) {
    return <Shell title="That didn’t work"><p>{p.error.includes(' ') ? p.error : 'Your AI app did not send everything we need. Remove the connector there and add it again.'}</p></Shell>
  }

  const { userId } = await auth()
  if (!userId) {
    const back = `${AUTHORIZE_PATH}?${new URLSearchParams(q)}`
    redirect(`/login?redirect_url=${encodeURIComponent(back)}`)
  }

  let member = null
  try {
    member = await betaMember(userId)
  } catch (e) {
    if (!(e instanceof QboxNotSetUpError)) throw e
  }
  if (!member) {
    return <Shell title="One step first"><p>This account has no Sandbox yet. <a href="/qbox">Open Sandbox</a>, get your place there and connect again.</p></Shell>
  }

  const backTo = new URL(p.req.redirectUri).host
  return (
    <Shell title={<>Let <em>{p.req.client.name}</em> in?</>}>
      <p>It gets a key to your Sandbox. With it, it can:</p>
      <ul>
        <li><Check aria-hidden="true" />start and stop machines</li>
        <li><Check aria-hidden="true" />run commands in them</li>
        <li><Check aria-hidden="true" />read and write files there</li>
      </ul>
      <p>The machines are paid from your balance, {QBOX_PRICING.vcpuMinutesPerUsd} vCPU minutes for $1.</p>
      <form method="post" action="/api/qbox/oauth/authorize">
        {Object.entries(q).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <button type="submit" name="decision" value="deny" className="q-btn-gl">Cancel</button>
        <button type="submit" name="decision" value="allow" className="q-btn">Allow</button>
      </form>
      <p className="qb-hint">You go back to <b>{backTo}</b>. To take the key away, delete “{p.req.client.name} · connector” on the Sandbox page.</p>
    </Shell>
  )
}
