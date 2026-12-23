import type { Metadata, Viewport } from 'next'
import { QuanteClerk } from '@/components/auth/QuanteClerk'
import '@ad/ui/styles/cream.css'
import './creator.css'
import './editor/editor.css'

// Content Creator (2026-12-22): the cream AssetraDigital look (packages/ui/styles/cream.css, §13zzc) — paper, a serif
// headline, one orange for what to press — with its own pieces under .cm.cr (creator.css). Clerk is on
// the page for its session: a token lives about a minute and only its script renews it, so without it
// the page saved, created and asked for the result of a piece as a stranger after that minute.
export const metadata: Metadata = {
  title: { absolute: 'Content Creator · AssetraDigital', template: '%s · AssetraDigital' },
  description: 'Turn a video or photo into a finished social post: video or photo, cover, caption and the prompt behind it.',
  robots: { index: false },
}
export const viewport: Viewport = { themeColor: '#faf6ee', colorScheme: 'light' }

export default function CreatorLayout({ children }: { children: React.ReactNode }) {
  return <QuanteClerk><div className="cm cr" id="top">{children}</div></QuanteClerk>
}
