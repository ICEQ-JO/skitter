// A box can hold a canvas. It shows it small, zooming into it takes you in, and zooming out brings you back.
import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Maximize2 } from 'lucide-react'
import { allAt, canHold, crosses, dives, enterAt, fitted, FULL, goIn, goOut, leaving, nearness, paneOf, roomOf, type Eye } from '../src/dive.ts'
import { inside as holds, type Rect } from '../src/geometry.ts'
import type { Doc, Item, State } from '../src/types.ts'
import { post, type Where } from './api.ts'
import type { Camera } from './camera.ts'
import { PACK } from './sent.ts'
import { Scene, seen, useView } from './window.tsx'

/** A canvas you went through, and the box you left it by. */
export type Step = { canvas: string; id: string; name: string }

const at = (project: string, canvas: string) => `/api/inner?${new URLSearchParams({ project, canvas })}`
const MOST_FRAMES = 4 // live pages cost something

/** The small picture in a box, and the sign that there is something inside. */
export function Inside({ item, where, draw }: { item: Item; where: Where; draw: (i: Item, where: Where, v: string, got?: string) => React.ReactNode }) {
  const is = useView(at(where.project, item.inner!))
  if (!is) return null
  const pane = paneOf(item)
  const f = fitted(pane, is.box)
  const frames = new Set(is.items.filter((i) => i.type === 'html').slice(0, MOST_FRAMES))
  return (
    <>
      <div className={`inner-pic ${is.items.length ? 'some' : ''}`} style={{ left: pane.x - item.x, top: pane.y - item.y, width: pane.w, height: pane.h }}>
        <Scene is={is} where={{ project: where.project, canvas: is.canvas }} draw={(i, ...a) => (i.type === 'html' && !frames.has(i) ? <div key={i.id} className="unlit" style={{ left: i.x, top: i.y, width: i.w, height: i.h }} /> : draw(i, ...a))}
          style={{ transform: `translate(${pane.w / 2}px, ${pane.h / 2}px) scale(${f.s}) translate(${-f.in.x}px, ${-f.in.y}px)` }} />
      </div>
      <button className="dive-sign" data-dive={item.id} title="Open inside" aria-label="Open inside" tabIndex={-1} onClick={() => dispatchEvent(new CustomEvent('skitter-dive', { detail: item.id }))}><Maximize2 aria-hidden /></button>
    </>
  )
}

/** Seen from outside, a box keeps its name where it stands once you are in, without drawing what it holds in turn. */
export function Held({ where, canvas }: { where: Where; canvas: string }) {
  return useView(at(where.project, canvas))?.items.length ? <div className="inner-pic some" /> : null
}

// ---------- going from one canvas to another ----------

type Coming = { spot: string } & ({ how: 'in'; eye: Eye; pane: Rect } | { how: 'out'; id: string; eye: Eye; inner: Rect } | { how: 'at'; id: string })
let coming: Coming | null = null
let landed: (() => void) | null = null
let after: (() => void) | null = null

/** The old picture stays until the new canvas is drawn, so nothing flashes in between. */
function travel(to: Where, path: Step[], arrive: Coming) {
  coming = arrive
  const change = () => new Promise<void>((done) => {
    landed = done
    location.hash = `${to.project}/${to.canvas}`
    history.replaceState({ dive: path }, '')
    setTimeout(done, 1500)
  })
  const then = () => (after?.(), (after = null))
  if (!document.startViewTransition) return void change().then(then)
  const t = document.startViewTransition(change)
  t.ready.catch(() => {})
  void t.finished.then(then, then)
}

// Working out the room looks at every arrow, too slow for every step of a zoom. The page gets a new doc with every change.
const rooms = new WeakMap<Doc, Rect>()
const roomNow = (doc: Doc) => rooms.get(doc) ?? (rooms.set(doc, roomOf(doc)), rooms.get(doc)!)

type Now = { where: Where; name: string; state: State | null; all: Item[]; free: boolean; itemAt: (p: { x: number; y: number }) => Item | undefined; refresh: () => void }

export function useDive(cam: Camera, world: React.RefObject<HTMLDivElement | null>, current: Now) {
  const now = useRef(current)
  now.current = current
  const [path] = useState<Step[]>(() => history.state?.dive ?? [])
  const out = useRef(leaving())
  const me = useRef({ zoomed: false, busy: false, since: performance.now(), towards: '', late: '', own: false })

  const view = () => cam.stage!.getBoundingClientRect()
  const spot = (canvas: string) => `${now.current.where.project}/${canvas}`
  const doc = (): Doc => now.current.state!.doc
  const find = (id: string) => doc().items.find((i) => i.id === id)
  const middle = () => { const b = view(); return cam.toWorld(b.left + b.width / 2, b.top + b.height / 2) }
  const on = (i: Item, p: { x: number; y: number }) => p.x >= i.x && p.y >= i.y && p.x <= i.x + i.w && p.y <= i.y + i.h

  /** Everything but what is inside fades as the box fills the window, so the change that follows cannot be seen. */
  const fade = (id: string, n: number) => {
    const w = world.current
    if (!w) return
    for (const el of w.querySelectorAll<HTMLElement>(':scope > [data-near]')) if (el.dataset.id !== id || !n) delete el.dataset.near, el.style.removeProperty('--near')
    const el = n ? w.querySelector<HTMLElement>(`:scope > [data-id="${CSS.escape(id)}"]`) : null
    if (el) el.dataset.near = '', el.style.setProperty('--near', String(n))
    w.toggleAttribute('data-approach', !!el)
    el ? w.style.setProperty('--approach', String(n)) : w.style.removeProperty('--approach')
  }

  /** How it looks from outside, to come back to by any way. */
  const frame = (i: Item, share: number) => ({ x: i.x + i.w / 2, y: i.y + i.h / 2, k: (share * enterAt(i, { w: view().width, h: view().height })) / FULL })

  const enter = (i: Item) => {
    const { where, name } = now.current
    me.current.busy = true
    cam.stop()
    fade(i.id, 1)
    const eye = { x: cam.x, y: cam.y, k: cam.k }
    localStorage.setItem(`skitter-view:${where.project}/${where.canvas}`, JSON.stringify(frame(i, 0.55)))
    travel({ project: where.project, canvas: i.inner! }, [...path, { canvas: where.canvas, id: i.id, name }], { spot: spot(i.inner!), how: 'in', eye, pane: paneOf(i) })
  }

  /** Back out, or back to any canvas on the path. */
  const back = (n = path.length - 1, eye?: Eye) => {
    const { where, state } = now.current
    const to = path[n]
    if (!to || me.current.busy) return
    me.current.busy = true
    cam.stop()
    // What is left is what the box shows, so it is there the moment we arrive.
    const items = doc().items.filter((i) => i.type !== 'mark')
    const inner = roomOf(doc())
    seen.set(at(where.project, where.canvas), { canvas: where.canvas, id: '', name: where.canvas, box: inner, items, arrows: doc().arrows, v: state!.v, lives: {}, tag: '' })
    travel({ project: where.project, canvas: to.canvas }, path.slice(0, n), eye && n === path.length - 1 ? { spot: spot(to.canvas), how: 'out', id: to.id, eye, inner } : { spot: spot(to.canvas), how: 'at', id: to.id })
  }

  const zoomed = (px: number, py: number, f: number) => {
    const m = me.current
    const { free, itemAt, state, all } = now.current
    m.zoomed = true
    if (!free || m.busy || !state || !cam.stage) return
    const b = view()
    // The room of a full canvas takes a while to work out, and only someone inside one needs it.
    const leave = path.length > 0 && out.current(f, cam.k, allAt(roomNow(doc()), { w: b.width, h: b.height }), performance.now())
    const landing = performance.now() - m.since < 500
    if (!landing) m.own = true
    if (leave && !landing) return queueMicrotask(() => back(undefined, { x: cam.x, y: cam.y, k: cam.k }))
    const i = itemAt(cam.toWorld(px, py))
    // A section with things on this canvas is zoomed into for those, not for what it holds.
    const holding = i?.inner && i.inner !== now.current.where.canvas && canHold(i) && !(i.type === 'section' && all.some((o) => o !== i && holds(i, o)))
    if (!i || !holding || f <= 1) return (m.late = ''), fade('', 0)
    const full = enterAt(i, { w: b.width, h: b.height })
    const central = on(i, middle())
    m.towards = i.id
    // On a slow computer the picture may come after they crossed the line, and towards a corner the middle does. Then the next step goes in.
    if (crosses(f, cam.k, full)) m.late = i.id
    if (landing || !seen.get(at(now.current.where.project, i.inner!))?.items.length) return fade('', 0)
    if (dives({ f, k: cam.k, at: full, middle: central, late: m.late === i.id })) return (m.busy = true), queueMicrotask(() => enter(i))
    fade(i.id, central && cam.k < full ? nearness(cam.k, full) : 0)
  }
  /** Anything else that moves the view ends the approach. */
  const changed = () => {
    if (!me.current.zoomed && !me.current.busy && me.current.towards) (me.current.towards = me.current.late = ''), fade('', 0)
    me.current.zoomed = false
  }

  /** From the menu or the sign: make the canvas if there is none, go close, and in. */
  const open = async (i: Item) => {
    const { where, refresh } = now.current
    if (me.current.busy || !canHold(i)) return
    me.current.busy = true
    const r = await post<{ canvas: string }>('inside', { ...where, id: i.id })
    if (!r) return void (me.current.busy = false)
    // A box copied into its own canvas holds the canvas it is on. There is nowhere to go.
    if (r.canvas === where.canvas) return void (me.current.busy = false)
    refresh()
    cam.to(frame(i, FULL))
    while (cam.heading) await new Promise((done) => setTimeout(done, 30))
    enter({ ...i, inner: r.canvas })
  }

  /** The canvas is drawn. Put the eye where it was, so it looks the same, then settle. */
  const arrive = () => {
    const c = coming
    const { where } = now.current
    if (!c || c.spot !== `${where.project}/${where.canvas}`) return
    coming = null
    me.current.since = performance.now()
    let eye: Eye | undefined
    if (c.how === 'in') {
      const inner = roomOf(doc())
      eye = goIn(c.eye, c.pane, inner)
      // Then what is inside comes to the middle, unless they are zooming on by themselves already.
      after = () => void (me.current.own || cam.fly(inner, 56, 1.25))
    } else {
      const i = find(c.id)
      if (i && c.how === 'at') eye = frame(i, 0.55)
      if (i && c.how === 'out') {
        const e = goOut(c.eye, paneOf(i), c.inner)
        // The ceiling stays under the line that goes in. Any lower, and the change would be seen as a jump.
        const [low, high] = [frame(i, 0.25).k, frame(i, 0.9).k]
        // Still on the box, however far they had wandered inside.
        eye = { x: Math.max(i.x, Math.min(i.x + i.w, e.x)), y: Math.max(i.y, Math.min(i.y + i.h, e.y)), k: Math.max(low, Math.min(high, e.k)) }
      }
    }
    if (eye) Object.assign(cam, eye), cam.apply()
    me.current.since = performance.now()
    landed?.()
  }

  const opened = useRef(open)
  opened.current = open
  useEffect(() => {
    const hear = (e: Event) => {
      const i = now.current.state?.doc.items.find((x) => x.id === (e as CustomEvent<string>).detail)
      if (i) void opened.current(i)
    }
    addEventListener('skitter-dive', hear)
    return () => removeEventListener('skitter-dive', hear)
  }, [])

  return { path, open, back, arrive, zoomed, changed, busy: () => me.current.busy }
}

/** Shop › Payments, in front of where you are. Each leads back to it. */
export function Crumbs({ path, onGo }: { path: Step[]; onGo: (n: number) => void }) {
  if (!path.length || PACK) return null
  // A long way in shows its start and its end.
  const list = path.map((s, n) => ({ ...s, n })).filter((s) => path.length <= 3 || s.n === 0 || s.n >= path.length - 2)
  return (
    <nav className="crumbs" aria-label="The way you came">
      {list.map((s, k) => (
        <span key={s.n}>
          {k > 0 && s.n - list[k - 1].n > 1 && <i aria-hidden>…</i>}
          <button onClick={() => onGo(s.n)}>{s.name}</button>
          <ChevronRight aria-hidden />
        </span>
      ))}
    </nav>
  )
}
