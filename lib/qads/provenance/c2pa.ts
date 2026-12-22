// Machine-readable AI marking of Qads outputs (EU AI Act Art. 50(2)), layer 2: a signed C2PA
// manifest (Content Credentials) whose first action says the file was made by AI
// (`c2pa.created` + the IPTC digital source type). Server-only, Node runtime: the C2PA library is a
// native module (`@contentauth/c2pa-node`, a serverExternalPackage traced into the routes that store
// outputs, see next.config.ts), loaded lazily on first use.
//
// On only when QADS_C2PA_CERT (the signing certificate + its CA, PEM) and QADS_C2PA_KEY (the
// PKCS#8 private key, PEM) are set — either as PEM text or base64 of it. Without them, or when the
// native library can't load, signC2pa answers null and the caller keeps the XMP-marked file.
//
// No network, ever: remote manifests and OCSP are never fetched (the files come from outside; a
// provenance URL in their XMP must not make our server fetch it), and nothing is time-stamped by a
// third party — the leaf certificate is long-lived instead.
import type { Builder as C2paBuilder, Context as C2paContext, LocalSigner } from '@contentauth/c2pa-node'
import { sourceTypeUri, type AiSource } from './xmp.ts'

/** What the library signs here — the types Qads stores, tested in __tests__/qads-provenance.test.mjs. */
export const C2PA_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'])

export const C2PA_SOFTWARE = { name: 'AssetraDigital Ads', version: '1' } as const

type C2paModule = typeof import('@contentauth/c2pa-node')
interface Kit { mod: C2paModule; signer: LocalSigner; context: C2paContext }

/** PEM text from an env value: PEM as is (literal "\n" from a one-line paste allowed) or base64 of it. */
export function pemFromEnv(value: string | undefined): Buffer | null {
  const v = (value ?? '').trim()
  if (!v) return null
  const text = v.includes('-----BEGIN') ? v.replace(/\\n/g, '\n') : Buffer.from(v.replace(/\s+/g, ''), 'base64').toString('utf8')
  if (!/-----BEGIN [A-Z ]+-----[\s\S]+-----END [A-Z ]+-----/.test(text)) return null
  return Buffer.from(text.trim() + '\n', 'utf8')
}

export function c2paConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!(pemFromEnv(env.QADS_C2PA_CERT) && pemFromEnv(env.QADS_C2PA_KEY))
}

let kit: Promise<Kit | null> | null = null

function load(): Promise<Kit | null> {
  kit ??= (async () => {
    const cert = pemFromEnv(process.env.QADS_C2PA_CERT)
    const key = pemFromEnv(process.env.QADS_C2PA_KEY)
    if (!cert || !key) return null
    try {
      const mod = await import('@contentauth/c2pa-node')
      const signer = mod.LocalSigner.newSigner(cert, key, 'es256')
      const context = new mod.Context({
        // A thumbnail would add tens of kilobytes to every photo; the file is its own picture.
        builder: { generateC2paArchive: true, thumbnail: { enabled: false } },
        verify: { remoteManifestFetch: false, ocspFetch: false },
      })
      return { mod, signer, context }
    } catch (e) {
      console.warn('[qads/provenance] C2PA signing is off:', (e as Error).message)
      return null
    }
  })()
  return kit
}

/** For tests: forget the loaded signer so changed env values are read again. */
export function resetC2pa(): void {
  kit = null
}

/**
 * `file` signed with a manifest that marks it as AI-made, or null when signing is off or the type
 * isn't one we sign (the caller keeps `file`); a library error throws — markAiOutput catches it.
 * `original` = the same file before our XMP was
 * written: when it already carries Content Credentials (an upstream model signed it), that
 * manifest becomes the parent ingredient, read from the original bytes so its own hash stays valid,
 * and ours records `c2pa.opened` + `c2pa.edited` with the source type.
 */
export async function signC2pa(file: Buffer, mimeType: string, source: AiSource, original: Buffer = file): Promise<Buffer | null> {
  const mime = mimeType.toLowerCase()
  if (!C2PA_TYPES.has(mime)) return null
  const k = await load()
  if (!k) return null
  const digitalSourceType = sourceTypeUri(source)
  const upstream = await k.mod.Reader.fromAsset({ buffer: original, mimeType: mime }, k.context).catch(() => null)
  const builder: C2paBuilder = await k.mod.Builder.withJsonAsync({ claim_generator_info: [{ ...C2PA_SOFTWARE }] }, k.context)
  if (upstream) {
    builder.setIntent('edit')
    await builder.addIngredient(JSON.stringify({ title: 'source', relationship: 'parentOf' }), { buffer: original, mimeType: mime })
    builder.addAction(JSON.stringify({ action: 'c2pa.edited', digitalSourceType, softwareAgent: { ...C2PA_SOFTWARE } }))
  } else {
    builder.setIntent({ create: digitalSourceType })
    // The same created action, now naming the AI tool (verifiers show "AI tool used: Qads").
    builder.addAction(JSON.stringify({ action: 'c2pa.created', digitalSourceType, softwareAgent: { ...C2PA_SOFTWARE } }))
  }
  const out: { buffer: Buffer | null } = { buffer: null }
  builder.sign(k.signer, { buffer: file, mimeType: mime }, out)
  return out.buffer && out.buffer.length > file.length ? out.buffer : null
}

/** The digital source types the active manifest's actions name (for tests and checks), or null without a manifest. */
export async function readC2paSourceTypes(file: Buffer, mimeType: string): Promise<string[] | null> {
  const mod = await import('@contentauth/c2pa-node')
  const context = new mod.Context({ verify: { remoteManifestFetch: false, ocspFetch: false } })
  const reader = await mod.Reader.fromAsset({ buffer: file, mimeType: mimeType.toLowerCase() }, context).catch(() => null)
  const active = reader?.getActive()
  if (!active) return null
  const types: string[] = []
  for (const a of active.assertions ?? []) {
    if (!a.label.startsWith('c2pa.actions')) continue
    const actions = (a.data as { actions?: { digitalSourceType?: string }[] } | undefined)?.actions ?? []
    for (const act of actions) if (act.digitalSourceType) types.push(act.digitalSourceType)
  }
  return types
}
