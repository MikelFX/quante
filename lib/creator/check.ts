// Content Creator — the check before anyone sees a result. Pure. The words of a piece are set by us
// (kit.ts), so they cannot be misspelled, doubled or missing; what can go wrong is writing the render
// model painted into the picture anyway. A vision model reads the frames of the CLEAN render, before
// our words go on, and this decides. Print on real things (a label, a sign, a shirt) is not writing
// over the picture.
export interface ObservedFrame { time: number; lines: string[] }
export interface CheckIssue { code: 'extra' | 'missing' | 'size' | 'length'; detail: string }

/** Writing that should not be there, once per wording. */
export function strayText(observed: ObservedFrame[]): CheckIssue[] {
  const seen = new Set<string>()
  const out: CheckIssue[] = []
  for (const f of observed) {
    for (const raw of f.lines) {
      const key = raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
      // A single letter or digit is a pattern the reader took for a letter.
      if (key.length < 2 || seen.has(key)) continue
      seen.add(key)
      out.push({ code: 'extra', detail: `"${raw.slice(0, 80)}" at ${f.time.toFixed(1)} s` })
    }
  }
  return out
}

/** Size and length of the delivered file against the format. */
export function checkShape(probe: { width: number; height: number; duration: number }, want: { width: number; height: number; seconds: number }): CheckIssue[] {
  const issues: CheckIssue[] = []
  const ratio = probe.width / Math.max(1, probe.height)
  const target = want.width / want.height
  if (!(probe.width > 0) || Math.abs(ratio - target) / target > 0.02) {
    issues.push({ code: 'size', detail: `${probe.width}×${probe.height} is not ${want.width}:${want.height}` })
  }
  if (want.seconds > 0 && Math.abs(probe.duration - want.seconds) > 1.0) {
    issues.push({ code: 'length', detail: `${probe.duration.toFixed(1)} s instead of ${want.seconds} s` })
  }
  return issues
}

export const OCR_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['frames'],
  properties: {
    frames: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'over', 'printed'],
        properties: { index: { type: 'integer' }, over: { type: 'array', items: { type: 'string' } }, printed: { type: 'array', items: { type: 'string' } } },
      },
    },
  },
} as const

export const OCR_SYSTEM = 'You are an OCR engine. For every image, list the written text you can see, exactly as written, in two lists. "over": text laid over the picture — titles, captions, subtitles, buttons, watermarks, interface text, letters floating in the scene. "printed": text that is part of a real object in the scene — a product label, packaging, a shop sign, a book, clothes, a screen. When you are not sure, use "printed". Do not correct spelling. An image without text has two empty lists. Answer only the JSON.'
