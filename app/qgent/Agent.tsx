'use client'

// One of the twenty agents: a small shopping bag with its name on a sign (the same bag and colour as on
// /audit). On the stage it stands on a point given as a transform; the stage moves it by CSS transition.

import { agentColor } from '@/lib/qgent/swarm/agents'

export function Agent({ index, name, x, y, busy, hidden }: { index: number; name: string; x: number; y: number; busy?: boolean; hidden?: boolean }) {
  const c = agentColor(index)
  return (
    <span className="qg-ag" data-c={c} data-busy={busy ? '' : undefined} data-hidden={hidden ? '' : undefined} aria-hidden="true" style={{ transform: `translate3d(${x}px, ${y}px, 0)` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 9 kB still of the bag, drawn many times */}
      <img src={`/home/walk-${c}.webp`} alt="" width={40} height={38} />
      <b>{name}</b>
    </span>
  )
}

/** The agent's name on a sticker in its colour (the list of findings, a pin). */
export function AgentName({ index, name }: { index: number; name: string }) {
  return <b className="qg-name" data-c={agentColor(index)}>{name}</b>
}

/** A few of the bags side by side. */
export function AgentBags({ n, size }: { n: number; size: number }) {
  return (
    <span className="qg-bags" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- see above
        <img key={i} src={`/home/walk-${agentColor(i)}.webp`} alt="" width={size} height={Math.round(size * 0.96)} />
      ))}
    </span>
  )
}
