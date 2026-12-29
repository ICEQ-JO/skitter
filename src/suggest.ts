// Suggestions: what an agent changed on things that were there already, until a person keeps or rejects it.
// The change itself is on the canvas at once, so the agent and the canvas never disagree. Kept here is how each thing was.
import type { Arrow, Doc, Item } from './types.ts'

type Snap = { doc: Doc; html: Record<string, string> }
/** Things as they were. under: what a deleted one stood below, so it comes back in its place. */
export type Was = Snap & { under?: Record<string, string> }
type Thing = Item | Arrow

const find = (s: { doc: Doc }, id: string): Thing | undefined => s.doc.items.find((i) => i.id === id) ?? s.doc.arrows.find((a) => a.id === id)
const isArrow = (t: Thing): t is Arrow => 'from' in t
const ends = (t: Thing) => (isArrow(t) ? [t.from, t.to] : t.type === 'mark' && t.on ? [t.on] : []).filter((e) => typeof e === 'string')
const said = (t: Thing | undefined) => t && JSON.stringify(Object.entries(t).sort(([a], [b]) => (a < b ? -1 : 1)))
const ids = (d: Doc) => [...d.items, ...d.arrows].map((t) => t.id)
const without = (w: Was, gone: Set<string>): Was => ({ ...w, doc: { items: w.doc.items.filter((i) => !gone.has(i.id)), arrows: w.doc.arrows.filter((a) => !gone.has(a.id)) }, html: Object.fromEntries(Object.entries(w.html).filter(([id]) => !gone.has(id))) })

/** Only what is still different, and can still come back. */
function left(was: Was, now: Snap): Was | undefined {
  for (;;) {
    const [here, there] = [new Set(ids(now.doc)), new Set(ids(was.doc))]
    const done = new Set([...there].filter((id) => {
      const t = find(was, id)!
      return (said(t) === said(find(now, id)) && was.html[id] === now.html[id]) || ends(t).some((e) => !here.has(e) && !there.has(e))
    }))
    if (!done.size) return there.size ? was : undefined
    was = without(was, done)
  }
}

/** An agent did something: remember how what it touched was. made: what it drew itself in this turn. */
export function suggest(was: Was | undefined, before: Snap, after: Snap, made: Set<string>): Was | undefined {
  const next: Was = { doc: { items: [...(was?.doc.items ?? [])], arrows: [...(was?.doc.arrows ?? [])] }, html: { ...was?.html }, under: { ...was?.under } }
  const [known, there] = [new Set(ids(next.doc)), new Set(ids(after.doc))]
  for (const id of there) if (!find(before, id)) made.add(id)
  const old = [...before.doc.items, ...before.doc.arrows]
  old.forEach((t, n) => {
    if (known.has(t.id) || made.has(t.id)) return
    // Cards of a plan are the agent's to use up, and marks go away when they are done. One on a deleted thing goes with that thing.
    if (!isArrow(t) && (t.plan || (t.type === 'mark' && (there.has(t.id) || !t.on || there.has(t.on))))) return
    if (said(t) === said(find(after, t.id)) && (before.html[t.id] === after.html[t.id] || (!isArrow(t) && t.stress?.of))) return
    isArrow(t) ? next.doc.arrows.push(t) : next.doc.items.push(t)
    if (before.html[t.id] !== undefined) next.html[t.id] = before.html[t.id]
    const above = !there.has(t.id) && !isArrow(t) && before.doc.items.slice(n + 1).find((o) => there.has(o.id))
    if (above) next.under![t.id] = above.id
  })
  return left(next, after)
}

/** Someone else did something: it also happens to how things were, so rejecting takes back only what the agent did. */
export function follow(was: Was, before: Snap, after: Snap, only?: string[]): Was | undefined {
  const gone = new Set<string>()
  const html = { ...was.html }
  const step = <T extends Thing>(t: T): T => {
    const [a, b] = [find(before, t.id), find(after, t.id)]
    if (!b) return a && gone.add(t.id), t
    if (after.html[t.id] !== before.html[t.id] && after.html[t.id] !== undefined) html[t.id] = after.html[t.id]
    if (!a) return structuredClone(b) as T
    const next = { ...t } as Record<string, unknown>
    const [x, y] = [a, b] as unknown as Record<string, unknown>[]
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if ((!only || only.includes(k)) && JSON.stringify(x[k]) !== JSON.stringify(y[k])) y[k] === undefined ? delete next[k] : (next[k] = structuredClone(y[k]))
    return next as T
  }
  const doc = { items: was.doc.items.map(step), arrows: was.doc.arrows.map(step) }
  return left(without({ ...was, doc, html }, gone), after)
}

/** Keep some of it, or all. What is not known any more is simply kept. */
export const keepSome = (was: Was, now: Snap, some = ids(was.doc)) => left(without(was, new Set(some)), now)

/** Put some of it back, or all, with what went along with it. */
export function reject(was: Was, now: Snap, some = ids(was.doc)): { snap: Snap; was?: Was; ids: string[] } {
  const back = new Set(some.filter((id) => find(was, id)))
  const here = new Set(ids(now.doc))
  // An arrow cannot come back without its ends, and one that went with a thing comes back with it.
  for (const id of back) for (const e of ends(find(was, id)!)) if (!here.has(e)) back.add(e)
  for (const t of [...was.doc.arrows, ...was.doc.items]) if (!here.has(t.id) && ends(t).some((e) => back.has(e)) && ends(t).every((e) => back.has(e) || here.has(e))) back.add(t.id)
  const doc = structuredClone(now.doc)
  const html = { ...now.html }
  const put = <T extends Thing>(list: T[], t: T) => {
    const at = list.findIndex((o) => o.id === t.id)
    if (at >= 0) return void (list[at] = structuredClone(t))
    const above = list.findIndex((o) => o.id === was.under?.[t.id])
    list.splice(above >= 0 ? above : 'type' in t && t.type === 'section' ? 0 : list.length, 0, structuredClone(t))
  }
  // From the top down, so each finds what it stood under.
  for (const i of was.doc.items.toReversed()) if (back.has(i.id)) put(doc.items, i)
  for (const a of was.doc.arrows) if (back.has(a.id)) put(doc.arrows, a)
  for (const id of back) if (was.html[id] !== undefined) html[id] = was.html[id]
  const snap = { doc, html }
  return { snap, was: left(without(was, back), snap), ids: [...back] }
}

export type Suggestion = { id: string; was: Thing; now?: Thing; does: 'Changed' | 'Moved' | 'Deleted' }
/** One for each thing a person decides on. What goes along with a deleted thing is not one of its own. */
export function suggestions(was: Doc | undefined, now: Doc): Suggestion[] {
  if (!was) return []
  const here = new Set(ids(now))
  return [...was.items, ...was.arrows].flatMap((t): Suggestion[] => {
    const is = find({ doc: now }, t.id)
    if (!is) return ends(t).some((e) => !here.has(e)) ? [] : [{ id: t.id, was: t, does: 'Deleted' as const }]
    const still = said({ ...t, ...('x' in is ? { x: is.x, y: is.y, w: is.w, h: is.h } : {}) } as Thing) === said(is) // only its place
    const placed = 'x' in is && 'x' in t && (is.x !== t.x || is.y !== t.y || is.w !== t.w || is.h !== t.h)
    return [{ id: t.id, was: t, now: is, does: still && placed ? ('Moved' as const) : ('Changed' as const) }]
  })
}
