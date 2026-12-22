// Content Creator — the output check before anyone sees a result. Pure: the server reads the frames
// with a vision model (OCR) and probes the file; this decides. A piece passes only when every
// required text is there exactly once, spelled right, nothing else is written, no number appears
// that the brief didn't have, and the size / length match the format.
import { foldText } from './prompt.ts'

export interface ObservedFrame { time: number; lines: string[] }

export interface CheckIssue { code: 'missing' | 'typo' | 'duplicate' | 'extra' | 'number' | 'size' | 'length'; detail: string }

/** Levenshtein distance, early exit above `cap`. */
export function editDistance(a: string, b: string, cap = 99): number {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > cap) return cap + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      rowMin = Math.min(rowMin, cur[j])
    }
    if (rowMin > cap) return cap + 1
    prev = cur
  }
  return prev[b.length]
}

const numbersIn = (t: string) => t.match(/\d+(?:[.,]\d+)?/g) ?? []

/**
 * Compares what must be written with what the frames show. `expected` = prompt.text; `observed` =
 * the OCR lines per frame. A line close to an expected text but not equal is a typo; a text seen
 * twice in one frame is a duplicate; any other line is extra text; a number not in the brief is
 * flagged on its own (invented prices / ratings are the worst kind of extra text).
 */
export function checkText(expected: string[], observed: ObservedFrame[], allowedNumbersFrom = ''): CheckIssue[] {
  const issues: CheckIssue[] = []
  const want = expected.map((t) => ({ raw: t, f: foldText(t) })).filter((t) => t.f)
  const allowed = new Set([...want.flatMap((w) => numbersIn(w.raw)), ...numbersIn(allowedNumbersFrom)].map((n) => n.replace(',', '.')))
  const found = new Set<string>()

  for (const frame of observed) {
    const lines = frame.lines.map((l) => ({ raw: l, f: foldText(l) })).filter((l) => l.f)
    // Whole frame text, so a text split over two lines still counts.
    const joined = lines.map((l) => l.f).join(' ')
    for (const w of want) {
      const count = joined.split(w.f).length - 1
      if (count >= 1) found.add(w.f)
      if (count > 1) issues.push({ code: 'duplicate', detail: `"${w.raw}" appears ${count}× at ${frame.time.toFixed(1)} s` })
    }
    for (const l of lines) {
      if (want.some((w) => w.f.includes(l.f) || l.f.includes(w.f))) continue
      const near = want.find((w) => {
        const d = editDistance(l.f, w.f, Math.ceil(w.f.length * 0.34))
        return d > 0 && d <= Math.max(1, Math.ceil(w.f.length * 0.34))
      })
      if (near) issues.push({ code: 'typo', detail: `"${l.raw}" instead of "${near.raw}" at ${frame.time.toFixed(1)} s` })
      else issues.push({ code: 'extra', detail: `unexpected text "${l.raw}" at ${frame.time.toFixed(1)} s` })
      for (const n of numbersIn(l.raw)) {
        if (!allowed.has(n.replace(',', '.'))) issues.push({ code: 'number', detail: `number "${n}" not in the brief at ${frame.time.toFixed(1)} s` })
      }
    }
  }
  for (const w of want) if (!found.has(w.f)) issues.push({ code: 'missing', detail: `"${w.raw}" not visible` })
  // One issue per detail.
  const seen = new Set<string>()
  return issues.filter((i) => (seen.has(i.code + i.detail) ? false : (seen.add(i.code + i.detail), true)))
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

/** Issues that justify a fix-and-retry (text problems); size/length are fixed by our own crop. */
export const textIssues = (issues: CheckIssue[]) => issues.filter((i) => i.code !== 'size' && i.code !== 'length')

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
        required: ['index', 'lines'],
        properties: { index: { type: 'integer' }, lines: { type: 'array', items: { type: 'string' } } },
      },
    },
  },
} as const

export const OCR_SYSTEM = 'You are an OCR engine. For every image, list every line of written text you can see (letters, words, numbers), exactly as written, including mistakes and repeats. Ignore nothing; do not correct spelling. An image without text has an empty list. Answer only the JSON.'
