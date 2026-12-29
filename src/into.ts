// New cards in a group that is on the canvas already go into that section, not into a second one beside it.
import { inside, type Rect } from './geometry.ts'
import { idOf } from './names.ts'
import type { Item, Op } from './types.ts'

const PAD = 30
const GAP = 16

export const sectionFor = (items: Item[], group: { id?: string; title: string }) => {
  const id = group.id ?? idOf(group.title)
  return items.find((s) => s.type === 'section' && s.id === id) ?? items.find((s) => s.type === 'section' && s.title.toLowerCase() === group.title.toLowerCase())
}

const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * Where new cards stand in a section: under its shortest column, or else in a column of their own.
 * The section grows around them. Undefined when it cannot grow without covering something, which is nobody's to move.
 */
export function into(items: Item[], s: Item, cards: { id: string; w: number; h: number; card?: boolean }[]) {
  const held = items.filter((i) => i !== s && i.type !== 'mark' && inside(s, i))
  // What is around it now, apart from what it stands in.
  const others = items.filter((i) => i !== s && i.type !== 'mark' && !held.includes(i) && !(i.type === 'section' && inside(i, s)) && !meets(s, i))
  const at: { id: string; x: number; y: number; w: number; h: number }[] = []
  const grown = { x: s.x, y: s.y, w: s.w, h: s.h }
  for (const n of cards) {
    const all = [...held, ...at]
    const cols = [...new Set(all.map((i) => i.x))].map((x) => ({ x, under: Math.max(...all.filter((i) => i.x === x).map((i) => i.y + i.h)) }))
    const short = cols.sort((a, b) => a.under - b.under || a.x - b.x)[0]
    // As wide as the cards it joins.
    const w = n.card && all.length ? Math.max(n.w, ...all.filter((i) => i.x === short.x).map((i) => i.w)) : n.w
    const places = short ? [{ x: short.x, y: short.under + GAP }, { x: Math.max(...all.map((i) => i.x + i.w)) + GAP, y: Math.min(...all.map((i) => i.y)) }] : [{ x: s.x + PAD, y: s.y + 34 }]
    const fit = places.map((p) => {
      const box = { ...p, w, h: n.h }
      const to = { ...grown, w: Math.max(grown.w, box.x + box.w + PAD - s.x), h: Math.max(grown.h, box.y + box.h + PAD - s.y) }
      return { box, to }
    }).find(({ to }) => !others.some((o) => meets(to, o)))
    if (!fit) return
    at.push({ id: n.id, ...fit.box })
    Object.assign(grown, fit.to)
  }
  const size: Op[] = grown.w !== s.w || grown.h !== s.h ? [{ op: 'set', id: s.id, props: { w: grown.w, h: grown.h } }] : []
  return { at, size }
}
