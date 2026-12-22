import type { Metadata, Viewport } from 'next'
import '@ad/ui/styles/cream.css'
import './creator.css'
import './editor/editor.css'

// Content Creator (2026-12-22): the cream AssetraDigital look (packages/ui/styles/cream.css, §13zzc) — paper, a serif
// headline, one orange for what to press — with its own pieces under .cm.cr (creator.css). Sign-in
// is read on the server (auth()); the page renders no Clerk components, so no ClerkProvider here.
export const metadata: Metadata = {
  title: { absolute: 'Content Creator · AssetraDigital', template: '%s · AssetraDigital' },
  description: 'Turn a video or photo into a finished social post: video or photo, cover, caption and the prompt behind it.',
  robots: { index: false },
}
export const viewport: Viewport = { themeColor: '#faf6ee', colorScheme: 'light' }

export default function CreatorLayout({ children }: { children: React.ReactNode }) {
  return <div className="cm cr" id="top">{children}</div>
}
