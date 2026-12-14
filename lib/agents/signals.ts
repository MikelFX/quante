// The robots.txt Content-Signal of both hosts (lib/agents/discovery.ts CONTENT_SIGNAL), parsed for
// the human page /agents. Pure.
import { CONTENT_SIGNAL } from './discovery'

export type Signal = 'search' | 'ai-input' | 'ai-train'

export function contentSignals(value: string = CONTENT_SIGNAL): Record<Signal, boolean | null> {
  const out: Record<Signal, boolean | null> = { search: null, 'ai-input': null, 'ai-train': null }
  for (const part of value.split(',')) {
    const [k, v] = part.split('=').map((x) => x.trim().toLowerCase())
    if (k in out) out[k as Signal] = v === 'yes' ? true : v === 'no' ? false : null
  }
  return out
}
