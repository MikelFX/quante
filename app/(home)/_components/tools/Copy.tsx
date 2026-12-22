'use client'
import { useState } from 'react'

/** A line to copy: the text itself is selectable, the button copies it and says so. */
export function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800) } catch { /* the text can still be selected */ }
  }
  return <span className="cm-copy"><code>{text}</code><button type="button" onClick={copy}><span aria-live="polite">{done ? 'Copied' : 'Copy'}</span></button></span>
}
