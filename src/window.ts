// A part of another canvas, shown live on this one. It is a link, so what it is called and where it leads is kept like any link.
import { createHash } from 'node:crypto'
import { nameOf } from './areas.ts'
import { inside, type Rect } from './geometry.ts'
import type { Lives } from './live.ts'
import { roomOf } from './dive.ts'
import type { Store } from './store.ts'
import type { Arrow, Item } from './types.ts'
import { lone } from './wiki.ts'

/** v: the versions of its frames, as in a state. tag: changes when anything in it does. */
export type View = { canvas: string; id: string; name: string; box: Rect; items: Item[]; arrows: Arrow[]; v: Record<string, string>; lives: Lives; tag: string }

/** What a window shows, or null when there is no such section in this project. Marks and questions stay on their own canvas. */
export function view(store: Store, from: { project: string; canvas: string }, to: string): View | null {
  const ref = store.resolve(from.project, from.canvas, to)
  if (!ref?.id || ref.project !== from.project) return null
  const b = store.get(ref.project, ref.canvas)
  b.refresh()
  const { doc } = b.snap
  const it = doc.items.find((i) => i.id === ref.id)
  if (it?.type !== 'section') return null
  const items = doc.items.filter((i) => i !== it && i.type !== 'mark' && inside(it, i))
  const have = new Set(items.map((i) => i.id))
  const arrows = doc.arrows.filter((a) => [a.from, a.to].every((e) => (typeof e === 'string' ? have.has(e) : inside(it, { ...e, w: 0, h: 0 }))))
  const mine = <T>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([id]) => have.has(id)))
  return tagged({ canvas: ref.canvas, id: it.id, name: nameOf(it), box: { x: it.x, y: it.y, w: it.w, h: it.h }, items, arrows, v: mine(b.state().v), lives: mine(b.lives) })
}

const tagged = (all: Omit<View, 'tag'>): View => ({ ...all, tag: createHash('sha1').update(JSON.stringify(all)).digest('base64url') })

/** A whole canvas, as the box that holds it shows it. Null once it is deleted, so that box is a plain one again. */
export function whole(store: Store, project: string, canvas: string): View | null {
  if (!store.names().some((t) => t.project === project && t.canvases.includes(canvas))) return null
  const b = store.get(project, canvas)
  const { doc } = b.snap
  const items = doc.items.filter((i) => i.type !== 'mark')
  return tagged({ canvas, id: '', name: canvas, box: roomOf(doc), items, arrows: doc.arrows, v: b.state().v, lives: b.lives })
}

/** Where a window looks, if this is one. */
export const looksAt = (i: Item) => (i.view && (i.type === 'text' || i.type === 'note') ? lone(i.text) : undefined)
