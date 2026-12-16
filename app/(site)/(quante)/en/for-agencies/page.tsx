import type { Metadata } from 'next'
import { AGENCY_PAGE } from '@/content/assetra/modules'
import { AgencyPage } from '../../../_components/quante/AgencyPage'
import { quanteShare } from '../../../_components/seo'

// quantecode.com/en/for-agencies: the Agency plan apart from the credit pricing (owner 2026-12-16).
// Czech at /quante/pro-agentury.
const title = 'Quante for agencies: Agency without credits'
const description = 'The Agency plan for agencies and studios: unlimited stores, batch generation, edits, Qads and hosting without credits. Monthly or yearly, with a calculator for when it pays off.'

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  ...quanteShare({ path: AGENCY_PAGE.en, title, description, locale: 'en', alternate: { cs: AGENCY_PAGE.cs, en: AGENCY_PAGE.en } }),
}

export default function AgencyEnPage() {
  return <AgencyPage locale="en" />
}
