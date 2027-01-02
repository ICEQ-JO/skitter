// Pictures of a message, large.
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'

export function Viewer({ pics, at, onClose }: { pics: string[]; at: number; onClose: () => void }) {
  const [n, setN] = useState(at)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current!.showModal(), [])
  const step = (by: number) => setN((x) => (x + by + pics.length) % pics.length)
  const shut = () => ref.current!.close()
  return (
    <dialog
      className="viewer" ref={ref} aria-label="Picture" onClose={onClose} onClick={(e) => !(e.target as Element).closest('img, button, a') && shut()}
      onKeyDown={(e) => (e.stopPropagation(), pics.length > 1 && (e.key === 'ArrowRight' ? step(1) : e.key === 'ArrowLeft' && step(-1)))}
    >
      <img src={pics[n]} alt={`Picture ${n + 1} of ${pics.length}`} />
      <div className="under">
        {pics.length > 1 && <><button type="button" className="icon" aria-label="Picture before" onClick={() => step(-1)}><ChevronLeft /></button><span>{n + 1} of {pics.length}</span><button type="button" className="icon" aria-label="Next picture" onClick={() => step(1)}><ChevronRight /></button></>}
        <a className="icon" href={pics[n]} target="_blank" rel="noreferrer" aria-label="Open in a new tab" title="Open in a new tab"><ExternalLink /></a>
        <button type="button" className="icon" aria-label="Close" onClick={shut}><X /></button>
      </div>
    </dialog>
  )
}

/** Pictures in a message. One is shown whole. Several share a grid. */
export function Shots({ pics }: { pics: string[] }) {
  const [at, setAt] = useState<number | null>(null)
  return (
    <>
      <div className={`pics ${pics.length > 1 ? 'many' : ''}`}>{pics.map((p, n) => <button type="button" key={p} aria-label={pics.length > 1 ? `Open picture ${n + 1}` : 'Open picture'} onClick={() => setAt(n)}><img src={p} alt="Picture you sent" loading="lazy" /></button>)}</div>
      {at !== null && <Viewer pics={pics} at={at} onClose={() => setAt(null)} />}
    </>
  )
}
