// What the server says while a canvas is open: every change, what agents are writing right now, and whether it is still there.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Lives } from '../src/live.ts'
import type { Draft, Item, Push, State } from '../src/types.ts'
import type { Where } from './api.ts'
import { bounds, type Camera } from './camera.ts'
import { arrivals, forget, hear as hearCursor, refit } from './cursors.tsx'
import { forgetMates, hearMate } from './minimap.tsx'
import { listen } from './tabs.ts'

type Board = {
  free: () => boolean // the person is not busy, so the view may go where the agent works
  fit: (ids?: string[]) => void
  lives: (lives: Lives, from: string) => void
  arrived: (all: Set<string>) => void // a new state is here, with these things on it
}

/** Who changed a thing, how many milliseconds until its cursor is there, and when that is over. */
type Come = { color: string; at: number; until: number }
const AFTER = 1900 // milliseconds an outline stays

/** latest is the newest state, also in the moment before the page has drawn it. */
export function useUpdates(where: Where, cam: Camera, on: Board) {
  const [state, setState] = useState<State | null>(null)
  const [gone, setGone] = useState(false)
  const [silent, setSilent] = useState(false)
  const latest = useRef(state)
  latest.current = state
  const [flash, setFlash] = useState<string[]>([])
  const [born, setBorn] = useState<string[]>([])
  const [come, setCome] = useState<Record<string, Come>>({})
  const coming = useRef(come)
  const drawn = useRef<(() => void) | undefined>(undefined)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}) // what each agent is writing right now
  const drafted = useRef<Record<string, Draft>>({})
  const made = useRef(new Set<string>()) // everything agents touched since the last one finished
  const [ticked, setTicked] = useState<Item[]>([]) // marks the agent just finished
  const board = useRef(on)
  board.current = on

  useEffect(() => {
    let quiet: ReturnType<typeof setTimeout> | undefined
    const calm = () => (clearTimeout(quiet), (quiet = undefined), setSilent(false))
    const hear = (m: MessageEvent) => {
      const p: Push = JSON.parse(m.data)
      if ('lives' in p) return board.current.lives(p.lives, p.from)
      if ('cursor' in p) return hearCursor(p.cursor), hearMate(p.cursor)
      if ('draft' in p) {
        const { chat, items } = p.draft
        const old = drafted.current[chat]
        const known = new Set(old?.items.map((i) => i.id))
        // The one before stays until the real frame behind it has loaded.
        const kept = old?.items.filter((i) => i.type === 'html' && latest.current?.doc.items.some((o) => o.id === i.id) && !items.some((o) => o.id === i.id)) ?? []
        drafted.current = { ...drafted.current, [chat]: { ...p.draft, items: [...kept, ...items], html: { ...old?.html, ...p.draft.html } } }
        setDrafts(drafted.current)
        // Look at it from the first moment, unless the person is busy elsewhere.
        const r = bounds(items)
        const v = cam.view()
        const seen = r && r.x >= v.x && r.y >= v.y && r.x + r.w <= v.x + v.w && r.y + r.h <= v.y + v.h
        if (r && (!seen || items.some((i) => i.type === 'html' && !known.has(i.id))) && board.current.free()) requestAnimationFrame(() => cam.fly(r, 56, 1.25))
        return
      }
      if ('chat' in p) {
        // Done: step back and show all of it, unless the person has gone to look at something.
        const was = latest.current?.chats.find((c) => c.id === p.chat.id)?.busy
        if (was && !p.chat.busy && made.current.size) {
          const ids = [...made.current]
          made.current.clear()
          if (board.current.free()) setTimeout(() => board.current.fit(ids), 800)
        }
      }
      if ('chat' in p) return setState((s) => s && { ...s, chats: s.chats.some((c) => c.id === p.chat.id) ? s.chats.map((c) => (c.id === p.chat.id ? p.chat : c)) : [p.chat, ...s.chats] })
      const old = latest.current
      const d = p.state.doc
      const all = new Set([...d.items, ...d.arrows].map((i) => i.id))
      setGone(false)
      latest.current = p.state
      setState(p.state)
      board.current.arrived(all)
      refit(d.items)
      if (p.by !== 'agent') return
      for (const id of p.touched) made.current.add(id)
      const had = new Set([...(old?.doc.items ?? []), ...(old?.doc.arrows ?? [])].map((i) => i.id))
      const finished = (old?.doc.items ?? []).filter((i) => i.type === 'mark' && !i.asks && !all.has(i.id))
      if (finished.length) setTicked(finished), setTimeout(() => setTicked([]), 1500)
      const shown = new Set(Object.values(drafted.current).flatMap((d) => d.items.filter((i) => i.type !== 'html').map((i) => i.id)))
      const fresh = p.touched.filter((id) => !had.has(id) && !shown.has(id))
      const way = arrivals(old?.doc, d, p.touched)
      drawn.current = way?.go
      const now = performance.now()
      // Another agent may change something while what came before is still appearing. That goes on.
      const going = Object.fromEntries(Object.entries(coming.current).filter(([, v]) => v.until > now))
      const hidden = (id: string) => !!going[id] && going[id].until - AFTER > now
      const next = Object.fromEntries(p.touched.filter((id) => !hidden(id)).map((id) => {
        const at = Math.round(way ? Math.max(0, way.at(id) - 70) : Math.min(900, Math.max(0, fresh.indexOf(id)) * 55))
        return [id, { color: way?.color ?? 'hot', at, until: now + at + AFTER }]
      }))
      setCome((coming.current = { ...going, ...next }))
      // What is here already does not come up a second time when it is changed again.
      setBorn((b) => [...b.filter((id) => all.has(id) && !next[id]), ...fresh])
      // The real thing takes over. A frame needs a moment to load behind its sketch.
      const done = new Set(p.touched)
      const drop = (frames: boolean) => {
        drafted.current = Object.fromEntries(Object.entries(drafted.current).map(([k, d]) => [k, { ...d, arrows: [], items: d.items.filter((i) => !done.has(i.id) || (!frames && i.type === 'html')) }]))
        setDrafts(drafted.current)
      }
      drop(false)
      setTimeout(() => drop(true), 700)
      setFlash((f) => [...new Set([...f, ...p.touched.filter((id) => had.has(id) || (way && !shown.has(id)))])])
      const seen = p.touched.filter((id) => d.items.some((i) => i.id === id && i.type !== 'mark'))
      // Go to new things. Small edits only move the view when they are out of sight.
      const r = bounds(d.items.filter((i) => seen.includes(i.id)))
      const v = cam.view()
      const visible = r && r.x >= v.x && r.y >= v.y && r.x + r.w <= v.x + v.w && r.y + r.h <= v.y + v.h
      const more = seen.some((id) => !had.has(id))
      if (r && (more || !visible) && board.current.free()) requestAnimationFrame(() => board.current.fit(more ? seen : undefined))
    }
    const stop = listen(`/api/events?${new URLSearchParams(where)}`, (es) => {
      es.onmessage = hear
      es.onopen = () => (calm(), forget(), forgetMates())
      // Closed means Skitter answered that there is no such canvas. Otherwise nobody answered, and the browser keeps trying.
      es.onerror = () => {
        setGone(es.readyState === EventSource.CLOSED)
        if (es.readyState === EventSource.CLOSED) calm()
        else quiet ??= setTimeout(() => setSilent(true), 4000)
      }
    }, () => (calm(), setDrafts((drafted.current = {})))) // what was being drawn is old news by the time we are back
    return () => (calm(), forget(), forgetMates(), stop())
  }, [where, cam])

  useLayoutEffect(() => {
    drawn.current?.()
    drawn.current = undefined
  }, [state])

  useEffect(() => {
    if (!flash.length && !born.length) return
    const t = setTimeout(() => (setFlash([]), setBorn([])), 3200)
    return () => clearTimeout(t)
  }, [flash, born])

  return { state, latest, gone, silent, flash, born, come, drafts, ticked }
}
