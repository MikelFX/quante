// Qads captions + call to action (lib/qads/captions, owner 2026-12-06 „Titulky a CTA automaticky“):
// captions follow the narrator word by word, read like Czech typography wants, never carry ASS
// codes from text, the end card fits the frame, and the burn really draws onto the video.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const M = await import('../lib/qads/captions/model.ts')
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const run = read('../lib/qads/voice/run.ts')
const queue = read('../lib/qads/voice/queue.ts')
const provider = read('../lib/qads/voice/provider.ts')
const generate = read('../app/api/qads/generate/route.ts')
const voiceRoute = read('../app/api/qads/generations/[id]/voice/route.ts')
const nextConfig = read('../next.config.ts')
const migration = read('../supabase/migration-qads-captions.sql')
const ui = read('../app/qads/QadsVoice.tsx')

/** An alignment like the voice provider sends: one entry per character of the original text. */
function alignment(text, perChar = 0.06) {
  const chars = [...text]
  return {
    characters: chars,
    character_start_times_seconds: chars.map((_, i) => +(0.1 + i * perChar).toFixed(3)),
    character_end_times_seconds: chars.map((_, i) => +(0.1 + (i + 1) * perChar).toFixed(3)),
  }
}

test('words come from the provider alignment, Czech letters intact, no ASS codes', () => {
  const words = M.wordsFromAlignment(alignment('Žluťoučký {\\pos(0,0)}kůň úpěl.'))
  assert.deepEqual(words.map((w) => w.text), ['Žluťoučký', 'pos(0,0)kůň', 'úpěl.'])
  for (const w of words) assert.doesNotMatch(w.text, /[{}\\]/)
  assert.ok(words[0].start < words[1].start && words[1].start < words[2].start)
  assert.ok(words.every((w) => w.end > w.start))
  // Unusable alignments fall back (null) instead of throwing.
  assert.equal(M.wordsFromAlignment(null), null)
  assert.equal(M.wordsFromAlignment({ characters: ['a'], character_start_times_seconds: [], character_end_times_seconds: [] }), null)
  assert.equal(M.wordsFromAlignment({ characters: ['a', 'b'], character_start_times_seconds: [0, NaN], character_end_times_seconds: [1, 2] }), null)
})

test('without an alignment the words are spread over the speech, in order', () => {
  const words = M.estimateWords('Branka odemkne dveře. Žádné klíče, žádné starosti!', 4)
  assert.equal(words.length, 7)
  for (let i = 1; i < words.length; i++) assert.ok(words[i].start >= words[i - 1].end)
  assert.ok(words[0].start >= 0 && words[words.length - 1].end <= 4)
  assert.deepEqual(M.estimateWords('', 3), [])
  assert.deepEqual(M.estimateWords('ahoj', 0), [])
})

test('speech time becomes clip time: lead-in, tempo, nothing past the end', () => {
  const words = [{ text: 'a', start: 0, end: 0.5 }, { text: 'b', start: 1.1, end: 1.6 }, { text: 'c', start: 9, end: 9.5 }]
  const t = M.toClipTimeline(words, { leadIn: 0.4, tempo: 1.1, clipSeconds: 5 })
  assert.equal(t.length, 2)
  assert.equal(t[0].start, 0.4)
  assert.equal(t[1].start, +(0.4 + 1.1 / 1.1).toFixed(2))
})

test('caption lines: short, break after a clause, a one-letter word never ends a line', () => {
  const rules = { maxWords: 3, maxChars: 16, maxGap: 0.45 }
  const text = 'Branka odemkne dveře jediným dotykem. Žádné klíče, jen vy a váš telefon.'
  const words = M.estimateWords(text, 6)
  const chunks = M.chunkWords(words, rules, 6.5)
  for (const c of chunks) {
    const line = c.words.map((w) => w.text).join(' ')
    assert.ok(c.words.length <= 3, line)
    assert.ok(line.length <= 16 || c.words.length === 1, line)
    assert.doesNotMatch(line, /[,.]$/, 'no trailing comma / full stop')
    const last = c.words[c.words.length - 1].text
    if (c !== chunks[chunks.length - 1]) assert.ok(!/^\p{L}$/u.test(last), `"${line}" ends with a one-letter word`)
  }
  const lines = chunks.map((c) => c.words.map((w) => w.text).join(' '))
  assert.ok(lines.includes('Žádné klíče'), 'a comma ends the line')
  assert.ok(lines.some((l) => l.startsWith('a ')), '„a“ moved to the next line')
  for (let i = 1; i < chunks.length; i++) assert.ok(chunks[i].start >= chunks[i - 1].end, 'lines never overlap')
  assert.ok(chunks.every((c) => c.end <= 6.5))
  // A pause starts a new line even when the words would fit.
  const paused = M.chunkWords([{ text: 'Ano', start: 0, end: 0.3 }, { text: 'jistě', start: 1.5, end: 1.9 }], rules, 3)
  assert.equal(paused.length, 2)
})

test('the ASS file: spoken word highlighted, text cannot inject tags, end card at the end', () => {
  const words = M.toClipTimeline(M.estimateWords('Kupte {\\fs400}Branku dnes', 3), { leadIn: 0.4, tempo: 1, clipSeconds: 8 })
  const ass = M.buildCaptionAss({ width: 1080, height: 1920, duration: 8, words, endCard: { cta: 'Objednat {\\pos(1,1)}teď', title: 'Branka' } })
  assert.match(ass, /PlayResX: 1080/)
  assert.match(ass, /YCbCr Matrix: TV\.709/)
  assert.match(ass, /\\1c&H4DD8FF&\}Kupte\{\\1c&HFFFFFF&\}/)
  assert.doesNotMatch(ass, /\\fs400|\\pos\(1,1\)/)
  const card = ass.split('\n').filter((l) => l.includes(',Card,'))
  assert.equal(card.length, 5, 'dim + shadow + pill + button text + title')
  const win = M.ctaWindow(8)
  assert.ok(card.every((l) => l.includes(`0:00:0${win.start.toFixed(2)}`)))
  assert.ok(card.some((l) => l.endsWith('Objednat pos(1,1)teď')))
  // No end card without a CTA; nothing at all without words or CTA.
  const noCard = M.buildCaptionAss({ width: 1080, height: 1920, duration: 8, words, endCard: { cta: '  ' } })
  assert.equal(noCard.split('\n').filter((l) => l.includes(',Card,')).length, 0)
  assert.equal(M.buildCaptionAss({ width: 1080, height: 1920, duration: 8, words: [], endCard: null }), null)
})

test('the end card fits: long CTAs are cut at a word, long titles left out, the pill stays inside', () => {
  assert.equal(M.cleanCta('Objednejte si Branku ještě dnes se slevou dvacet procent'), 'Objednejte si Branku ještě dnes')
  assert.ok(M.cleanCta('x'.repeat(80)).length <= M.CTA_MAX)
  assert.equal(M.cleanTitle('Branka chytrý zámek pro vaše dveře, bránu i garáž a ještě víc'), '')
  assert.equal(M.cleanTitle('Branka chytrý zámek'), 'Branka chytrý zámek')
  for (const [w, h] of [[720, 1280], [1080, 1920], [1080, 1080], [1920, 1080], [1080, 1350]]) {
    const ass = M.buildCaptionAss({ width: w, height: h, duration: 10, words: [], endCard: { cta: 'Objednejte si Branku ještě dnes' } })
    const pill = ass.split('\n').find((l) => l.startsWith('Dialogue: 2,'))
    const xs = [...pill.matchAll(/(?:^|\s)(\d+) (\d+)/g)].map((m) => Number(m[1]))
    assert.ok(Math.max(...xs) <= w * 0.86, `${w}×${h}: pill ${Math.max(...xs)} px wide`)
  }
  assert.ok(M.textWidth('WWW', 80) > M.textWidth('iii', 80))
  assert.equal(M.ctaWindow(2), null)
  const w15 = M.ctaWindow(15)
  assert.equal(w15.end, 15)
  assert.ok(w15.end - w15.start <= 2.6 && w15.end - w15.start >= 1.6)
})

test('layout per format: captions above the platform strip on 9:16, nearest format wins', () => {
  assert.equal(M.formatOf(1080, 1920), '9:16')
  assert.equal(M.formatOf(720, 1280), '9:16')
  assert.equal(M.formatOf(1080, 1350), '4:5')
  assert.equal(M.formatOf(1920, 1080), '16:9')
  const v = M.captionLayout(1080, 1920)
  assert.ok(v.marginV >= 1920 * 0.25, 'clear of the bottom strip TikTok / Reels cover')
  assert.ok(v.ctaY < 1920 - v.marginV - v.size, 'the button sits above the captions')
})

test('the burn command: fast preset, audio copied, unsafe paths refused', () => {
  const args = M.captionBurnArgs({ input: '/tmp/a/in.mp4', output: '/tmp/a/out.mp4', ass: '/tmp/a/c.ass', fontsDir: '/var/task/public/qads/fonts' })
  const s = args.join(' ')
  assert.match(s, /-preset veryfast/)
  assert.match(s, /-c:a copy/)
  assert.match(s, /ass=\/tmp\/a\/c\.ass:fontsdir=/)
  assert.throws(() => M.captionBurnArgs({ input: 'a', output: 'b', ass: "/tmp/x':y.ass", fontsDir: '/f' }))
})

test('really burns captions and the end card onto a video (ffmpeg + libass)', async () => {
  const mod = await import('ffmpeg-static')
  const bin = mod.default
  if (!bin || !existsSync(bin)) return
  const dir = mkdtempSync(join(tmpdir(), 'qads-cc-'))
  try {
    const input = join(dir, 'in.mp4')
    execFileSync(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x336699:s=720x1280:d=5:r=24', '-f', 'lavfi', '-i', 'sine=f=440:d=5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', input])
    const words = M.toClipTimeline(M.estimateWords('Branka odemkne dveře jediným dotykem.', 2.5), { leadIn: 0.4, tempo: 1, clipSeconds: 5 })
    const cta = 'Objednat teď'
    const ass = M.buildCaptionAss({ width: 720, height: 1280, duration: 5, words, endCard: { cta, title: 'Branka' } })
    const assPath = join(dir, 'c.ass')
    writeFileSync(assPath, ass)
    const out = join(dir, 'out.mp4')
    const fonts = new URL('../public/qads/fonts', import.meta.url).pathname
    execFileSync(bin, M.captionBurnArgs({ input, output: out, ass: assPath, fontsDir: fonts }))
    let banner = ''
    try { execFileSync(bin, ['-hide_banner', '-i', out], { stdio: 'pipe' }) } catch (e) { banner = String(e.stderr) }
    assert.match(banner, /Audio: aac/, 'audio kept')
    assert.match(banner, /720x1280/)
    // Inside the pill's left padding at the end: white.
    const L = M.captionLayout(720, 1280)
    const pillW = M.textWidth(cta, L.ctaSize) + L.ctaSize * 1.9
    const x = Math.round(360 - pillW / 2 + L.ctaSize * 0.4)
    const px = execFileSync(bin, ['-hide_banner', '-loglevel', 'error', '-ss', '4.6', '-i', out, '-frames:v', '1', '-vf', `crop=6:6:${x}:${L.ctaY - 3},format=gray`, '-f', 'rawvideo', '-'])
    const mean = px.reduce((n, b) => n + b, 0) / px.length
    assert.ok(mean > 200, `pill should be white, got ${mean}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('wired into the voice-over: timed speech, burn after the mix, clean copy kept, never fails the voice', () => {
  assert.match(provider, /\/with-timestamps/)
  assert.match(run, /synthesizeTimed/)
  assert.match(run, /burnCaptions\(/)
  assert.match(run, /-plain\.mp4/)
  // A failed burn returns null and the voice-over completes with the clean mix.
  assert.match(run, /return null\n\s*\}\n\s*return out/)
  assert.match(run, /select\('\*'\)/)
  assert.match(queue, /isMissingColumn\(first\.error\)/)
  assert.match(queue, /KICK_BUDGET_MS/)
  assert.match(generate, /captions: parsed\.voice!\.captions/)
  assert.match(generate, /cta: cleanCta\(copy\?\.cta\)/)
  assert.match(voiceRoute, /captions: z\.boolean\(\)\.optional\(\)\.default\(true\)/)
  for (const route of ["'/api/qads/generations/[id]/voice'", "'/api/qads/generations/[id]'", "'/api/webhooks/higgsfield'"]) {
    const line = nextConfig.split('\n').find((l) => l.includes(route + ':'))
    assert.ok(line && line.includes('./public/qads/fonts/*'), `${route} traces the fonts`)
  }
  for (const col of ['captions boolean', 'cta text', 'end_title text', 'plain_path text']) assert.ok(migration.includes(col), col)
  assert.doesNotMatch(ui, /elevenlabs/i)
})

// ─── The live preview in the studio (lib/qads/captions/preview.ts, owner 2026-12-06: the user must
// SEE what the setting does) — it has to look and move like the burn, or it would lie.

const P = await import('../lib/qads/captions/preview.ts')
const PREVIEW = { text: 'Branka otevře bránu z mobilu. Bez klíčů, odkudkoli a hned.', language: 'cs', clipSeconds: 10, width: 1080, height: 1920, captions: true, cta: 'Objednejte si Branku ještě dnes se slevou', title: 'Branka' }

test('preview = burn: same lines, same end card window and size, captions off shows nothing', () => {
  const p = P.captionPreview(PREVIEW)
  const rules = M.captionLayout(1080, 1920).rules
  assert.ok(p.chunks.length >= 3)
  for (const c of p.chunks) {
    assert.ok(c.words.length <= rules.maxWords, 'never more words on a line than the burn allows')
    assert.ok(c.end > c.start)
  }
  for (let i = 1; i < p.chunks.length; i++) assert.ok(p.chunks[i].start >= p.chunks[i - 1].start, 'lines in order')
  assert.ok(p.speech.start >= 0.4 - 1e-9, 'the narrator starts after the lead-in')
  assert.ok(p.speech.end <= PREVIEW.clipSeconds)
  assert.equal(p.fits, true)
  assert.equal(p.card.cta, M.cleanCta(PREVIEW.cta), 'the same cut at a word as the burn')
  assert.deepEqual({ start: p.card.start, end: p.card.end }, M.ctaWindow(PREVIEW.clipSeconds))
  assert.ok(p.card.pillW <= 0.84 + 1e-9, 'the pill fits 84 % of the width, as burned')
  assert.ok(p.cap.bottom >= 0.25, 'captions clear of the TikTok / Reels strip')
  // Sizes are fractions of the frame: the same at 720p and 1080p.
  const small = P.captionPreview({ ...PREVIEW, width: 720, height: 1280 })
  assert.ok(Math.abs(small.cap.font - p.cap.font) < 0.01)
  const off = P.captionPreview({ ...PREVIEW, captions: false })
  assert.equal(off.chunks.length, 0)
  assert.equal(off.card, null)
  assert.equal(P.captionPreview({ ...PREVIEW, cta: '  ' }).card, null)
  // Text the voice could not say in the clip, even sped up, is flagged (the voice-over refuses it).
  assert.equal(P.captionPreview({ ...PREVIEW, text: 'slovo '.repeat(80), clipSeconds: 5 }).fits, false)
})

test('preview timing: the spoken word is found, the end card follows the ASS curves', () => {
  const chunks = [
    { start: 0.4, end: 1.3, words: [{ text: 'Kupte', start: 0.4, end: 0.8 }, { text: 'Branku', start: 0.8, end: 1.3 }] },
    { start: 1.3, end: 2.0, words: [{ text: 'dnes', start: 1.3, end: 2.0 }] },
  ]
  assert.deepEqual(P.captionAt(chunks, 0.1), { chunk: -1, word: -1 })
  assert.deepEqual(P.captionAt(chunks, 0.5), { chunk: 0, word: 0 })
  assert.deepEqual(P.captionAt(chunks, 1.0), { chunk: 0, word: 1 })
  assert.deepEqual(P.captionAt(chunks, 1.5), { chunk: 1, word: 0 })
  assert.deepEqual(P.captionAt(chunks, 2.5), { chunk: -1, word: -1 })
  const f0 = P.endCardFrame(0)
  assert.deepEqual(f0, { dim: 0, pill: 0, scale: 0.84, title: 0, lift: 1 })
  assert.equal(P.endCardFrame(0.26).scale, 1)
  assert.equal(P.endCardFrame(1.35).scale, 1.05, 'one pulse to 105 %')
  assert.equal(P.endCardFrame(2).scale, 1)
  assert.equal(P.endCardFrame(0.5).dim, 1)
  assert.equal(P.endCardFrame(0.5).lift, 0)
})

test('one look: CAPTION_LOOK is exactly what the ASS file burns', () => {
  assert.equal(M.assColor(M.CAPTION_LOOK.highlight), '&H4DD8FF&')
  assert.equal(M.assColor(M.CAPTION_LOOK.text), '&HFFFFFF&')
  assert.equal(M.assColor('#101010'), '&H101010&')
  assert.throws(() => M.assColor('yellow'))
  const words = M.toClipTimeline(M.estimateWords('Kupte Branku', 1), { leadIn: 0.4, tempo: 1, clipSeconds: 6 })
  const ass = M.buildCaptionAss({ width: 1080, height: 1920, duration: 6, words, endCard: { cta: 'Objednat' } })
  assert.ok(ass.includes(`\\1c${M.assColor(M.CAPTION_LOOK.highlight)}`))
})

test('redesigned panels: tokens only, scoped under .qz, the voice provider never named', () => {
  const css = read('../app/qads/qads-panels.css')
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,8}\b/i, 'no hex colours in the panel CSS')
  // Every rule sits under .qz (global CSS is never unloaded on client navigation); keyframes ad-*.
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@font-face\s*\{[^}]*\}/g, '')
  const stripped = body.replace(/@keyframes\s+([\w-]+)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, (m, name) => {
    assert.match(name, /^ad-/, `keyframes ${name} must be prefixed ad-`)
    return ''
  })
  for (const m of stripped.matchAll(/(^|[{}])\s*([^{}@;]+)\{/g)) {
    for (const sel of m[2].split(',').map((s) => s.trim()).filter(Boolean)) {
      assert.match(sel, /^(\[data-motion="off"\] )?\.qz[\s.]/, `selector outside .qz: ${sel}`)
    }
  }
  const files = ['QadsResults.tsx', 'QadsStage.tsx', 'QadsKit.tsx', 'QadsEditor.tsx', 'QadsVoice.tsx', 'QadsTiktoker.tsx', 'QadsPlan.tsx', 'qads-panels.css', 'qads.css']
  for (const f of files) {
    const src = read(`../app/qads/${f}`)
    assert.doesNotMatch(src, /eleven/i, `${f} names the voice provider`)
    if (f.endsWith('.tsx')) assert.doesNotMatch(src, /['"`]#[0-9a-f]{3,8}['"`]/i, `${f}: colours come from tokens or lib, never a hex in the UI`)
  }
  // Test-relied strings survived the rewrite.
  assert.match(read('../app/qads/QadsTiktoker.tsx'), /'qads:tiktoker:v1'/)
  assert.match(read('../app/qads/QadsPlan.tsx'), /calendarIcs\(plan, start/)
})
