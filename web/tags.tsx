// Everything with one #tag, on every canvas.
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { Ref } from '../src/wiki.ts'
import type { Where } from './api.ts'
import { Kind, placeOf } from './wl.tsx'

export function TagPanel({ where, tag, rev, onGo, onClose }: { where: Where; tag: string; rev: number; onGo: (r: Ref) => void; onClose: () => void }) {
  const [found, setFound] = useState<Ref[] | null>(null)
  useEffect(() => {
    let gone = false
    fetch(`/api/tagged?${new URLSearchParams({ project: where.project, tag })}`).then((r) => r.json()).then((r) => !gone && setFound(r.found ?? []), () => {})
    return () => void (gone = true)
  }, [where, tag, rev])
  return (
    <aside className="ui popover side-panel links tagged" aria-label={`Tagged ${tag}`}>
      <header>
        <h2 dir="auto">#{tag}</h2>
        <button className="icon" aria-label="Close" onClick={onClose}><X /></button>
      </header>
      {found && (found.length
        ? <section><ul>{found.map((f) => <li key={`${f.project}/${f.canvas}/${f.id}`}><button onClick={() => onGo(f)}><b><Kind type={f.type} /><span dir="auto">{f.name}</span><small>{placeOf(f, where)}</small></b></button></li>)}</ul></section>
        : <p>Nothing has this tag now.</p>)}
    </aside>
  )
}
