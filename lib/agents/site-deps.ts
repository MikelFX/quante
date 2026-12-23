// Server-side loaders shared by the site MCP server (/api/mcp) and the site A2A agent
// (/api/agent/a2a): the published changelog and the free directory of agent-ready stores.
import { withPublicNames } from '@/lib/brand-names'
import { APP_ORIGIN } from '@/lib/domains'
import { RegistryUnavailable, listDirectory } from '@/lib/agent-shops/registry'
import type { ChangelogEntry } from './mcp'

export async function changelog(limit: number): Promise<ChangelogEntry[]> {
  try {
    const { supabaseAdmin } = await import('@/lib/supabase/admin')
    const { data } = await supabaseAdmin
      .from('changelog_entries')
      .select('date, title, description, slug')
      .eq('published', true)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit)
    return (data ?? []).map((r: { date: string; title: string; description: string; slug: string | null }) => ({
      date: r.date, title: withPublicNames(r.title), description: withPublicNames(r.description), url: r.slug ? `${APP_ORIGIN}/changelog#${r.slug}` : `${APP_ORIGIN}/changelog`,
    }))
  } catch {
    return []
  }
}

/** The free directory of agent-ready stores (null while the registry is not set up). */
export async function shops(p: { country: string | null; limit: number; offset: number }) {
  const country = p.country && /^[A-Za-z]{2}$/.test(p.country) ? p.country.toUpperCase() : null
  try {
    return await listDirectory({ ...p, country })
  } catch (e) {
    if (e instanceof RegistryUnavailable) return null
    throw e
  }
}
