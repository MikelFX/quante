// Draft builds of a store — every build that must NOT reach shoppers. Server-only.
// Callers MUST have verified the caller owns `projectId` first.
//
// Since 2026-12-07 (owner: "úplně odstraníme verzi preview") Quante makes no Vercel
// preview deployments. A store has exactly two kinds of builds:
//   - Go live: production builds that serve the store's domains (Push to Live in
//     /api/deploy, the scaffold rollout, a resumed subscription's restore, the hosting
//     cron's maintenance page);
//   - drafts: staged production-target builds whose domains are NOT assigned
//     (createStagedDeployment). Chat edits, auto-fixes, rebuilds, the visual editor and
//     the first generation build drafts. A live store publishes one with Publish
//     (promote, no rebuild); a store that is not live yet goes live with Push to
//     Live (a fresh production build); a paused store keeps its maintenance page until
//     hosting is back.
//
// The old true previews (no target) ran without the store's env vars and sat behind
// Vercel's deployment protection, so the Studio could not show them — the owner only
// saw the store after "Production". A draft runs with the production env, so it looks
// exactly like the store will once it is live. For a store that never went live the
// connection env (QUANTE_API_URL / QUANTE_PROJECT_ID / QUANTE_API_KEY) is written here
// first; Push to Live writes the same values again. A draft still cannot sell:
// /api/store/checkout refuses unless the store is live and the hosting gate allows it.

import { insertDeploymentRow } from '@/lib/hosting/deployments'
import { createStagedDeployment } from '@/lib/hosting/vercel'
import { ensureStoreApiKey, platformApiUrl, setStoreConnectionEnv } from '@/lib/hosting/store-env'
import { SCAFFOLD_VERSION } from '@/lib/store-template/build'

export interface DraftBuildFile { path: string; data: string; encoding?: string }

export interface DraftBuildResult {
  deploymentId: string
  /** The draft's own https://….vercel.app URL — the only place it runs. */
  url: string
  /** deployments row id (null when the insert failed; logged). */
  rowId: string | null
}

/**
 * Writes the store's connection env vars before a draft of a store that never went
 * live. Best-effort: a failure is logged and the draft is built anyway (it then simply
 * lacks live data, as the old previews did).
 */
async function ensureDraftEnv(projectId: string, userId: string, vercelProjectId: string, logTag: string): Promise<void> {
  const appUrl = platformApiUrl()
  if (!appUrl) return
  try {
    const key = await ensureStoreApiKey(projectId, userId)
    await setStoreConnectionEnv(vercelProjectId, projectId, appUrl, key)
  } catch (err) {
    console.warn(`[${logTag}] draft env setup failed (building anyway):`, err instanceof Error ? err.message : err)
  }
}

export async function createDraftBuild(params: {
  projectId: string
  userId: string
  vercelProjectId: string
  /** Deployment name hint (the claimed store slug or a name-derived slug). */
  name?: string
  files: DraftBuildFile[]
  /** gate.everLive — env vars already exist on a store that went live once. */
  everLive: boolean
  version: { id: string; version_no: number }
  /** deployments.version_id, only where the caller always wrote one (generation). */
  versionId?: string | null
  logTag: string
}): Promise<DraftBuildResult> {
  const { projectId, userId, vercelProjectId, name, files, everLive, version, versionId, logTag } = params

  if (!everLive) await ensureDraftEnv(projectId, userId, vercelProjectId, logTag)

  const result = await createStagedDeployment(vercelProjectId, files, name)
  const url = result.url.startsWith('https://') ? result.url : `https://${result.url}`

  const { id: rowId, error } = await insertDeploymentRow({
    project_id: projectId,
    user_id: userId,
    vercel_project_id: vercelProjectId,
    vercel_deployment_id: result.deploymentId,
    status: 'building',
    url,
    domain: null,
    version: version.version_no,
    ...(versionId ? { version_id: versionId } : {}),
    code_version_id: version.id,
    target: 'staged',
    scaffold_version: SCAFFOLD_VERSION,
  })
  if (error) console.error(`[${logTag}] draft deployments insert failed:`, error.message)

  return { deploymentId: result.deploymentId, url, rowId }
}
