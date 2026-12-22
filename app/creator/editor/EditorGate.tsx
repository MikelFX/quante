'use client'

// Content Creator — opens the editor on the right thing: a saved Brand kit, what was left unfinished in
// this browser, or a first design to change.
import { useEffect, useState } from 'react'
import { normalizeKit } from '@/lib/creator/kit'
import { KIT_TEMPLATES } from '@/lib/creator/kit-templates'
import { designCopy, errorText } from '../copy-design'
import { api } from '../designs/useAssets'
import { draftOf, emptyDraft, type Draft, type SavedDesign } from '../drafts'
import type { PreviewAssets } from '../KitPreview'
import { editorCopy } from './copy-editor'
import { Editor, KEEP, type Kept } from './Editor'

const kept = (): Kept | null => { try { const k = JSON.parse(localStorage.getItem(KEEP) ?? 'null') as Kept | null; return k?.kit?.v === 2 ? k : null } catch { return null } }

export function EditorGate({ lang, signedIn, design, fresh }: { lang: 'cs' | 'en'; signedIn: boolean; design: string | null; fresh: boolean }) {
  const [start, setStart] = useState<{ first: Draft; known: PreviewAssets; restored: boolean; tab: 'templates' | 'brand' } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const was = kept()
    // The files of the account are not here yet, so what is kept is trusted until they load.
    const again = (k: Kept, known: PreviewAssets) => setStart({ first: { ...emptyDraft(lang), ...k.meta, id: k.id, name: k.name, visibility: k.visibility, kit: k.kit }, known, restored: true, tab: 'templates' })
    const anew = (more: Partial<Draft> = {}) => setStart({ first: { ...emptyDraft(lang), kit: KIT_TEMPLATES[0].kit, ...more }, known: {}, restored: false, tab: Object.keys(more).length ? 'brand' : 'templates' })
    if (design && signedIn) {
      api<{ design: SavedDesign }>(`/api/creator/designs/${encodeURIComponent(design)}`).then((r) => {
        if (!r.ok) { setError(errorText(designCopy(lang), r.code)); return }
        const x = r.data.design
        if (was && was.id === x.id) again(was, x.assets)
        else setStart({ first: { ...draftOf(x), kit: normalizeKit(x.kit, x.assets) }, known: x.assets, restored: false, tab: 'templates' })
      })
      return
    }
    let more: Partial<Draft> = {}
    if (fresh) { try { more = JSON.parse(sessionStorage.getItem('creator:design:draft') ?? '{}'); sessionStorage.removeItem('creator:design:draft') } catch {} }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's storage is read once, after the page is there
    if (was && !fresh) again(was, {}); else anew(more)
  }, [design, fresh, lang, signedIn])

  if (error) return <div className="ce-wait"><p className="cr-error" role="alert">{error}</p><a className="cm-pill plain sm" href="/creator/designs">{editorCopy(lang).back}</a></div>
  if (!start) return <div className="ce-wait" role="status" aria-label={editorCopy(lang).editor} />
  return <Editor lang={lang} signedIn={signedIn} first={start.first} known={start.known} restored={start.restored} startTab={start.tab} />
}
