// Where each agent is working right now, for the cursors people see. Small messages to open pages: ids and places, never the canvas, and nothing on disk.
import { nameOf } from './crew.ts'
import { route, type Rect } from './geometry.ts'
import type { Board } from './store.ts'
import type { Cursor, Doc, Draft } from './types.ts'
import { linkName } from './wiki.ts'

/** How long an agent from outside stays after its last request. It cannot say that it is done. */
const IDLE = Number(process.env.SKITTER_CURSOR_IDLE ?? 30_000)
const SHORT: Record<string, string> = { 'Claude Code': 'Claude' }
const PREFERRED: Record<string, string> = { Claude: 'orange', Codex: 'blue', OpenCode: 'violet', Cursor: 'green' }
const COLORS = ['orange', 'blue', 'violet', 'green', 'pink', 'teal', 'red']
const VERBS: Record<string, string> = { read: 'Reading', see: 'Looking', write: 'Writing', diagram: 'Drawing', edit: 'Editing', changes: 'Waiting for you', WebSearch: 'Searching the web', WebFetch: 'Reading a page' }
const MOST = 40 // places in one walk

type There = { name: string; n: number; color: string; does: string; at?: Rect; turn: boolean; open: number; drawn: Set<string>; said: string; when: number; idle?: NodeJS.Timeout }
const boards = new Map<Board, Map<string, There>>()
const colors = new Map<string, string>() // an agent keeps its color as long as Skitter runs

const label = (t: There) => (t.n > 1 ? `${t.name} ${t.n}` : t.name)
const look = (id: string, t: There): Cursor => ({ id, name: label(t), color: t.color, does: t.does, ...(t.at && { to: [t.at] }) })

function send(b: Board, c: Cursor, t?: There) {
  const said = JSON.stringify(c)
  // The same words again say nothing new, but now and then they show it is still at it.
  if (t && said === t.said && Date.now() - t.when < 1000) return
  if (t) (t.said = said), (t.when = Date.now())
  for (const l of b.listeners) l({ cursor: c })
}

function drop(b: Board, id: string) {
  const all = boards.get(b)
  const t = all?.get(id)
  if (!all || !t) return
  clearTimeout(t.idle)
  all.delete(id)
  if (!all.size) boards.delete(b)
  send(b, { id, name: label(t), color: t.color, gone: true })
}

/** The one of this agent on this canvas. It is on one canvas at a time. */
function there(b: Board, id: string, given: string): There {
  const old = boards.get(b)?.get(id)
  if (old) return old
  let turn = false
  for (const [other, all] of boards) if (all.has(id)) (turn = all.get(id)!.turn), drop(other, id)
  const all = boards.get(b) ?? boards.set(b, new Map()).get(b)!
  const name = SHORT[given] ?? given
  const others = [...all.values()]
  let n = 1
  while (others.some((o) => o.name === name && o.n === n)) n++
  const used = new Set(others.map((o) => o.color))
  const wanted = colors.get(id) ?? (n === 1 ? PREFERRED[name] : undefined)
  const color = wanted && !used.has(wanted) ? wanted : COLORS.find((c) => !used.has(c)) ?? COLORS[others.length % COLORS.length]
  colors.delete(id)
  colors.set(id, color)
  if (colors.size > 200) colors.delete(colors.keys().next().value!)
  const t: There = { name, n, color, does: 'Thinking', turn, open: 0, drawn: new Set(), said: '', when: 0 }
  all.set(id, t)
  return t
}

/** Everyone on this canvas, for a page that has just opened. */
export const present = (b: Board): Cursor[] => [...(boards.get(b) ?? [])].map(([id, t]) => look(id, t))

/** A turn in the chat began. The agent stays until it ends. */
export function join(b: Board, id: string, name: string) {
  const t = there(b, id, name)
  clearTimeout(t.idle)
  t.turn = true
  t.does = 'Thinking'
  send(b, look(id, t), t)
}

/** What an agent in the chat started on, or nothing while it thinks. */
export function status(b: Board, id: string, tool?: string) {
  const t = boards.get(b)?.get(id)
  if (!t) return
  t.does = (tool && VERBS[tool]) || 'Thinking'
  send(b, { id, name: label(t), color: t.color, does: t.does }, t)
}

export function leave(id: string) {
  for (const b of [...boards.keys()]) drop(b, id)
}

/** Where things are. Arrows only when there is nothing else, at the middle of the line. */
function places(doc: Doc, ids: string[], before?: Doc): Rect[] {
  const find = (id: string) => doc.items.find((i) => i.id === id) ?? before?.items.find((i) => i.id === id)
  const items = ids.flatMap((id) => find(id) ?? [])
  const found: Rect[] = items.length ? items : ids.flatMap((id) => {
    const a = doc.arrows.find((a) => a.id === id) ?? before?.arrows.find((a) => a.id === id)
    const mid = a && route(a, find)?.mid
    return mid ? [{ ...mid, w: 0, h: 0 }] : []
  })
  const some = found.length > MOST ? Array.from({ length: MOST }, (_, n) => found[Math.round((n * (found.length - 1)) / (MOST - 1))]) : found
  return some.map(({ x, y, w, h }) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }))
}

/** A request of an agent came in. Returns what to call when it is answered. */
export function asked(b: Board, id: string, given: unknown, what: string, d: { ids?: unknown; items?: { html?: unknown }[] }) {
  if (!VERBS[what]) return () => {}
  const t = there(b, id, nameOf(given))
  clearTimeout(t.idle)
  t.open++
  t.does = what === 'write' && d.items?.some((i) => i?.html !== undefined) ? 'Designing' : VERBS[what]
  const to = (what === 'read' || what === 'see') && Array.isArray(d.ids) ? places(b.snap.doc, d.ids.map(String)) : []
  if (to.length) t.at = to.at(-1)
  send(b, { id, name: label(t), color: t.color, does: t.does, ...(to.length && { to }) }, t)
  return () => {
    if (boards.get(b)?.get(id) !== t) return
    t.open--
    if (!t.open && !t.turn) (t.idle = setTimeout(() => drop(b, id), IDLE)).unref()
  }
}

/** An agent changed the canvas: it goes over what is new, one after the other. */
export function made(b: Board, id: string | undefined, before: Doc, changed: string[]) {
  const t = boards.get(b)?.get(id ?? '')
  if (!t) return
  const ids = [...new Set(changed)]
  const now = ids.filter((x) => b.snap.doc.items.some((i) => i.id === x))
  const rest = now.filter((x) => !t.drawn.has(x))
  // What was seen being written is not gone over a second time.
  const to = now.length && !rest.length ? places(b.snap.doc, now).slice(-1) : places(b.snap.doc, t.drawn.size && rest.length ? rest : ids, before)
  if (!to.length) return
  if (t.does.startsWith('Editing')) {
    const items = ids.flatMap((x) => b.snap.doc.items.find((i) => i.id === x) ?? [])
    const name = items.length === 1 && items[0].type !== 'mark' ? linkName(items[0]) : ''
    t.does = name ? `Editing ${name.length > 24 ? `${name.slice(0, 23)}…` : name}` : 'Editing'
  }
  t.drawn.clear()
  t.at = to.at(-1)
  send(b, { id: id!, name: label(t), color: t.color, does: t.does, to, mark: true }, t)
}

/** Where the words that are still being written will stand. */
export function drafting(b: Board, id: string, tool: string, d: Pick<Draft, 'items'>) {
  const t = boards.get(b)?.get(id)
  const last = d.items.at(-1)
  if (!t || !last) return
  for (const i of d.items) t.drawn.add(i.id)
  t.does = tool === 'diagram' ? 'Drawing' : last.type === 'html' ? 'Designing' : 'Writing'
  t.at = places({ items: [last], arrows: [] }, [last.id])[0]
  send(b, look(id, t), t)
}
