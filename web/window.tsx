// A section of another canvas, live on this one. To look at only: a click leads to the original.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AppWindow } from 'lucide-react'
import { arriving } from '../src/live.ts'
import { route } from '../src/geometry.ts'
import type { Item } from '../src/types.ts'
import type { View } from '../src/window.ts'
import type { Where } from './api.ts'
import { ArrowLabel, ArrowView } from './shapes.tsx'
import { pretty } from './util.ts'

/** Inside a window things are drawn, but never measured, used, or looked through again: two canvases may show each other. */
export const Shown = createContext(false)
export const useShown = () => useContext(Shown)
const EVERY = 2000

/** What was last seen at an address, so what was just looked at is there at once. */
export const seen = new Map<string, View>()
export function useView(url: string) {
  const [is, setIs] = useState<View | null | undefined>(() => seen.get(url))
  useEffect(() => {
    let [live, tag] = [true, '']
    const look = () => document.hidden && tag ? undefined : fetch(`${url}&tag=${tag}`).then((r) => (r.ok ? r.json() : undefined), () => undefined).then((r?: { view: View | null; same?: boolean }) => {
      if (!live || !r || r.same) return
      tag = r.view?.tag ?? ''
      r.view ? seen.set(url, r.view) : seen.delete(url)
      setIs(r.view)
    })
    look()
    const t = setInterval(look, EVERY)
    return () => ((live = false), clearInterval(t))
  }, [url])
  return is
}

type Draw = (i: Item, where: Where, v: string, got?: string) => ReactNode

/** The things of another canvas, drawn to be looked at. */
export function Scene({ is, where, draw, style }: { is: View; where: Where; draw: Draw; style: React.CSSProperties }) {
  const get = (id: string) => is.items.find((i) => i.id === id)
  const lines = is.arrows.flatMap((a) => { const r = route(a, get); return r ? [{ a, r }] : [] })
  const one = (i: Item) => draw(i, where, is.v[i.id] ?? '', i.type !== 'html' && i.text?.includes('{') ? JSON.stringify(arriving(is, is.lives, i.id)) : undefined)
  return (
    <Shown.Provider value>
      <div className="there" style={style}>
        {is.items.filter((i) => i.type === 'section').map(one)}
        <svg className="lines">{lines.map((x) => <ArrowView key={x.a.id} {...x} />)}</svg>
        <div className="labels">{lines.map((x) => <ArrowLabel key={x.a.id} {...x} />)}</div>
        {is.items.filter((i) => i.type !== 'section').map(one)}
      </div>
    </Shown.Provider>
  )
}

/** draw: how an item looks. Handed in, because items hold windows and windows hold items. */
export function Window({ to, where, w, draw, none }: { to: string; where: Where; w: number; draw: Draw; none: ReactNode }) {
  const is = useView(`/api/view?${new URLSearchParams({ ...where, to })}`)
  const there = useMemo(() => is && { project: where.project, canvas: is.canvas }, [where.project, is?.canvas])
  if (is === undefined) return <div className="window" data-card={to} />
  if (!is || !there) return none
  const k = w / is.box.w
  return (
    <div className="window" data-card={to}>
      <div className="pane" style={{ height: Math.round(is.box.h * k) }}>
        <Scene is={is} where={there} draw={draw} style={{ transform: `scale(${k}) translate(${-is.box.x}px, ${-is.box.y}px)` }} />
      </div>
      <footer><AppWindow aria-hidden /><b>{is.name}</b><span>{is.canvas === where.canvas ? 'on this canvas' : pretty(is.canvas)}</span></footer>
    </div>
  )
}
