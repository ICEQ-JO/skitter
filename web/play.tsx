import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { arriving, type Lives } from '../src/live.ts'
import { follow, onScreen, tap } from '../src/play.ts'
import type { Doc, Item } from '../src/types.ts'
import type { Where } from './api.ts'
import { still } from './items.tsx'
import { framePage, PACK } from './sent.ts'
import { Shown } from './window.tsx'

const MOST = 2 // times as large as drawn, at the most
const KEPT = 8 // screens that stay loaded, so going back finds them as they were

type Props = { start: string; doc: Doc; where: Where; v: Record<string, string>; lives: Lives; onClose: () => void }

/** A demo that fills the window: a press on a screen goes where its arrow leads. */
export function Player({ start, doc, where, v, lives, onClose }: Props) {
  const [path, setPath] = useState([start])
  const [note, setNote] = useState('')
  const [room, setRoom] = useState<[number, number]>([0, 0])
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const loaded = useRef<string[]>([])
  const find = (id: string) => doc.items.find((i) => i.id === id)
  // A screen that was deleted meanwhile is stepped over.
  const trail = path.filter(find)
  const now = trail.at(-1)
  const screen = now ? find(now) : undefined
  // Never in another order: a frame that is moved in the page loads again.
  const had = loaded.current.filter(find)
  const all = now && !had.includes(now) ? [...had, now] : had
  loaded.current = all.length > KEPT ? all.filter((id) => id !== all.find((x) => x !== now)) : all

  const back = () => trail.length > 1 && (setNote(''), setPath(trail.slice(0, -1)))
  const go = (to: string | undefined, words = '') => {
    if (to) return setNote(''), setPath([...trail, to].slice(-50))
    const said = words.trim().replace(/\s+/g, ' ').slice(0, 40)
    setNote(said ? `Nothing leads anywhere from “${said}”. Draw an arrow to a screen and label it that.` : 'Nothing leads anywhere from here. Draw an arrow to another screen.')
  }

  const hear = useRef((_: MessageEvent) => {})
  hear.current = (e) => {
    const frame = stage.current?.querySelector<HTMLIFrameElement>('.on iframe[data-frame]')
    const d = e.data
    if (!d?.sk || !frame || e.source !== frame.contentWindow || !now) return
    if (d.sk === 'escape') return onClose()
    // A frame's script can send these by itself, so they count only just after a real click or key.
    if (!(navigator.userActivation?.isActive ?? true)) return
    if (d.sk === 'back') back()
    else if (d.sk === 'press') go(follow(doc, now, { words: String(d.words ?? ''), go: String(d.go ?? '') }), String(d.go || d.words || ''))
    else if (d.sk === 'link' && typeof d.to === 'string') go(follow(doc, now, { go: d.to }), d.to)
    else if (d.sk === 'open') setNote('Links to websites do not open in Play.')
  }
  useEffect(() => {
    const on = (e: MessageEvent) => hear.current(e)
    addEventListener('message', on)
    dialog.current!.showModal()
    const watch = new ResizeObserver(([x]) => setRoom([x.contentRect.width, x.contentRect.height]))
    watch.observe(stage.current!)
    return () => (removeEventListener('message', on), watch.disconnect())
  }, [])
  // The keys stay here, so Esc and Back work after a press.
  useEffect(() => void (!screen ? onClose() : dialog.current?.focus()), [now])
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(''), 6000)
    return () => clearTimeout(t)
  }, [note])

  const view = (i: Item) => {
    const k = Math.min(room[0] / i.w, room[1] / i.h, MOST) || 0
    const on = i.id === now
    // Frames are drawn as large as they are, then made to fit, so they look as they do on the canvas.
    const box = { width: i.w, height: i.h, transform: `translate(-50%, -50%) scale(${k})` }
    if (i.type === 'html') return (
      <div key={i.id} className={`play-screen ${on ? 'on' : ''}`} style={box}>
        <iframe {...(PACK ? { srcDoc: framePage(where.canvas, i.id) } : { src: `/frame/${where.project}/${where.canvas}/${i.id}?v=${v[i.id] ?? ''}` })} title={i.title || i.id} data-frame={i.id} data-current sandbox="allow-scripts" allow="fullscreen" />
      </div>
    )
    const items = [...(i.type === 'image' ? [i] : []), ...onScreen(doc, i)]
    return (
      <div key={i.id} className={`play-screen drawn ${on ? 'on' : ''}`} style={box} onClick={(e) => { const hit = (e.target as Element).closest<HTMLElement>('[data-shape]')?.dataset.shape; go(tap(doc, i.id, hit), find(hit ?? '')?.text) }}>
        <Shown.Provider value>
          <div style={{ position: 'absolute', left: -i.x, top: -i.y }}>
            {items.map((x) => <div key={x.id} data-shape={x.id}>{still(x, where, v[x.id] ?? '', x.type !== 'html' && x.text?.includes('{') ? JSON.stringify(arriving(doc, lives, x.id)) : undefined)}</div>)}
          </div>
        </Shown.Provider>
      </div>
    )
  }

  return (
    <dialog ref={dialog} className="ui play" aria-label="Play" tabIndex={-1} onCancel={(e) => (e.preventDefault(), onClose())}
      onKeyDown={(e) => { if (e.key === 'Backspace' || (e.altKey && e.key === 'ArrowLeft')) e.preventDefault(), back() }}>
      <header>
        <button onClick={back} disabled={trail.length < 2} title="Back (Alt and left arrow)"><ArrowLeft />Back</button>
        <b dir="auto">{screen?.title || screen?.id}</b>
        <button className="icon" aria-label="Stop playing" title="Stop playing (Esc)" onClick={onClose}><X /></button>
      </header>
      <div className="play-stage" ref={stage}>{loaded.current.map((id) => view(find(id)!))}</div>
      <p role="status">{note}</p>
    </dialog>
  )
}
