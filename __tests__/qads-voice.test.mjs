// Qads voice-over (lib/qads/voice): the text fits the clip, only a shortlisted provider voice can
// be used, the price covers the provider with a margin and is in the Generate total, the mix keeps
// the video untouched, and nothing a user sees names the voice provider (white-label).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

const V = await import('../lib/qads/voice/model.ts')
const P = await import('../lib/qads/pricing.ts')
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('word budget grows with the clip and leaves room at both ends', () => {
  assert.ok(V.wordBudget(5, 'cs') >= 3)
  assert.ok(V.wordBudget(30, 'cs') > V.wordBudget(15, 'cs'))
  assert.ok(V.wordBudget(15, 'en') > V.wordBudget(15, 'cs'))
  assert.ok(V.wordBudget(15, 'cs') <= Math.floor((15 - V.VOICE_LEAD_IN_S - V.VOICE_TAIL_S) * 2.5))
})

test('voice text is cleaned and bounded', () => {
  const c = V.checkVoiceText('  Ahoj <break time="1s"/> světe\u0007  ', 10, 'cs')
  assert.equal(c.ok, true)
  assert.equal(c.text, 'Ahoj světe')
  assert.equal(V.checkVoiceText(' ', 10, 'cs').ok, false)
  assert.equal(V.checkVoiceText('x'.repeat(V.MAX_VOICE_CHARS + 1), 30, 'cs').ok, false)
  const long = V.checkVoiceText(Array(80).fill('slovo').join(' '), 10, 'cs')
  assert.equal(long.ok && long.tooLong, true)
})

test('speech is sped up at most a little, otherwise refused', () => {
  assert.equal(V.fitTempo(8, 15), 1)
  const t = V.fitTempo(15, 15)
  assert.ok(t > 1 && t <= V.MAX_TEMPO)
  assert.equal(V.fitTempo(20, 15), null)
  assert.equal(V.fitTempo(0, 15), null)
})

const pv = (id, name, gender, category = 'premade', extra = {}) => ({ voice_id: id, name, category, preview_url: 'https://example.test/p.mp3', labels: { gender, ...(extra.labels ?? {}) } })

test('voice shortlist: provider-made voices only, balanced, short names, pin wins', () => {
  const list = [
    pv('aaaaaaaaaaaaaaaa01', 'Anna - warm narrator', 'female', 'premade', { labels: { description: 'warm' } }),
    pv('aaaaaaaaaaaaaaaa02', 'Bob', 'male', 'premade', { labels: { description: 'deep' } }),
    pv('aaaaaaaaaaaaaaaa03', 'Cloned Celebrity', 'male', 'cloned'),
    pv('aaaaaaaaaaaaaaaa04', 'Dana', 'female', 'professional'),
    pv('bad id!', 'Eve', 'female'),
    pv('aaaaaaaaaaaaaaaa05', 'Filip', 'male'),
  ]
  const picked = V.pickVoices(list)
  const ids = picked.map(v => v.id)
  assert.ok(!ids.includes('aaaaaaaaaaaaaaaa03'), 'no cloned voice')
  assert.ok(!ids.includes('aaaaaaaaaaaaaaaa04'), 'no community / professional voice')
  assert.ok(!ids.includes('bad id!'))
  assert.equal(picked[0].gender, 'female')
  assert.equal(picked.find(v => v.id === 'aaaaaaaaaaaaaaaa01').name, 'Anna')
  assert.equal(picked.find(v => v.id === 'aaaaaaaaaaaaaaaa02').tone, 'deep')
  assert.ok(picked.length <= V.MAX_VOICES)
  assert.deepEqual(V.pickVoices(list, ['aaaaaaaaaaaaaaaa05', 'aaaaaaaaaaaaaaaa01']).map(v => v.id), ['aaaaaaaaaaaaaaaa05', 'aaaaaaaaaaaaaaaa01'])
})

test('price covers the provider with a margin, even at the cheapest credit', () => {
  const worst = V.voiceUsd(V.MAX_VOICE_CHARS)
  assert.ok(V.QADS_VOICE_CREDITS * P.USD_PER_CREDIT_FLOOR >= worst * 2, 'at least 2× the worst-case cost')
})

test('Generate total includes one voice-over per video clip, and only with video', () => {
  const base = { outputTypes: ['video'], formats: ['9:16', '4:5'], variantsPerFormat: 2, videoDurationSeconds: 10 }
  const off = P.computeGeneratorCost(base)
  const on = P.computeGeneratorCost({ ...base, voice: true })
  assert.equal(on.voiceCredits, 4 * V.QADS_VOICE_CREDITS)
  assert.equal(on.totalCredits - off.totalCredits, on.voiceCredits)
  assert.equal(P.computeGeneratorCost({ ...base, outputTypes: ['image'], voice: true }).voiceCredits, 0)
})

test('mix copies the video stream and drops the clip\'s own audio', () => {
  const a = V.mixArgs({ video: 'v.mp4', voice: 'a.mp3', music: 'm.m4a', out: 'o.mp4', clipSeconds: 10, tempo: 1.05 })
  const s = a.join(' ')
  assert.match(s, /-map 0:v:0 -map \[a\]/)
  assert.match(s, /-c:v copy/)
  assert.match(s, /sidechaincompress/)
  assert.match(s, /atempo=1\.050/)
  assert.match(s, /-stream_loop -1 -i m\.m4a/)
  assert.doesNotMatch(V.mixArgs({ video: 'v', voice: 'a', music: null, out: 'o', clipSeconds: 5, tempo: 1 }).join(' '), /atempo|stream_loop/)
  assert.equal(V.parseDuration('  Duration: 00:00:12.48, start: 0'), 12.48)
  assert.equal(V.parseDuration('nothing'), null)
})

test('every music bed ships and the mix runs (when ffmpeg is installed)', () => {
  for (const bed of V.MUSIC_BEDS) {
    const f = V.musicFile(bed)
    if (f) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f)
  }
  const bin = ['node_modules/ffmpeg-static/ffmpeg', '/usr/bin/ffmpeg'].find(p => existsSync(p))
  if (!bin) return
  const dir = mkdtempSync(join(tmpdir(), 'qv-'))
  try {
    const run = (args) => spawnSync(bin, ['-y', '-loglevel', 'error', ...args])
    run(['-f', 'lavfi', '-i', 'color=c=black:s=320x568:r=30:d=6', '-c:v', 'mpeg4', join(dir, 'v.mp4')])
    run(['-f', 'lavfi', '-i', 'sine=f=200:d=4', '-c:a', 'aac', join(dir, 'a.m4a')])
    const r = spawnSync(bin, V.mixArgs({ video: join(dir, 'v.mp4'), voice: join(dir, 'a.m4a'), music: 'public/qads/music/drive.m4a', out: join(dir, 'o.mp4'), clipSeconds: 6, tempo: 1 }))
    assert.equal(r.status, 0, String(r.stderr))
    const d = V.parseDuration(String(spawnSync(bin, ['-hide_banner', '-i', join(dir, 'o.mp4')]).stderr))
    assert.ok(d && Math.abs(d - 6) < 0.2, `duration ${d}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('routes: shortlisted voices only, key stays on the server, charge before work, refund on failure', () => {
  const voice = read('app/api/qads/generations/[id]/voice/route.ts')
  assert.match(voice, /listQadsVoices\(\)\)\.find\(v => v\.id === body\.voiceId\)/)
  assert.ok(voice.indexOf('reserveGeneratorCredits') < voice.indexOf('runVoiceover('))
  const gen = read('app/api/qads/generate/route.ts')
  assert.match(gen, /listQadsVoices\(\)\)\.find\(x => x\.id === parsed\.voice!\.voiceId\)/)
  const run = read('lib/qads/voice/run.ts')
  assert.match(run, /refundGeneratorCredits/)
  assert.match(run, /\.eq\('status', 'pending'\)/, 'atomic claim')
  const provider = read('lib/qads/voice/provider.ts')
  assert.match(provider, /process\.env\.ELEVENLABS_API_KEY/)
  for (const f of ['app/qads/QadsVoice.tsx', 'app/qads/QadsGeneratorClient.tsx', 'lib/qads/voice/model.ts']) {
    assert.doesNotMatch(read(f), /ELEVENLABS_API_KEY|xi-api-key/, `${f} must not touch the key`)
  }
  assert.match(read('supabase/migration-qads-voice.sql'), /unique index[^;]*one_open[^;]*where status in \('pending','working'\)/)
})

test('white-label: the Qads UI never names the voice provider', () => {
  for (const f of ['app/qads/QadsVoice.tsx', 'app/qads/QadsGeneratorClient.tsx', 'app/qads/qads.css']) {
    assert.doesNotMatch(read(f), /eleven/i, f)
  }
})
