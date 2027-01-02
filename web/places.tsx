import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, ChevronRight, X } from 'lucide-react'
import { nameOf, spotOf, type Area } from '../src/areas.ts'
import { inside } from '../src/geometry.ts'
import type { Item } from '../src/types.ts'
import type { Camera, Rect } from './camera.ts'

export type View = { x: number; y: number; k: number }
export type Saved = View & { name: string }

/** The part of the canvas in the middle of the view. */
export function placeAt(list: Area[], v: Rect): { area?: Area; section?: Item } {
  const c = { x: v.x + v.w / 2, y: v.y + v.h / 2, w: 0, h: 0 }
  const seen = (r: Rect) => Math.max(0, Math.min(v.x + v.w, r.x + r.w) - Math.max(v.x, r.x)) * Math.max(0, Math.min(v.y + v.h, r.y + r.h) - Math.max(v.y, r.y))
  const named = list.filter((a) => a.name)
  const on = named.filter((a) => seen(a) > 0)
  // Seeing several at once means being above them all.
  if (on.filter((a) => seen(a) > 0.6 * a.w * a.h).length > 1) return {}
  const area = on.find((a) => inside(a, c)) ?? on.toSorted((a, b) => seen(b) - seen(a))[0]
  const sections = (area ? area.sections : list.flatMap((a) => a.sections)).filter((s) => seen(s) > 0.3 * v.w * v.h || (inside(s, c) && seen(s) > 0.6 * s.w * s.h))
  return { area, section: sections.find((s) => inside(s, c)) ?? sections[0] }
}

const KIND: Partial<Record<Item['type'], string>> = { html: 'frame', web: 'page', x: 'post', linkedin: 'post', youtube: 'video', docx: 'document', pdf: 'PDF', text: '', shape: '' }

type Props = {
  list: Area[]; items: Item[]; saved: Saved[]; at: { area?: string; section?: string }; onGo: (r: Rect) => void
  onView: (v: View) => void; onSave: () => void; onForget: (n: number) => void; onClose: () => void
  picture: (size: { w: number; h: number }, hint: Rect | null) => React.ReactNode // the small map, above the list
}

/** A table of contents that writes itself. */
export function MapPanel({ list, items, saved, at, onGo, onView, onSave, onForget, onClose, picture }: Props) {
  const [shut, setShut] = useState<Record<string, boolean>>({})
  const box = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  const [hint, setHint] = useState<Rect | null>(null) // what the pointer or the keyboard is on, shown in the picture
  const show = (r: Rect) => ({ onPointerEnter: () => setHint(r), onPointerLeave: () => setHint(null), onFocus: () => setHint(r), onBlur: () => setHint(null) })
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setRoom({ w: Math.floor(e.contentRect.width) - 16, h: Math.round(Math.max(110, Math.min(200, e.contentRect.height * 0.34))) }))
    ro.observe(root.current!)
    return () => ro.disconnect()
  }, [])
  useEffect(() => void box.current?.querySelector('.now')?.scrollIntoView({ block: 'nearest' }), [at.area, at.section])
  useEffect(() => {
    const el = root.current
    if (!el) return
    const now = el.querySelector<HTMLElement>('.now')
    ;(now?.matches('button') ? now : now?.querySelector<HTMLElement>('button:not(.icon)') ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true })
  }, [])
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return e.stopPropagation(), e.preventDefault(), void onClose()
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const buttons = [...root.current!.querySelectorAll<HTMLButtonElement>('button')]
    if (!buttons.length) return
    e.preventDefault()
    e.stopPropagation()
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
    buttons[e.key === 'ArrowDown' ? (i + 1) % buttons.length : (i <= 0 ? buttons.length : i) - 1].focus()
  }
  const loose = (i: Item) => <li key={i.id}><button {...show(i)} onClick={() => onGo(i)}><span>{nameOf(i)}</span><small>{KIND[i.type] ?? i.type}</small></button></li>
  return (
    <aside className="ui map" aria-label="Map of this canvas" ref={root} onKeyDown={keys}>
      <header><h2>Map</h2><button className="icon" aria-label="Close map" onClick={onClose}><X /></button></header>
      {room && picture(room, hint)}
      <div ref={box}>
          <>
            {!!saved.length && <ul className="saved">{saved.map((s, k) => <li key={k}><button onClick={() => onView(s)}><Bookmark aria-hidden /><span>{s.name}</span></button><button className="icon" aria-label={`Forget ${s.name}`} onClick={() => onForget(k)}><X /></button></li>)}</ul>}
            {list.map((a, k) => {
              const here = at.area === (a.id || 'other')
              const open = a.name ? !(shut[a.id] ?? (!here && list.length > 3)) : true
              return (
                <section key={a.id || 'other'}>
                  {a.name && (
                    <h3 className={here && !at.section ? 'now' : ''}>
                      {!!(a.sections.length + a.rest.length) && <button className="icon" aria-label={open ? `Fold ${a.name}` : `Unfold ${a.name}`} aria-expanded={open} onClick={() => setShut({ ...shut, [a.id]: open })}><ChevronRight /></button>}
                      <button {...show(a)} onClick={() => onGo(spotOf(a))}><span>{a.name}</span>{k < 9 && <kbd>{k + 1}</kbd>}</button>
                    </h3>
                  )}
                  {open && <ul>{a.sections.map((s) => <li key={s.id}><button {...show(s)} className={at.section === s.id ? 'now' : ''} onClick={() => onGo(s)}><i className="dye" style={{ '--c': `var(--c-${s.color || 'gray'})` } as React.CSSProperties} /><span>{s.title || 'Section'}</span></button></li>)}{(a.sections.length || a.rest.some((i) => i.type !== 'shape') ? a.rest.filter((i) => i.type !== 'shape') : a.rest).slice(0, 60).map(loose)}</ul>}
                </section>
              )
            })}
            {!items.length && <p>Headings and sections you add show up here.</p>}
          </>
      </div>
      <footer><button onClick={onSave}><Bookmark />Save this view</button></footer>
    </aside>
  )
}

/** From far away boxes are too small to read, so the names of places take over. */
export function Signs({ list, cam, refresh, onGo }: { list: Area[]; cam: Camera; refresh: React.RefObject<() => void>; onGo: (r: Rect) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const ground = useRef<HTMLDivElement>(null)
  const signs = useMemo(() => [...list.filter((a) => a.name).map((a) => ({ id: a.id, name: a.name, r: a as Rect, to: spotOf(a), big: true })), ...list.flatMap((a) => a.sections.map((s) => ({ id: s.id, name: s.title || 'Section', r: s as Rect, to: s as Rect, big: false })))], [list])
  const many = list.filter((a) => a.name).length > 1
  const place = () => {
    const el = box.current
    if (!el) return
    const far = cam.k < 0.3
    el.hidden = !far
    ground.current!.hidden = !far || !many
    cam.world?.classList.toggle('far', far)
    cam.world?.classList.toggle('coarse', cam.k < 0.2)
    cam.world?.classList.toggle('faint', cam.k < 0.11)
    if (!far) return
    const taken: { x: number; y: number; w: number; h: number }[] = []
    const [W, H] = [innerWidth, innerHeight]
    let g = 0
    signs.forEach((s, n) => {
      const b = el.children[n] as HTMLElement
      const p = cam.toScreen(s.r.x, s.r.y)
      const [w, h] = [s.r.w * cam.k, s.r.h * cam.k]
      // Rows close together leave little room, and a name should not cover the row above.
      const above = s.big ? Math.min(...signs.filter((o) => o.big && o !== s && o.r.y + o.r.h <= s.r.y && o.r.x < s.r.x + s.r.w && o.r.x + o.r.w > s.r.x).map((o) => (s.r.y - o.r.y - o.r.h) * cam.k)) : 99
      const pad = Math.min(14, Math.max(3, above * 0.18))
      if (s.big && many) {
        const f = ground.current!.children[g++] as HTMLElement
        f.style.cssText = `transform:translate(${p.x - pad}px,${p.y - pad}px);width:${w + pad * 2}px;height:${h + pad * 2}px`
      }
      const tight = above < 58
      const tall = s.big && !tight ? 30 : 20
      b.classList.toggle('tight', tight)
      const full = s.name.length * (s.big && !tight ? 11.5 : 7.4) + 16
      let room = s.big ? Math.max(w + 28, full) : w
      // Names may run past their area, unless that would cover the next one.
      if (s.big && signs.some((o) => o.big && o !== s && Math.abs((o.r.y - s.r.y) * cam.k) < 30 && o.r.x > s.r.x && (o.r.x - s.r.x) * cam.k < room + 8)) room = Math.max(w + 14, 90)
      const wide = Math.min(room, full)
      const at = { x: s.big ? p.x - pad : p.x, y: s.big ? p.y - pad - tall : p.y - tall, w: wide, h: tall }
      const show = p.x < W && p.y < H && p.x + w > 0 && p.y + h > 0 && (s.big || w > 56) && !taken.some((t) => t.x < at.x + at.w && t.x + t.w > at.x && t.y < at.y + at.h && t.y + t.h > at.y)
      b.style.cssText = show ? `transform:translate(${Math.round(at.x)}px,${Math.round(at.y)}px);max-width:${room}px` : 'display:none'
      if (show) taken.push(at)
    })
  }
  refresh.current = place
  useLayoutEffect(place)
  // While presenting there are no signs, so the boxes need their words back.
  useLayoutEffect(() => () => (cam.world?.classList.remove('far', 'coarse', 'faint'), void (refresh.current = () => {})), [cam, refresh])
  return (
    <>
      <div className="grounds" ref={ground} aria-hidden>{many && signs.filter((s) => s.big).map((s) => <i key={s.id} />)}</div>
      <div className="signs" ref={box}>{signs.map((s) => <button key={s.id} className={`ui ${s.big ? 'big' : ''}`} tabIndex={-1} onClick={() => onGo(s.to)}>{s.name}</button>)}</div>
    </>
  )
}
