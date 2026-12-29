// Workers: a card with a job. What its arrows bring it, what it made, and whether that is still up to date. Shared by the browser and the server.
import { inside } from './geometry.ts'
import { arriving, pairs, type Lives } from './live.ts'
import type { Doc, Item } from './types.ts'

const find = (doc: Doc, id: string) => doc.items.find((i) => i.id === id)
/** What came out of it, as far as it is still there. */
export const madeBy = (doc: Doc, w: Item) => (w.job?.made ?? []).flatMap((id) => find(doc, id) ?? [])
const within = (doc: Doc, s: Item) => doc.items.filter((i) => i !== s && i.type !== 'mark' && inside(s, i))

export type Brought = { from: Item; label?: string; items: Item[] }
/** What its arrows bring. Another worker stands for what it made, and a section for what is in it. */
export function brought(doc: Doc, id: string): Brought[] {
  const own = new Set(find(doc, id)?.job?.made)
  const seen = new Set<string>()
  return doc.arrows.flatMap((a) => pairs(a).flatMap(([from, to]) => {
    const i = to === id && !seen.has(from) && !own.has(from) ? find(doc, from) : undefined
    if (!i) return []
    seen.add(from)
    const items = i.job ? madeBy(doc, i) : i.type === 'section' ? within(doc, i) : [i]
    return [{ from: i, ...(a.label && { label: a.label }), items: items.filter((x) => x.id !== id && !x.job) }]
  }))
}

/** The workers whose work it needs: they point to it, or made something that does. */
export function before(doc: Doc, id: string): string[] {
  const from = brought(doc, id).map((b) => b.from)
  return doc.items.filter((w) => w.job && w.id !== id && from.some((f) => f === w || w.job!.made?.includes(f.id))).map((w) => w.id)
}

/** Short, and the same in the browser and on the server. */
const hash = (s: string) => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}
type Seen = { doc: Doc; v: Record<string, string>; lives: Lives }
/** Stands for all it works from. When this is another one than last time, its work is out of date. */
export const fedOn = ({ doc, v, lives }: Seen, w: Item) =>
  hash(JSON.stringify([w.text, arriving(doc, lives, w.id), brought(doc, w.id).map((b) => [b.from.id, b.label, b.items.map((i) => [i.id, i.text, i.title, i.src, i.facts, v[i.id]])])]))

export type Shape = 'new' | 'old' | 'done'
/** new: made nothing yet. old: something it works from changed since. */
export const shapeOf = (s: Seen, w: Item): Shape => (!madeBy(s.doc, w).length ? 'new' : w.job?.fed !== fedOn(s, w) ? 'old' : 'done')

/** Which workers go, in order: the ones before it that are not up to date, and then itself. follow: and all that build on it. */
export function line(s: Seen, id: string, follow = false): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  // A ring of arrows is walked once.
  const back = (w: string): boolean => {
    if (seen.has(w)) return out.includes(w)
    seen.add(w)
    const first = before(s.doc, w).map(back).some(Boolean)
    const go = w === id || first || shapeOf(s, find(s.doc, w)!) !== 'done'
    if (go) out.push(w)
    return go
  }
  back(id)
  if (follow) for (let n = 0; n < out.length; n++) for (const w of s.doc.items) if (w.job && !out.includes(w.id) && before(s.doc, w.id).includes(out[n])) out.push(w.id)
  return out
}

/** Where the arrow from a worker leads: what names or starts its work, not every piece of it. */
export function mouths(doc: Doc, ids: string[]): string[] {
  const items = ids.flatMap((id) => find(doc, id) ?? [])
  const outer = items.filter((i) => !items.some((s) => s !== i && s.type === 'section' && inside(s, i)))
  // To the heading above it all, or the arrow would run through its words.
  const head = outer.find((i) => i.type === 'text' && outer.every((o) => o === i || o.y >= i.y + i.h))
  if (head) return [head.id]
  const sections = outer.filter((i) => i.type === 'section')
  if (sections.length) return sections.slice(0, 6).map((i) => i.id)
  const begun = outer.filter((i) => i.type !== 'text' && i.type !== 'ink' && !doc.arrows.some((a) => a.to === i.id && ids.includes(a.from as string)))
  const list = begun.length ? begun : outer
  return (list.length > 6 ? list.slice(0, 1) : list).map((i) => i.id)
}
