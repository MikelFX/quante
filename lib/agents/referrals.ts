// People who come to our pages from an AI assistant's answer (owner 2026-12-14: „měř agent
// referraly“). Counted per day, source and page — no cookie, nothing stored in the browser, no
// address, no identifier: a counter, not a profile. Pure; the browser part is
// app/(site)/_components/AiReferral.tsx, the route /api/agent/v1/referral, the table
// supabase/migration-agent-referrals.sql. Tested in __tests__/agents-referrals.test.mjs.

/** Assistant hosts (and their subdomains) → the name we count under. */
const HOSTS: [RegExp, string][] = [
  [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, 'ChatGPT'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity'],
  [/(^|\.)claude\.ai$/, 'Claude'],
  [/(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$/, 'Gemini'],
  [/(^|\.)copilot\.microsoft\.com$|(^|\.)copilot\.cloud\.microsoft$/, 'Copilot'],
  [/(^|\.)chat\.deepseek\.com$/, 'DeepSeek'],
  [/(^|\.)grok\.com$/, 'Grok'],
  [/(^|\.)meta\.ai$/, 'Meta AI'],
  [/(^|\.)chat\.mistral\.ai$/, 'Le Chat'],
  [/(^|\.)you\.com$/, 'You.com'],
  [/(^|\.)phind\.com$/, 'Phind'],
]

/** utm_source values the assistants put on links (ChatGPT adds utm_source=chatgpt.com). */
const UTM: [RegExp, string][] = [
  [/^(chatgpt(\.com)?|openai(\.com)?)$/, 'ChatGPT'],
  [/^perplexity(\.ai)?$/, 'Perplexity'],
  [/^claude(\.ai)?$/, 'Claude'],
  [/^gemini(\.google\.com)?$/, 'Gemini'],
  [/^copilot(\.microsoft\.com|\.com)?$/, 'Copilot'],
  [/^deepseek(\.com)?$/, 'DeepSeek'],
  [/^grok(\.com)?$/, 'Grok'],
  [/^meta\.ai$/, 'Meta AI'],
  [/^(le-?chat|mistral(\.ai)?)$/, 'Le Chat'],
  [/^you\.com$/, 'You.com'],
  [/^phind(\.com)?$/, 'Phind'],
]

export const AI_SOURCES = [...new Set(HOSTS.map((h) => h[1]))]

/** The assistant a visit came from, or null. `referrer` = document.referrer, `utm` = utm_source. */
export function aiReferralSource(referrer: string | null | undefined, utm: string | null | undefined): string | null {
  if (referrer) {
    try {
      const host = new URL(referrer).hostname.toLowerCase()
      for (const [re, name] of HOSTS) if (re.test(host)) return name
    } catch { /* not a URL */ }
  }
  const u = (utm ?? '').trim().toLowerCase().slice(0, 60)
  if (u) for (const [re, name] of UTM) if (re.test(u)) return name
  return null
}

/** The page counted: path only, no query, lower case, ≤ 120 chars, or null for nonsense. */
export function referralPath(path: unknown): string | null {
  if (typeof path !== 'string') return null
  const p = path.split(/[?#]/)[0].toLowerCase()
  if (!/^\/[a-z0-9/._-]{0,119}$/.test(p) || p.includes('..')) return null
  return p.length > 1 ? p.replace(/\/+$/, '') : p
}
