// Visual editor v2 — "Create with AI" (2026-09-27). Server-only.
// The model writes ONE static JSX snippet for the selected spot; it is validated by the
// same rules as the ready-made blocks (lib/editor/snippet.ts) and, when it fails, gets
// one retry with the validation error. The caller applies it through applyEditorOp, so
// the result also passes the AI store-file filter before it is saved.

import { anthropic, ITERATION_MODEL, MODELS, messageText, SYSTEM_PROMPT_CODE_ITERATION } from '@/lib/claude'
import type { AskResult, ChatMessage, PromptParts } from '@/lib/editor/element-edit'
import { AI_FILTER_PROMPT_NOTE } from '@/lib/generation-checkpoint'
import { SNIPPET_ICONS, SNIPPET_TAGS, validateSnippet } from '@/lib/editor/snippet'

export type AiSnippetMode = 'after' | 'inside' | 'replace'

const SYSTEM = `You are the visual editor assistant of AssetraDigital Studio. You write ONE snippet of static JSX that is inserted into a Next.js + Tailwind CSS v4 store page.

OUTPUT: only the JSX — no prose, no markdown, no code fences, no imports, no explanations.

HARD RULES (anything else is rejected):
- Allowed tags: ${[...SNIPPET_TAGS].join(', ')}, Link (for internal links; href="/...") and these lucide icons as self-closing tags: ${[...SNIPPET_ICONS].join(', ')}.
- Attributes: className, href, src, alt, title, type, target, rel, id, aria-label, aria-hidden — values are plain string literals only. Icons may also take size={16} / strokeWidth={2} as numbers.
- NO JavaScript: no {expressions} (except a plain string like {"text"}), no event handlers (onClick …), no style={}, no spreads, no other components, no <script>/<iframe>/<form>/<input>.
- href: relative ("/collections/all") or https:// / mailto: / tel:. src: https:// or relative.
- Styling: Tailwind utility classes. For the store's brand use the theme tokens: bg-bg, bg-surface, bg-accent, text-text, text-muted, text-accent, text-accent-text, border-border, font-heading, font-body, rounded-store. Prefer them over hard-coded colors.
- Copy: real, specific text in the SAME language as the surrounding page. Never lorem ipsum.
- Match the look of the surrounding code (spacing scale, typography, button style).`

function modeText(mode: AiSnippetMode): string {
  if (mode === 'after') return 'Create a NEW element that will be placed directly AFTER the selected element (as its next sibling).'
  if (mode === 'inside') return 'Create a NEW element that will be added as the LAST CHILD inside the selected element.'
  return 'REWRITE the selected element according to the instruction. Output the complete replacement element. Keep its existing texts unless the instruction asks to change them.'
}

export async function generateEditorSnippet(opts: {
  mode: AiSnippetMode
  instruction: string
  elementSource: string
  fileSource: string
}): Promise<{ ok: true; snippet: string } | { ok: false; error: string }> {
  const file = opts.fileSource.length > 14000 ? opts.fileSource.slice(0, 14000) + '\n/* … truncated … */' : opts.fileSource
  const user = `PAGE FILE (for style and language reference):\n${file}\n\nSELECTED ELEMENT:\n${opts.elementSource.slice(0, 6000)}\n\nTASK: ${modeText(opts.mode)}\n\nMERCHANT'S INSTRUCTION:\n${opts.instruction}`

  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [{ role: 'user', content: user }]
    if (attempt === 1) {
      messages.push({ role: 'assistant', content: lastError.split('\n\nREJECTED:')[0] })
      messages.push({ role: 'user', content: `That snippet was rejected: ${lastError.split('\n\nREJECTED:')[1] ?? 'invalid'}. Output a corrected snippet that follows every rule.` })
    }
    const msg = await anthropic.messages.create({ model: ITERATION_MODEL, max_tokens: 12000, output_config: { effort: 'low' }, system: SYSTEM, messages })
    const text = messageText(msg)
    const v = validateSnippet(text)
    if (v.ok) return { ok: true, snippet: v.code }
    lastError = `${text}\n\nREJECTED:${v.error}`
  }
  return { ok: false, error: `The AI's element didn't pass the safety checks (${lastError.split('\n\nREJECTED:')[1] ?? 'invalid'}). Try describing it differently.` }
}

// ─── "Ask Quante" about a clicked element (v2, 2026-12-08) ───────────────────
// The merchant clicks ANY element and writes what they want. The model (MODELS.visualEdit)
// sees the whole store, the click (rendered layout, render path) and answers precise
// find → replace edits; lib/editor/element-edit.ts applies them and runs up to two repair
// rounds when an edit doesn't match, fails the safety filter or doesn't compile.

const ELEMENT_EDIT_MAX_TOKENS = 64_000 // Opus 5.5 always thinks — thinking counts toward this

/** The store rules of a chat edit without its "complete files" output format. */
export function elementEditSystem(): string {
  const at = SYSTEM_PROMPT_CODE_ITERATION.indexOf('RULES:')
  const rules = at >= 0 ? SYSTEM_PROMPT_CODE_ITERATION.slice(at) : SYSTEM_PROMPT_CODE_ITERATION
  return `You are the store designer of AssetraDigital Studio, an expert e-commerce designer and front-end engineer. You edit an existing Next.js + Tailwind CSS v4 store in the Studio's visual editor: the merchant clicks something in the live preview and says what they want, and you change the store's code so the page looks and behaves exactly that way.

${rules.replace(/- Only include files that actually changed\. Omit unchanged files entirely\.\n- When you include a file, provide its COMPLETE new content \(not a partial diff\)\.\n/, '')}

${AI_FILTER_PROMPT_NOTE}`
}

/** One model turn for the element edit loop (streamed; aborted at the deadline). */
export async function askElementEdit(messages: ChatMessage[], timeoutMs: number): Promise<AskResult> {
  const stream = anthropic.messages.stream({
    model: MODELS.visualEdit,
    max_tokens: ELEMENT_EDIT_MAX_TOKENS,
    system: [{ type: 'text', text: elementEditSystem(), cache_control: { type: 'ephemeral' } }],
    messages: messages as Parameters<typeof anthropic.messages.stream>[0]['messages'],
  })
  const timer = setTimeout(() => stream.abort(), Math.max(10_000, timeoutMs))
  try {
    const msg = await stream.finalMessage()
    return { text: messageText(msg), stop: (msg.stop_reason as string | null) ?? null }
  } catch (err) {
    if (err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message))) {
      return { text: '', stop: 'timeout' }
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/** First user turn: the store files (cached across repair rounds) + the click and the request. */
export function elementEditFirstMessage(parts: PromptParts): unknown {
  return [
    { type: 'text', text: parts.files, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: parts.request },
  ]
}
