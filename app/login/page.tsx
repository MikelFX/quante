import { SignIn } from '@clerk/nextjs'
import { AuthPage } from '@/components/auth/AuthPage'
import { returnTo } from '@/lib/auth/return-to'
import { buildMetadata } from '@/lib/seo'

// noindex on purpose — auth pages have no search-intent value and can
// confuse SERPs into ranking a sign-in over the actual landing page.
// Every marketing route Google should rank is enumerated in sitemap.ts;
// this one isn't.
export const metadata = buildMetadata({
  title: 'Log in',
  description: 'Sign in to your AssetraDigital account: your stores, ads, audits and credits.',
  path: '/login',
  robots: 'noindex',
})

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  // Back to where the visitor came from (e.g. /qads after "Generate") — lib/auth/after-sign-in.ts.
  const to = await returnTo(searchParams)
  return (
    <AuthPage title={<>Welcome <em>back.</em></>} text="Your stores, ads and credits are where you left them." bag="pink">
      <SignIn routing="hash" forceRedirectUrl={to} signUpForceRedirectUrl={to} />
    </AuthPage>
  )
}
