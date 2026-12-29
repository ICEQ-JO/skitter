// The agents at work here, as cursors, like teammates. They lie over the canvas and move by their transform alone, so nothing on it is drawn again.
import { Fragment, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { ArrowUp } from 'lucide-react'
import type { Cursor } from '../src/types.ts'
import { calm, type Camera, type Rect } from './camera.ts'
import './cursors.css'

const KEY = 'skitter-cursors'
export const cursorsShown = () => localStorage.getItem(KEY) !== 'off'
export const setCursorsShown = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off')

const RESTS = 3500 // with nothing new said, it is thinking
const QUIET = /^(Thinking|Waiting)/

/** x, y: where it is, in the world. tx, ty: where it goes. queue: places still to go over. */
type Mate = { id: string; name: string; color: string; does: string; x?: number; y?: number; tx?: number; ty?: number; queue: Rect[]; mark?: boolean; on?: Rect; next: number; step: number; last: number; out?: boolean; timers: ReturnType<typeof setTimeout>[]; el?: HTMLElement | null; edge?: HTMLElement | null; ring?: HTMLElement | null }

const mates = new Map<string, Mate>()
let version = 0
let cam: Camera | null = null
let size = { w: 0, h: 0 }
let followed: string | null = null
let chasing = false
let frame = 0
let then = 0
const heard = new Set<() => void>()
const emit = () => (version++, heard.forEach((f) => f()))
const wake = () => void (frame ||= requestAnimationFrame(tick))

/** For the view not to go anywhere else by itself. */
export const following = () => !!followed && !!cam

export function hear(c: Cursor) {
  let m = mates.get(c.id)
  if (c.gone) {
    if (!m) return
    const gone = m
    // What it was still going over is seen first, then it fades.
    gone.timers.push(setTimeout(() => ((gone.out = true), emit(), gone.timers.push(setTimeout(() => remove(gone.id), 450))), gone.queue.length * gone.step + 1100))
    return
  }
  if (!m) mates.set(c.id, (m = { id: c.id, name: c.name, color: c.color, does: '', queue: [], next: 0, step: 0, last: 0, timers: [] }))
  m.timers.splice(0).forEach(clearTimeout)
  Object.assign(m, { name: c.name, color: c.color, does: c.does ?? m.does, last: performance.now(), out: false })
  if (c.to?.length) Object.assign(m, { queue: [...c.to], mark: c.mark, step: Math.min(240, Math.max(80, 1600 / c.to.length)), next: 0 })
  m.timers.push(setTimeout(emit, RESTS + 50))
  emit()
  wake()
}

function remove(id: string) {
  mates.delete(id)
  if (followed === id) followed = null
  emit()
}

/** The canvas is another one, or the server is new: it says again who is here. */
export function forget() {
  for (const m of mates.values()) m.timers.forEach(clearTimeout)
  mates.clear()
  followed = null
  emit()
}

/** By the lower right corner of what it works on, so the name hangs outside of it. */
const tip = (r: Rect) => ({ x: r.x + r.w - Math.min(r.w * 0.18, 34), y: r.y + r.h - Math.min(r.h * 0.22, 20) })

/** One that has not been anywhere comes up in the middle of the view. */
function settle(m: Mate) {
  if (m.x !== undefined || !cam) return
  const first = m.queue[0]
  if (first) {
    const to = tip(first)
    Object.assign(m, { x: to.x + 40 / cam.k, y: to.y + 56 / cam.k, tx: to.x, ty: to.y })
  } else {
    const v = cam.view()
    const n = [...mates.keys()].indexOf(m.id)
    const at = { x: v.x + v.w * 0.5 + (n * 110) / cam.k, y: v.y + v.h * 0.62 + (n * 30) / cam.k }
    Object.assign(m, { x: at.x, y: at.y, tx: at.x, ty: at.y })
  }
}

function tick(now: number) {
  frame = 0
  if (!cam) return
  const dt = Math.min(50, Math.max(8, now - then))
  then = now
  const jump = calm()
  let more = false
  for (const m of mates.values()) {
    settle(m)
    if (m.queue.length) {
      more = true
      if (now >= m.next) {
        const r = m.queue.shift()!
        const to = tip(r)
        Object.assign(m, { tx: to.x, ty: to.y, next: now + m.step })
        m.on = m.mark ? r : undefined
        if (m.on && (r.w || r.h)) m.ring?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 1800, fill: 'forwards' })
        if (!m.queue.length) emit()
      }
    }
    const f = jump ? 1 : 1 - Math.exp(-dt / 100)
    const [dx, dy] = [m.tx! - m.x!, m.ty! - m.y!]
    if (Math.hypot(dx, dy) * cam.k < 0.5) (m.x = m.tx), (m.y = m.ty)
    else (m.x! += dx * f), (m.y! += dy * f), (more = true)
  }
  chase(jump ? 1 : 1 - Math.exp(-dt / 220))
  place()
  if (more || chasing || (followed && cam.heading)) wake()
}

/** While one is followed, the view moves along once it leaves the middle. */
function chase(f: number) {
  const m = followed ? mates.get(followed) : undefined
  if (!cam || !m || cam.heading || m.tx === undefined) return void (chasing = false)
  const v = cam.view()
  const [dx, dy] = [m.tx - v.x - v.w / 2, m.ty! - v.y - v.h / 2]
  if (Math.abs(dx) > v.w * 0.24 || Math.abs(dy) > v.h * 0.24) chasing = true
  if (!chasing) return
  cam.x += dx * f
  cam.y += dy * f
  if (Math.hypot(dx, dy) * cam.k < 3) chasing = false
  cam.apply()
}

/** Called whenever the camera or a cursor has moved. */
export function place() {
  if (!cam || !mates.size) return
  const { l, t, r, b } = cam.inset
  const [lo, hi] = [{ x: l + 8, y: t + 8 }, { x: size.w - r - 8, y: size.h - b - 8 }]
  let stacked = 0
  for (const m of mates.values()) {
    if (!m.el || !m.edge) continue
    settle(m)
    const s = cam.toScreen(m.x!, m.y!)
    const away = s.x < 0 || s.y < 0 || s.x > size.w - 4 || s.y > size.h - 4
    m.el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`
    m.el.classList.toggle('mate-away', away)
    m.el.classList.toggle('mate-flip', s.x > size.w - r - 190)
    m.edge.classList.toggle('mate-away', away)
    if (away) {
      const at = { x: Math.min(hi.x, Math.max(lo.x, s.x)), y: Math.min(hi.y, Math.max(lo.y, s.y)) }
      // It hangs inwards from whichever edge it is on.
      const part = { x: ((at.x - lo.x) / Math.max(1, hi.x - lo.x)) * 100, y: ((at.y - lo.y) / Math.max(1, hi.y - lo.y)) * 100 }
      m.edge.style.transform = `translate3d(${at.x}px, ${at.y + (part.y < 50 ? stacked : -stacked)}px, 0) translate(${-part.x}%, ${-part.y}%)`
      ;(m.edge.firstElementChild as HTMLElement).style.transform = `rotate(${Math.atan2(s.y - at.y, s.x - at.x) + Math.PI / 2}rad)`
      stacked += 28
    }
    if (m.ring && m.on) {
      const c = cam.toScreen(m.on.x, m.on.y)
      Object.assign(m.ring.style, { transform: `translate3d(${c.x - 5}px, ${c.y - 5}px, 0)`, width: `${m.on.w * cam.k + 10}px`, height: `${m.on.h * cam.k + 10}px` })
    }
  }
}

/** To where it is, at a size that can be read. */
function goTo(m: Mate) {
  if (!cam || m.tx === undefined) return
  const v = cam.view()
  const k = Math.min(1.1, Math.max(0.6, cam.k))
  const [w, h] = [(v.w * cam.k) / k, (v.h * cam.k) / k]
  cam.fly({ x: m.tx - w / 2, y: m.ty! - h / 2, w, h }, 0, k)
  wake()
}
const stop = () => ((followed = null), (chasing = false), emit())

export function Cursors({ camera }: { camera: Camera }) {
  useSyncExternalStore((f) => (heard.add(f), () => void heard.delete(f)), () => version)
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    cam = camera
    const ro = new ResizeObserver(([e]) => ((size = { w: e.contentRect.width, h: e.contentRect.height }), place()))
    size = { w: box.current!.clientWidth, h: box.current!.clientHeight }
    ro.observe(box.current!)
    wake()
    return () => (ro.disconnect(), (followed = null), (cam = null), cancelAnimationFrame(frame), void (frame = 0))
  }, [camera])
  useLayoutEffect(place)
  // Whatever the person does with the canvas gives them the view back.
  useEffect(() => {
    if (!followed) return
    const ours = (e: Event) => !!(e.target as Element).closest?.('.mate-tag, .mate-edge, .following')
    const touch = (e: Event) => !ours(e) && stop()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), stop())
      else if (!ours(e) && !(e.target as Element).closest?.('input, textarea, [contenteditable]') && !/^(Shift|Control|Alt|Meta)$/.test(e.key)) stop()
    }
    addEventListener('pointerdown', touch, true)
    addEventListener('wheel', stop, true)
    addEventListener('keydown', key, true)
    return () => (removeEventListener('pointerdown', touch, true), removeEventListener('wheel', stop, true), removeEventListener('keydown', key, true))
  }, [followed])
  const lead = followed ? mates.get(followed) : undefined
  const now = performance.now()
  return (
    <div className="mates" ref={box}>
      {[...mates.values()].map((m) => {
        const still = !m.queue.length && now - m.last > RESTS
        const does = still && !QUIET.test(m.does) ? 'Thinking' : m.does
        const color = { '--c': `var(--c-${m.color})` } as React.CSSProperties
        return (
          <Fragment key={m.id}>
            <i className="mate-ring" style={color} ref={(el) => void (m.ring = el)} />
            <div className={`mate ${m.out ? 'mate-out' : ''} ${m.id === followed ? 'mate-led' : ''}`} style={color} ref={(el) => void (m.el = el)} data-mate={m.name}>
              <div className={QUIET.test(does) ? 'mate-body mate-rest' : 'mate-body'}>
                <svg viewBox="0 0 16 21" width="16" height="21" aria-hidden><path d="M1 1.2V17.4L5.3 13.4L8 19.6L11.4 18.1L8.7 12.1H14.6Z" /></svg>
                <button className="ui mate-tag" title={`Follow ${m.name}`} aria-pressed={m.id === followed} onClick={() => { if (m.id === followed) return stop(); followed = m.id; goTo(m); emit() }}><b>{m.name}</b><span>{does}</span></button>
              </div>
            </div>
            <button className={`ui mate-edge ${m.out ? 'mate-out' : ''}`} style={color} ref={(el) => void (m.edge = el)} title={`Go to ${m.name}`} onClick={() => goTo(m)}><ArrowUp /><b>{m.name}</b></button>
          </Fragment>
        )
      })}
      {lead && (
        <>
          <div className="following-edge" style={{ '--c': `var(--c-${lead.color})` } as React.CSSProperties} />
          <div className="ui following" role="status" style={{ '--c': `var(--c-${lead.color})` } as React.CSSProperties}><span>Following <b>{lead.name}</b></span><button onClick={stop}>Stop</button></div>
        </>
      )}
    </div>
  )
}
