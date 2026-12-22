// Content Creator — "Make it with AI" / "Edit with AI" (server-only): Claude sees the design as it
// looks now and, when there is one, the owner's photo, and answers with a patch of ordinary layers
// (ask.ts). Paid first, refunded whenever nothing usable came back; pictures are a separate order.
// Nothing is stored: the design lives in the browser until its owner saves it.
import 'server-only'
import { randomUUID } from 'crypto'
import type Anthropic from '@anthropic-ai/sdk'
import { MODELS, anthropic, messageText } from '@/lib/claude'
import { debitCredits, refundDebit } from '@/lib/credits'
import type { Answer } from './answer'
import { ASK_SYSTEM, askQuote, askText, readAnswer, readJson, withoutPictures, type Ask, type Result } from './ask'
import { KIT_BUCKET } from './asset-store'
import { orderPictures } from './assets'
import { download, frames, withTemp } from './media'
import type { SavedAssets } from './model'
import { renderDesign, type RenderInput } from './render'

const REASON = 'creator_ask'
const REFUND = 'creator_ask_failed'
// One answer, and one more when it cannot be read: both end well before the route does.
const DEADLINE_MS = 120_000

export type AskResult =
  | { ok: true; answer: Answer; batch: string | null }
  | { ok: false; status: number; code: string; balance?: number; needed?: number }

type Shot = { type: 'image'; source: { type: 'base64'; media_type: 'image/jpeg'; data: string } }
const shot = (data: string): Shot => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })

/** The design as the owner sees it, and the photo they added, both small enough to be cheap to read. */
async function pictures(input: RenderInput, photo: string | null, assets: SavedAssets): Promise<{ design: Shot | null; photo: Shot | null }> {
  const [design, added] = await Promise.all([
    renderDesign({ ...input, kind: 'jpg' }).then((r) => (r.ok ? r.data : null)).catch(() => null),
    photo ? withTemp(async (dir, bin) => { const f = await download(KIT_BUCKET, assets[photo].path, dir, 'photo.png'); return f ? (await frames(bin, dir, f, null, 1024, 'p-'))[0] ?? null : null }).catch(() => null) : null,
  ])
  return { design: design && shot(design.toString('base64')), photo: added ? shot(added) : null }
}

async function think(content: Anthropic.ContentBlockParam[], a: Ask): Promise<Result | 'refused' | null> {
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content }]
  const until = Date.now() + DEADLINE_MS
  for (let go = 0; go < 2; go++) {
    const left = until - Date.now()
    if (left < 25_000) return null
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), left)
    try {
      const params = {
        model: MODELS.creatorEdit, max_tokens: 24_000, output_config: { effort: 'medium' },
        system: [{ type: 'text', text: ASK_SYSTEM, cache_control: { type: 'ephemeral' } }], messages,
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      }
      const msg = (await anthropic.beta.messages.stream(params as never, { signal: ctrl.signal, maxRetries: 1 }).finalMessage()) as unknown as Anthropic.Message
      console.log(`[creator] ask: ${a.what}, ${msg.usage.input_tokens + (msg.usage.cache_read_input_tokens ?? 0) + (msg.usage.cache_creation_input_tokens ?? 0)} in, ${msg.usage.output_tokens} out`)
      if (msg.stop_reason === 'refusal') return 'refused'
      const text = messageText(msg)
      const raw = readJson(text)
      const got = raw && readAnswer(raw, a, randomUUID)
      if (got) return got
      messages.push({ role: 'assistant', content: msg.content }, { role: 'user', content: raw ? 'Nothing in this answer changes the design. Do what the owner wishes, with the layer kinds and fields described, and answer with the whole JSON object again.' : 'This could not be read as JSON. Answer with the whole JSON object again, shorter if needed, and nothing else.' })
    } catch (err) {
      if (!ctrl.signal.aborted) console.error('[creator] ask failed:', err instanceof Error ? err.message : err)
      return null
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

export async function ask(input: RenderInput, a: Ask): Promise<AskResult> {
  const credits = askQuote()
  const ref = randomUUID()
  const { userId } = input
  const debit = await debitCredits(userId, credits, REASON, ref)
  if (!debit.ok) return { ok: false, status: debit.error === 'rpc_error' ? 500 : 402, code: debit.error, balance: debit.balance, needed: credits }
  const back = async (status: number, code: string): Promise<AskResult> => { await refundDebit(userId, ref, REASON, REFUND); return { ok: false, status, code } }
  try {
    const see = await pictures(input, a.photo, input.assets)
    const content: Anthropic.ContentBlockParam[] = [...(see.design ? [see.design] : []), ...(see.photo ? [see.photo] : []), { type: 'text', text: askText(a, { shot: !!see.design, photo: !!see.photo }) }]
    const got = await think(content, a)
    if (got === 'refused') return back(422, 'refused')
    if (!got) return back(502, 'other')
    if (!got.pictures.length) return { ok: true, answer: got.answer, batch: null }
    const order = await orderPictures({ userId, pictures: got.pictures, colors: a.kit.colors })
    if (order.ok) return { ok: true, answer: got.answer, batch: order.batchId }
    // What can be done without the picture is still worth having; nothing else is.
    const rest = withoutPictures(got.answer, got.pictures.map((p) => p.id))
    if (order.code === 'insufficient_credits' || (!rest.add.length && !rest.set.length && !rest.drop.length)) { await back(order.status, order.code); return { ok: false, status: order.status, code: order.code, balance: order.balance, needed: order.needed } }
    return { ok: true, answer: rest, batch: null }
  } catch (err) {
    console.error('[creator] ask failed:', err instanceof Error ? err.message : err)
    return back(500, 'other')
  }
}
