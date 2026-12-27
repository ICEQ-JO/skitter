// What a rough pen stroke was meant to be.
import type { P, Rect } from './geometry.ts'

export type Meant = { kind: 'rect' | 'ellipse' | 'diamond'; box: Rect } | { kind: 'arrow' | 'line'; from: P; to: P }

const gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y)
const far = (p: P, a: P, b: P) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}
/** The stroke as points at even steps, because a slow hand leaves many in one place. */
function even(pts: P[], n: number) {
  const all = pts.slice(1).reduce((s, p, i) => s + gap(pts[i], p), 0)
  const out = [pts[0]]
  let [walked, i] = [0, 1]
  for (let k = 1; k < n; k++) {
    const want = (all * k) / (n - 1)
    while (i < pts.length - 1 && walked + gap(pts[i - 1], pts[i]) < want) walked += gap(pts[i - 1], pts[i++])
    const t = Math.min(1, (want - walked) / (gap(pts[i - 1], pts[i]) || 1))
    out.push({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t })
  }
  return { list: out, all }
}
/** Outlines in a box from 0 to 1. */
const ring = (n: number, f: (t: number) => P) => Array.from({ length: n + 1 }, (_, i) => f((i / n) * 2 * Math.PI))
const FORMS = {
  rect: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }],
  ellipse: ring(32, (t) => ({ x: 0.5 + Math.cos(t) / 2, y: 0.5 + Math.sin(t) / 2 })),
  diamond: [{ x: 0.5, y: 0 }, { x: 1, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 0.5 }, { x: 0.5, y: 0 }],
}

/** points: as on the screen, x and y. Null when it could be anything: then it stays what was drawn. */
export function meant(points: P[]): Meant | null {
  if (points.length < 3) return null
  const { list, all } = even(points, 96)
  const [x, y] = [Math.min(...list.map((p) => p.x)), Math.min(...list.map((p) => p.y))]
  const [w, h] = [Math.max(...list.map((p) => p.x)) - x, Math.max(...list.map((p) => p.y)) - y]
  if (Math.max(w, h) < 30) return null
  const [from, end] = [list[0], list.at(-1)!]

  // A closed one. Every part of the outline has to be drawn, and nothing far from it.
  if (Math.min(w, h) > 20 && gap(from, end) < all * 0.2) {
    const flat = list.map((p) => ({ x: (p.x - x) / w, y: (p.y - y) / h }))
    const fit = (form: P[]) => {
      const off = flat.map((p) => Math.min(...form.slice(1).map((b, i) => far(p, form[i], b))))
      const bare = even(form, 40).list.map((p) => Math.min(...flat.map((q) => gap(p, q))))
      return { mean: off.reduce((s, v) => s + v, 0) / off.length, most: Math.max(...off), bare: Math.max(...bare) }
    }
    const [best] = (Object.keys(FORMS) as (keyof typeof FORMS)[]).map((kind) => ({ kind, ...fit(FORMS[kind]) })).sort((a, b) => a.mean - b.mean)
    if (best.mean < 0.055 && best.most < 0.2 && best.bare < 0.22) return { kind: best.kind, box: { x, y, w, h } }
  }

  // A line that goes somewhere. What comes after its far end is the head.
  const reach = list.map((p) => gap(from, p))
  // The first time it gets there: a head often comes back to the same point.
  let tip = reach.findIndex((r) => r >= Math.max(...reach) * 0.95)
  while (reach[tip + 1] > reach[tip]) tip++
  const to = list[tip]
  const long = reach[tip]
  const step = all / (list.length - 1)
  if (long < 40 || long < tip * step * 0.85) return null
  const after = list.slice(tip)
  const head = Math.max(...after.map((p) => gap(to, p)))
  if (head > long * 0.5) return null
  if (head >= Math.max(8, long * 0.05)) return (after.length - 1) * step <= long * 1.6 ? { kind: 'arrow', from, to } : null
  return long >= tip * step * 0.97 ? { kind: 'line', from, to } : null
}
