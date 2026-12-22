import { Bag } from '@/components/cream/Bag'

// The dashboard is loading (server render).
export default function DashboardLoading() {
  return (
    <div className="q-page-wrap q-wait" role="status" aria-label="Loading the dashboard">
      <Bag />
    </div>
  )
}
