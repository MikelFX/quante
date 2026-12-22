import { AGENT_NAMES } from '@/content/tools'
import { AGENT_TILES } from '@/lib/qgent/swarm/tiles'

const COLORS = ['orange', 'blue', 'pink', 'yellow', 'lilac', 'green'] as const

const Row = () => (
  <ul>
    {AGENT_TILES.map((a, i) => (
      <li key={a.id}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a 10 kB still of the bag, drawn many times */}
        <img src={`/home/walk-${COLORS[i % COLORS.length]}.webp`} alt="" width={240} height={230} />
        <i data-echo={AGENT_NAMES[a.id] ?? a.name} />
      </li>
    ))}
  </ul>
)

/** The twenty agents walking into a shop: one row of bags with name signs, gliding into the door. */
export function WalkIn() {
  return (
    <div className="cm-walk" data-loop aria-hidden="true">
      <svg className="shop" viewBox="0 0 560 560" stroke="#0d0c0b" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M44 214h472v344H44z" fill="#fffaf1" />
        <path d="M64 96h432v70H64z" fill="#e0317f" />
        <text x="280" y="147" textAnchor="middle" stroke="none" fill="#fffaf1" fontSize="48" fontFamily="var(--cm-serif), Georgia, serif" fontStyle="italic" fontWeight="500">Your store</text>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={`M${24 + i * 64} 166h64v66a32 32 0 0 1-64 0z`} fill={i % 2 ? '#fffaf1' : '#ff7436'} />)}
        <path d="M252 308h226v138H252z" fill="#b3d3f6" />
        <path d="M252 408h226" />
        <path d="M282 408v-42h44v42M326 378h12a10 10 0 0 1 0 20h-12" fill="#fbdc7b" /><path d="M366 408c-10-24 8-30 6-54h20c-2 24 16 30 6 54z" fill="#f9c3d6" /><path d="M420 408v-58h34v58z" fill="#8fd29a" />
        <path d="M270 330l34-14M270 348l70-30" stroke="#fff" strokeWidth="7" />
        <path d="M244 446h242v18H244z" fill="#ff7436" />
        <path d="M84 558V336a62 62 0 0 1 124 0v222z" fill="#0d0c0b" />
        <path d="M226 324v32M226 356l-13 20h26z" strokeWidth="4" fill="#fbdc7b" />
      </svg>
      <div className="row"><div><Row /><Row /></div></div>
    </div>
  )
}
