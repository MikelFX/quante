// What the Agency plan includes, as the app shows it (Billing, dashboard). Every line must be
// true in code: unlimited projects (lib/tier.ts activeProjectLimit), no credits for store work
// (generate route + lib/credits.ts debitUnlessAgency), Qads fair use (lib/qads/fair-use.ts),
// white-label bulk export (app/api/export/bulk), batch generation (lib/generation/batch.ts),
// hosting (lib/hosting/gate.ts). A line that is not built yet carries `soon` and is shown as such.
// The website's Czech copy lives in content/assetra/tool-pricing.ts and reads the same numbers.
import { AGENCY_BATCH_CONCURRENCY, AGENCY_BATCH_SIZE, AGENCY_FAIR_USE } from './config'

const F = AGENCY_FAIR_USE

export const AGENCY_FEATURES: Array<{ text: string; soon?: boolean }> = [
  { text: 'Unlimited stores, no project limit' },
  { text: `Up to ${AGENCY_BATCH_SIZE} stores at once from one list, ${AGENCY_BATCH_CONCURRENCY} at a time` },
  { text: `Store generations without credits, fair use ${F.generationsPerDay} a day` },
  { text: 'Chat, editor and audit edits, image actions, insights and the agent-registry listing without credits' },
  { text: `Ads included, fair use ${F.qadsVideoSecondsPerDay} seconds of video and ${F.qadsPhotosPerDay} photos a day` },
  { text: `Bulk export of up to ${AGENCY_BATCH_SIZE} stores at once as white-label ZIPs, without our name` },
  { text: 'Production hosting for every store included' },
]

export const AGENCY_SUMMARY =
  `Unlimited stores, up to ${AGENCY_BATCH_SIZE} of them at once. New stores, edits and ads without credits (fair use), white-label export in bulk and hosting included.`
