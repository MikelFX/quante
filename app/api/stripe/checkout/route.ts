import { auth } from '@clerk/nextjs/server'
import { stripe, isStripeConfigured } from '@/lib/stripe'
import { CREDIT_PACKS, getPackDescription, packTotalCredits } from '@/lib/pricing'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: 'Stripe is not configured on this instance.' }, { status: 503 })
  }

  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { packId } = await request.json()
  const pack = CREDIT_PACKS.find((p) => p.id === packId)
  if (!pack) return NextResponse.json({ error: 'Invalid pack ID.' }, { status: 400 })

  const { origin } = new URL(request.url)
  // What this purchase grants, decided now (the webhook recomputes it from the session's own
  // creation time — this value is only shown).
  const now = new Date()
  const credits = packTotalCredits(pack, now)

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    line_items: [{
      price_data: {
        currency: 'usd',
        product_data: { name: `${credits} AssetraDigital credits`, description: getPackDescription(pack, now) },
        unit_amount: pack.priceCents,
      },
      quantity: 1,
    }],
    mode: 'payment',
    success_url: `${origin}/billing?success=1&credits=${credits}`,
    cancel_url: `${origin}/billing?cancelled=1`,
    // `type` routes the webhook explicitly. The webhook derives the credit amount from
    // the server-side pack definition + the amount actually paid — metadata.credits is
    // informational only.
    metadata: { type: 'credits', userId, credits: String(credits), packId: pack.id },
    payment_intent_data: { metadata: { type: 'credits', userId, packId: pack.id } },
  })

  return NextResponse.json({ url: session.url })
}
