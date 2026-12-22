import type { ReactNode } from 'react'

/** The top of /creator/designs and /creator/library: the title, and our letters-on-torn-paper still. */
export function CreatorHead({ title, lead, action }: { title: string; lead: string; action?: ReactNode }) {
  return (
    <header className="cr-top">
      <div>
        <h1>{title}</h1>
        <p>{lead}</p>
        {action}
      </div>
      <img src="/creator/letters.webp" width={1600} height={936} alt="" fetchPriority="high" />
    </header>
  )
}
