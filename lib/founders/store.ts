// Reads of the founders' program (CLAUDE.md §13zx). Server only, service role. Never throws: without
// supabase/migration-founders.sql (or without a database) `setUp` is false and the pages hide the
// program instead of showing a made-up counter.
import { supabaseAdmin } from '@/lib/supabase/admin'
import { FOUNDERS, publicFounder, seatsFrom, type FounderSeats, type PublicFounder } from './model'

export interface FounderOverview extends FounderSeats {
  setUp: boolean
  perkCredits: number
  stores: PublicFounder[]
}

const missingTable = (e: { code?: string } | null | undefined) => !!e && (e.code === '42P01' || e.code === 'PGRST205')

export const PUBLIC_SELECT = 'status, consent_reference, store_name, store_url, public_text, decided_at'

/** The counter + the approved stores that may be shown, oldest approval first. */
export async function loadFounderOverview(): Promise<FounderOverview> {
  const off: FounderOverview = { setUp: false, perkCredits: FOUNDERS.perkCredits, stores: [], ...seatsFrom(0) }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return off
  try {
    const { data, error } = await supabaseAdmin
      .from('founder_applications')
      .select(PUBLIC_SELECT)
      .eq('status', 'approved')
      .order('decided_at', { ascending: true })
      .limit(FOUNDERS.seats + 5)
      .abortSignal(AbortSignal.timeout(5000))
    if (error) {
      if (!missingTable(error)) console.warn('[founders] overview read failed:', error.message)
      return off
    }
    const rows = Array.isArray(data) ? data : []
    return {
      setUp: true,
      perkCredits: FOUNDERS.perkCredits,
      stores: rows.map(publicFounder).filter((s): s is PublicFounder => !!s),
      ...seatsFrom(rows.length),
    }
  } catch (e) {
    console.warn('[founders] overview read failed:', (e as Error).message)
    return off
  }
}

export { missingTable }
