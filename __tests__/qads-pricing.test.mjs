// Qads ad videos (lib/qads/pricing.ts): 1080p up to 30 s, priced from the real Higgsfield cost
// with a small margin — never below cost, even at the cheapest credit we sell.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const P = await import('../lib/qads/pricing.ts')
const mapper = readFileSync(new URL('../lib/qads/media/providers/higgsfield/mapper.ts', import.meta.url), 'utf8')
const C = await import('../lib/config.ts')
const route = readFileSync(new URL('../app/api/qads/generate/route.ts', import.meta.url), 'utf8')

test('a video never costs us more than it brings in, at any length', () => {
  for (let s = 4; s <= 30; s++) {
    const credits = P.creditsPerItem('video', s)
    const cost = s * P.HIGGSFIELD_MODELS.video.usdPerUnit
    assert.ok(credits * P.USD_PER_CREDIT_FLOOR >= cost, `${s}s covers cost`)
  }
})

test('the margin stays small (owner: "keep a small margin")', () => {
  const perSecond = P.QADS_GENERATOR_CREDIT_COSTS.videoPerSecond * P.USD_PER_CREDIT_FLOOR
  assert.ok(perSecond / P.HIGGSFIELD_MODELS.video.usdPerUnit <= 1.35)
})

test('videos render at 1080p, up to 30 s, and the API accepts 30 s', () => {
  const body = mapper.slice(mapper.indexOf('export function buildSeedanceVideoRequest'))
  assert.match(body.slice(0, 900), /resolution: '1080p'/)
  assert.match(body.slice(0, 900), /Math\.min\(30, Math\.max\(4,/)
  assert.match(route, /videoDurationSeconds: z\.number\(\)\.int\(\)\.min\(4\)\.max\(30\)/)
})

test('Agency fair use counts video in seconds, and a day of it stays affordable', () => {
  assert.ok(C.AGENCY_FAIR_USE.qadsVideoSecondsPerDay * P.HIGGSFIELD_MODELS.video.usdPerUnit <= 250, 'a full day of Agency video costs at most ~$250')
})

// Cheap preview, expensive final (owner 2026-12-06: "levný náhled ale drahý finál").
const finalize = readFileSync(new URL('../app/api/qads/generations/[id]/finalize-item/route.ts', import.meta.url), 'utf8')

test('a 720p preview never costs us more than it brings in, and stays far cheaper than the final', () => {
  for (let s = 4; s <= 30; s++) {
    const preview = P.creditsPerItem('video', s, 'preview')
    const final = P.creditsPerItem('video', s, 'final')
    assert.ok(preview * P.USD_PER_CREDIT_FLOOR >= s * P.HIGGSFIELD_MODELS.videoPreview.usdPerUnit, `${s}s preview covers cost`)
    assert.ok(preview * 4 <= final, `${s}s preview is at most a quarter of the final`)
  }
  assert.equal(P.creditsPerItem('video', 10), P.creditsPerItem('video', 10, 'final'), 'final stays the default')
})

test('the stored model tells preview from final', () => {
  assert.equal(P.videoQualityOfModel(P.HIGGSFIELD_MODELS.videoPreview.slug), 'preview')
  assert.equal(P.videoQualityOfModel(P.HIGGSFIELD_MODELS.video.slug), 'final')
  assert.equal(P.videoQualityOfModel(null), 'final')
})

test('the generator total follows the chosen quality', () => {
  const base = { outputTypes: ['video'], formats: ['9:16'], variantsPerFormat: 1, videoDurationSeconds: 10 }
  const pre = P.computeGeneratorCost({ ...base, videoQuality: 'preview' })
  const fin = P.computeGeneratorCost({ ...base, videoQuality: 'final' })
  assert.ok(pre.totalCredits < fin.totalCredits)
})

test('previews go to the 720p model, the final to the 1080p one; the route accepts both', () => {
  const body = mapper.slice(mapper.indexOf('export function buildAdPreviewVideoRequest'))
  assert.match(body.slice(0, 900), /resolution: HIGGSFIELD_MODELS\.videoPreview\.resolution/)
  assert.equal(P.HIGGSFIELD_MODELS.videoPreview.resolution, '720p')
  assert.match(mapper, /quality === 'preview'/)
  assert.match(route, /videoQuality: z\.enum\(\['preview', 'final'\]\)/)
  assert.match(finalize, /quality: 'final'/)
  assert.match(finalize, /failItemAndRefund/)
})
