// GET /api/account — who is signed in and how many credits they have, for the bar of the public pages
// (components/cream/Account.tsx). `?credits=1` leaves the name out: the bar asks again after every
// charge and refund. Like /api/credits/balance, the first call gives a new account its welcome credits.
// Agency gets its balance too: Creator is paid in credits on every plan.
import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import { getBalance } from '@/lib/credits'
import { getUserRecord, hasAgencyPlan } from '@/lib/tier'
import { ensureWelcomeGrant } from '../credits/welcome-grant'

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const [record, user] = await Promise.all([getUserRecord(userId), new URL(request.url).searchParams.has('credits') ? null : currentUser().catch(() => null)])
  const agency = hasAgencyPlan(record)
  const grant = agency ? null : await ensureWelcomeGrant(userId)
  const email = user?.primaryEmailAddress?.emailAddress ?? ''
  return NextResponse.json({
    ...(user && { name: user.fullName || user.username || email.split('@')[0], email, image: user.hasImage ? user.imageUrl : null }),
    agency,
    balance: grant?.status === 'granted' ? grant.balance : await getBalance(userId),
    verify: grant?.status === 'verification_required',
  }, { headers: { 'cache-control': 'private, no-store' } })
}
