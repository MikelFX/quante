import { QuanteClerk } from '@/components/auth/QuanteClerk'
import '@ad/ui/styles/assetra.css'
import '@ad/ui/styles/paper.css'
import '@ad/ui/styles/paper-app.css'

// What's new (/changelog) in the same frame as the legal pages (app/(marketing)/layout.tsx), but the bar
// and the footer are drawn by the page: they must speak the language the page picked from `?lang=`,
// which a layout cannot read.
export default function NewsLayout({ children }: { children: React.ReactNode }) {
  return (
    <QuanteClerk>
      <div className="ad hr" id="top">
        <div className="hq qz-page">{children}</div>
      </div>
    </QuanteClerk>
  )
}
