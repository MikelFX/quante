// One batch of a store's texts → one language, through the model (CLAUDE.md §13zh). Server-only.
// The texts are data: they go in the user message as a JSON array, the answer is structured output
// ({"t": [...]}, one translation per text) and every translation is checked before it is kept.

import 'server-only'
import { anthropic, MODELS, messageText } from '@/lib/claude'
import { TRANSLATION_SCHEMA, translationSystem, validTranslation, type StoreLang } from './model'

export type BatchResult =
  | { ok: true; out: Array<string | null>; usage: { input: number; output: number } }
  | { ok: false; error: string; retry: boolean }

const BATCH_TIMEOUT_MS = 150_000

export async function translateBatch(texts: string[], from: StoreLang, to: StoreLang, signal?: AbortSignal): Promise<BatchResult> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), BATCH_TIMEOUT_MS)
  const onAbort = () => ctrl.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    // Streamed (long non-streaming calls are refused); only the final message is used.
    const msg = await anthropic.messages
      .stream(
        {
          model: MODELS.translation,
          max_tokens: 32000,
          system: translationSystem(from, to),
          messages: [{ role: 'user', content: JSON.stringify(texts) }],
          output_config: { effort: 'low', format: { type: 'json_schema', schema: TRANSLATION_SCHEMA as unknown as Record<string, unknown> } },
        },
        { signal: ctrl.signal },
      )
      .finalMessage()
    if ((msg.stop_reason as string) === 'refusal') return { ok: false, error: 'refused', retry: false }
    if (msg.stop_reason === 'max_tokens') return { ok: false, error: 'too_long', retry: true }
    let parsed: unknown
    try {
      parsed = JSON.parse(messageText(msg))
    } catch {
      return { ok: false, error: 'unreadable', retry: true }
    }
    const list = parsed && typeof parsed === 'object' ? (parsed as { t?: unknown }).t : null
    if (!Array.isArray(list) || list.length !== texts.length) return { ok: false, error: 'count_mismatch', retry: true }
    return {
      ok: true,
      out: texts.map((src, i) => validTranslation(src, list[i])),
      usage: { input: msg.usage.input_tokens ?? 0, output: msg.usage.output_tokens ?? 0 },
    }
  } catch (err) {
    if (ctrl.signal.aborted) return { ok: false, error: 'timeout', retry: true }
    console.error('[store-i18n] translation call failed:', err instanceof Error ? err.message : err)
    return { ok: false, error: 'api_error', retry: false }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}
