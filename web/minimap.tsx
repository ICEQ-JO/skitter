// The small map: the whole canvas in a corner, or above the list of places. Drawn once; moving around only moves the view box.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Map as MapIcon, Maximize2, Minimize2, Minus } from 'lucide-react'
import { mini, spotOf, type Area } from '../src/areas.ts'
import { inside, middle } from '../src/geometry.ts'
import { WIKI } from '../src/wiki.ts'
import type { Arrow, Cursor, Item } from '../src/types.ts'
import { bounds, type Camera, type Rect } from './camera.ts'
import { cursorsShown } from './cursors.tsx'
import { fitTo as fitting, frameOn, labels, onMap, reach, sizeFor, type Fit, type Named } from './mapping.ts'
import { fileUrl } from './util.ts'
import { teller } from './wheel.ts'
import './minimap.css'

// ---------- what it remembers ----------

type Size = 'small' | 'large' | 'off'
type Mate = { id: string; name: string; color: string; does: string; at?: Rect; gone?: ReturnType<typeof setTimeout> }
const KEY = 'skitter-map'
const mates = new Map<string, Mate>()
const heard = new Set<() => void>()
let version = 0
const emit = () => (version++, heard.forEach((f) => f()))
const useStore = () => useSyncExternalStore((f) => (heard.add(f), () => void heard.delete(f)), () => version)
export const mapSize = (): Size => (localStorage.getItem(KEY) as Size | null) ?? 'small'
export const setMapSize = (s: Size) => (localStorage.setItem(KEY, s), emit())
/** How much of the corner it covers now, for what else wants to be there. */
export const covers = { w: 0, h: 0 }

/** An agent is somewhere, as its cursor says. */
export function hearMate(c: Cursor) {
  const was = mates.get(c.id)
  clearTimeout(was?.gone)
  if (c.gone) {
    if (was) was.gone = setTimeout(() => (mates.delete(c.id), emit()), 1500)
    return
  }
  const now = { id: c.id, name: c.name, color: c.color, does: c.does ?? was?.does ?? '', at: c.to?.at(-1) ?? was?.at }
  mates.set(c.id, now)
  if (!was || was.gone || was.at !== now.at || was.does !== now.does) emit()
}
export const forgetMates = () => (mates.forEach((m) => clearTimeout(m.gone)), mates.clear(), emit())

// ---------- drawing ----------

const KIND: Partial<Record<Item['type'], string>> = { html: 'Frame', web: 'Page', x: 'Post', linkedin: 'Post', youtube: 'Video', video: 'Video', image: 'Picture', docx: 'Document', pdf: 'PDF', audio: 'Sound', section: 'Section', table: 'Table', note: 'Note', shape: 'Box', text: 'Text' }
const words = (i: Item) => (i.title || (i.type === 'table' ? '' : i.text ?? '')).trim().split('\n')[0].replace(WIKI, (_, t, l) => l ?? t).replace(/^[#>*\s]+/, '').trim() || (KIND[i.type] ?? 'Something')
const LOOKS = new Set<Item['type']>(['image', 'video', 'youtube', 'web', 'html'])
const PICTURES = 40 // a picture costs more than a box, so only the biggest

let pen: CanvasRenderingContext2D | null = null
function wide(s: string, big: boolean) {
  pen ??= document.createElement('canvas').getContext('2d')
  if (!pen) return s.length * 6.4
  pen.font = `${big ? '650 11px' : '500 10px'} "Onest Variable", sans-serif`
  return Math.ceil(pen.measureText(s).width) + 1
}

/** One thing, in the pixels of the map when it shows all of the canvas. */
function Piece({ i, f, src, ground }: { i: Item; f: Fit; src?: string; ground?: string }) {
  const r = onMap(i, f)
  const [w, h] = [Math.max(1.5, r.w), Math.max(1.5, r.h)]
  const at = { x: r.x, y: r.y, width: w, height: h }
  const style = { '--c': `var(--c-${i.color || (i.type === 'note' ? 'yellow' : i.type === 'section' ? 'gray' : 'ink')})` } as React.CSSProperties
  const round = Math.min(3, w / 5, h / 5)
  const tiny = w < 7 || h < 4 ? ' mm-tiny' : ''
  if (i.type === 'section') return <rect {...at} rx={Math.min(3, round)} className="mm-section" data-of={i.id} style={style} />
  if (i.type === 'ink') {
    const [pts, step] = [i.pts ?? [], Math.max(1, Math.floor((i.pts?.length ?? 0) / 3 / 24))]
    const line = pts.length > 5 ? Array.from({ length: Math.floor(pts.length / 3) }, (_, n) => n).filter((n) => n % step === 0).map((n) => `${(r.x + pts[n * 3] * f.k).toFixed(1)},${(r.y + pts[n * 3 + 1] * f.k).toFixed(1)}`).join(' ') : ''
    return line ? <polyline points={line} className="mm-ink" style={style} /> : null
  }
  if (i.type === 'text') {
    const n = Math.max(1, Math.min(5, Math.floor(h / 3.5)))
    return <g className="mm-text" style={style}>{Array.from({ length: n }, (_, k) => <rect key={k} x={r.x} y={r.y + (h / n) * (k + 0.5) - 0.75} width={n > 1 && k === n - 1 ? w * 0.6 : w} height={1.5} rx={0.75} />)}</g>
  }
  if (src || LOOKS.has(i.type)) {
    const plays = (i.type === 'video' || i.type === 'youtube') && w > 13 && h > 9
    const [c, s] = [middle({ ...r, w, h }), Math.min(5, h / 4)]
    return (
      <g>
        <rect {...at} rx={1} className={i.type === 'html' ? 'mm-page' : i.type === 'web' ? 'mm-sheet' : 'mm-picture'} style={ground ? { fill: ground } : undefined} />
        {src && <image {...at} href={src} preserveAspectRatio="xMidYMid slice" />}
        {plays && <path className="mm-play" d={`M${c.x - s * 0.7} ${c.y - s}L${c.x + s} ${c.y}L${c.x - s * 0.7} ${c.y + s}Z`} />}
      </g>
    )
  }
  const kind = i.type === 'note' ? 'mm-note' : i.type === 'shape' ? (i.fill && i.fill !== 'none' ? 'mm-box mm-full' : `mm-box${tiny}`) : 'mm-sheet'
  if (i.shape === 'ellipse') return <ellipse cx={r.x + w / 2} cy={r.y + h / 2} rx={w / 2} ry={h / 2} className={kind} style={style} />
  if (i.shape === 'diamond') return <path d={`M${r.x + w / 2} ${r.y}L${r.x + w} ${r.y + h / 2}L${r.x + w / 2} ${r.y + h}L${r.x} ${r.y + h / 2}Z`} className={kind} style={style} />
  return <rect {...at} rx={i.type === 'shape' ? round : 0.5} className={kind} style={style} />
}

type Props = {
  items: Item[]; arrows: Arrow[]; parts: Area[]; cam: Camera; refresh: React.RefObject<() => void>; project: string; grounds: Record<string, string>
  sel: string[]; hits: string[]; changed: string[]; here?: string
  onGo: (r: Rect) => void
  onUse: () => void // the person is moving around, so the view is theirs
  aside?: { w: number; h: number } // above the list of places, in this size
  hint?: Rect | null // what the list points at
}
type Target = { name: string; to: Rect; at: Rect; rank: number }

export function Minimap(p: Props) {
  const { items, arrows, parts, cam, refresh, aside } = p
  useStore()
  const size = mapSize()
  const root = useRef<HTMLDivElement>(null)
  const pad = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const life = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const told = useId()
  const b = useMemo(() => bounds(items), [items])

  // ---------- size ----------

  const stage = cam.stage ? { w: cam.stage.clientWidth, h: cam.stage.clientHeight } : { w: innerWidth, h: innerHeight }
  const docked = stage.w < innerWidth - 100
  // The chat bar stands in the middle. Next to it is what a large map may have.
  const free = docked ? stage.w * 0.5 : (stage.w - Math.max(360, Math.min(600, innerWidth - 520))) / 2 - 24
  const most = aside ?? (size === 'large' ? { w: Math.round(Math.max(148, Math.min(480, free))), h: Math.round(Math.max(150, Math.min(340, stage.h * 0.42))) } : { w: Math.round(Math.max(148, Math.min(216, free))), h: 148 })
  const { w: W, h: H } = useMemo(() => sizeFor(b ?? { x: 0, y: 0, w: 1, h: 1 }, most, aside ? { w: aside.w, h: 72 } : { w: 148, h: 64 }), [b, most.w, most.h, !!aside])

  const lean = !!b && b.w * ((H - 20) / Math.max(1, b.h)) < W * 0.4
  const fitTo = (r: Rect, w: number, h: number) => fitting(r, w, h, lean)

  // ---------- following the view ----------

  // What the map shows grows with a view that hangs out of the canvas. Everything on it moves along as one picture, and is drawn sharp again once it rests.
  const [rest, setRest] = useState<Rect | null>(null)
  const shown = useMemo(() => rest ?? (b && reach(b, cam.view(), W / H)), [rest, b, W, H])
  const fit = useMemo(() => (shown ? fitTo(shown, W, H) : { k: 1, x: 0, y: 0 }), [shown, W, H])
  const held = useRef<Rect | null>(null) // while the box is dragged the map stands still under it
  const timer = useRef(0)
  const quiet = useRef(0)
  const wrote = useRef('')
  const place = () => {
    if (!b || !root.current || !frame.current || !world.current) return
    const v = cam.view()
    const r = held.current ?? reach(b, v, W / H)
    const f = fitTo(r, W, H)
    const s = f.k / fit.k
    const move = `translate(${(f.x - fit.x * s).toFixed(2)}px, ${(f.y - fit.y * s).toFixed(2)}px) scale(${s.toFixed(4)})`
    if (wrote.current !== move) world.current.style.transform = life.current!.style.transform = wrote.current = move
    clearTimeout(timer.current)
    if (!shown || Math.abs(s - 1) > 0.001 || Math.abs(f.x - fit.x) > 0.3 || Math.abs(f.y - fit.y) > 0.3) timer.current = window.setTimeout(() => !held.current && setRest(reach(b, cam.view(), W / H)), 160)
    const at = frameOn(v, f, W, H)
    const css = frame.current.style
    css.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`
    css.width = `${at.w.toFixed(1)}px`
    css.height = `${at.h.toFixed(1)}px`
    if (aside) return
    const all = b.x >= v.x - 2 && b.y >= v.y - 2 && b.x + b.w <= v.x + v.w + 2 && b.y + b.h <= v.y + v.h + 2
    if (root.current.classList.contains('away') !== all) root.current.classList.toggle('away', all)
    Object.assign(covers, all ? { w: 0, h: 0 } : { w: W, h: H })
  }
  const latest = useRef(place)
  latest.current = place
  useLayoutEffect(() => {
    wrote.current = '' // new elements have no place yet
    const mine = () => {
      latest.current()
      if (!quiet.current) root.current?.classList.remove('resting')
      clearTimeout(quiet.current)
      quiet.current = window.setTimeout(() => ((quiet.current = 0), root.current?.classList.add('resting')), 2500)
    }
    refresh.current = mine
    mine()
    return () => {
      clearTimeout(timer.current)
      clearTimeout(quiet.current)
      quiet.current = 0
      if (refresh.current === mine) refresh.current = () => {}
      Object.assign(covers, { w: 0, h: 0 })
    }
  }, [refresh, size === 'off'])
  useLayoutEffect(place)
  const ease = () => {
    const el = root.current
    el?.classList.add('easing')
    setTimeout(() => el?.classList.remove('easing'), 260)
  }

  // ---------- what is on it ----------

  const all = useMemo(() => (b ? fitTo(b, W, H) : fit), [b, W, H])
  const headed = useMemo(() => new Set(parts.filter((a) => a.name && !a.slide).map((a) => a.id)), [parts])
  const picture = useMemo(() => {
    const at = new Map(items.map((i) => [i.id, i]))
    const src = (i: Item) => {
      if (i.type === 'image' && i.src) return fileUrl(p, i.src)
      const m = i.type === 'youtube' || i.type === 'web' ? mini(i) : null
      return m?.v ? `https://i.ytimg.com/vi/${m.v}/mqdefault.jpg` : m?.p ? fileUrl(p, m.p) : ''
    }
    const seen = new Map(items.filter((i) => LOOKS.has(i.type) && i.w * all.k > 11 && i.h * all.k > 7).sort((x, y) => y.w * y.h - x.w * x.h).slice(0, PICTURES).map((i) => [i.id, src(i)]))
    const ends = (a: Arrow) => [a.from, a.to].map((e) => (typeof e === 'string' ? at.get(e) : { ...e, w: 0, h: 0 }))
    const lines = arrows.length > 400 ? [] : arrows.flatMap((a) => {
      const [m, n] = ends(a)
      if (!m || !n) return []
      const [c, d] = [middle(onMap(m, all)), middle(onMap(n, all))]
      return Math.hypot(c.x - d.x, c.y - d.y) < 9 ? [] : [`M${c.x.toFixed(1)} ${c.y.toFixed(1)}L${d.x.toFixed(1)} ${d.y.toFixed(1)}`]
    })
    const draw = (i: Item) => <Piece key={i.id} i={i} f={all} src={seen.get(i.id)} ground={p.grounds[i.id]} />
    return <>{items.filter((i) => i.type === 'section').map(draw)}{!!lines.length && <path d={lines.join('')} className="mm-lines" />}{items.filter((i) => i.type !== 'section' && !headed.has(i.id)).map(draw)}</>
  }, [items, arrows, all, headed, p.grounds, p.project])

  const [fonts, setFonts] = useState(false) // names are measured, and that needs the real letters
  useEffect(() => void document.fonts.ready.then(() => setFonts(true)), [])
  const names = useMemo(() => {
    const heads = items.filter((i) => headed.has(i.id))
    const list: Named[] = [...heads.map((i) => ({ id: i.id, text: words(i), r: onMap(i, fit), big: true })), ...items.filter((i) => i.type === 'section' && i.title?.trim()).map((i) => ({ id: i.id, text: words(i), r: onMap(i, fit), big: false }))]
    const on = labels(list, items.filter((i) => LOOKS.has(i.type) && i.w * fit.k > 8).map((i) => onMap(i, fit)), W, H, wide)
    const has = new Set(on.map((n) => n.id))
    return <>
      {heads.filter((i) => !has.has(i.id)).map((i) => { const r = onMap(i, fit); return <i key={i.id} className="mm-bar" style={{ left: r.x, top: r.y + r.h / 2 - 1, width: Math.max(3, r.w) }} /> })}
      {on.map((n) => <span key={n.id} className={n.big ? 'mm-name mm-big' : 'mm-name'} style={{ left: n.x, top: n.y }}>{n.text}</span>)}
    </>
  }, [items, headed, fit, W, H, fonts])

  // What an agent changed stays marked a while, for who was looking elsewhere.
  const [fresh, setFresh] = useState<string[]>([])
  useEffect(() => {
    if (!p.changed.length) return
    setFresh((was) => [...was.filter((id) => !p.changed.includes(id)), ...p.changed].slice(-80))
    setTimeout(() => setFresh((was) => was.filter((id) => !p.changed.includes(id))), 12_000)
  }, [p.changed.join(' ')])

  const targets = useMemo((): Target[] => [
    ...parts.filter((a) => a.name).map((a) => ({ name: a.name, to: spotOf(a), at: a, rank: 2 })),
    ...items.filter((i) => i.type !== 'ink' && !headed.has(i.id)).map((i) => ({ name: words(i), to: i, at: i, rank: i.type === 'section' ? 1 : 0 })),
  ], [items, parts])
  const [over, setOver] = useState<{ name: string; to?: Rect } | null>(null)
  const working = cursorsShown() ? [...mates.values()].filter((m) => m.at) : []

  // ---------- moving with it ----------

  /** The place in the world under the pointer. */
  const spot = (e: { clientX: number; clientY: number }) => {
    const r = pad.current!.getBoundingClientRect()
    const f = fitTo(held.current ?? reach(b!, cam.view(), W / H), W, H)
    return { x: (e.clientX - r.left - f.x) / f.k, y: (e.clientY - r.top - f.y) / f.k, k: f.k }
  }
  /** What a click there goes to: the smallest thing that is big enough to point at. */
  const under = (e: { clientX: number; clientY: number }): { name: string; to?: Rect } | null => {
    const q = spot(e)
    const m = working.find((m) => Math.hypot(middle(m.at!).x - q.x, middle(m.at!).y - q.y) * q.k < 9)
    if (m) return { name: m.does ? `${m.name}: ${m.does}` : m.name, to: m.at }
    const least = [[13, 8], [5, 5], [0, 0]]
    return targets.filter((t) => t.at.w * q.k >= least[t.rank][0] && t.at.h * q.k >= least[t.rank][1] && inside(t.at, { x: q.x, y: q.y, w: 0, h: 0 })).sort((x, y) => x.rank - y.rank || x.at.w * x.at.h - y.at.w * y.at.h)[0] ?? null
  }
  const center = (x: number, y: number, fly = false) => {
    const v = cam.view()
    if (fly) return cam.fly({ x: x - v.w / 2, y: y - v.h / 2, w: v.w, h: v.h }, 0, cam.k)
    // The box stays whole on the map, so it stops where the map ends.
    const f = fitTo(held.current!, W, H)
    const keep = (at: number, half: number, from: number, to: number) => (to - from < half * 2 ? (from + to) / 2 : Math.max(from + half, Math.min(to - half, at)))
    const [cx, cy] = [keep(x, v.w / 2, (2 - f.x) / f.k, (W - 2 - f.x) / f.k), keep(y, v.h / 2, (2 - f.y) / f.k, (H - 2 - f.y) / f.k)]
    cam.pan((v.x + v.w / 2 - cx) * cam.k, (v.y + v.h / 2 - cy) * cam.k)
  }
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const apart = () => { const [m, n] = [...fingers.current.values()]; return Math.hypot(m.x - n.x, m.y - n.y) || 1 }
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button || !b) return
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    p.onUse()
    cam.stop()
    if (fingers.current.size > 1) return void (drag.current = null)
    const v = cam.view()
    const q = spot(e)
    held.current = reach(b, v, W / H)
    const on = inside(v, { x: q.x, y: q.y, w: 0, h: 0 })
    drag.current = { x: e.clientX, y: e.clientY, dx: on ? q.x - v.x - v.w / 2 : 0, dy: on ? q.y - v.y - v.h / 2 : 0, moved: false }
  }
  const moving = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (fingers.current.size === 2 && fingers.current.has(e.pointerId)) {
      const was = apart()
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      p.onUse()
      return cam.zoom(apart() / was)
    }
    if (!d) return e.pointerType === 'mouse' ? setOver((o) => { const n = under(e); return n?.name === o?.name && n?.to === o?.to ? o : n }) : undefined
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return
    if (!d.moved) (d.moved = true), setOver(null), root.current!.classList.add('dragging')
    const q = spot(e)
    p.onUse()
    center(q.x - d.dx, q.y - d.dy)
  }
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId)
    const d = drag.current
    drag.current = null
    if (!fingers.current.size) held.current = null
    root.current?.classList.remove('dragging')
    if (!d) return
    if (d.moved) return ease(), place()
    if (e.type !== 'pointerup') return
    const [t, q] = [under(e), spot(e)]
    t?.to ? p.onGo(t.to) : center(q.x, q.y, true)
  }
  const spun = useRef((_: WheelEvent) => {})
  const mouse = useMemo(teller, [])
  spun.current = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!b || !cam.stage) return
    p.onUse()
    const y = Math.max(-300, Math.min(300, e.deltaY * (e.deltaMode === 1 ? 36 : 1)))
    const [q, v, s] = [spot(e), cam.view(), cam.stage.getBoundingClientRect()]
    // Closer to what the pointer is on when that is in view, else to the middle.
    const c = inside(v, { x: q.x, y: q.y, w: 0, h: 0 }) ? q : middle(v)
    const at = cam.toScreen(c.x, c.y)
    const [px, py] = [at.x + s.left, at.y + s.top]
    if (mouse(e)) cam.glide({ z: (-y / 100) * 0.18, px, py }, 60)
    else cam.zoomAt(px, py, Math.exp(-Math.max(-60, Math.min(60, y)) * (e.ctrlKey || e.metaKey ? 0.01 : 0.004)))
  }
  useEffect(() => {
    const el = pad.current
    const on = (e: WheelEvent) => spun.current(e)
    el?.addEventListener('wheel', on, { passive: false })
    return () => el?.removeEventListener('wheel', on)
  }, [size === 'off', !b])
  const key = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const v = cam.view()
    const step = (e.shiftKey ? 0.8 : 0.25) * cam.k
    const go: Record<string, () => void> = {
      ArrowLeft: () => cam.shove(v.w * step, 0), ArrowRight: () => cam.shove(-v.w * step, 0), ArrowUp: () => cam.shove(0, v.h * step), ArrowDown: () => cam.shove(0, -v.h * step),
      '+': () => cam.zoom(1.25), '=': () => cam.zoom(1.25), '-': () => cam.zoom(0.8),
    }
    if (!go[e.key]) return
    e.preventDefault()
    e.stopPropagation()
    p.onUse()
    go[e.key]()
  }

  if (!b) return null
  if (size === 'off' && !aside) return <button className="ui minimap-back icon" data-tip="Show the small map" aria-label="Show the small map" onClick={() => setMapSize('small')}><MapIcon /></button>
  const ring = (r: Rect, k: string, cls: string) => { const q = onMap(r, fit); return <i key={k} className={cls} style={{ left: q.x - 1, top: q.y - 1, width: Math.max(4, q.w + 2), height: Math.max(4, q.h + 2) }} /> }
  const these = (ids: string[]) => { const s = new Set(ids); return s.size ? items.filter((i) => s.has(i.id)) : [] }
  const picked = these(p.sel)
  const point = p.hint ?? over?.to
  return (
    <div className={aside ? 'minimap aside' : 'ui minimap'} ref={root} style={{ width: W }}>
      {!aside && (
        <div className="mm-head">
          <span>{over?.name ?? 'Drag, scroll or click'}</span>
          <button className="icon" title={size === 'large' ? 'Smaller map' : 'Larger map'} aria-label={size === 'large' ? 'Smaller map' : 'Larger map'} onClick={() => setMapSize(size === 'large' ? 'small' : 'large')}>{size === 'large' ? <Minimize2 /> : <Maximize2 />}</button>
          <button className="icon" title="Hide the small map" aria-label="Hide the small map" onClick={() => setMapSize('off')}><Minus /></button>
        </div>
      )}
      <div className="mm-pad" ref={pad} style={{ height: H }} tabIndex={0} role="application" aria-label="Small map" aria-describedby={told} onKeyDown={key}
        onMouseDown={(e) => e.preventDefault()} onPointerDown={down} onPointerMove={moving} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setOver(null)}>
        <div className="mm-world" ref={world}>
          <svg width={W} height={H} aria-hidden><g style={{ transform: `translate(${fit.x - all.x * (fit.k / all.k)}px, ${fit.y - all.y * (fit.k / all.k)}px) scale(${fit.k / all.k})` }}>{picture}</g></svg>
          {names}
        </div>
        <i className="mm-view" ref={frame} />
        <div className="mm-life" ref={life}>
          {these(fresh).map((i) => ring(i, `n${i.id}`, 'mm-new'))}
          {these(p.hits).map((i) => ring(i, `h${i.id}`, 'mm-hit'))}
          {picked.length > 60 ? ring(bounds(picked)!, 'all', 'mm-on') : picked.map((i) => ring(i, i.id, 'mm-on'))}
          {point && ring(point, 'point', 'mm-point')}
          {working.map((m) => {
            const c = middle(onMap(m.at!, fit))
            const [x, y] = [Math.max(7, Math.min(W - 7, c.x)), Math.max(7, Math.min(H - 7, c.y))]
            return <span key={m.id} className={`mm-mate${/^(Thinking|Waiting)/.test(m.does) ? '' : ' mm-busy'}${x > W - 60 ? ' mm-flip' : ''}`} data-mate={m.name} style={{ left: x, top: y, '--c': `var(--c-${m.color})` } as React.CSSProperties}><b>{m.name}</b></span>
          })}
        </div>
        {aside && over && <span className="mm-said">{over.name}</span>}
      </div>
      <span id={told} hidden>{`${p.here ? `You are at ${p.here}. ` : ''}Arrow keys move the view, plus and minus zoom. The M key lists all places.`}</span>
    </div>
  )
}
