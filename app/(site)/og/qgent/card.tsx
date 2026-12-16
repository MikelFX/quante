import { ImageResponse } from 'next/og'
import { AD_MARK_PATH, AD_MARK_PIXEL, AD_MARK_VIEWBOX } from '@ad/ui/mark'
import { tokens } from '@ad/ui/tokens'
import { APP_ORIGIN } from '@/lib/domains'
import { AGENT_TILES, agentHue } from '@/lib/qgent/swarm/tiles'

// Share image of /quante/qgent (Czech and the other languages) (owner 2026-12-10): the 20 agent tiles of the page
// (lib/qgent/swarm/tiles.ts), each in its agent's colour — Quante's mint turned by agentHue, as on
// the /qgent stage.
const t = tokens.dark
/** Quante's mint (#5ff5c4) in HSL: the tiles turn its hue. */
const MINT = { h: 161, s: 88, l: 67 }
const tint = (i: number) => `hsl(${Math.round((MINT.h + agentHue(i)) % 360)} ${MINT.s}% ${MINT.l}%)`

export function qgentCard(locale: 'cs' | 'en') {
  const head = locale === 'cs' ? ['20 agentů projde', 'váš e-shop najednou.'] : ['20 agents go through', 'your store at once.']
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: '34px 44px', gap: 20, background: `radial-gradient(circle at 85% 0%, rgba(95,245,196,.16), transparent 45%), ${t.bg}`, color: t.fg }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 42, fontWeight: 800, lineHeight: 1.02, letterSpacing: '-0.02em' }}>
            <span>{head[0]}</span>
            <span style={{ color: '#5ff5c4' }}>{head[1]}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 24, fontWeight: 700, letterSpacing: '0.08em' }}>
            <svg width="38" height="38" viewBox={AD_MARK_VIEWBOX}>
              <path d={AD_MARK_PATH} fill={t.fg} />
              <rect x={AD_MARK_PIXEL.x} y={AD_MARK_PIXEL.y} width={AD_MARK_PIXEL.size} height={AD_MARK_PIXEL.size} fill="#5ff5c4" />
            </svg>
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <span>QGENT</span>
              <span style={{ fontSize: 15, fontWeight: 500, letterSpacing: 0, color: t.fg2 }}>{new URL(APP_ORIGIN).host}</span>
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {AGENT_TILES.map((a, i) => (
            <div key={a.id} style={{ width: 213, height: 106, display: 'flex', flexDirection: 'column', gap: 4, padding: '10px 13px', borderRadius: 14, border: '1px solid rgba(242,238,240,.12)', background: 'rgba(255,255,255,.04)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 10, height: 10, borderRadius: 3, background: tint(i) }} />
                <span style={{ fontSize: 17, fontWeight: 800 }}>{a.name}</span>
                <span style={{ marginLeft: 'auto', fontSize: 11, color: t.fg2 }}>{String(i + 1).padStart(2, '0')}</span>
              </div>
              <span style={{ fontSize: 10.5, color: t.fg2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{a.role[locale]}</span>
              <span style={{ fontSize: 13.5, lineHeight: 1.22, color: t.fg }}>{a.finding[locale]}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  )
}
