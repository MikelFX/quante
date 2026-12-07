// Auto-deploy after a chat edit (/api/quante/iterate) or an auto-fix (/api/quante/fix).
// Server-only. Callers MUST have verified the caller owns `projectId` first.
//
// SECURITY (audit #0 / #7):
//   - Always deploys into THIS project's own Vercel project (ensureProjectVercel, keyed
//     by the immutable project uuid) and its permanently claimed store slug — never a
//     project looked up by a user-controlled store name.
//   - Every chat edit / fix is a DRAFT build (lib/hosting/draft-build.ts: staged,
//     production target, domains not assigned). A live store keeps serving the
//     published build until the owner clicks Publish (app/api/projects/[id]/publish),
//     so a broken edit never reaches shoppers; a store that is not on Q-LIVE yet or
//     whose hosting is paused gets the same kind of draft, so a chat edit can't
//     replace the maintenance page or put a store live for free. There are no preview
//     deployments any more (2026-12-07).
//   - Only before migration-draft-publish.sql has run, a live store that may deploy to
//     production still gets the old direct production deploy.

import { insertDeploymentRow, isDraftPublishReady } from '@/lib/hosting/deployments'
import {
  HOSTING_ROOT_DOMAIN,
  createLiveDeployment,
  ensureProjectVercel,
  getOrClaimStoreSlug,
} from '@/lib/hosting/vercel'
import { createDraftBuild } from '@/lib/hosting/draft-build'
import { getHostingGate } from '@/lib/hosting/gate'
import { buildStoreFiles, SCAFFOLD_VERSION, toStoreSlug } from '@/lib/store-template/build'
import type { CodeVersionFiles } from '@/types/store-code'

export interface AutoDeployResult {
  deploymentId: string | null
  previewUrl: string | null
  /** Went straight to the store's domains (only before migration-draft-publish.sql). */
  production: boolean
  /** Draft build of a live store — shoppers keep seeing the published build. */
  staged: boolean
  /** Draft build of any store (live, not live yet or paused) — never on the store's domains. */
  draft: boolean
}

export async function autoDeployCodeVersion(params: {
  projectId: string
  projectName: string | null
  userId: string
  files: CodeVersionFiles
  version: { id: string; version_no: number }
  logTag: string
}): Promise<AutoDeployResult> {
  const { projectId, projectName, userId, files, version, logTag } = params

  const gate = await getHostingGate(projectId)
  const production = gate.everLive && gate.canDeployProduction
  if (gate.everLive && !gate.canDeployProduction) {
    console.warn(`[${logTag}] hosting gate denied production deploy (${gate.reason}) — draft only`, { projectId })
  }

  // Direct production only for a live, paid-up store before migration-draft-publish.sql.
  const direct = production && !(await isDraftPublishReady())

  const vercelProjectId = await ensureProjectVercel(projectId)
  const storeSlug = gate.everLive ? await getOrClaimStoreSlug(projectId, projectName ?? '') : undefined

  const allFiles = buildStoreFiles(files)
  const filesPayload = allFiles.map((f) => ({ path: f.path, data: f.content, encoding: f.encoding ?? 'utf-8' }))

  if (!direct) {
    const draft = await createDraftBuild({
      projectId,
      userId,
      vercelProjectId,
      name: storeSlug ?? (toStoreSlug(projectName ?? '') || 'store'),
      files: filesPayload,
      everLive: gate.everLive,
      version,
      logTag,
    })
    return { deploymentId: draft.deploymentId, previewUrl: draft.url, production: false, staged: production, draft: true }
  }

  const result = await createLiveDeployment(vercelProjectId, filesPayload, storeSlug)
  const url = result.url.startsWith('https://') ? result.url : `https://${result.url}`
  const storeDomain = storeSlug ? `${storeSlug}.${HOSTING_ROOT_DOMAIN}` : null
  // Record the public subdomain only when it was really attached to this project, so
  // the hosting cron can see (and suspend) what is actually live.
  const domain = storeDomain && url === `https://${storeDomain}` ? storeDomain : null

  const { error: insertErr } = await insertDeploymentRow({
    project_id: projectId,
    user_id: userId,
    vercel_project_id: vercelProjectId,
    vercel_deployment_id: result.deploymentId,
    status: 'building',
    url,
    domain,
    version: version.version_no,
    code_version_id: version.id,
    target: 'production',
    scaffold_version: SCAFFOLD_VERSION,
  })
  if (insertErr) console.error(`[${logTag}] deployments insert failed:`, insertErr.message)

  return { deploymentId: result.deploymentId, previewUrl: url, production: true, staged: false, draft: false }
}
