// What you can do with a picture, video, sound or PDF that is selected: pin a note, take a piece out, look at two together.
import { useEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Columns2, Crop, MessageSquarePlus, Pause, Play, Quote, X } from 'lucide-react'
import type { Item, Op } from '../src/types.ts'
import { finder, linkName, seconds, spotOf, WIKI } from '../src/wiki.ts'
import { upload, type Where } from './api.ts'
import { goSpot } from './docs.tsx'
import { fileUrl, type Say } from './util.ts'

/** A moment as a link writes it: 1:05, or 1:02:03. */
export const clock = (t: number) => {
  const s = Math.max(0, Math.floor(t))
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60]
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`
}

/** What a link to this thing says: its name, when that leads here and nowhere else. */
export const nameFor = (item: Item, all: Item[]) => {
  const name = linkName(item)
  return !/[[\]|#\n]/.test(name) && finder(all).find(name)?.id === item.id ? name : item.id
}

/** The moments or pages of this thing that something on the canvas links to, in order. */
export function pinned(item: Item, all: Item[]) {
  const book = finder(all)
  const found = new Set<string>()
  for (const other of all)
    for (const [, to] of other.text?.matchAll(WIKI) ?? []) {
      const cut = to.lastIndexOf('#')
      const at = spotOf(to.slice(cut + 1).trim())
      if (cut > 0 && at && book.find(to.slice(0, cut).trim())?.id === item.id) found.add(at)
    }
  const place = (at: string) => (at[0] === 'p' ? +at.slice(1) : seconds(at))
  return [...found].sort((a, b) => place(a) - place(b))
}

const AWAY = 'This comes from a website, so a piece of it cannot be saved. Add the file to the canvas instead.'
/** A part of a picture or a frame of a video, as a PNG. A picture from another site cannot be read. */
function cut(from: CanvasImageSource, x: number, y: number, w: number, h: number) {
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
  c.getContext('2d')!.drawImage(from, x, y, w, h, 0, 0, c.width, c.height)
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'))
}

type Props = { chosen: Item[]; all: Item[]; where: Where; say: Say; run: (...ops: Op[]) => Promise<unknown>; note: (text: string, near: string) => unknown; taken: (ids: string[], from: string) => void }

export function MediaTools({ chosen, ...p }: Props) {
  const [a, b] = chosen
  if (chosen.length === 2 && a.type === b.type && (a.type === 'image' || a.type === 'video')) return <Compare a={a} b={b} where={p.where} />
  if (chosen.length !== 1 || !/^(image|video|audio|pdf)$/.test(a.type)) return null
  return <One key={a.id} item={a} {...p} />
}

function One({ item, all, where, say, run, note, taken }: Omit<Props, 'chosen'> & { item: Item }) {
  const [, look] = useReducer((n: number) => n + 1, 0)
  const [cropping, setCropping] = useState(false)
  const in_ = () => document.querySelector(`.item[data-id="${CSS.escape(item.id)}"]`)
  const player = () => in_()?.querySelector<HTMLVideoElement>('video, audio')
  const pdf = item.type === 'pdf'
  /** The page most of the view is on. */
  const page = () => {
    const box = in_()?.querySelector<HTMLElement>('.pdf')
    const pages = [...(box?.querySelectorAll<HTMLElement>('.page') ?? [])]
    return pages.findLast((x) => x.offsetTop - box!.offsetTop <= box!.scrollTop + box!.clientHeight / 2)?.dataset.page
  }
  /** Words marked in this PDF, and the page they are on. */
  const marked = () => {
    const s = getSelection()
    const from = s?.anchorNode?.parentElement
    const text = s?.toString().replace(/\s+/g, ' ').trim()
    return text && from && in_()?.contains(from) ? { text, page: from.closest<HTMLElement>('.page')?.dataset.page } : null
  }
  // The buttons say where the player or the page is, so they look again when that changes.
  useEffect(() => {
    const events = ['timeupdate', 'seeked', 'loadedmetadata', 'scroll', 'selectionchange']
    for (const e of events) document.addEventListener(e, look, true)
    const late = setTimeout(look, 600)
    return () => (clearTimeout(late), events.forEach((e) => document.removeEventListener(e, look, true)))
  }, [])

  const link = (at?: string) => `[[${nameFor(item, all)}${at ? `#${at}` : ''}]]`
  /** A new picture beside this one, with a line that leads back. */
  const keep = async (png: Promise<Blob>, what: string, at?: string) => {
    const blob = await png.catch(() => null)
    if (!blob) return say(AWAY)
    const base = linkName(item).replace(/\.\w{1,5}$/, '')
    const w = Math.min(item.w, 640)
    const bits = await createImageBitmap(blob)
    const [id] = await upload(where, new File([blob], `${base} ${what}.png`, { type: 'image/png' }), { x: item.x + item.w + 60, y: item.y }, { w, h: Math.round((w * bits.height) / bits.width) })
    if (!id) return
    await run({ op: 'set', id, props: { text: link(at) } })
    taken([id], item.id)
  }
  const frame = () => {
    const v = player()
    if (!v?.videoWidth) return say('The video is not ready yet.')
    const at = clock(v.currentTime)
    void keep(cut(v, 0, 0, v.videoWidth, v.videoHeight), at.replaceAll(':', '-'), at)
  }

  const media = item.type === 'video' || item.type === 'audio'
  const now = media ? clock(player()?.currentTime ?? 0) : ''
  const leaf = pdf ? (page() ?? '1') : ''
  const words = pdf ? marked() : null
  const pins = media || pdf ? pinned(item, all) : []
  // Pressing a button would let go of the marked words first.
  const hold = (e: React.PointerEvent) => e.preventDefault()
  return (
    <>
      {media && <button className="media-tool" onClick={() => note(`${link(now)}\n\n`, item.id)} title="A note that leads back to this moment"><MessageSquarePlus />Note at {now}</button>}
      {pdf && <button className="media-tool" onClick={() => note(`${link(`p${leaf}`)}\n\n`, item.id)} title="A note that leads back to this page"><MessageSquarePlus />Note on page {leaf}</button>}
      {words && <button className="media-tool" title="A note with these words" onPointerDown={hold} onClick={() => (getSelection()?.removeAllRanges(), void note(`> ${words.text}\n\n${link(`p${words.page ?? leaf}`)}\n`, item.id))}><Quote />Quote</button>}
      {item.type === 'video' && <button className="media-tool" onClick={frame} title="Save the picture you see as its own thing"><Camera />Save frame</button>}
      {item.type === 'image' && <button className="media-tool" onClick={() => setCropping(true)} title="Save a part as its own picture"><Crop />Cut out</button>}
      {pins.slice(0, 6).map((at) => <button key={at} className="media-tool pin-at" aria-label={`Go to ${at[0] === 'p' ? `page ${at.slice(1)}` : at}`} title="A note points here" onClick={() => goSpot(item.id, at)}>{at}</button>)}
      {cropping && <Cutter src={fileUrl(where, item.src!)} title={item.title} onClose={() => setCropping(false)} onCut={(png) => (setCropping(false), void keep(png, 'part'))} />}
    </>
  )
}

function Sheet({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current!.showModal(), [])
  // Keys and the wheel stay in here, so nothing on the canvas is deleted or moved behind it.
  return createPortal(
    <dialog ref={ref} className={`ui ${className}`} aria-label={label} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} onKeyUp={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <header><h2>{label}</h2><button className="icon" aria-label="Close" onClick={() => ref.current!.close()}><X /></button></header>
      {children}
    </dialog>, document.body)
}

/** Drag over the picture, or move the box with the arrow keys. Shift and arrows change its size. */
function Cutter({ src, title, onCut, onClose }: { src: string; title: string; onCut: (png: Promise<Blob>) => void; onClose: () => void }) {
  const img = useRef<HTMLImageElement>(null)
  const [r, setR] = useState({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }) // as parts of the picture
  const from = useRef<{ x: number; y: number } | null>(null)
  const part = (e: React.PointerEvent) => {
    const b = img.current!.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)) }
  }
  const span = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })
  const keys = (e: React.KeyboardEvent) => {
    const [dx, dy] = ({ ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] } as Record<string, number[]>)[e.key] ?? []
    if (dx === undefined) return
    e.preventDefault()
    const keep = (n: number, most: number, least = 0) => Math.max(least, Math.min(most, n))
    setR((r) => (e.shiftKey ? { ...r, w: keep(r.w + dx, 1 - r.x, 0.02), h: keep(r.h + dy, 1 - r.y, 0.02) } : { ...r, x: keep(r.x + dx, 1 - r.w), y: keep(r.y + dy, 1 - r.h) }))
  }
  const done = () => {
    const el = img.current!
    const [W, H] = [el.naturalWidth || el.width, el.naturalHeight || el.height]
    onCut(cut(el, r.x * W, r.y * H, r.w * W, r.h * H))
  }
  return (
    <Sheet label="Cut out a part" className="cutter" onClose={onClose}>
      <div className="cut-area" tabIndex={0} autoFocus aria-label="The part to keep. Arrow keys move it, Shift and arrows change its size." onKeyDown={keys}
        onPointerDown={(e) => (e.preventDefault(), e.currentTarget.setPointerCapture(e.pointerId), e.currentTarget.focus(), (from.current = part(e)))}
        onPointerMove={(e) => from.current && setR(span(from.current, part(e)))}
        onPointerUp={(e) => { const s = from.current && span(from.current, part(e)); from.current = null; if (s && (s.w < 0.01 || s.h < 0.01)) setR({ x: 0, y: 0, w: 1, h: 1 }) }}>
        <img ref={img} src={src} alt={title} draggable={false} />
        <i style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} />
      </div>
      <footer><span className="soft">Drag over the part you want.</span><button className="solid" onClick={done} disabled={r.w < 0.01 || r.h < 0.01}>Save this part</button></footer>
    </Sheet>
  )
}

function Compare({ a, b, where }: { a: Item; b: Item; where: Where }) {
  const [open, setOpen] = useState(false)
  // Left is the one that stands to the left, or above.
  const [left, right] = a.x < b.x || (a.x === b.x && a.y <= b.y) ? [a, b] : [b, a]
  return (
    <>
      <button className="media-tool" onClick={() => setOpen(true)} title="Side by side, moving together"><Columns2 />Compare</button>
      {open && (
        <Sheet label="Side by side" className="compare" onClose={() => setOpen(false)}>
          {a.type === 'image' ? <Pictures items={[left, right]} where={where} /> : <Videos items={[left, right]} where={where} />}
        </Sheet>
      )}
    </>
  )
}

/** One zoom and one place for both. */
function Pictures({ items, where }: { items: Item[]; where: Where }) {
  const [v, setV] = useState({ k: 1, x: 0, y: 0 }) // x and y as parts of a side
  const held = useRef<{ x: number; y: number } | null>(null)
  const zoom = (by: number) => setV((v) => { const k = Math.max(1, Math.min(12, v.k * by)); return k === 1 ? { k, x: 0, y: 0 } : { k, x: (v.x * k) / v.k, y: (v.y * k) / v.k } })
  const move = (dx: number, dy: number) => setV((v) => { const most = (v.k - 1) / 2; return { k: v.k, x: Math.max(-most, Math.min(most, v.x + dx)), y: Math.max(-most, Math.min(most, v.y + dy)) } })
  return (
    <>
      <div className="sides" tabIndex={0} autoFocus aria-label="Two pictures. Plus and minus zoom, arrow keys move."
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
        onKeyDown={(e) => {
          const go: Record<string, () => void> = { '+': () => zoom(1.25), '=': () => zoom(1.25), '-': () => zoom(0.8), 0: () => zoom(0), ArrowLeft: () => move(0.1, 0), ArrowRight: () => move(-0.1, 0), ArrowUp: () => move(0, 0.1), ArrowDown: () => move(0, -0.1) }
          if (go[e.key]) e.preventDefault(), go[e.key]()
        }}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (held.current = { x: e.clientX, y: e.clientY }))}
        onPointerMove={(e) => {
          if (!held.current) return
          const box = e.currentTarget.firstElementChild!.getBoundingClientRect()
          move((e.clientX - held.current.x) / box.width, (e.clientY - held.current.y) / box.height)
          held.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={() => (held.current = null)}>
        {items.map((i) => <figure key={i.id}><img src={fileUrl(where, i.src!)} alt={i.title} draggable={false} style={{ transform: `translate(${v.x * 100}%, ${v.y * 100}%) scale(${v.k})` }} /><figcaption dir="auto">{i.title}</figcaption></figure>)}
      </div>
      <footer><button onClick={() => zoom(0.8)} disabled={v.k === 1}>Zoom out</button><button onClick={() => zoom(1.25)}>Zoom in</button><span className="soft">{Math.round(v.k * 100)}%. Drag to move both.</span></footer>
    </>
  )
}

/** One play button and one line of time for both. The longer one leads. */
function Videos({ items, where }: { items: Item[]; where: Where }) {
  const list = useRef<(HTMLVideoElement | null)[]>([])
  const [at, setAt] = useState({ t: 0, long: 0, playing: false })
  const all = () => list.current.filter((v): v is HTMLVideoElement => !!v)
  const lead = () => all().reduce((a, b) => ((b.duration || 0) > (a.duration || 0) ? b : a))
  const tell = () => { const v = lead(); setAt({ t: v.currentTime, long: v.duration || 0, playing: !v.paused }) }
  const seek = (t: number) => (all().forEach((v) => (v.currentTime = Math.min(t, v.duration || t))), tell())
  const stop = () => (all().forEach((v) => v.pause()), tell())
  const play = () => {
    const long = lead()
    if (!long.paused) return stop()
    if (long.ended) seek(0)
    all().forEach((v) => (v === long || !v.duration || v.currentTime < v.duration) && void v.play().catch(() => {}))
  }
  const follow = () => {
    const long = lead()
    // Players drift apart, so the others are put back when they stray.
    for (const v of all()) if (v !== long && !v.ended && Math.abs(v.currentTime - long.currentTime) > 0.2 && long.currentTime < v.duration) v.currentTime = long.currentTime
    tell()
  }
  return (
    <>
      <div className="sides">
        {items.map((i, n) => <figure key={i.id}><video ref={(v) => void (list.current[n] = v)} src={fileUrl(where, i.src!)} muted={n > 0} playsInline preload="auto" aria-label={i.title} onLoadedMetadata={tell} onTimeUpdate={follow} onPlay={tell} onPause={tell} onEnded={tell} /><figcaption dir="auto">{i.title}{n > 0 && ', no sound'}</figcaption></figure>)}
      </div>
      <footer>
        <button className="icon" autoFocus aria-label={at.playing ? 'Pause both' : 'Play both'} onClick={play}>{at.playing ? <Pause /> : <Play />}</button>
        <input type="range" aria-label="Where in both videos" aria-valuetext={clock(at.t)} min={0} max={at.long || 1} step={0.05} value={at.t} onChange={(e) => seek(+e.target.value)} />
        <span className="soft">{clock(at.t)} of {clock(at.long)}</span>
      </footer>
    </>
  )
}
