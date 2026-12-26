// Step by step: in which pieces a stop is shown, and in which order. A beat is one of them, by the ids of what it brings.
import { heading, reading } from './areas.ts'
import { inside, middle, type P, type Rect } from './geometry.ts'
import { loose, type Arrow, type End, type Item } from './types.ts'

export const isBeats = (v: unknown): v is string[][] => Array.isArray(v) && v.every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string'))
const MOST = 9 // beats. More than this and people lose count of them
const WIDE = 6 // things. More than this at once is a lot to take in
const far = (a: Rect, b: Rect) => Math.hypot(Math.max(b.x - a.x - a.w, a.x - b.x - b.w, 0), Math.max(b.y - a.y - a.h, a.y - b.y - b.h, 0))
const nearest = <T extends Rect>(r: Rect, list: T[]) => list.reduce<[T | undefined, number]>((best, i) => { const d = far(r, i) || -1 / (i.w * i.h); return d < best[1] ? [i, d] : best }, [undefined, Infinity])[0]

/** Which way the story goes along an arrow. One with only a tip at its start is read backwards. */
export const way = (a: Arrow): [End, End] => ((a.start ?? 'none') !== 'none' && (a.end ?? 'arrow') === 'none' ? [a.to, a.from] : [a.from, a.to])

/** The things that can have a place in the order. Titles, pen strokes and arrows come along by themselves. */
export const pieces = (items: Item[]) => items.filter((i) => !loose(i) && !heading(i))
/** The smallest section around each thing. */
function homes(items: Item[]) {
  const sections = items.filter((i) => i.type === 'section').sort((a, b) => a.w * a.h - b.w * b.h)
  return new Map(items.map((i) => [i.id, sections.find((s) => s.w * s.h > i.w * i.h && inside(s, i))]))
}
/** This, and what stands in it when it is a section. */
export const withInner = (items: Item[], id: string) => { const s = items.find((i) => i.id === id); return s?.type === 'section' ? items.filter((i) => i === s || inside(s, i)).map((i) => i.id) : [id] }

/** Follows the arrows from where they start: what comes together is together, one branch after the other, and never more than a few beats. */
function follow(items: Item[], arrows: Arrow[]): string[][] {
  const byId = new Map(items.map((i) => [i.id, i]))
  const home = homes(items)
  const links = arrows.map(way).filter((e): e is [string, string] => e.every((x) => typeof x === 'string' && byId.has(x)) && e[0] !== e[1] && home.get(e[0] as string)?.id !== e[1] && home.get(e[1] as string)?.id !== e[0])
  const tied = new Set(links.flat())
  // A section and its loose cards are one thing. One that holds other things comes with the first of them.
  const cards = Map.groupBy(items.filter((i) => i.type !== 'section' && !tied.has(i.id) && home.get(i.id)), (i) => home.get(i.id)!.id)
  const shell = (s: Item) => !tied.has(s.id) && (!cards.has(s.id) || items.some((i) => tied.has(i.id) && home.get(i.id) === s))
  let units = items.filter((i) => tied.has(i.id) || (i.type === 'section' ? !shell(i) : !home.get(i.id)))
  // Words beside a diagram go with what they are about.
  if (tied.size || units.some((i) => i.type === 'section')) units = units.filter((i) => tied.has(i.id) || (i.type !== 'text' && i.type !== 'note'))
  // One section of cards, or nothing else to go by: card by card.
  if (units.length < 2) units = items.filter((i) => i.type !== 'section')
  if (units.length < 2) return [units.map((i) => i.id)]

  const [next, prev] = [new Map<string, Set<string>>(units.map((u) => [u.id, new Set()])), new Map<string, Set<string>>(units.map((u) => [u.id, new Set()]))]
  for (const [a, b] of links) if (next.has(a) && next.has(b)) next.get(a)!.add(b), prev.get(b)!.add(a)
  // How deep each one is. Where only circles are left, go on from what is there already.
  const order = reading(units).map((u) => u.id)
  const deep = new Map<string, number>()
  const wait = new Map(order.map((id) => [id, prev.get(id)!.size]))
  const ready = order.filter((id) => !wait.get(id))
  for (let at = 0; deep.size < order.length; at++) {
    if (at === ready.length) {
      const left = order.filter((id) => !deep.has(id))
      ready.push(left.find((id) => [...prev.get(id)!].some((p) => deep.has(p))) ?? left[0])
    }
    const id = ready[at]
    if (deep.has(id)) continue
    deep.set(id, 1 + Math.max(-1, ...[...prev.get(id)!].map((p) => deep.get(p) ?? -1)))
    for (const n of next.get(id)!) if (wait.set(n, wait.get(n)! - 1).get(n) === 0) ready.push(n)
  }
  // What only feeds something later comes right before that, not at the start.
  for (const id of order) if (!prev.get(id)!.size && next.get(id)!.size) deep.set(id, Math.max(0, Math.min(...[...next.get(id)!].map((n) => deep.get(n)!)) - 1))

  const all = (id: string) => [...next.get(id)!, ...prev.get(id)!]
  const parts = (ids: string[]): string[][] => {
    const [left, out] = [new Set(ids), [] as string[][]]
    for (const id of ids) {
      if (!left.delete(id)) continue
      const part = [id]
      for (const p of part) for (const n of all(p)) if (left.delete(n)) part.push(n)
      out.push(part)
    }
    const box = (p: string[]) => { const l = p.map((id) => byId.get(id)!); const [x, y] = [Math.min(...l.map((i) => i.x)), Math.min(...l.map((i) => i.y))]; return { x, y, w: Math.max(...l.map((i) => i.x + i.w)) - x, h: Math.max(...l.map((i) => i.y + i.h)) - y, p } }
    return out.length < 2 ? out : reading(out.map(box)).map((b) => b.p)
  }
  type Beat = { ids: string[]; run: number }
  let [runs, beats] = [0, [] as Beat[]]
  const todo = parts(order).map((ids) => ({ ids, run: runs++ })).reverse()
  while (todo.length) {
    const { ids, run } = todo.pop()!
    const least = Math.min(...ids.map((id) => deep.get(id)!))
    const [first, rest] = [ids.filter((id) => deep.get(id) === least), ids.filter((id) => deep.get(id) !== least)]
    beats.push({ ids: first, run })
    if (!rest.length) continue
    const inRest = new Set(rest)
    // Taking the end off a chain leaves it in one piece.
    const split = new Set(first.flatMap(all).filter((n) => inRest.has(n))).size < 2 ? [rest] : parts(rest)
    if (split.length === 1) { todo.push({ ids: rest, run }); continue }
    const lone = split.filter((p) => p.length === 1).flat()
    if (lone.length) beats.push({ ids: lone, run })
    todo.push(...split.filter((p) => p.length > 1).map((ids) => ({ ids, run: runs++ })).reverse())
  }
  const inOrder = (ids: string[]) => reading(ids.map((id) => byId.get(id)!)).map((i) => i.id)
  beats = beats.flatMap((b) => {
    const n = Math.ceil(b.ids.length / (WIDE - 2))
    if (b.ids.length <= WIDE || beats.length + n - 1 > MOST) return [b]
    const ids = inOrder(b.ids)
    return Array.from({ length: n }, (_, k) => ({ run: b.run, ids: ids.slice(Math.round((k * ids.length) / n), Math.round(((k + 1) * ids.length) / n)) }))
  })
  // Too many: the smallest neighbours become one, and rather within a branch than across.
  const size = (b: Beat) => b.ids.reduce((n, id) => n + 1 + (cards.get(id)?.length ?? 0), 0)
  const goal = beats.length > MOST ? Math.ceil(beats.length / Math.ceil(beats.length / MOST)) : beats.length
  while (beats.length > goal) {
    let [at, least] = [0, Infinity]
    const sizes = beats.map(size)
    for (let k = 1; k < beats.length; k++) {
      const cost = sizes[k - 1] + sizes[k] + (beats[k - 1].run === beats[k].run ? 0 : 3)
      if (cost < least) [at, least] = [k, cost]
    }
    beats.splice(at - 1, 2, { run: beats[at].run, ids: [...beats[at - 1].ids, ...beats[at].ids] })
  }
  return beats.map((b) => b.ids)
}

/** What each beat of a stop brings. `own` is the order people gave it. What is not in that comes with what it belongs to. */
export function beatsOf(all: Item[], arrows: Arrow[], own?: string[][]): string[][] {
  const items = pieces(all)
  if (items.length < 2) return [all.map((i) => i.id)]
  const known = new Set(items.map((i) => i.id))
  const given = (isBeats(own) ? own : []).map((ids) => ids.filter((id) => known.has(id))).filter((ids) => ids.length)
  const at = new Map<string, number>()
  for (const [n, ids] of (given.length ? given : follow(items, arrows)).entries()) for (const id of ids) if (!at.has(id)) at.set(id, n)
  const home = homes(items)
  // The frame of a section is there as soon as something in it is.
  const frames = items.filter((i) => i.type === 'section').sort((a, b) => a.w * a.h - b.w * b.h)
  const least = (s: Item) => Math.min(at.get(s.id) ?? Infinity, ...items.filter((i) => home.get(i.id) === s).map((i) => at.get(i.id) ?? Infinity))
  const frame = () => frames.forEach((s) => { const n = least(s); if (n < Infinity) at.set(s.id, n) })
  frame()
  for (const i of items) if (!at.has(i.id) && at.has(home.get(i.id)?.id ?? '')) at.set(i.id, at.get(home.get(i.id)!.id)!)
  const placed = items.filter((i) => at.has(i.id) && i.type !== 'section')
  const beside = (r: Rect) => at.get((nearest(r, placed) ?? items.find((i) => at.has(i.id)))?.id ?? '') ?? 0
  for (const i of items) {
    if (at.has(i.id)) continue
    const tied = arrows.flatMap((a) => (a.from === i.id ? [a.to] : a.to === i.id ? [a.from] : [])).flatMap((e) => (typeof e === 'string' && at.has(e) ? [at.get(e)!] : []))
    at.set(i.id, tied.length ? Math.max(...tied) : beside(i))
  }
  frame()
  // The title is there from the start, a smaller one with what it stands above, and a pen stroke with what it is drawn on.
  const top = all.filter(heading).sort((a, b) => a.y - b.y)[0]
  for (const i of all) if (!at.has(i.id)) at.set(i.id, i === top ? 0 : beside(i.type === 'ink' ? { ...middle(i), w: 0, h: 0 } : i))
  const out: string[][] = []
  for (const i of all) (out[at.get(i.id)!] ??= []).push(i.id)
  return out.filter((ids) => ids?.length)
}

/** With which beat each arrow comes: once both ends are there. An end in the open belongs to what is nearest. */
export function linesOf(items: Item[], arrows: Arrow[], beats: string[][], onStage: (p: P) => boolean): Map<string, number> {
  const at = new Map(beats.flatMap((ids, n) => ids.map((id) => [id, n] as const)))
  const solid = pieces(items)
  const when = (e: End) => (typeof e === 'string' ? at.get(e) : onStage(e) ? at.get(nearest({ ...e, w: 0, h: 0 }, solid)?.id ?? '') : undefined)
  return new Map(arrows.flatMap((a) => { const [p, q] = [when(a.from), when(a.to)]; return p === undefined || q === undefined ? [] : [[a.id, Math.max(p, q)] as const] }))
}

export const DRAW = 460 // ms an arrow takes to get there
const LONG = 1500 // ms before the last thing in a beat is on its way
/** When each thing in a beat arrives, in ms: an arrow draws itself, then what it leads to settles in, then the next one. */
export function arrivals(items: Item[], arrows: Arrow[], fresh: string[], lines: Set<string>): Map<string, number> {
  const [now, at] = [new Set(fresh), new Map<string, number>()]
  const coming = arrows.filter((a) => lines.has(a.id))
  const into = Map.groupBy(coming.map(way), (e) => e[1])
  const busy = new Set<string>()
  const time = (id: string): number => {
    if (at.has(id)) return at.get(id)!
    if (busy.has(id)) return 0
    busy.add(id)
    const t = Math.max(0, ...(into.get(id) ?? []).map(([from]) => DRAW * 0.8 + (typeof from === 'string' && now.has(from) ? time(from) + 90 : 0)))
    at.set(id, t)
    return t
  }
  const list = reading(items.filter((i) => now.has(i.id)))
  for (const i of list) time(i.id)
  const home = homes(items)
  // Things that come together come one shortly after the other.
  const turns = new Map<string, number>()
  for (const i of list) {
    const s = home.get(i.id)
    const with_ = s && now.has(s.id) && !into.has(i.id) ? s.id : ''
    const key = with_ || `at ${at.get(i.id)}`
    const n = turns.get(key) ?? 0
    turns.set(key, n + 1)
    at.set(i.id, (with_ ? (at.get(with_) ?? 0) + 70 : at.get(i.id)!) + Math.min(n, 9) * 45)
  }
  for (const i of list) if (i.type === 'section') at.set(i.id, Math.min(at.get(i.id)!, ...list.filter((o) => home.get(o.id) === i).map((o) => at.get(o.id)!)))
  for (const a of coming) {
    const [from, to] = way(a).map((e) => (typeof e === 'string' && now.has(e) ? at.get(e)! : -1))
    at.set(a.id, to > from ? Math.max(0, to - DRAW * 0.8) : from < 0 ? 0 : from + 160)
  }
  const last = Math.max(1, ...at.values())
  return last <= LONG ? at : new Map([...at].map(([id, t]) => [id, (t / last) * LONG]))
}
