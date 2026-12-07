// A store's translations (CLAUDE.md §13zh) — server side: which texts the store shows, which of them
// are not yet in each of its languages, and the run that translates them: in small batches, several
// at a time, within a time budget, one run per store at a time, at most MONTHLY_TEXT_CAP texts a
// month per store. A run that stops on its budget goes on with the next request. Server-only.

import 'server-only'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { PLATFORM_LOCKED_FILES, getEditableScaffoldFiles } from '@/lib/store-template/build'
import { pickLiveDeployment, type RolloutDeploymentRow } from '@/lib/hosting/scaffold-rollout-rules'
import type { CodeVersionFiles } from '@/types/store-code'
import { CORPUS_MAX_TEXTS, extractCorpus, shippingTexts } from './corpus'
import {
  MAX_ENTRIES, RUN_CONCURRENCY, RUN_STALE_MS, STORE_LANGS, batchesOf, coverKey, isStoreLang, mainLang, mayCheck,
  monthOf, monthlyRemaining, needsRun, offeredLanguages, readI18nSettings, textHash,
  type JobRow, type StoreLang,
} from './model'
import { translateBatch } from './translate'

const JOBS = 'store_translation_jobs'
const ROWS = 'store_translations'
const PAGE = 1000
const DEFAULT_BUDGET_MS = 240_000

type DbError = { code?: string; message?: string } | null | undefined

/** The migration has not run: a missing table or column. */
export function isNotSetUp(e: DbError): boolean {
  return !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || e.code === 'PGRST204' ||
    /i18n_json|store_translation/.test(e.message ?? ''))
}

// ─── Reading ────────────────────────────────────────────────────────────────────────────────

/** The merchant's language settings (null = not saved = every language). ready = the column exists. */
export async function readI18nRaw(projectId: string): Promise<{ ready: boolean; raw: unknown }> {
  const { data, error } = await supabaseAdmin.from('project_secrets').select('i18n_json').eq('project_id', projectId).maybeSingle()
  if (error) return { ready: false, raw: null }
  return { ready: true, raw: (data as { i18n_json?: unknown } | null)?.i18n_json ?? null }
}

export async function readJob(projectId: string): Promise<{ ready: boolean; job: JobRow | null }> {
  const { data, error } = await supabaseAdmin
    .from(JOBS)
    .select('status, started_at, finished_at, updated_at, covered, missing, month, sent_month, error, corpus_size')
    .eq('project_id', projectId)
    .maybeSingle()
  if (error) return { ready: false, job: null }
  return { ready: true, job: (data as JobRow | null) ?? null }
}

/** The store's own texts in one language: [text, translation], newest first, at most MAX_ENTRIES. */
export async function readEntries(projectId: string, lang: StoreLang, srcLang: StoreLang): Promise<{ entries: Array<[string, string]>; version: string }> {
  const entries: Array<[string, string]> = []
  let newest = ''
  for (let from = 0; from < MAX_ENTRIES; from += PAGE) {
    const { data, error } = await supabaseAdmin
      .from(ROWS)
      .select('src, dst, created_at')
      .eq('project_id', projectId)
      .eq('lang', lang)
      .eq('src_lang', srcLang)
      .order('created_at', { ascending: false })
      .order('src_hash', { ascending: true })
      .range(from, Math.min(from + PAGE, MAX_ENTRIES) - 1)
    if (error || !data) break
    for (const r of data as Array<{ src: string; dst: string; created_at: string }>) {
      if (!newest) newest = r.created_at
      entries.push([r.src, r.dst])
    }
    if (data.length < PAGE) break
  }
  const t = newest ? Date.parse(newest) : 0
  return { entries, version: `${entries.length}-${Number.isFinite(t) ? t : 0}` }
}

/** Which texts already have a translation (by hash) in one language. */
async function existingHashes(projectId: string, lang: StoreLang, srcLang: StoreLang): Promise<Set<string> | null> {
  const out = new Set<string>()
  for (let from = 0; from < MAX_ENTRIES * 2; from += PAGE) {
    const { data, error } = await supabaseAdmin
      .from(ROWS)
      .select('src_hash')
      .eq('project_id', projectId)
      .eq('lang', lang)
      .eq('src_lang', srcLang)
      .order('src_hash', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return null
    for (const r of (data ?? []) as Array<{ src_hash: string }>) out.add(r.src_hash)
    if (!data || data.length < PAGE) break
  }
  return out
}

/** How many texts each language has (for the Studio). */
export async function translatedCounts(projectId: string, srcLang: StoreLang): Promise<Partial<Record<StoreLang, number>>> {
  const out: Partial<Record<StoreLang, number>> = {}
  await Promise.all(STORE_LANGS.filter((l) => l !== srcLang).map(async (l) => {
    const { count, error } = await supabaseAdmin
      .from(ROWS)
      .select('src_hash', { count: 'exact', head: true })
      .eq('project_id', projectId)
      .eq('lang', l)
      .eq('src_lang', srcLang)
    if (!error) out[l] = count ?? 0
  }))
  return out
}

// ─── What the store shows ───────────────────────────────────────────────────────────────────

interface StoreSource {
  srcLang: StoreLang
  texts: string[]
  live: boolean
}

const DEPLOYMENT_COLUMNS = 'id, status, created_at, code_version_id, domain, url, target'

async function liveDeployment(projectId: string): Promise<RolloutDeploymentRow | null> {
  const query = (columns: string) => supabaseAdmin
    .from('deployments')
    .select(columns)
    .eq('project_id', projectId)
    .or('target.is.null,target.eq.production')
    .order('created_at', { ascending: false })
    .limit(30)
  let { data, error } = await query(`${DEPLOYMENT_COLUMNS}, promoted_at`)
  if (error) ({ data, error } = await query(DEPLOYMENT_COLUMNS))
  if (error || !data) return null
  return pickLiveDeployment(data as unknown as RolloutDeploymentRow[])
}

/** The store's main language as its data/config.ts says (brand.language). */
export function configLanguage(files: Record<string, string>): StoreLang {
  const cfg = files['data/config.ts'] ?? ''
  const brand = /brand\s*:\s*\{([\s\S]*?)\}/.exec(cfg)?.[1] ?? cfg
  const m = /\blanguage\s*:\s*['"`]([a-z]{2})['"`]/.exec(brand)
  return mainLang(m?.[1])
}

/** The files a version shows: its own plus the editable scaffold files it did not replace. */
function effectiveFiles(files: CodeVersionFiles): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [p, c] of Object.entries(getEditableScaffoldFiles())) if (!(p in (files ?? {}))) out[p] = c
  for (const [p, c] of Object.entries(files ?? {})) if (typeof c === 'string') out[p] = c
  return out
}

/** The texts of the live build and of the newest draft (so a draft is ready in every language when it is published). */
async function loadSource(projectId: string): Promise<StoreSource | null> {
  const [live, latestRes, secrets] = await Promise.all([
    liveDeployment(projectId),
    supabaseAdmin.from('code_versions').select('id').eq('project_id', projectId).order('version_no', { ascending: false }).limit(1).maybeSingle(),
    supabaseAdmin.from('project_secrets').select('shipping_json').eq('project_id', projectId).maybeSingle(),
  ])
  const ids = [...new Set([live?.code_version_id ?? null, (latestRes.data as { id?: string } | null)?.id ?? null].filter((x): x is string => !!x))]
  if (!ids.length) return null
  const { data, error } = await supabaseAdmin.from('code_versions').select('id, files').in('id', ids)
  if (error || !data?.length) return null
  const byId = new Map((data as Array<{ id: string; files: CodeVersionFiles }>).map((v) => [v.id, effectiveFiles(v.files)]))
  const order = ids.map((id) => byId.get(id)).filter((f): f is Record<string, string> => !!f)
  const srcLang = configLanguage(order[0])
  const seen = new Set<string>()
  const texts: string[] = []
  const add = (list: string[]) => {
    for (const t of list) if (!seen.has(t) && texts.length < CORPUS_MAX_TEXTS) { seen.add(t); texts.push(t) }
  }
  for (const files of order) add(extractCorpus(files, PLATFORM_LOCKED_FILES))
  add(shippingTexts((secrets.data as { shipping_json?: unknown } | null)?.shipping_json))
  return { srcLang, texts, live: !!live }
}

// ─── The run ────────────────────────────────────────────────────────────────────────────────

export type RunState =
  | 'disabled' | 'not_set_up' | 'throttled' | 'busy' | 'nothing' | 'not_live' | 'up_to_date'
  | 'done' | 'partial' | 'capped' | 'failed'

export interface RunResult {
  state: RunState
  translated?: number
  missing?: number
}

async function touch(projectId: string, job: JobRow | null, patch: Record<string, unknown> = {}): Promise<void> {
  const now = new Date().toISOString()
  if (job) await supabaseAdmin.from(JOBS).update({ updated_at: now, ...patch }).eq('project_id', projectId).neq('status', 'running')
  else await supabaseAdmin.from(JOBS).upsert({ project_id: projectId, status: 'done', updated_at: now, ...patch }, { onConflict: 'project_id', ignoreDuplicates: true })
}

/** The lock: only one run per store; a run that died is taken over after RUN_STALE_MS. */
async function takeLock(projectId: string, job: JobRow | null): Promise<boolean> {
  const now = new Date()
  const nowIso = now.toISOString()
  if (!job) {
    const { error } = await supabaseAdmin.from(JOBS).insert({ project_id: projectId, status: 'running', started_at: nowIso, updated_at: nowIso })
    if (!error) return true
    if (error.code !== '23505') return false
  }
  const staleIso = new Date(now.getTime() - RUN_STALE_MS).toISOString()
  const { data, error } = await supabaseAdmin
    .from(JOBS)
    .update({ status: 'running', started_at: nowIso, updated_at: nowIso })
    .eq('project_id', projectId)
    .or(`status.neq.running,started_at.lt.${staleIso},started_at.is.null`)
    .select('project_id')
  return !error && (data?.length ?? 0) > 0
}

interface Task {
  lang: StoreLang
  texts: string[]
  attempt: number
}

/**
 * Translates what the store shows into its other languages, as far as the budget allows.
 *   force       the merchant asked (Studio): no waiting between checks
 *   requireLive a visitor's request: only stores with a live build
 */
export async function runStoreTranslation(
  projectId: string,
  opts: { force?: boolean; requireLive?: boolean; budgetMs?: number } = {},
): Promise<RunResult> {
  if (process.env.STORE_I18N_DISABLED === '1') return { state: 'disabled' }
  const started = Date.now()
  const deadline = started + (opts.budgetMs ?? DEFAULT_BUDGET_MS)

  const { ready, job } = await readJob(projectId)
  if (!ready) return { state: 'not_set_up' }
  if (!opts.force && !mayCheck(job, started)) return { state: 'throttled' }
  if (job?.status === 'running' && started - Date.parse(job.started_at ?? '') <= RUN_STALE_MS) return { state: 'busy' }

  const settings = await readI18nRaw(projectId)
  if (!settings.ready) return { state: 'not_set_up' }
  const src = await loadSource(projectId)
  if (!src || !src.texts.length) {
    await touch(projectId, job)
    return { state: 'nothing' }
  }
  if (opts.requireLive && !src.live) {
    await touch(projectId, job)
    return { state: 'not_live' }
  }
  const targets = offeredLanguages(readI18nSettings(settings.raw), src.srcLang).filter((l) => l !== src.srcLang)
  const key = coverKey(src.texts, targets, src.srcLang)
  const now = new Date()
  if (!targets.length || !needsRun(job, key, now)) {
    await touch(projectId, job, targets.length ? {} : { covered: key, corpus_size: src.texts.length, missing: 0 })
    return { state: targets.length ? 'up_to_date' : 'nothing' }
  }

  if (!(await takeLock(projectId, job))) return { state: 'busy' }

  // What is missing in each language, within this month's cap.
  let allowed = monthlyRemaining(job, now)
  let capped = 0
  const queue: Task[] = []
  for (const lang of targets) {
    const have = await existingHashes(projectId, lang, src.srcLang)
    if (!have) {
      await supabaseAdmin.from(JOBS).update({ status: 'failed', error: 'read_failed', finished_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('project_id', projectId)
      return { state: 'failed' }
    }
    let missing = src.texts.filter((t) => !have.has(textHash(src.srcLang, t)))
    if (missing.length > allowed) {
      capped += missing.length - allowed
      missing = missing.slice(0, allowed)
    }
    allowed -= missing.length
    for (const texts of batchesOf(missing)) queue.push({ lang, texts, attempt: 0 })
  }

  let sent = 0
  let translated = 0
  let dropped = 0
  let failed = 0
  let stopped = false
  const worker = async () => {
    for (;;) {
      if (Date.now() > deadline) {
        stopped = true
        return
      }
      const task = queue.shift()
      if (!task) return
      sent += task.texts.length
      const r = await translateBatch(task.texts, src.srcLang, task.lang)
      if (!r.ok) {
        if (r.retry && task.texts.length > 1 && task.attempt < 2) {
          const half = Math.ceil(task.texts.length / 2)
          queue.push({ lang: task.lang, texts: task.texts.slice(0, half), attempt: task.attempt + 1 })
          queue.push({ lang: task.lang, texts: task.texts.slice(half), attempt: task.attempt + 1 })
        } else if (r.error === 'refused') dropped += task.texts.length
        else failed += task.texts.length
        continue
      }
      const rows = task.texts
        .map((text, i) => (r.out[i] ? { project_id: projectId, lang: task.lang, src_hash: textHash(src.srcLang, text), src_lang: src.srcLang, src: text, dst: r.out[i] } : null))
        .filter((x): x is NonNullable<typeof x> => !!x)
      dropped += task.texts.length - rows.length
      if (rows.length) {
        const { error } = await supabaseAdmin.from(ROWS).upsert(rows, { onConflict: 'project_id,lang,src_hash' })
        if (error) {
          console.error('[store-i18n] saving translations failed:', error.message)
          failed += rows.length
        } else translated += rows.length
      }
    }
  }
  await Promise.all(Array.from({ length: RUN_CONCURRENCY }, worker))

  const left = queue.reduce((n, t) => n + t.texts.length, 0)
  const finished = new Date()
  const month = monthOf(finished)
  const sentBefore = job && job.month === month ? (job.sent_month ?? 0) : 0
  const base = { finished_at: finished.toISOString(), updated_at: finished.toISOString(), month, sent_month: sentBefore + sent, corpus_size: src.texts.length }
  let state: RunState
  let patch: Record<string, unknown>
  if (stopped && left > 0) {
    state = 'partial'
    patch = { status: 'idle', missing: left + failed + capped, error: null }
  } else if (failed > 0) {
    state = 'failed'
    patch = { status: 'failed', missing: failed + capped, error: 'api_error' }
  } else if (capped > 0) {
    state = 'capped'
    patch = { status: 'done', covered: key, missing: capped, error: 'monthly_cap' }
  } else {
    state = 'done'
    patch = { status: 'done', covered: key, missing: 0, error: null }
  }
  await supabaseAdmin.from(JOBS).update({ ...base, ...patch }).eq('project_id', projectId)
  if (dropped) console.warn(`[store-i18n] ${projectId}: ${dropped} translation(s) did not pass the check and were left out`)
  return { state, translated, missing: (patch.missing as number) ?? 0 }
}

/** A visitor's request (GET /api/store/i18n): look at the store when it is time, translate what is new. */
export async function kickStoreTranslation(projectId: string): Promise<void> {
  try {
    await runStoreTranslation(projectId, { requireLive: true })
  } catch (err) {
    console.error('[store-i18n] run failed:', err instanceof Error ? err.message : err)
    await supabaseAdmin.from(JOBS).update({ status: 'failed', error: 'crashed', updated_at: new Date().toISOString() }).eq('project_id', projectId).then(() => undefined, () => undefined)
  }
}

export { isStoreLang }
