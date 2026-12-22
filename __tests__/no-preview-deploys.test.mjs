// Preview deploys are gone (owner 2026-12-07: "úplně odstraníme verzi preview" — the
// paid Preview never showed the store, only "Production" did; Production is now Q-LIVE).
// Every build that is not live is a DRAFT (lib/hosting/draft-build.ts: staged,
// production target, domains not assigned), which the Studio shows by its own URL.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const src = (p) => readFileSync(join(ROOT, p), 'utf8')

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name)
    const st = statSync(join(ROOT, rel))
    if (st.isDirectory()) walk(rel, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(rel)
  }
  return out
}
const CODE = [...walk('app'), ...walk('lib'), ...walk('components')]

test('no code creates a Vercel preview deployment any more', () => {
  for (const f of CODE) {
    const s = src(f)
    assert.doesNotMatch(s, /createVercelPreviewDeploy|createPreviewDeployment\(/, `${f} still makes a preview deploy`)
  }
  const vercel = src('lib/hosting/vercel.ts')
  // Every deployment Quante creates names a target: production (Q-LIVE / staged drafts).
  const bodies = vercel.split("'/v13/deployments'").slice(1)
  assert.ok(bodies.length >= 2)
  for (const b of bodies) assert.match(b.slice(0, 400), /target: (?:'production'|options\.target)/, 'a deployment without a target is a preview')
})

test('no new deployments row is written with target preview', () => {
  for (const f of CODE) {
    if (f === 'lib/hosting/scaffold-rollout.ts') continue // legacy-row marker, below
    assert.doesNotMatch(src(f), /target: [^,\n]*'preview'/, `${f} writes a preview row`)
  }
  const types = src('lib/hosting/deployments.ts')
  assert.match(types, /export type DeploymentTarget = 'production' \| 'maintenance' \| 'staged'/)
  // The rollout only marks LEGACY rows (made before 2026-12-07) with the historical value.
  assert.match(src('lib/hosting/scaffold-rollout.ts'), /const LEGACY_PREVIEW_TARGET = 'preview'/)
})

test('/api/deploy is Q-LIVE only: no preview branch, no credits', () => {
  const s = src('app/api/deploy/route.ts')
  assert.doesNotMatch(s, /type === 'preview'|preview_deploy|debitUnlessAgency|refundDebit/)
  assert.match(s, /body\.type !== undefined && body\.type !== 'production'/)
})

test('the paid preview_deploy credit cost is gone', () => {
  assert.doesNotMatch(src('lib/config.ts'), /preview_deploy/)
  assert.doesNotMatch(src('lib/agency-plan.ts'), /preview deploy/i)
})

test('drafts: generation, chat edits, fixes and rebuilds go through createDraftBuild', () => {
  const draft = src('lib/hosting/draft-build.ts')
  assert.match(draft, /createStagedDeployment\(/)
  assert.match(draft, /target: 'staged'/)
  assert.match(draft, /domain: null/)
  // A store that never went live gets its connection env first, so the draft renders.
  assert.match(draft, /if \(!everLive\) await ensureDraftEnv\(/)
  for (const f of ['lib/generation/run.ts', 'app/api/quante/iterate/deploy.ts', 'app/api/projects/[id]/redeploy/route.ts']) {
    assert.match(src(f), /createDraftBuild\(/, `${f} builds drafts`)
  }
  // Only a live, paid-up store before migration-draft-publish.sql deploys directly.
  assert.match(src('app/api/quante/iterate/deploy.ts'), /const direct = production && !\(await isDraftPublishReady\(\)\)/)
  // A rebuild never hands back a legacy preview as the store's build.
  assert.match(src('app/api/projects/[id]/redeploy/route.ts'), /\.or\('target\.is\.null,target\.neq\.preview'\)/)
})

test('a draft is staged: production target, the store domains are never assigned', () => {
  const vercel = src('lib/hosting/vercel.ts')
  const staged = vercel.slice(vercel.indexOf('export async function createStagedDeployment'))
  assert.match(staged.slice(0, 900), /target: 'production',\s+autoAssignCustomDomains: false/)
})

test('Studio: no Preview button, one „Go live“, drafts show by their own URL', () => {
  const s = src('app/(app)/project/[id]/StudioClient.tsx')
  assert.doesNotMatch(s, /handlePreviewDeploy|isPreviewDeploying|Preview — 2 cr|'⟳ Prod'|type: 'preview'/)
  assert.doesNotMatch(s, /: 'Production'\}|>Production</)
  assert.match(s, /'Going live…' : 'Go live'\}/)
  assert.doesNotMatch(s, /Q-LIVE/, 'the old name of the live build (owner 2026-12-22: no Q names)')
  // Before the first Go live there is no domain: show the draft's own URL, never the subdomain.
  assert.match(s, /const keepRawPreview = hostingPaused \|\| draftMode \|\| !everLive/)
  assert.match(s, /const liveStoreUrl = everLive \? storeUrl : null/)
  // The old full-screen "Push to Live" card hid the store; a slim strip sits above it.
  assert.doesNotMatch(s, /showPushToLive && !isDeploying \? \(/)
  assert.match(s, /data-qlive-bar/)
  assert.match(src('app/(app)/project/[id]/page.tsx'), /everLive=\{!!project\.hosting_trial_ends_at\}/)
})

test('the visual editor sandbox preview is untouched (it is not a deployment)', () => {
  // lib/editor/* runs the store as `next dev` in a sandbox — a different thing that stays.
  const files = walk('lib/editor')
  assert.ok(files.length > 0)
  for (const f of files) assert.doesNotMatch(src(f), /createDraftBuild|createStagedDeployment/)
})
