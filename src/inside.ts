// "Open inside": the canvas a box holds, made the first time it is asked for. It is an ordinary canvas.
import { linkName } from './wiki.ts'
import { canHold } from './dive.ts'
import { baseOf, slug } from './names.ts'
import type { By } from './types.ts'
import { Oops, type Board, type Store } from './store.ts'

export function openInside(store: Store, b: Board, id: string, by: By = 'user') {
  const item = b.need(b.snap.doc, id)
  if (!canHold(item)) throw new Oops('Only a box, note or section can have a canvas inside.')
  const have = new Set(store.names().find((t) => t.project === b.project)?.canvases)
  if (item.inner && have.has(item.inner)) return item.inner
  // Its name is the box's name. A name in use gets a number, so no canvas is taken over.
  const want = (item.title || item.text ? slug(linkName(item)) : '') || 'inside'
  let name = want
  for (let n = 2; have.has(name) || name === baseOf(b.canvas) || name === 'assets'; n++) name = `${want}-${n}`
  store.get(b.project, name, true)
  b.apply([{ op: 'set', id, props: { inner: name } }], by)
  return name
}
