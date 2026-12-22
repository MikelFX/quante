'use client'

// Agency dashboard: progress of a running batch generation (lib/generation/batch.ts). Polls
// GET /api/quante/batch, which also nudges the queue, and refreshes the project grid whenever
// another store of the batch has been generated.

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface Summary { batchId: string; total: number; queued: number; running: number; completed: number; failed: number }

const POLL_MS = 6000

export function BatchBanner() {
  const router = useRouter()
  const [batches, setBatches] = useState<Summary[]>([])
  const seen = useRef(-1)

  useEffect(() => {
    let off = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      let active = false
      try {
        const res = await fetch('/api/quante/batch', { cache: 'no-store' })
        const data = res.ok ? ((await res.json()) as { batches?: Summary[] }) : null
        const list = (data?.batches ?? []).filter((b) => b.queued + b.running > 0)
        if (off) return
        setBatches(list)
        active = list.length > 0
        const done = (data?.batches ?? []).reduce((n, b) => n + b.completed, 0)
        if (seen.current >= 0 && done > seen.current) router.refresh()
        seen.current = done
      } catch {}
      if (!off && active) timer = setTimeout(tick, POLL_MS)
    }
    void tick()
    return () => { off = true; if (timer) clearTimeout(timer) }
  }, [router])

  if (!batches.length) return null
  return (
    <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
      {batches.map((b) => (
        <div key={b.batchId} className="q-note q-row" style={{ margin: 0 }}>
          <span>
            Several stores at once: <b>{b.completed} of {b.total}</b> ready
            {b.running > 0 && <>, {b.running} in progress</>}
            {b.queued > 0 && <>, {b.queued} waiting</>}
            {b.failed > 0 && <>, {b.failed} failed</>}
          </span>
          <Link href={`/new/batch?b=${b.batchId}`}>See them</Link>
        </div>
      ))}
    </div>
  )
}
