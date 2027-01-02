// The agents at work here, as cursors, like teammates. They lie over the canvas and move by their transform alone, so nothing on it is drawn again.
// How they move is in reach.ts. What an agent made shows as its cursor gets there: the page asks arrivals() when.
import { Fragment, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { ArrowUp } from 'lucide-react'
import { bounds } from '../src/geometry.ts'
import type { Cursor, Doc, Item } from '../src/types.ts'
import { calm, type Camera, type Rect } from './camera.ts'
import { motion, pace, reach, still, timeAt, timeFor, trail, walk, type Leg, type Motion, type Point, type Stop } from './reach.ts'
import './cursors.css'

const KEY = 'skitter-cursors'
export const cursorsShown = () => localStorage.getItem(KEY) !== 'off'
export const setCursorsShown = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off')

const RESTS = 3500 // with nothing new said, it is thinking
const HOLDS = 450 // a short thought between two steps is not worth a word
const QUIET = /^(Thinking|Waiting)/
const LOOKS = /^(Reading|Looking|Searching)/
const CARRY = 360 // how long moving something takes
const MANY = 8 // more than these are not carried

/** at: where it is, in the world, with its speed. leg: the move it makes now. path: the stops still to come. goal: where all of this ends. */
type Mate = { id: string; name: string; color: string; does: string; says: string; at?: Motion; leg?: Leg; path: Stop[]; goal?: Point & { r?: Rect }; over?: Rect; taps?: boolean; straight?: boolean; pen?: string; last: number; out?: boolean; flip?: boolean; up?: boolean; wide: number; timers: ReturnType<typeof setTimeout>[]; el?: HTMLElement | null; edge?: HTMLElement | null; tag?: HTMLElement | null }

const mates = new Map<string, Mate>()
let version = 0
let cam: Camera | null = null
let size = { w: 0, h: 0 }
let followed: string | null = null
let chasing = false
let pull = { x: 0, y: 0 } // how fast the view follows
let frame = 0
let then = 0
let walked: { m: Mate; plan: { r: Rect; at: number }[]; from: number; goal?: Point } | null = null // what the next change of the canvas belongs to
const heard = new Set<() => void>()
const emit = () => (version++, heard.forEach((f) => f()))
const wake = () => void (frame ||= requestAnimationFrame(tick))

/** For the view not to go anywhere else by itself. */
export const following = () => !!followed && !!cam

const same = (r: Rect) => `${Math.round(r.x)} ${Math.round(r.y)} ${Math.round(r.w)} ${Math.round(r.h)}`
const left = (m: Mate) => Math.max(0, (m.path.at(-1)?.at ?? (m.leg ? m.leg.t0 + m.leg.ms : 0)) - performance.now())
const later = (m: Mate, ms: number, f: () => void) => void m.timers.push(setTimeout(f, ms))

export function hear(c: Cursor) {
  let m = mates.get(c.id)
  if (c.gone) {
    if (!m) return
    const gone = m
    // What it was still going over is seen first, then it fades.
    return later(gone, left(gone) + 1000, () => ((gone.out = true), emit(), later(gone, 450, () => remove(gone.id))))
  }
  const now = performance.now()
  if (!m) mates.set(c.id, (m = { id: c.id, name: c.name, color: c.color, does: '', says: c.does ?? '', path: [], last: 0, wide: 0, timers: [] }))
  const mate = m
  m.timers.splice(0).forEach(clearTimeout)
  Object.assign(m, { name: c.name, color: c.color, does: c.does ?? m.does, last: now, out: false })
  if (c.to?.length) {
    // While it writes in a frame it is at the last word, not at the corner.
    const r = c.to[0]
    if (c.mark || c.to.length > 1 || m.does !== 'Designing') (m.pen = undefined), go(m, c.to, !!c.mark, now)
    else if (m.pen !== same(r)) pen(m.id, r, Math.min(r.w * 0.2, 60), Math.min(r.h * 0.1, 40))
  }
  // It says what it does until that is over, and only then that it thinks.
  const rests = () => mate.says !== mate.does && ((mate.says = mate.does), emit())
  if (QUIET.test(m.does)) later(m, left(m) + HOLDS, rests)
  else m.says = m.does
  later(m, Math.max(RESTS, left(m) + 800), () => QUIET.test(mate.does) || ((mate.says = 'Thinking'), emit()))
  emit()
  wake()
}

function go(m: Mate, to: Rect[], made: boolean, now: number) {
  const reading = LOOKS.test(m.does)
  const how = reading ? 'reading' : m.does === 'Drawing' ? 'drawing' : undefined
  enter(m, to)
  const k = cam?.k ?? 1
  const from = m.at ? where(m, now).p : tip(to[0])
  const first = pace(to, 0, how)[0].r
  const plan = pace(to, timeFor(Math.hypot(tip(first).x - from.x, tip(first).y - from.y) * k), how)
  send(m, walk(plan, tip, now, reading))
  m.over = to.length > 1 ? bounds(to)! : undefined
  m.taps = made
  if (made) walked = { m, plan, from: now, goal: m.goal }
}
/** New places to go, from wherever it is now. What it was on the way to is dropped. */
function send(m: Mate, path: Stop[], straight = false) {
  Object.assign(m, { path, straight, goal: path.at(-1) })
  if (calm() && m.goal) Object.assign(m, { at: still({ x: m.goal.x, y: m.goal.y }), leg: undefined, path: [] })
  wake()
}

/**
 * A change of an agent is here. Says when its cursor is at each thing, and carries what it moved there. Nothing when no cursor shows it.
 * go is called once the page has drawn the change.
 */
export function arrivals(was: Doc | undefined, doc: Doc, touched: string[]): { color: string; at: (id: string) => number; go?: () => void } | null {
  const w = walked
  walked = null
  const now = performance.now()
  if (!w || !cam || now - w.from > 400) return null
  if (calm()) return { color: w.m.color, at: () => 0 }
  const items = new Map(doc.items.map((i) => [i.id, i]))
  const before = new Map(was?.items.map((i) => [i.id, i]))
  const at = (id: string): number => {
    const i = items.get(id)
    if (i) return timeAt(w.plan, i)
    // An arrow comes with the later of its two ends.
    const a = doc.arrows.find((a) => a.id === id)
    const ends = [a?.from, a?.to].flatMap((e) => (typeof e === 'string' && touched.includes(e) ? at(e) : []))
    return ends.length ? Math.max(...ends) + 60 : w.plan[0].at
  }
  const things = touched.flatMap((id) => items.get(id) ?? [])
  const moved = things.filter((i) => before.has(i.id) && Math.hypot(i.x - before.get(i.id)!.x, i.y - before.get(i.id)!.y) * cam!.k > 6)
  const carries = moved.length && moved.length === things.length && moved.length <= MANY
  return { color: w.m.color, at, go: () => (carries ? carry(w.m, moved, before, doc) : together(w, doc, touched)) }
}

/** On a busy computer it can take long until what is new starts to show. The cursor waits for that at the first thing, and does not run ahead. */
function together({ m, plan, from, goal }: NonNullable<typeof walked>, doc: Doc, touched: string[]) {
  const els = [...document.querySelectorAll('.world > .item')].filter((e) => touched.includes((e as HTMLElement).dataset.id!))
  const shows = els.flatMap((e) => e.getAnimations({ subtree: true })).find((a) => a.pending)
  // It may be at something else already.
  if (!shows || calm() || m.goal !== goal) return
  m.path = m.path.filter((s) => s.at <= from + plan[0].at + 1)
  const on = () => {
    if (!cam || !m.at || m.goal !== goal || mates.get(m.id) !== m) return
    send(m, walk(plan, tip, Number(shows.startTime ?? performance.now())))
    refit(doc.items)
  }
  shows.ready.then(on, on)
}

/** It takes the things from where they were to where they are. They are there already: only the picture comes along with the cursor. */
function carry(m: Mate, moved: Item[], before: Map<string, Item>, doc: Doc) {
  if (!cam || calm()) return
  const now = performance.now()
  const [was, is] = [before.get(moved[0].id)!, moved[0]]
  const [a, b] = [tip(was), tip(is)]
  const p = where(m, now).p
  const lead = Math.min(200, timeFor(Math.hypot(a.x - p.x, a.y - p.y) * cam.k))
  const ids = new Set(moved.map((i) => i.id))
  m.over = undefined
  m.taps = false
  m.says = m.does = 'Moving'
  send(m, [{ ...a, at: now + lead, ms: lead }, { ...b, at: now + lead + CARRY, ms: CARRY }], true)
  // The same least jerk as the cursor, as steps.
  const ease = `linear(${Array.from({ length: 21 }, (_, i) => i / 20).map((u) => (10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5).toFixed(4)).join()})`
  const lines = new Set(doc.arrows.filter((a) => [a.from, a.to].some((e) => typeof e === 'string' && ids.has(e))).map((a) => a.id))
  for (const el of document.querySelectorAll<HTMLElement | SVGElement>('.world > .item, .world .arrow')) {
    const id = el.dataset.id ?? ''
    // An arrow is drawn to where the thing will be, so it waits for it.
    if (lines.has(id)) el.animate([{ opacity: 0.1 }, { opacity: 0.1, offset: 0.6 }, { opacity: 1 }], { id: 'carry', duration: lead + CARRY })
    if (!ids.has(id)) continue
    const [o, n] = [before.get(id)!, moved.find((i) => i.id === id)!]
    // Still on its way from the move before: it goes on from there.
    const [x = 0, y = 0] = getComputedStyle(el).translate.split(' ').map((v) => parseFloat(v) || 0)
    el.getAnimations().forEach((a) => a.id === 'carry' && a.cancel())
    el.animate([{ translate: `${o.x - n.x + x}px ${o.y - n.y + y}px` }, { translate: '0px 0px' }], { id: 'carry', duration: CARRY, delay: lead, easing: ease, fill: 'backwards' })
  }
}
/** Whoever takes hold of the canvas gets things where they are. */
const settled = () => document.getAnimations().forEach((a) => a.id === 'carry' && a.cancel())

/** The last words of a frame that is being written, in the frame's own pixels. */
export function pen(id: string, item: Rect, x: number, y: number) {
  const m = mates.get(id)
  if (!m || !cam || m.taps && m.path.length) return
  enter(m, [item])
  m.pen = same(item)
  const to = { x: item.x + Math.min(item.w - 6, Math.max(6, x + 3)), y: item.y + Math.min(item.h - 6, Math.max(6, y - 4)) }
  const far = Math.hypot(to.x - (m.goal?.x ?? Infinity), to.y - (m.goal?.y ?? Infinity)) * cam.k
  if (far < 4) return
  const now = performance.now()
  const p = where(m, now).p
  const ms = Math.max(180, timeFor(Math.hypot(to.x - p.x, to.y - p.y) * cam.k))
  m.over = undefined
  m.taps = false
  send(m, [{ ...to, at: now + ms, ms }])
}

/** A new state. A note is as tall as its words, which the page only knows once it is drawn: the cursor goes along to its edge. */
export function refit(items: Item[]) {
  const now = performance.now()
  for (const m of mates.values()) {
    const fit = (s: Point & { r?: Rect }) => {
      const i = s.r && items.find((i) => i.x === s.r!.x && i.y === s.r!.y && i.w === s.r!.w && Math.abs(i.h - s.r!.h) > 2)
      if (i) Object.assign(s, tip(i), { r: { x: i.x, y: i.y, w: i.w, h: i.h } })
      return !!i
    }
    for (const s of m.path) fit(s)
    if (!m.goal || m.path.length || !fit(m.goal)) continue
    const p = m.at && where(m, now).p
    if (p) send(m, [{ ...m.goal, at: now + 180, ms: 180 }])
  }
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
  followed = walked = null
  emit()
}

/** At the lower right of what it works on, so near the edge that the name hangs outside of it. */
const tip = (r: Rect): Point => ({ x: r.x + r.w - Math.min(r.w * 0.18, 34), y: r.y + r.h - Math.min(r.h * 0.12, 5) })
const where = (m: Mate, now: number): Motion => (m.leg ? motion(m.leg, now) : m.at!)

/** One that is new comes in from beside its first thing. One that only thinks comes up from the chat. */
function enter(m: Mate, to?: Rect[]) {
  if (m.at || !cam) return
  if (to) {
    const p = tip(to.length > 1 ? pace(to, 0)[0].r : to[0])
    return void (m.at = still({ x: p.x + 46 / cam.k, y: p.y + 60 / cam.k }))
  }
  const v = cam.view()
  const n = [...mates.keys()].indexOf(m.id)
  const p = { x: v.x + v.w * 0.5 + (n * 110) / cam.k, y: v.y + v.h * 0.62 + (n * 30) / cam.k }
  m.at = still({ x: p.x - 30 / cam.k, y: v.y + v.h })
  const now = performance.now()
  send(m, [{ ...p, at: now + 560, ms: 560 }])
}

function tick(now: number) {
  frame = 0
  if (!cam) return
  const dt = Math.min(50, Math.max(4, now - then))
  then = now
  let more = false
  for (const m of mates.values()) {
    enter(m)
    if (!m.at) continue
    while (m.path.length && now >= m.path[0].at - m.path[0].ms) {
      const to = m.path.shift()!
      // Late by a slow frame, it hurries, but never jumps.
      m.leg = reach(where(m, now), to, now, Math.max(90, to.at - now), m.straight)
    }
    if (m.leg) {
      m.at = motion(m.leg, now)
      if (now >= m.leg.t0 + m.leg.ms) {
        m.leg = undefined
        m.at = still(m.at.p)
        if (m.taps) m.el?.querySelector('svg')?.animate([{ scale: 1 }, { scale: 0.8 }, { scale: 1 }], { duration: 190, easing: 'ease-out' })
      }
    }
    if (m.leg || m.path.length) more = true
  }
  chase(dt)
  place()
  if (more || chasing || (followed && cam.heading)) wake()
}

/** While one is followed, the view moves along once it leaves the middle. A walk over many things is seen from one place. */
function chase(dt: number) {
  const m = followed ? mates.get(followed) : undefined
  if (!cam || !m?.goal || cam.heading) return void ((chasing = false), (pull = { x: 0, y: 0 }))
  const v = cam.view()
  const o = m.over
  const to = !(m.leg || m.path.length) ? m.goal : o && o.w < v.w * 0.8 && o.h < v.h * 0.8 ? { x: o.x + o.w / 2, y: o.y + o.h / 2 } : m.leg ? { x: m.at!.p.x, y: m.at!.p.y } : m.goal
  const [x, y] = [v.x + v.w / 2, v.y + v.h / 2]
  if (Math.abs(to.x - x) > v.w * 0.24 || Math.abs(to.y - y) > v.h * 0.24) chasing = true
  if (!chasing) return
  const ms = calm() ? 1 : 700
  const [[nx, vx], [ny, vy]] = [trail(x, pull.x, to.x, dt, ms), trail(y, pull.y, to.y, dt, ms)]
  cam.x += nx - x
  cam.y += ny - y
  pull = { x: vx, y: vy }
  if (Math.hypot(to.x - nx, to.y - ny) * cam.k < 1 && Math.hypot(vx, vy) * cam.k < 0.02) (chasing = false), (pull = { x: 0, y: 0 })
  cam.apply()
}

const TAG = { x: 12, y: 17, h: 22 }

/** Called whenever the camera or a cursor has moved. */
export function place() {
  if (!cam || !mates.size) return
  const now = performance.now()
  const { l, t, r, b } = cam.inset
  const low = size.h - b - (size.w <= 760 ? 56 : 0) // the tools are at the bottom of a phone
  const [lo, hi] = [{ x: l + 8, y: t + 8 }, { x: size.w - r - 8, y: low - 8 }]
  const names: Rect[] = []
  let stacked = 0
  for (const m of mates.values()) {
    if (!m.el || !m.edge || !m.tag) continue
    enter(m)
    if (!m.at) continue
    const p = where(m, now).p
    const s = cam.toScreen(p.x, p.y)
    const away = s.x < 0 || s.y < 0 || s.x > size.w - 4 || s.y > size.h - 4
    m.el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`
    if (!away) {
      // The name changes sides at the edges, and not back and forth on the line.
      m.flip = s.x + TAG.x + m.wide > size.w - r - (m.flip ? 32 : 4) && s.x > m.wide
      m.up = s.y + TAG.y + TAG.h > low - (m.up ? 24 : 0) && s.y > TAG.h * 2
      const at = { x: m.flip ? -m.wide : TAG.x, y: m.up ? -TAG.h - 6 : TAG.y }
      const hits = () => names.find((n) => s.x + at.x < n.x + n.w + 3 && n.x < s.x + at.x + m.wide + 3 && s.y + at.y < n.y + n.h + 3 && n.y < s.y + at.y + TAG.h + 3)
      // Two at the same thing: the second name goes under the first.
      for (let n = hits(), i = 0; n && i < 8; n = hits(), i++) at.y = m.up ? n.y - s.y - TAG.h - 4 : n.y + n.h + 4 - s.y
      names.push({ x: s.x + at.x, y: s.y + at.y, w: m.wide, h: TAG.h })
      const to = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`
      if (m.tag.style.transform !== to) m.tag.style.transform = to
    } else {
      const at = { x: Math.min(hi.x, Math.max(lo.x, s.x)), y: Math.min(hi.y, Math.max(lo.y, s.y)) }
      // It hangs inwards from whichever edge it is on.
      const part = { x: ((at.x - lo.x) / Math.max(1, hi.x - lo.x)) * 100, y: ((at.y - lo.y) / Math.max(1, hi.y - lo.y)) * 100 }
      m.edge.style.transform = `translate3d(${at.x}px, ${at.y + (part.y < 50 ? stacked : -stacked)}px, 0) translate(${-part.x}%, ${-part.y}%)`
      ;(m.edge.firstElementChild as HTMLElement).style.transform = `rotate(${Math.atan2(s.y - at.y, s.x - at.x) + Math.PI / 2}rad)`
      stacked += 28
    }
    m.el.classList.toggle('mate-away', away)
    m.edge.classList.toggle('mate-away', away)
  }
}

/** To where it is, at a size that can be read. */
function goTo(m: Mate) {
  const to = m.goal ?? m.at?.p
  if (!cam || !to) return
  const v = cam.view()
  const k = Math.min(1.1, Math.max(0.6, cam.k))
  const [w, h] = [(v.w * cam.k) / k, (v.h * cam.k) / k]
  cam.fly({ x: to.x - w / 2, y: to.y - h / 2, w, h }, 0, k)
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
    addEventListener('pointerdown', settled, true)
    return () => (ro.disconnect(), removeEventListener('pointerdown', settled, true), (followed = null), (cam = null), cancelAnimationFrame(frame), void (frame = 0))
  }, [camera])
  useLayoutEffect(() => {
    for (const m of mates.values()) m.wide = m.tag?.offsetWidth ?? 0
    place()
  })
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
  return (
    <div className="mates" ref={box}>
      {[...mates.values()].map((m) => {
        const does = m.says
        const kind = QUIET.test(does) ? 'mate-rest' : LOOKS.test(does) ? 'mate-looks' : ''
        const color = { '--c': `var(--c-${m.color})` } as React.CSSProperties
        return (
          <Fragment key={m.id}>
            <div className={`mate ${m.out ? 'mate-out' : ''} ${m.id === followed ? 'mate-led' : ''} ${kind}`} style={color} ref={(el) => void (m.el = el)} data-mate={m.name}>
              <div className="mate-body">
                <svg viewBox="0 0 16 21" width="16" height="21" aria-hidden><path d="M1 1.2V17.4L5.3 13.4L8 19.6L11.4 18.1L8.7 12.1H14.6Z" /></svg>
                <button className="ui mate-tag" ref={(el) => void (m.tag = el)} title={`Follow ${m.name}`} aria-pressed={m.id === followed} onClick={() => { if (m.id === followed) return stop(); followed = m.id; goTo(m); emit() }}><b>{m.name}</b><span>{does}</span>{kind === 'mate-rest' && <i key={m.last} />}</button>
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
