// The browser's live preview of the burned captions + end card (owner 2026-12-06: the user must SEE
// what the setting does). Same rules as the burn in model.ts — line breaks, layout, the end card's
// size and its animation — so the preview and the finished video match; only the timing differs:
// here it is estimated from the text at the calm ad pace, the real voice-over times every word from
// the voice provider's alignment. Pure: no DOM, tested in __tests__/qads-captions.test.mjs.

import { VOICE_LEAD_IN_S, MAX_TEMPO, fitTempo, speechSecondsEstimate, type VoiceLanguage } from '../voice/model.ts'
import { EM_PER_SIZE } from './font-metrics.ts'
import { captionLayout, chunkWords, cleanCta, cleanTitle, ctaWindow, estimateWords, textWidth, toClipTimeline, type CaptionChunk } from './model.ts'

export interface PreviewInput {
  text: string
  language: VoiceLanguage
  clipSeconds: number
  /** The video's frame (any scale: the layout is proportional). */
  width: number
  height: number
  captions: boolean
  cta: string
  title: string
}

/** Sizes are fractions of the frame WIDTH (CSS container units), positions fractions of each side. */
export interface CaptionPreview {
  chunks: CaptionChunk[]
  /** When the narrator speaks, on the clip's timeline. */
  speech: { start: number; end: number } | null
  /** False when the text needs more than the allowed speed-up — the real voice-over would refuse it. */
  fits: boolean
  cap: {
    font: number     // CSS font-size / frame width
    line: number     // line-height / font-size
    bottom: number   // line box bottom / frame height
    side: number     // left and right margin / frame width
    outline: number  // outline px / frame width
    shadow: number   // shadow offset / frame width
  }
  card: null | {
    start: number
    end: number
    cta: string
    title: string
    ctaFont: number   // / frame width
    titleFont: number // / frame width
    line: number      // line-height / font-size
    pillW: number     // / frame width
    pillH: number     // / frame width
    cy: number        // pill centre / frame height
    titleBottom: number // title line box bottom / frame height
    shade: number     // pill shadow offset / frame width
    rise: number      // title rise / frame width
    titleShadow: number // / frame width
  }
}

export function captionPreview(p: PreviewInput): CaptionPreview {
  const W = Math.max(1, p.width)
  const H = Math.max(1, p.height)
  const clip = Math.max(0, p.clipSeconds)
  const L = captionLayout(W, H)
  const line = 1 / EM_PER_SIZE

  let chunks: CaptionChunk[] = []
  let speech: CaptionPreview['speech'] = null
  let fits = true
  if (p.captions && clip > 0) {
    const seconds = speechSecondsEstimate(p.text, p.language)
    const tempo = fitTempo(seconds, clip)
    fits = tempo !== null || seconds === 0
    const words = toClipTimeline(estimateWords(p.text, seconds), { leadIn: VOICE_LEAD_IN_S, tempo: tempo ?? MAX_TEMPO, clipSeconds: clip })
    chunks = chunkWords(words, L.rules, clip)
    if (words.length) speech = { start: words[0].start, end: words[words.length - 1].end }
  }

  let card: CaptionPreview['card'] = null
  const cta = p.captions ? cleanCta(p.cta) : ''
  const win = cta ? ctaWindow(clip) : null
  if (win) {
    // Exactly the burn's sizing: shrink the call to action until its pill fits 84 % of the width.
    let size = L.ctaSize
    while (size > 12 && textWidth(cta, size) + size * 1.9 > W * 0.84) size = Math.floor(size * 0.94)
    const pillH = Math.round(size * 1.62)
    const pillW = Math.round(textWidth(cta, size) + size * 1.9)
    const ty = L.ctaY - Math.round(pillH / 2) - Math.round(L.titleSize * 0.42)
    card = {
      start: win.start,
      end: win.end,
      cta,
      title: cleanTitle(p.title),
      ctaFont: (size * EM_PER_SIZE) / W,
      titleFont: (L.titleSize * EM_PER_SIZE) / W,
      line,
      pillW: pillW / W,
      pillH: pillH / W,
      cy: L.ctaY / H,
      titleBottom: (H - ty) / H,
      shade: Math.max(2, Math.round(size * 0.08)) / W,
      rise: Math.round(L.titleSize * 0.35) / W,
      titleShadow: Math.max(1, Math.round(L.titleSize * 0.05)) / W,
    }
  }

  return {
    chunks,
    speech,
    fits,
    cap: {
      font: (L.size * EM_PER_SIZE) / W,
      line,
      bottom: L.marginV / H,
      side: L.marginH / W,
      outline: Math.max(2, Math.round(L.size * 0.09)) / W,
      shadow: Math.max(1, Math.round(L.size * 0.045)) / W,
    },
    card,
  }
}

/** Which line is on screen at `t` and which of its words is being spoken (-1 = none). */
export function captionAt(chunks: CaptionChunk[], t: number): { chunk: number; word: number } {
  const chunk = chunks.findIndex(c => t >= c.start && t < c.end)
  if (chunk < 0) return { chunk: -1, word: -1 }
  const c = chunks[chunk]
  let word = 0
  for (let i = 1; i < c.words.length; i++) if (Math.max(c.start, c.words[i].start) <= t) word = i
  return { chunk, word }
}

/**
 * The end card's animation at `k` seconds after it starts — the same curves as the ASS tags:
 * dim fades in over 0.3 s, pill + text grow from 84 % (0.26 s, accel 0.6) and pulse once to 105 %
 * at 1.1–1.6 s, the title rises over 0.08–0.38 s while it fades in.
 */
export function endCardFrame(k: number): { dim: number; pill: number; scale: number; title: number; lift: number } {
  const t = Math.max(0, k)
  const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
  const grow = 0.84 + 0.16 * Math.pow(clamp01(t / 0.26), 0.6)
  const pulse = t < 1.1 ? 1 : t < 1.35 ? 1 + 0.05 * ((t - 1.1) / 0.25) : t < 1.6 ? 1.05 - 0.05 * ((t - 1.35) / 0.25) : 1
  return {
    dim: clamp01(t / 0.3),
    pill: clamp01(t / 0.22),
    scale: Math.round(grow * pulse * 1000) / 1000,
    title: clamp01(t / 0.38),
    lift: 1 - clamp01((t - 0.08) / 0.3),
  }
}
