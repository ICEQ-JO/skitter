import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { post, type Where } from './api.ts'

type Entry = { id: string; line: string }

/** Drawings that ship with the app. One press puts a copy on the canvas that is open. */
export function Gallery({ where, onClose, onUsed }: { where: Where; onClose: () => void; onUsed: (ids: string[]) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [list, setList] = useState<Entry[] | null>(null)
  const [why, setWhy] = useState('')
  const [busy, setBusy] = useState('')
  useEffect(() => ref.current?.showModal(), [])
  useEffect(() => {
    let on = true
    void fetch('/api/gallery').then((r) => r.json(), () => ({ error: 'Cannot reach Skitter.' })).then((r) => on && (r.error ? setWhy(r.error) : setList(r)))
    return () => void (on = false)
  }, [])
  const use = async (id: string) => {
    if (busy) return
    setBusy(id)
    const got = await post<{ ids: string[] }>('gallery', { ...where, id }, setWhy)
    if (got) onUsed(got.ids)
    else setBusy('')
  }
  return (
    <dialog className="gallery" ref={ref} aria-label="Gallery" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <header><h2>Gallery</h2><button className="icon" aria-label="Close" onClick={() => ref.current?.close()}><X /></button></header>
      <p>Drawings that come with Skitter. They land on this canvas.</p>
      {why && <p role="alert">{why}</p>}
      {!list && !why && <p>Looking…</p>}
      {list && !list.length && <p>Nothing in the gallery yet.</p>}
      <ul>
        {list?.map((e) => (
          <li key={e.id}>
            <img src={`/api/gallery?id=${encodeURIComponent(e.id)}&picture`} alt="" />
            <p>{e.line}</p>
            <button className="solid use" disabled={!!busy} onClick={() => void use(e.id)}>Use in Skitter</button>
          </li>
        ))}
      </ul>
    </dialog>
  )
}
