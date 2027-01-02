// How a hand moves: the maths behind the cursors of agents. Nothing here knows about the page, and time comes from outside.
import type { Rect } from '../src/geometry.ts'

export type Point = { x: number; y: number }
/** Where it is, how fast, and how that changes. Per millisecond. */
export type Motion = { p: Point; v: Point; a: Point }
/** One movement: a curve for each direction, from t0 on, for ms. */
export type Leg = { x: number[]; y: number[]; t0: number; ms: number }
/** A place to be at a moment. ms: how long getting there takes. v: the speed it goes through with, or none to stop there. r: what is there. */
export type Stop = Point & { at: number; ms: number; v?: Point; r?: Rect }

const ZERO = { x: 0, y: 0 }
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Far takes longer than near, but not by as much (Fitts). In pixels on the screen. */
export const timeFor = (px: number) => clamp(80 + 84 * Math.log2(1 + px / 12), 120, 620)

/** The smoothest way from a motion to a place (least jerk). It starts with the speed it has, so a new target never restarts it. */
function curve(p0: number, v0: number, a0: number, p1: number, v1: number, T: number, bow: number) {
  const h = p1 - p0
  const c = [p0, v0, a0 / 2, (20 * h - (8 * v1 + 12 * v0) * T - 3 * a0 * T ** 2) / (2 * T ** 3), (-30 * h + (14 * v1 + 16 * v0) * T + 3 * a0 * T ** 2) / (2 * T ** 4), (12 * h - 6 * (v1 + v0) * T - a0 * T ** 2) / (2 * T ** 5), 0]
  // The bow is nothing at both ends, and so are its speed and pull: 64 u³(1 - u)³
  ;[1, -3, 3, -1].forEach((n, i) => (c[i + 3] += (64 * bow * n) / T ** (i + 3)))
  return c
}

/** straight: for carrying something, which moves in a line beside it. */
export function reach(from: Motion, to: Stop, t0: number, ms: number, straight = false): Leg {
  const [dx, dy] = [to.x - from.p.x, to.y - from.p.y]
  const far = Math.hypot(dx, dy)
  // An arm turns around its elbow, so a long way is a slight arc over the top.
  const bow = straight || to.v || !far ? 0 : far * 0.07
  const side = dx < 0 ? -1 : 1
  const v = to.v ?? ZERO
  return { t0, ms, x: curve(from.p.x, from.v.x, from.a.x, to.x, v.x, ms, (bow * side * dy) / (far || 1)), y: curve(from.p.y, from.v.y, from.a.y, to.y, v.y, ms, (-bow * side * dx) / (far || 1)) }
}

const sum = (c: number[], t: number) => c.reduceRight((n, k) => n * t + k, 0)
const slope = (c: number[]) => c.slice(1).map((k, i) => k * (i + 1))
export function motion(leg: Leg, now: number): Motion {
  const t = clamp(now - leg.t0, 0, leg.ms)
  const [vx, vy] = [slope(leg.x), slope(leg.y)]
  return { p: { x: sum(leg.x, t), y: sum(leg.y, t) }, v: { x: sum(vx, t), y: sum(vy, t) }, a: { x: sum(slope(vx), t), y: sum(slope(vy), t) } }
}
export const still = (p: Point): Motion => ({ p, v: ZERO, a: ZERO })

const mid = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
const inside = (r: Rect, p: Point) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h

/** Row by row, as one reads. Things that stand beside each other are one row, also when not quite level. */
export function inOrder<T extends Rect>(all: T[]): T[] {
  const rows: { lo: number; hi: number; list: T[] }[] = []
  for (const r of [...all].sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
    const row = rows.at(-1)
    const y = r.y + r.h / 2
    if (row && y >= row.lo && y <= row.hi) row.list.push(r)
    else rows.push({ lo: r.y, hi: r.y + r.h, list: [r] })
  }
  return rows.flatMap((r) => r.list.sort((a, b) => a.x - b.x))
}

/** From one thing to what is near it, along the row rather than down, like drawing a flow. */
export function along<T extends Rect>(all: T[]): T[] {
  const rest = inOrder(all)
  const list = rest.splice(0, 1)
  while (rest.length) {
    const a = mid(list.at(-1)!)
    const far = rest.map(mid).map((b) => Math.hypot(b.x - a.x, 2 * (b.y - a.y)))
    list.push(...rest.splice(far.indexOf(Math.min(...far)), 1))
  }
  return list
}

/** Nothing new waits longer than this to be seen, however much there is. */
export const MOST = 900
const BEAT = 105 // a hand does not do more than about nine things a second

/** When it is at each place, in milliseconds from now. lead: how long it takes to get to the first one. */
export function pace(all: Rect[], lead: number, how?: 'reading' | 'drawing'): { r: Rect; at: number }[] {
  // What holds the others is there with the first of them.
  const list = (how === 'drawing' ? along : inOrder)(all.filter((r) => !all.some((o) => o !== r && o.w * o.h < r.w * r.h && inside(r, mid(o)))))
  const reading = how === 'reading'
  const first = reading ? lead : Math.min(lead, 220)
  const step = list.length < 2 ? 0 : reading ? Math.min(420, 2400 / (list.length - 1)) : Math.min(140, (MOST - first) / (list.length - 1))
  return list.map((r, i) => ({ r, at: first + i * step }))
}

/** The stops of a walk. With many things it goes over several of them in one move. */
export function walk(plan: { r: Rect; at: number }[], tip: (r: Rect) => Point, now: number, reading = false): Stop[] {
  const step = plan.length > 1 ? plan[1].at - plan[0].at : 0
  const every = step ? Math.max(1, Math.ceil(BEAT / step)) : 1
  const some = plan.filter((_, i) => i % every === 0 && (i === 0 || i + every <= plan.length - 1))
  if (plan.length > 1) some.push(plan.at(-1)!)
  return some.map(({ r, at }, i) => {
    const gap = i ? at - some[i - 1].at : at
    const [p, a, b] = [tip(r), i ? tip(some[i - 1].r) : null, some[i + 1]]
    const rests = !i || !b || gap >= 170
    const q = b && tip(b.r)
    return { ...p, r, at: now + at, ms: i && rests ? gap * (reading ? 0.72 : 0.84) : gap, ...(!rests && a && q && { v: { x: (0.5 * (q.x - a.x)) / (b.at - some[i - 1].at), y: (0.5 * (q.y - a.y)) / (b.at - some[i - 1].at) } }) }
  })
}

/** When this place is reached: its own moment, that of the first thing in it, or that of what is nearest. */
export function timeAt(plan: { r: Rect; at: number }[], r: Rect): number {
  const own = plan.find((s) => Math.abs(s.r.x - r.x) < 1 && Math.abs(s.r.y - r.y) < 1 && Math.abs(s.r.w - r.w) < 1)
  if (own) return own.at
  let [best, at] = [Infinity, 0]
  for (const s of plan) {
    const m = mid(s.r)
    const d = Math.hypot(Math.max(r.x - m.x, 0, m.x - r.x - r.w), Math.max(r.y - m.y, 0, m.y - r.y - r.h))
    if (d < best) (best = d), (at = s.at)
  }
  return at
}

/** A view that follows: it speeds up and slows down, and is there in about ms. Returns the new place and speed. */
export function trail(x: number, v: number, to: number, dt: number, ms: number): [number, number] {
  const w = 4 / ms
  const e = Math.exp(-w * dt)
  const d = x - to
  const n = (v + w * d) * dt
  return [to + (d + n) * e, (v - w * n) * e]
}
