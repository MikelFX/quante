// Called by deployed stores' app/terms, app/privacy, app/cookies, app/contact pages
// (server components, hosted mode — see lib/store-template/build.ts) to render live
// legal content generated from the merchant's business info. Public, no auth: the
// caller is the deployed store's own Next.js server, not a logged-in browser session
// (same pattern as app/api/store/checkout).
//
// Since scaffold 11 (CLAUDE.md §13zh) the store sends its main language (?main=) and the visitor's
// (?lang=); the page is written in the visitor's language when the store offers it, otherwise in the
// main one, and the answer says which (`lang`). Stores built before send neither and get English.

import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import type { BusinessInfo, PaymentsInfo, ShippingInfo } from '@/types/business'
import { EMPTY_BUSINESS_INFO } from '@/types/business'
import { isUuid } from '@/lib/auth/project'
import { toolsInUse, type MarketingSettings } from '@/lib/marketing/model'
import { LEGAL_PAGE_IDS, storeLegalPage, type LegalPageId } from '@/lib/store-legal'
import { mainLang, offeredLanguages, pageLang, readI18nSettings } from '@/lib/store-i18n/model'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const projectId = searchParams.get('projectId')
  const page = searchParams.get('page') as LegalPageId | null
  if (!isUuid(projectId) || !page || !LEGAL_PAGE_IDS.includes(page)) {
    return NextResponse.json({ error: 'projectId and a valid page (terms|privacy|cookies|contact) are required' }, { status: 400 })
  }

  const { data } = await supabaseAdmin
    .from('project_secrets')
    .select('merchant_json, payments_json, shipping_json')
    .eq('project_id', projectId)
    .maybeSingle()

  // The ad networks the store has switched on are named in its privacy and cookie policies
  // (CLAUDE.md §13zf). Read separately: before supabase/migration-store-marketing.sql the column is
  // missing and the pages simply name none.
  let tools: ReturnType<typeof toolsInUse> = []
  if (page === 'privacy' || page === 'cookies') {
    const { data: m, error } = await supabaseAdmin
      .from('project_secrets')
      .select('marketing_json')
      .eq('project_id', projectId)
      .maybeSingle()
    if (!error) tools = toolsInUse(((m as { marketing_json?: unknown } | null)?.marketing_json ?? {}) as MarketingSettings)
  }

  // The languages the store offers (CLAUDE.md §13zh). Read separately: before
  // supabase/migration-store-i18n.sql the column is missing and the store shows its main language
  // only (app/api/store/i18n says so too), so the terms name only that one.
  const main = mainLang(searchParams.get('main'))
  let offered: ReturnType<typeof offeredLanguages> = [main]
  {
    const { data: l, error } = await supabaseAdmin
      .from('project_secrets')
      .select('i18n_json')
      .eq('project_id', projectId)
      .maybeSingle()
    if (!error) offered = offeredLanguages(readI18nSettings((l as { i18n_json?: unknown } | null)?.i18n_json ?? null), main)
  }
  const lang = pageLang(searchParams.get('lang'), offered, main)

  const merchant = { ...EMPTY_BUSINESS_INFO, ...((data?.merchant_json as BusinessInfo | null) ?? {}) }
  const payments = (data?.payments_json as PaymentsInfo | null) ?? null
  const shipping = (data?.shipping_json as ShippingInfo | null) ?? null

  const result = storeLegalPage(page, lang, { b: merchant, p: payments, s: shipping, tools, langs: offered })

  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
}
