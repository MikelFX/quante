// POST /api/qgent/chatgpt-ads — ChatGPT Ads readiness of a store (/qgent, CLAUDE.md §13zq).
// Body { url, rights: true }. Signed-in users only, free (no model call, nothing stored, nothing on
// the site changes). Answers the OpenAI product feed rows (the browser builds the CSV / JSONL
// download from them), every problem per product, and the readiness checklist in CS + EN.

import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { normalizeScanUrl } from '@/lib/qscan/net'
import { ChatGptAdsError, chatGptAdsReport } from '@/lib/qgent/chatgpt-ads'

export const maxDuration = 60

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sign in first, then check the store.' }, { status: 401 })

  let body: { url?: unknown; rights?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Something is missing in the request. Please try again.' }, { status: 400 })
  }
  const url = typeof body?.url === 'string' ? normalizeScanUrl(body.url) : null
  if (!url) return NextResponse.json({ error: 'Write the address of a website anybody can open, for example mystore.com.' }, { status: 400 })
  if (body.rights !== true) return NextResponse.json({ error: 'Tick that the store is yours or that you may use what is in it.' }, { status: 400 })

  if (!rateLimit(`qgent-oai:${userId}`, 3, 60_000).allowed || !rateLimit(`qgent-oai-h:${userId}`, 20, 3_600_000).allowed) {
    return NextResponse.json({ error: 'That is a lot of checking. Try again in a while.' }, { status: 429 })
  }

  try {
    const report = await chatGptAdsReport(url.toString())
    return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    if (err instanceof ChatGptAdsError) return NextResponse.json({ error: err.message }, { status: 422 })
    console.error('[qgent-chatgpt-ads]', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'The check did not work. Please try again.' }, { status: 500 })
  }
}
