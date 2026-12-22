// AI marking of Qads outputs (lib/qads/provenance, EU AI Act Art. 50(2), owner 2026-12-07): every
// stored photo and video carries the IPTC digital source type in its XMP and, when the signing key
// is configured, a signed C2PA manifest — in every format Qads stores, without breaking the file,
// and without ever failing the work that made it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const X = await import('../lib/qads/provenance/xmp.ts')
const C = await import('../lib/qads/provenance/c2pa.ts')
const M = await import('../lib/qads/provenance/mark.ts')
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

const ffmpeg = (await import('ffmpeg-static')).default
const dir = mkdtempSync(join(tmpdir(), 'qads-prov-'))
process.on('exit', () => rmSync(dir, { recursive: true, force: true }))

/** Test media as Qads stores it: what the providers send and what our ffmpeg passes write. */
function media(name, args) {
  const out = join(dir, name)
  execFileSync(ffmpeg, ['-v', 'error', '-y', ...args, out])
  return readFileSync(out)
}
const SRC = ['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=10']
const ALPHA = ['-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=10,format=yuva420p,geq=lum=p(X\\,Y):a=128']
const SAMPLES = {
  png: { mime: 'image/png', buf: () => media('a.png', [...SRC, '-frames:v', '1']) },
  jpeg: { mime: 'image/jpeg', buf: () => media('a.jpg', [...SRC, '-frames:v', '1', '-q:v', '4']) },
  webpLossy: { mime: 'image/webp', buf: () => media('a.webp', [...SRC, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '70']) },
  webpLossless: { mime: 'image/webp', buf: () => media('b.webp', [...SRC, '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '1']) },
  webpAlpha: { mime: 'image/webp', buf: () => media('c.webp', [...ALPHA, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '70']) },
  mp4: { mime: 'video/mp4', buf: () => media('a.mp4', [...SRC, '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']) },
  mp4Faststart: { mime: 'video/mp4', buf: () => media('b.mp4', [...SRC, '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']) },
  mov: { mime: 'video/quicktime', buf: () => media('a.mov', [...SRC, '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-f', 'mov']) },
}

/** The file still decodes from start to end, and keeps its size and length. */
function decodes(buf, ext) {
  const f = join(dir, `check-${Math.random().toString(36).slice(2)}.${ext}`)
  writeFileSync(f, buf)
  const r = spawnSync(ffmpeg, ['-v', 'error', '-i', f, '-f', 'null', '-'], { encoding: 'utf8' })
  assert.equal(r.status, 0, `${ext} decodes`)
  assert.equal(r.stderr.trim(), '', `${ext} decodes cleanly`)
  return probe(f)
}
function probe(f) {
  const info = spawnSync(ffmpeg, ['-hide_banner', '-i', f], { encoding: 'utf8' }).stderr
  const size = /, (\d{2,5})x(\d{2,5})/.exec(info)
  const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(info)
  return { size: size ? `${size[1]}x${size[2]}` : null, seconds: dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : null }
}
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov' }
const count = (buf, s) => buf.toString('latin1').split(s).length - 1

test('the XMP packet names the IPTC source type, generated vs composite', () => {
  assert.equal(X.sourceTypeUri('generated'), 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia')
  assert.equal(X.sourceTypeUri('composite'), 'http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia')
  const packet = X.aiXmpPacket('generated')
  assert.match(packet, /^<\?xpacket begin=/)
  assert.match(packet, /Iptc4xmpExt:DigitalSourceType="http:\/\/cv\.iptc\.org\/newscodes\/digitalsourcetype\/trainedAlgorithmicMedia"/)
  assert.match(packet, /xmlns:Iptc4xmpExt="http:\/\/iptc\.org\/std\/Iptc4xmpExt\/2008-02-29\/"/)
  assert.doesNotMatch(packet, /higgsfield|elevenlabs/i)
  // Both XMP spellings are read: attribute and element.
  assert.equal(X.readDigitalSourceType(Buffer.from('<x Iptc4xmpExt:DigitalSourceType = "urn:a"/>')), 'urn:a')
  assert.equal(X.readDigitalSourceType(Buffer.from('<Iptc4xmpExt:DigitalSourceType>urn:b</Iptc4xmpExt:DigitalSourceType>')), 'urn:b')
  assert.equal(X.readDigitalSourceType(Buffer.from('nothing here')), null)
})

for (const [name, s] of Object.entries(SAMPLES)) {
  test(`XMP goes into ${name} and the file still plays the same`, () => {
    const original = s.buf()
    const before = decodes(original, EXT[s.mime])
    const marked = X.embedAiXmp(original, s.mime, 'generated')
    assert.ok(marked, 'marked')
    assert.equal(X.readDigitalSourceType(marked), X.IPTC_TRAINED)
    assert.equal(X.aiSourceOf(marked), 'generated')
    const after = decodes(marked, EXT[s.mime])
    assert.deepEqual(after, before, 'same picture size and length')
    // Marking again replaces the packet (one label, the newest), for every format.
    const again = X.embedAiXmp(marked, s.mime, 'composite')
    assert.equal(X.readDigitalSourceType(again), X.IPTC_COMPOSITE)
    assert.equal(X.aiSourceOf(again), 'composite')
    assert.equal(count(again, 'Iptc4xmpExt:DigitalSourceType='), 1)
    decodes(again, EXT[s.mime])
  })
}

test('format details: PNG right after IHDR, JPEG after JFIF/Exif, WebP gets the extended header, MP4 media never moves', () => {
  const png = X.embedAiXmp(SAMPLES.png.buf(), 'image/png', 'generated')
  assert.equal(png.toString('latin1', 12, 16), 'IHDR')
  assert.equal(png.toString('latin1', 33 + 4, 33 + 8), 'iTXt', 'the XMP chunk follows IHDR')

  const jpg = X.embedAiXmp(SAMPLES.jpeg.buf(), 'image/jpeg', 'generated')
  assert.deepEqual([jpg[0], jpg[1]], [0xff, 0xd8])
  const app0 = 4 + jpg.readUInt16BE(4)
  assert.equal(jpg[3], 0xe0, 'JFIF stays first')
  assert.equal(jpg[app0 + 1], 0xe1)
  assert.equal(jpg.toString('latin1', app0 + 4, app0 + 33), 'http://ns.adobe.com/xap/1.0/\0')

  for (const k of ['webpLossy', 'webpLossless']) {
    const w = X.embedAiXmp(SAMPLES[k].buf(), 'image/webp', 'generated')
    assert.equal(w.toString('latin1', 12, 16), 'VP8X')
    assert.equal(w[20] & 0x04, 0x04, 'XMP flag')
    assert.equal(w.readUIntLE(24, 3) + 1, 320)
    assert.equal(w.readUIntLE(27, 3) + 1, 240)
    assert.equal(w.readUInt32LE(4) + 8, w.length, 'RIFF size')
  }
  const alpha = X.embedAiXmp(SAMPLES.webpAlpha.buf(), 'image/webp', 'generated')
  assert.equal(alpha[20] & 0x14, 0x14, 'alpha flag kept, XMP flag set')

  for (const k of ['mp4', 'mp4Faststart']) {
    const src = SAMPLES[k].buf()
    const out = X.embedAiXmp(src, 'video/mp4', 'generated')
    assert.ok(out.subarray(0, src.length).equals(src), 'every original byte stays where it was')
    assert.equal(out.toString('latin1', src.length + 4, src.length + 8), 'uuid')
  }
})

test('anything else is left alone, never thrown on', () => {
  assert.equal(X.embedAiXmp(Buffer.from('GIF89a......'), 'image/gif', 'generated'), null)
  assert.equal(X.embedAiXmp(Buffer.from('not a png at all'), 'image/png', 'generated'), null)
  assert.equal(X.embedAiXmp(Buffer.from('not a jpeg'), 'image/jpeg', 'generated'), null)
  assert.equal(X.embedAiXmp(Buffer.from('RIFF\x04\x00\x00\x00WEBP'), 'image/webp', 'generated'), null)
  assert.equal(X.embedAiXmp(Buffer.alloc(64), 'video/mp4', 'generated'), null)
  const cut = SAMPLES.png.buf()
  assert.equal(X.embedAiXmp(cut.subarray(0, cut.length - 30), 'image/png', 'generated'), null, 'a truncated PNG')
  const mp4 = SAMPLES.mp4.buf()
  assert.equal(X.embedAiXmp(mp4.subarray(0, mp4.length - 100), 'video/mp4', 'generated'), null, 'a truncated MP4')
})

// ─── C2PA ────────────────────────────────────────────────────────────

function opensslWorks() {
  try { execFileSync('openssl', ['version'], { stdio: 'ignore' }); return true } catch { return false }
}

/** A throwaway CA + signing certificate with the C2PA signer profile (scripts/qads-c2pa-cert.sh makes the real one). */
function testCredentials(cn) {
  const d = mkdtempSync(join(dir, 'pki-'))
  const o = (args) => execFileSync('openssl', args, { cwd: d, stdio: ['ignore', 'pipe', 'pipe'] })
  writeFileSync(join(d, 'ext.cnf'), [
    '[ca]', 'basicConstraints = critical, CA:TRUE', 'keyUsage = critical, keyCertSign, cRLSign', 'subjectKeyIdentifier = hash',
    '[leaf]', 'basicConstraints = critical, CA:FALSE', 'keyUsage = critical, digitalSignature', 'extendedKeyUsage = emailProtection',
    'subjectKeyIdentifier = hash', 'authorityKeyIdentifier = keyid,issuer', '',
  ].join('\n'))
  o(['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', 'ca.key'])
  o(['req', '-x509', '-new', '-key', 'ca.key', '-subj', `/CN=${cn} Root/O=Test`, '-days', '30', '-sha256', '-extensions', 'ca', '-config', 'ext.cnf', '-out', 'ca.pem'])
  o(['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', 'leaf.ec'])
  o(['pkcs8', '-topk8', '-nocrypt', '-in', 'leaf.ec', '-out', 'leaf.key'])
  o(['req', '-new', '-key', 'leaf.key', '-subj', `/CN=${cn}/O=Test`, '-out', 'leaf.csr'])
  o(['x509', '-req', '-in', 'leaf.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-days', '30', '-sha256', '-extfile', 'ext.cnf', '-extensions', 'leaf', '-out', 'leaf.pem'])
  const chain = readFileSync(join(d, 'leaf.pem'), 'utf8') + readFileSync(join(d, 'ca.pem'), 'utf8')
  return { chain, key: readFileSync(join(d, 'leaf.key'), 'utf8') }
}

function withEnv(cert, key) {
  if (cert === undefined) delete process.env.QADS_C2PA_CERT; else process.env.QADS_C2PA_CERT = cert
  if (key === undefined) delete process.env.QADS_C2PA_KEY; else process.env.QADS_C2PA_KEY = key
  C.resetC2pa()
}

test('the key is read as PEM, PEM with literal \\n, or base64 of PEM — anything else is off', () => {
  const pem = '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----'
  assert.equal(C.pemFromEnv(pem).toString(), pem + '\n')
  assert.equal(C.pemFromEnv(pem.replace(/\n/g, '\\n')).toString(), pem + '\n')
  assert.equal(C.pemFromEnv(Buffer.from(pem).toString('base64')).toString(), pem + '\n')
  assert.equal(C.pemFromEnv(''), null)
  assert.equal(C.pemFromEnv(undefined), null)
  assert.equal(C.pemFromEnv('hello'), null)
  assert.equal(C.c2paConfigured({}), false)
  assert.equal(C.c2paConfigured({ QADS_C2PA_CERT: pem, QADS_C2PA_KEY: pem }), true)
})

test('without a key every file still gets its XMP label and no manifest', async () => {
  withEnv(undefined, undefined)
  for (const [, s] of Object.entries(SAMPLES)) {
    const marked = await M.markAiOutput(s.buf(), s.mime)
    assert.equal(X.readDigitalSourceType(marked), X.IPTC_TRAINED)
    assert.equal(await C.readC2paSourceTypes(marked, s.mime), null)
  }
})

test('a broken key never fails the work: XMP only, nothing thrown', async () => {
  withEnv(Buffer.from('-----BEGIN CERTIFICATE-----\nnope\n-----END CERTIFICATE-----').toString('base64'), '-----BEGIN PRIVATE KEY-----\\nnope\\n-----END PRIVATE KEY-----')
  const s = SAMPLES.png
  const marked = await M.markAiOutput(s.buf(), s.mime, 'composite')
  assert.equal(X.readDigitalSourceType(marked), X.IPTC_COMPOSITE)
  assert.equal(await C.readC2paSourceTypes(marked, s.mime), null)
  withEnv(undefined, undefined)
})

test('with a key every format gets a signed manifest that says AI, and still plays', { skip: !opensslWorks() && 'openssl missing' }, async () => {
  const creds = testCredentials('Qads Test')
  // Base64 one-liners, the way the owner pastes them into Vercel.
  withEnv(Buffer.from(creds.chain).toString('base64'), Buffer.from(creds.key).toString('base64'))
  for (const [name, s] of Object.entries(SAMPLES)) {
    const original = s.buf()
    const before = decodes(original, EXT[s.mime])
    for (const source of ['generated', 'composite']) {
      const t0 = Date.now()
      const marked = await M.markAiOutput(original, s.mime, source)
      const ms = Date.now() - t0
      assert.deepEqual(await C.readC2paSourceTypes(marked, s.mime), [X.sourceTypeUri(source)], `${name} ${source}: c2pa.created with the source type`)
      if (name === 'png' || name === 'mp4') {
        const lib = await import('@contentauth/c2pa-node')
        const active = (await lib.Reader.fromAsset({ buffer: marked, mimeType: s.mime })).getActive()
        const actions = active.assertions.filter((a) => a.label.startsWith('c2pa.actions')).flatMap((a) => a.data.actions)
        assert.deepEqual(actions.map((a) => [a.action, a.softwareAgent?.name]), [['c2pa.created', 'AssetraDigital Ads']], 'one created action, naming us as the AI tool')
        assert.deepEqual(active.claim_generator_info?.map((g) => g.name), ['AssetraDigital Ads'])
      }
      assert.equal(X.readDigitalSourceType(marked), X.sourceTypeUri(source), `${name}: the XMP survives signing`)
      assert.deepEqual(decodes(marked, EXT[s.mime]), before, `${name}: same picture and length`)
      assert.ok(marked.length - original.length < 20_000, `${name}: small (+${marked.length - original.length} B), no thumbnail`)
      assert.ok(ms < 5000, `${name}: ${ms} ms`)
      assert.doesNotMatch(marked.toString('latin1'), /higgsfield|elevenlabs/i, 'nothing names a provider')
    }
  }
  withEnv(undefined, undefined)
})

test('a file an upstream model already signed keeps that manifest as a valid parent', { skip: !opensslWorks() && 'openssl missing' }, async () => {
  const lib = await import('@contentauth/c2pa-node')
  const up = testCredentials('Upstream')
  const ours = testCredentials('Qads Test')
  const context = new lib.Context({ builder: { generateC2paArchive: true, thumbnail: { enabled: false } }, verify: { remoteManifestFetch: false } })
  for (const s of [SAMPLES.png, SAMPLES.mp4]) {
    const b = await lib.Builder.withJsonAsync({ claim_generator_info: [{ name: 'Upstream', version: '1' }] }, context)
    b.setIntent({ create: X.IPTC_TRAINED })
    const signed = { buffer: null }
    b.sign(lib.LocalSigner.newSigner(Buffer.from(up.chain), Buffer.from(up.key), 'es256'), { buffer: s.buf(), mimeType: s.mime }, signed)

    // PEM pasted on one line with literal \n works too.
    withEnv(ours.chain.replace(/\n/g, '\\n'), ours.key)
    const marked = await M.markAiOutput(signed.buffer, s.mime, 'generated')
    const reader = await lib.Reader.fromAsset({ buffer: marked, mimeType: s.mime }, context)
    const active = reader.getActive()
    assert.deepEqual(active.claim_generator_info?.map((g) => g.name), ['AssetraDigital Ads'])
    const actions = active.assertions.filter((a) => a.label.startsWith('c2pa.actions')).flatMap((a) => a.data.actions.map((x) => x.action))
    assert.deepEqual(actions, ['c2pa.opened', 'c2pa.edited'])
    assert.deepEqual(await C.readC2paSourceTypes(marked, s.mime), [X.IPTC_TRAINED])
    const parent = active.ingredients.find((i) => i.relationship === 'parentOf')
    assert.ok(parent, 'the upstream manifest is the parent')
    const failures = (parent.validation_results?.activeManifest?.failure ?? []).map((f) => f.code)
    assert.deepEqual(failures.filter((c) => /hash|mismatch/i.test(c)), [], 'its hash still matches (read from the original bytes)')
    assert.equal(X.readDigitalSourceType(marked), X.IPTC_TRAINED)
    decodes(marked, EXT[s.mime])
  }
  withEnv(undefined, undefined)
})

// ─── Wiring ──────────────────────────────────────────────────────────

test('every place that stores a Qads output marks it first, with the right kind', () => {
  const assets = read('../lib/qads/assets.ts')
  assert.match(assets, /const buffer = await markAiOutput\(await readCapped\(res\), mimeType, 'generated'\)/)
  assert.ok(assets.indexOf('markAiOutput(await readCapped') < assets.indexOf('.upload(path, buffer'))

  const edit = read('../lib/qads/edit/run.ts')
  assert.match(edit, /const marked = await markAiOutput\(await readFile\(outFile\), mimeType, 'composite'\)/)
  assert.match(edit, /\.upload\(path, marked, /)

  const voice = read('../lib/qads/voice/run.ts')
  assert.equal((voice.match(/\.upload\([^\n]*markAiOutput\(await readFile\([^)]*\), 'video\/mp4', 'composite'\)/g) ?? []).length, 2, 'the captioned and the plain voice-over')
  assert.doesNotMatch(voice, /\.upload\([^\n]*, await readFile\(/, 'no unmarked upload left')

  const preview = read('../lib/qads/community-preview.ts')
  assert.match(preview, /markAiOutput\(await readFile\(file\), contentType, source\)/)
  assert.match(preview, /const source = aiSourceOf\(original\)/)

  // No other code uploads into the outputs bucket unmarked.
  const uploads = []
  const walk = (d) => {
    for (const f of readdirSync(new URL(d, import.meta.url))) {
      const p = `${d}/${f}`
      if (statSync(new URL(p, import.meta.url)).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f) && /\.upload\(/.test(read(p))) uploads.push(p.replace('../', ''))
    }
  }
  walk('../lib/qads')
  assert.deepEqual(uploads.sort(), ['lib/qads/assets.ts', 'lib/qads/community-preview.ts', 'lib/qads/edit/run.ts', 'lib/qads/voice/run.ts'])
})

test('the C2PA library ships with every route that stores an output', () => {
  const config = read('../next.config.ts')
  assert.match(config, /serverExternalPackages: \[[^\]]*'@contentauth\/c2pa-node'/)
  assert.match(config, /const C2PA_NATIVE = '\.\/node_modules\/@contentauth\/c2pa-node\/dist\/index\.node'/)
  // Routes that run applyProviderResult / a voice-over / an own edit / the wall previews.
  const STORE_CALLS = /applyProviderResult\(|kickVoiceovers\(|runVoiceover\(|runOwnEdit\(|buildCommunityPreviews\(/
  const routes = []
  const walk = (d) => {
    for (const f of readdirSync(new URL(d, import.meta.url))) {
      const p = `${d}/${f}`
      if (statSync(new URL(p, import.meta.url)).isDirectory()) walk(p)
      else if (f === 'route.ts' && STORE_CALLS.test(read(p))) routes.push(p.replace('../app', '').replace('/route.ts', ''))
    }
  }
  walk('../app/api')
  assert.ok(routes.length >= 6, routes.join(', '))
  for (const r of routes) {
    const line = config.split('\n').find((l) => l.includes(`'${r}': [`))
    assert.ok(line, `${r} has tracing includes`)
    assert.match(line, /C2PA_NATIVE/, `${r} ships the C2PA binary`)
  }
  const pkg = JSON.parse(read('../package.json'))
  assert.equal(pkg.dependencies['@contentauth/c2pa-node'], '0.12.3', 'pinned: the native binary is fetched for this exact version')
})

test('the manifest names our Ads only, and the results tell people about the label', () => {
  assert.deepEqual(C.C2PA_SOFTWARE, { name: 'AssetraDigital Ads', version: '1' })
  assert.deepEqual([...C.C2PA_TYPES].sort(), ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'])
  const c2pa = read('../lib/qads/provenance/c2pa.ts')
  assert.match(c2pa, /remoteManifestFetch: false/, 'never fetches a URL found in a file')
  assert.match(c2pa, /thumbnail: \{ enabled: false \}/)
  const ui = read('../app/qads/QadsResults.tsx')
  assert.match(ui, /className="qr-ai"/)
  assert.match(ui, /AI-made inside the file \(EU AI Act\)/)
  const css = read('../app/qads/qads-panels.css')
  assert.match(css, /\.qz \.qr-ai \{/)
})
