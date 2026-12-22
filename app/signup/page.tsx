import { SignUp } from '@clerk/nextjs'
import { AuthPage } from '@/components/auth/AuthPage'
import { returnTo } from '@/lib/auth/return-to'
import { buildMetadata } from '@/lib/seo'
import { freeCredits } from '@/lib/free-credits'

// Signup is indexable: it is the landing of the free credits.
export const metadata = buildMetadata({
  title: `Start with ${freeCredits.credits} free credits`,
  description: `Create an AssetraDigital account and get ${freeCredits.credits} free credits. Describe your store and AI builds it, or make your first ads.`,
  path: '/signup',
})

type Search = Promise<Record<string, string | string[] | undefined>>

const { credits, store, photos } = freeCredits
const covers = store.fits
  ? `Enough for a store and ${store.edits} ${store.edits === 1 ? 'change' : 'changes'} in chat, or for ${photos} ad photos.`
  : `Enough for ${photos} ad photos.`

export default async function SignUpPage({ searchParams }: { searchParams: Search }) {
  // Back to where the visitor came from (e.g. /qads after "Generate") — lib/auth/after-sign-in.ts.
  const to = await returnTo(searchParams)
  return (
    <AuthPage title={<>Start with <em>{credits} credits.</em></>} text={covers} bag="orange">
      <SignUp routing="hash" forceRedirectUrl={to} signInForceRedirectUrl={to} />
    </AuthPage>
  )
}
