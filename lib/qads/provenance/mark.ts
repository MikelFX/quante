// Every photo and video Qads stores for a user is marked as AI-made before it is uploaded (EU AI
// Act Art. 50(2): machine-readable, detectable marking of synthetic images, video and audio).
// Two layers, in this order — C2PA hashes the final bytes, so nothing may change after it:
//   1. XMP with the IPTC digital source type (./xmp.ts, pure, always runs),
//   2. a signed C2PA manifest (./c2pa.ts, when the signing key is configured).
// Marking never fails a generation, an edit or a voice-over: any error is logged and the file goes
// on with whatever layers did work (at worst unmarked, exactly as before).
import { signC2pa } from './c2pa.ts'
import { embedAiXmp, type AiSource } from './xmp.ts'

export type { AiSource } from './xmp.ts'

export async function markAiOutput(file: Buffer, mimeType: string, source: AiSource = 'generated'): Promise<Buffer> {
  let out = file
  try {
    out = embedAiXmp(file, mimeType, source) ?? file
  } catch (e) {
    console.warn('[qads/provenance] XMP marking failed:', (e as Error).message)
  }
  try {
    out = (await signC2pa(out, mimeType, source, file)) ?? out
  } catch (e) {
    console.warn('[qads/provenance] C2PA signing failed:', (e as Error).message)
  }
  return out
}
