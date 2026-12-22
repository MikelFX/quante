'use client'

// Content Creator — two form pieces of the pages around the editor.
import { useId, type ReactNode } from 'react'

export function Seg<T extends string>({ label, value, options, onChange, note }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; note?: string }) {
  const id = useId()
  return (
    <fieldset className="cr-set">
      <legend className="cr-label">{label}</legend>
      <div className="cr-seg">
        {options.map(([v, words]) => (
          <label key={v} data-on={value === v || undefined}><input type="radio" name={id} checked={value === v} onChange={() => onChange(v)} />{words}</label>
        ))}
      </div>
      {note && <p className="cr-hint">{note}</p>}
    </fieldset>
  )
}
export function Tick({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <label className="cr-consent"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
}
