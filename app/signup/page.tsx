import { SignUp } from '@clerk/nextjs'
import Link from 'next/link'
import { QuanteBrand } from '@/components/shell/QuanteBrand'
import { quanteHref } from '@/lib/domains'
import { returnTo } from '@/lib/auth/return-to'
import { buildMetadata } from '@/lib/seo'
import { HranaLight } from '../(site)/_components/HranaLight'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/hrana.css'
import '@ad/ui/styles/hrana-app.css'

// Signup indexable — this is the "convert" landing for the free-credits
// hook, so search visitors on brand-adjacent queries ("quante signup")
// should land here directly rather than bounce through /.
export const metadata = buildMetadata({
  title: 'Sign up for Quante — 12 free credits',
  description: 'Create a Quante account and get 12 free credits — no card required. Start describing your store and Quante ships the code.',
  path: '/signup',
})

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function SignUpPage({ searchParams }: { searchParams: Search }) {
  // Back to where the visitor came from (e.g. /qads after "Generate") — lib/auth/after-sign-in.ts.
  const to = await returnTo(searchParams)
  return (
    // „Hrana“ glass like the Quante pages (CLAUDE.md §13zu)
    <div className="ad hr qz-root">
    <div className="ad-q hq qnt-public qp-dark" style={{
      minHeight: '100dvh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '2rem 1rem', position: 'relative', overflow: 'hidden',
    }}>
      <HranaLight />
      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 420 }}>
        <Link href={quanteHref('/quante')} aria-label="Quante" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 44, marginBottom: 28, textDecoration: 'none' }}>
          <QuanteBrand size="lg" />
        </Link>
        <SignUp routing="hash" forceRedirectUrl={to} signInForceRedirectUrl={to} />
      </div>
    </div>
    </div>
  )
}
