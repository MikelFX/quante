'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CHANGELOG_TAGS, type ChangelogTag } from '@/lib/changelog'

export interface ChangelogEntry {
  id: string
  date: string
  title: string
  description: string
  tags: string[]
  // V3: entries auto-created by app/api/webhooks/vercel-deploy start as
  // published=false drafts; deployment_id is set only on those (never on
  // entries typed by hand here). Both are undefined until
  // supabase/migration-changelog-v3.sql has been run — treat missing as
  // "published" so existing rows/UI don't regress before that migration runs.
  published?: boolean
  deployment_id?: string | null
}

const today = () => new Date().toISOString().slice(0, 10)

export function ChangelogAdmin({ entries }: { entries: ChangelogEntry[] }) {
  const router = useRouter()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [date, setDate] = useState(today)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [tags, setTags] = useState<ChangelogTag[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function resetForm() {
    setEditingId(null)
    setDate(today())
    setTitle('')
    setDescription('')
    setTags([])
    setError(null)
  }

  function startEdit(entry: ChangelogEntry) {
    setEditingId(entry.id)
    setDate(entry.date)
    setTitle(entry.title)
    setDescription(entry.description)
    setTags(entry.tags.filter((t): t is ChangelogTag => (CHANGELOG_TAGS as readonly string[]).includes(t)))
    setError(null)
  }

  function toggleTag(tag: ChangelogTag) {
    setTags((prev) => prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag])
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const payload = { date, title, description, tags, ...(editingId ? { id: editingId } : {}) }
    const res = await fetch('/api/admin/changelog', {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    setBusy(false)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? `Failed (${res.status})`)
      return
    }
    resetForm()
    router.refresh()
  }

  // V3: publish a draft entry (auto-created by the Vercel deploy webhook) as-is.
  // Reuses the PATCH endpoint's existing full-entry validation — sends the
  // entry's current fields back unchanged plus published: true, rather than
  // adding a separate lightweight endpoint. Admin can also just click Edit
  // first to rewrite the AI draft, then Update (which does NOT flip
  // published — only this button, or an explicit save from the edit form
  // with published already true, does).
  async function handlePublish(entry: ChangelogEntry) {
    setBusy(true)
    setError(null)
    const res = await fetch('/api/admin/changelog', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: entry.id,
        date: entry.date,
        title: entry.title,
        description: entry.description,
        tags: entry.tags,
        published: true,
      }),
    })
    setBusy(false)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? `Publish failed (${res.status})`)
      return
    }
    router.refresh()
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this piece of news?')) return
    const res = await fetch(`/api/admin/changelog?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? `Delete failed (${res.status})`)
      return
    }
    if (editingId === id) resetForm()
    router.refresh()
  }

  return (
    <section id="news" className="q-card q-pad am-part">
      <header>
        <h2 className="q-h2">What&apos;s new</h2>
        {editingId && <span className="q-tag" data-c="yellow">You are editing</span>}
      </header>

      <form onSubmit={handleSubmit} className="am-news">
        <div className="am-form">
          <label className="q-field" data-w="s">Day<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="q-in" /></label>
          <label className="q-field">Title<input value={title} onChange={(e) => setTitle(e.target.value)} required className="q-in" /></label>
        </div>
        <label className="q-field">What changed<textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={3} className="q-in" /></label>
        <div className="am-chips">
          {CHANGELOG_TAGS.map((tag) => <button key={tag} type="button" onClick={() => toggleTag(tag)} aria-pressed={tags.includes(tag)} className="st-pick" data-on={tags.includes(tag) || undefined}>{tag}</button>)}
        </div>
        <div className="am-acts">
          <button type="submit" disabled={busy} className="q-btn q-btn-s">{busy ? 'Saving…' : editingId ? 'Save' : 'Publish'}</button>
          {editingId && <button type="button" onClick={resetForm} className="q-btn q-btn-gl q-btn-s">Cancel</button>}
        </div>
        {error && <p role="alert" className="q-note" data-c="err">{error}</p>}
      </form>

      {entries.length === 0 ? <p className="q-note">Nothing here yet. Run <code>supabase/migration-changelog.sql</code> and <code>migration-changelog-v2.sql</code> to fill it.</p> : (
        <ul className="am-list">
          {entries.map((entry) => {
            // `published` is undefined for rows read before migration-changelog-v3.sql
            // ran (column doesn't exist in the select yet): treat as published so
            // nothing looks like a phantom draft pre-migration.
            const isDraft = entry.published === false
            return (
              <li key={entry.id} data-on={editingId === entry.id || undefined}>
                <div>
                  <div className="am-head">
                    <b>{entry.title}</b>
                    {isDraft && <span className="q-tag" data-c="yellow">{entry.deployment_id ? 'Draft, written by itself' : 'Draft'}</span>}
                    <small>{[entry.date, ...entry.tags].join(', ')}</small>
                  </div>
                  <p>{entry.description}</p>
                </div>
                <div className="am-acts">
                  {isDraft && <button type="button" onClick={() => handlePublish(entry)} disabled={busy} className="q-btn q-btn-s">Publish</button>}
                  <button type="button" onClick={() => startEdit(entry)} className="q-btn q-btn-gl q-btn-s">Edit</button>
                  <button type="button" onClick={() => handleDelete(entry.id)} className="q-btn q-btn-gl q-btn-s">Delete</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
