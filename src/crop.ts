// What a picture of a part of a canvas has in it, and how big it is. Shared by the browser and the server.
import { bounds, inside, route, type Rect } from './geometry.ts'
import type { Doc } from './types.ts'

const [PAD, LONGEST, MOST] = [32, 8000, 32e6] // around it on the canvas, and what most programs and computers can still take in pixels

/** What is in the picture: what was picked, what is in a picked section, and the arrows between. Nothing picked is everything. */
export function cropped({ items, arrows }: Doc, ids: string[]): Doc {
  const seen = items.filter((i) => i.type !== 'mark')
  const picked = new Set(ids)
  const areas = seen.filter((i) => i.type === 'section' && picked.has(i.id))
  const mine = ids.length ? seen.filter((i) => picked.has(i.id) || areas.some((s) => inside(s, i))) : seen
  const here = new Set(mine.map((i) => i.id))
  const ends = arrows.map((a) => [a.from, a.to].filter((e) => typeof e === 'string'))
  return { items: mine, arrows: arrows.filter((a, n) => ends[n].every((e) => here.has(e)) && (!ids.length || picked.has(a.id) || ends[n].length === 2)) }
}

/** The room it takes. Names of sections stand above them, and arrows can swing out past what they join. */
export function room({ items, arrows }: Doc): Rect | null {
  const at = new Map(items.map((i) => [i.id, i]))
  const get = (id: string) => at.get(id)
  const swing = arrows.flatMap((a) => {
    const r = route(a, get)
    if (!r) return []
    const label = a.label ? Math.min(140, a.label.length * 5 + 12) : 0
    return [...r.pts.map((p) => ({ ...p, w: 0, h: 0 })), { x: r.mid.x - label, y: r.mid.y - 16, w: label * 2, h: 32 }]
  })
  const r = bounds([...items.map((i) => (i.type === 'section' ? { x: i.x, y: i.y - 34, w: i.w, h: i.h + 34 } : i)), ...swing])
  return r && { x: Math.floor(r.x - PAD), y: Math.floor(r.y - PAD), w: Math.ceil(r.w + PAD * 2), h: Math.ceil(r.h + PAD * 2) }
}

/** Twice the size, or less when that would be too big to open. */
export const sharp = ({ w, h }: Rect) => Math.min(2, LONGEST / Math.max(w, h), Math.sqrt(MOST / (w * h)))
