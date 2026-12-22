// Who runs the tools: one place for the legal pages, invoices and e-mails. The name comes from the
// website's company data (content/assetra/site.ts); what is not known yet stays a TODO(michal)
// placeholder, which isFilled() drops, so no placeholder ever reaches a page.
import { company, contact } from '@/content/assetra/site'

const companyName  = company.name
const founderName  = 'Michal Svoboda'
const founderRole  = 'Founder'
const address      = company.seat ?? 'TODO(michal): registered company address'
const ico          = company.ico ?? 'TODO(michal): Czech company ID (IČO)'
const dic          = 'TODO(michal): VAT ID (DIČ) — or leave TODO if not VAT-registered'
const contactEmail = contact.email ?? 'TODO(michal): public contact email'

/** Who runs the tools, wherever a company would otherwise appear. */
const productOf    = `Run by ${companyName}`

export const operator = {
  companyName, founderName, founderRole, productOf,
  address, ico, dic, contactEmail,
  // ── Legacy aliases ──────────────────────────────────────────────────
  // The audit brief 2.6 asked for a company block replacing the private-
  // person block, but it also mandates that Terms / Privacy / Refund /
  // Cookies pages are left untouched. Those pages read `operator.name`
  // and `operator.role`. `name` therefore maps to the LEGAL ENTITY
  // (which is now the company — the actual operator of the service, so
  // the substitution is semantically correct in every legal-page call
  // site: "operated by X", "the exclusive property of X", etc.), and
  // `role` collapses the founder line into one string for backwards
  // compat with the "{name} · {role}" pattern the impressum blocks use.
  name: companyName,
  role: `${founderRole}: ${founderName}`,
}

/** False for an unset operator field (`TODO(michal):` or the older "[TO FILL IN]"). */
export function isFilled(v: string | undefined | null): v is string {
  return !!v && !v.startsWith('TODO(michal)') && !v.includes('[TO')
}

/** "AssetraDigital, <address>" — only the fields that are filled in. */
export function operatorIdentity(): string {
  return [operator.companyName, operator.address].filter(isFilled).join(', ')
}

export const domainProvider = {
  name: 'Namecheap',
  note: 'Reseller API — adjust this name if a different registrar is used in production',
} as const
