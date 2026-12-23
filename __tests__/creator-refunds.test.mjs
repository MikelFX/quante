// Content Creator — a piece that never gets made (lib/creator/run.ts, job.ts, failure.ts) against an
// in-memory database and a render provider that says no: the job ends at once, every credit comes back
// exactly once, the customer reads what happened and nothing is left waiting.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
const js = (s) => `data:text/javascript,${encodeURIComponent(s)}`
const FAKE_DB = new URL('fakes/supabase-admin.mjs', import.meta.url).href
// The ledger with the rules of the SQL functions: a debit needs the balance, and what goes back under one
// reference is never more than was taken under it (supabase/migration-credits-v2.sql, refund_debit).
const CREDITS = js(`import { __db } from '${FAKE_DB}'
const led = () => (__db.tables.credit_ledger ??= [])
export const getBalance = async (u) => led().filter((r) => r.user_id === u).reduce((a, r) => a + r.delta, 0)
export const debitCredits = async (u, n, reason, ref) => { const have = await getBalance(u); if (have < n) return { ok: false, error: 'insufficient_credits', balance: have }
  led().push({ user_id: u, delta: -n, reason, ref_id: ref }); return { ok: true, balance: have - n } }
export const refundDebit = async (u, ref, debit, reason, amount) => { if (globalThis.__ledgerDown-- > 0) return { ok: false, refunded: 0 }
  const mine = led().filter((r) => r.user_id === u && r.ref_id === ref), left = -mine.reduce((a, r) => a + r.delta, 0), n = Math.min(left, amount ?? left)
  if (n > 0) led().push({ user_id: u, delta: n, reason, ref_id: ref }); return { ok: true, refunded: Math.max(0, n) } }`)
const SWAP = {
  'server-only': js(''),
  '@/lib/supabase/admin': FAKE_DB,
  '@/lib/credits': CREDITS,
  '@/lib/claude': js('export const anthropic = {}; export const MODELS = {}; export const messageText = () => ""'),
  '@/lib/qads/provenance/mark': js('export const markAiOutput = async (f) => f'),
  '@/lib/qads/voice/run': js('export const ffmpegBin = async () => "ffmpeg"; export const QADS_FONTS_DIR = ""'),
  './composite': js('export const composite = async () => { throw new Error("not in this test") }'),
  './library': js('export const bookUse = async () => {}'),
}
registerHooks({
  resolve(spec, ctx, next) {
    if (SWAP[spec]) return next(SWAP[spec], ctx)
    if (spec.startsWith('@/') || (spec.startsWith('.') && ctx.parentURL?.includes('/lib/') && !ctx.parentURL.includes('node_modules'))) {
      const base = spec.startsWith('@/') ? new URL(spec.slice(2), ROOT) : new URL(spec, ctx.parentURL)
      for (const end of ['', '.ts', '/index.ts']) { const f = new URL(base.href + end); if (/\.\w+$/.test(f.pathname) && existsSync(f)) return next(f.href, ctx) }
    }
    return next(spec, ctx)
  },
})

process.env.HIGGSFIELD_API_KEY_ID = 'k'
process.env.HIGGSFIELD_API_KEY_SECRET = 's'
process.env.QADS_WEBHOOK_SECRET ??= 'w'
process.env.NEXT_PUBLIC_SITE_URL ??= 'https://app.test'

const { __db } = await import('./fakes/supabase-admin.mjs')
const { createJob, advanceJob, advanceStaleJobs } = await import('../lib/creator/run.ts')
const { loadJob, refundedOf } = await import('../lib/creator/job.ts')
const { RENDER_FAILED, UNAVAILABLE, GIVE_UP_MS, UNSENT_MS, renderFailure } = await import('../lib/creator/failure.ts')
const { serverText } = await import('../app/creator/errors.ts')
const { getBalance } = await import('data:text/javascript,' + CREDITS.slice('data:text/javascript,'.length))

const ME = 'user_hlina'
const rows = (t) => __db.tables[t] ?? []
const ago = (ms) => new Date(Date.now() - ms).toISOString()
const settle = (o) => new Response(JSON.stringify(o.body ?? {}), { status: o.status ?? 200, headers: { 'content-type': 'application/json' } })

let calls
/** What the provider answers: to a new render, and to a question about one. */
function provider({ submit, status }) {
  calls = []
  globalThis.fetch = async (url, init) => {
    const u = String(url)
    calls.push(`${init?.method ?? 'GET'} ${u.split('?')[0]}`)
    if (u.includes('/cancel')) return settle({})
    if (u.includes('/status')) return settle(status ?? {})
    return settle(submit(calls.filter((c) => c.startsWith('POST') && !c.includes('/cancel')).length))
  }
}
const accepted = (n) => ({ body: { status: 'queued', request_id: `r${n}`, status_url: `https://api.higgsfield.ai/r${n}/status`, cancel_url: `https://api.higgsfield.ai/r${n}/cancel` } })
const parts = { scene: 'A mug', camera: 'Slow push', light: 'Morning', color: 'Warm', style: 'Calm', motion: 'Steam', avoid: '' }

/** A piece whose prompt is there already („rerender“): the next step is sending it to the render model. */
async function order({ kind = 'video', slides = 1 } = {}) {
  const r = await createJob({
    userId: ME, step: 'rerender', settings: { format: kind === 'video' ? 'reel' : 'carousel', kind, seconds: 10, slides }, intent: 'Ranní klid',
    inputs: [{ path: `${ME}/a.jpg`, kind: 'image', mime: 'image/jpeg', bytes: 9, duration: 0, width: 9, height: 9 }], consent: true, design: null, language: 'cs', promptOverride: 'A mug in the morning.',
  })
  assert.ok(r.ok, JSON.stringify(r))
  rows('creator_jobs')[0].prompt_parts = parts
  return r
}
const failedWith = async (id, words) => {
  const job = await loadJob(id)
  assert.equal(job.status, 'failed')
  assert.equal(job.error, words)
  assert.equal(await getBalance(ME), 200, 'every credit is back')
  assert.equal(rows('credit_ledger').filter((r) => r.ref_id === job.generation_id && r.delta > 0).reduce((a, r) => a + r.delta, 0), job.credits, 'and only once')
  assert.equal(await refundedOf(job), job.credits, 'the page can say so')
  assert.ok(rows('qads_items').every((i) => !['queued', 'generating'].includes(i.status)), 'nobody waits for a render')
  assert.equal(rows('qads_generations')[0].status, 'failed')
}

beforeEach(() => {
  __db.reset()
  globalThis.__ledgerDown = 0
  __db.objects[`creator-inputs/${ME}/a.jpg`] = Buffer.from('x')
  __db.tables.credit_ledger = [{ user_id: ME, delta: 200, reason: 'purchase', ref_id: 'p' }]
})

test('no credits with the render provider: the piece ends at once and every credit is back', async () => {
  provider({ submit: () => ({ status: 402, body: { detail: 'Not enough credits' } }) })
  const { jobId, credits } = await order()
  assert.equal(await getBalance(ME), 200 - credits, 'taken when it was ordered')
  await advanceJob(jobId)
  await failedWith(jobId, UNAVAILABLE)
  assert.match(rows('qads_items')[0].error_message, /402.*Not enough credits/, 'the provider’s own words stay with the render')
  await advanceJob(jobId)
  assert.equal(calls.length, 1, 'a failed piece is never sent again')
})

test('the provider takes the render and refuses it later: the same end', async () => {
  provider({ submit: accepted, status: { body: { status: 'failed', request_id: 'r1', error: 'insufficient credits' } } })
  const { jobId } = await order()
  await advanceJob(jobId)
  assert.equal((await loadJob(jobId)).status, 'generating')
  rows('qads_items')[0].created_at = ago(60_000)
  await advanceJob(jobId)
  await failedWith(jobId, UNAVAILABLE)
})

test('one refused slide ends a carousel: the others are cancelled, no more are sent', async () => {
  provider({ submit: (n) => (n === 2 ? { status: 402, body: { detail: 'Not enough credits' } } : accepted(n)) })
  const { jobId } = await order({ kind: 'image', slides: 4 })
  await advanceJob(jobId)
  await failedWith(jobId, UNAVAILABLE)
  assert.equal(calls.filter((c) => c.startsWith('POST') && !c.includes('/cancel')).length, 2)
  assert.deepEqual(calls.filter((c) => c.includes('/cancel')), ['POST https://api.higgsfield.ai/r1/cancel'])
})

test('a render that was booked and never sent, and a piece open for far too long, both end', async () => {
  provider({ submit: accepted })
  const a = await order()
  await advanceJob(a.jobId)
  Object.assign(rows('qads_items')[0], { status: 'queued', higgsfield_status_url: null, created_at: ago(UNSENT_MS + 1000) })
  await advanceJob(a.jobId)
  await failedWith(a.jobId, renderFailure('The render was never sent.'))

  __db.tables = { credit_ledger: [{ user_id: ME, delta: 200, reason: 'purchase', ref_id: 'p' }] }
  provider({ submit: accepted, status: { body: { status: 'in_progress', request_id: 'r1' } } })
  const b = await order()
  await advanceJob(b.jobId)
  rows('creator_jobs')[0].created_at = ago(GIVE_UP_MS + 1000)
  assert.equal(await advanceStaleJobs(), 1, 'the cron finds it although nobody has the page open')
  await failedWith(b.jobId, UNAVAILABLE)
  assert.ok(calls.some((c) => c.includes('/cancel')))
})

test('a refund that could not be written is written later, and never twice', async () => {
  provider({ submit: () => ({ status: 402, body: {} }) })
  const { jobId, credits } = await order()
  globalThis.__ledgerDown = 3
  await advanceJob(jobId)
  assert.equal(await getBalance(ME), 200 - credits, 'the ledger did not answer')
  assert.equal(await refundedOf(await loadJob(jobId)), credits, 'opening the piece writes it')
  await failedWith(jobId, UNAVAILABLE)
})

test('without enough credits nothing is started', async () => {
  provider({ submit: accepted })
  __db.tables.credit_ledger[0].delta = 3
  const r = await createJob({ userId: ME, step: 'create', settings: { format: 'reel', kind: 'video', seconds: 10, slides: 1 }, intent: 'x', inputs: [], consent: true, design: null, language: 'cs' })
  assert.deepEqual([r.ok, r.code, r.balance], [false, 'insufficient_credits', 3])
  assert.equal(rows('creator_jobs').length + rows('qads_generations').length + calls.length, 0)
})

test('the words fit what happened, in Czech too', () => {
  for (const x of ['Higgsfield API 402: Not enough credits', 'Higgsfield API 503: x', 'insufficient balance', 'fetch failed', 'Too many requests']) assert.equal(renderFailure(x), UNAVAILABLE, x)
  for (const x of [null, '', 'Rejected by the model\'s content moderation.', 'Higgsfield API 422: bad aspect']) assert.equal(renderFailure(x), RENDER_FAILED, String(x))
  for (const x of [UNAVAILABLE, RENDER_FAILED]) assert.match(serverText('cs', x), /[Kk]redity.*vrátili/)
})
