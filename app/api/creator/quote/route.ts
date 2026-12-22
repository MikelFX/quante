// POST /api/creator/quote — the credit price of a step before it runs (computed from our real costs,
// lib/creator/pricing.ts). Changes nothing.
import { NextResponse } from 'next/server'
import { normalizeSettings } from '@/lib/creator/model'
import { creatorQuote } from '@/lib/creator/pricing'

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const step = b.step === 'iterate' || b.step === 'rerender' || b.step === 'final' ? b.step : 'create'
  const settings = normalizeSettings(b)
  const q = creatorQuote(step, settings, b.hasVideo === true)
  return NextResponse.json({ step, settings, credits: q.credits })
}
