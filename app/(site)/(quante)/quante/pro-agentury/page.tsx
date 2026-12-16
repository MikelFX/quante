import type { Metadata } from 'next'
import { AGENCY_PAGE } from '@/content/assetra/modules'
import { AgencyPage } from '../../../_components/quante/AgencyPage'
import { quanteShare } from '../../../_components/seo'

// quantecode.com/quante/pro-agentury: the Agency plan apart from the credit pricing (owner
// 2026-12-16). English at /en/for-agencies.
const title = 'Quante pro agentury: Agency bez kreditů'
const description = 'Měsíční tarif Agency pro agentury a studia: neomezeně obchodů, hromadné generování, úpravy, Qads i hosting bez kreditů. Měsíčně nebo ročně, s kalkulačkou, kdy se vyplatí.'

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  ...quanteShare({ path: AGENCY_PAGE.cs, title, description, alternate: { cs: AGENCY_PAGE.cs, en: AGENCY_PAGE.en } }),
}

export default function AgencyCsPage() {
  return <AgencyPage />
}
