import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { MarketplaceBrowser } from './MarketplaceBrowser'
import './marketplace.css'

export interface MarketplaceListing {
  id: string
  kind: 'component' | 'starter_store'
  title: string
  description: string | null
  price_cents: number
  currency: string
  seller_user_id: string
  created_at: string
}

export default async function MarketplacePage() {
  const { userId } = await auth()

  const { data: listings } = await supabaseAdmin
    .from('marketplace_listings')
    .select('id, kind, title, description, price_cents, currency, seller_user_id, created_at')
    .eq('status', 'listed')
    .order('created_at', { ascending: false })
    .limit(60)

  let ownedListingIds: string[] = []
  if (userId) {
    const { data: purchases } = await supabaseAdmin
      .from('marketplace_purchases')
      .select('listing_id')
      .eq('buyer_user_id', userId)
    ownedListingIds = (purchases ?? []).map((p) => p.listing_id as string)
  }

  return (
    <div className="q-page-wrap">
      <h1 className="q-h1">Marketplace</h1>
      <p className="q-lead">Parts of pages and whole stores other people made. Add one and you get your own copy, in your own store.</p>
      <p className="q-note mk-note">For now you can take the free ones. A free part you share shows up here once it passes our check. Paid parts and whole stores we look at first.</p>
      <MarketplaceBrowser
        initialListings={(listings ?? []) as MarketplaceListing[]}
        ownedListingIds={ownedListingIds}
        isSignedIn={!!userId}
      />
    </div>
  )
}
