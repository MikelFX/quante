// "Connect your own domain" (AnnouncementBanner) lands here: straight to the domain search
// in the Studio's Publish tab of the user's most recently edited store, or the dashboard
// when there is no store yet. Signed out → sign in first.

import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { supabaseAdmin } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export default async function DomainsShortcut() {
  const { userId } = await auth()
  if (!userId) redirect('/login?redirect_url=%2Fdashboard%2Fdomains')

  const { data } = await supabaseAdmin
    .from('projects')
    .select('id')
    .eq('user_id', userId)
    .neq('status', 'archived')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  redirect(data?.id ? `/project/${data.id}?tab=publish` : '/dashboard')
}
