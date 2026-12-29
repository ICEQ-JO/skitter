// A box can hold a whole canvas. This is the arithmetic of going in and out, shared by the app and the tests.
import { cropped, room } from './crop.ts'
import type { Rect } from './geometry.ts'
import type { Doc, Item } from './types.ts'

export type Eye = { x: number; y: number; k: number }
type Size = { w: number; h: number }

/** What can hold a canvas: a box, a card, a note or a section. */
export const canHold = (i: Pick<Item, 'type'>) => i.type === 'shape' || i.type === 'note' || i.type === 'section'

const EMPTY = { x: -600, y: -400, w: 1200, h: 800 }
/** The room a canvas takes, which is what the box shows of it. */
export const roomOf = (doc: Doc) => room(cropped(doc, [])) ?? EMPTY

/** Where in a box its canvas is drawn. Its name stays above. Pointed shapes have less room. */
export function paneOf(i: Item): Rect {
  const [x, y, w, h] = i.type === 'section' ? [0.04, 0.05, 0.92, 0.9] : /diamond|ellipse|triangle|cloud|hexagon|person/.test(i.shape ?? '') ? [0.2, 0.36, 0.6, 0.42] : [0.06, 0.3, 0.88, 0.62]
  return { x: i.x + i.w * x, y: i.y + i.h * y, w: i.w * w, h: i.h * h }
}

/** How a canvas sits in its pane: its size there, and both middles. */
export function fitted(pane: Rect, inner: Rect) {
  const s = Math.min(pane.w / inner.w, pane.h / inner.h)
  return { s, out: { x: pane.x + pane.w / 2, y: pane.y + pane.h / 2 }, in: { x: inner.x + inner.w / 2, y: inner.y + inner.h / 2 } }
}
/** The eye that sees inside exactly what `eye` saw in the box, so the change cannot be seen. */
export function goIn(eye: Eye, pane: Rect, inner: Rect): Eye {
  const f = fitted(pane, inner)
  return { x: f.in.x + (eye.x - f.out.x) / f.s, y: f.in.y + (eye.y - f.out.y) / f.s, k: eye.k * f.s }
}
export function goOut(eye: Eye, pane: Rect, inner: Rect): Eye {
  const f = fitted(pane, inner)
  return { x: f.out.x + (eye.x - f.in.x) * f.s, y: f.out.y + (eye.y - f.in.y) * f.s, k: eye.k / f.s }
}

/** Nearly filling the window. Zooming stops at 8, so a small box on a big screen counts a little earlier. */
export const FULL = 0.92
export const enterAt = (box: Size, view: Size) => Math.min(7.5, FULL * Math.min(view.w / box.w, view.h / box.h))
/** How far the approach has come, 0 to 1: the box fades to what is inside over the last part of the way. */
export const nearness = (k: number, at: number) => Math.max(0, Math.min(1, (k / at - 0.7) / 0.3))

/** This zoom by f, to k, went over the line where a box nearly fills the window. */
export const crosses = (f: number, k: number, at: number) => f > 1 && k >= at && k / f < at
/** One zoom by a person: by f, to k, towards a box. middle: the middle of the view is on that box. */
export function dives({ f, k, at, middle, late = false }: { f: number; k: number; at: number; middle: boolean; late?: boolean }) {
  // Being there already, or a jump, never goes in. late: they came over the line by zooming, but could not go in then.
  return f > 1 && f < 2 && middle && k >= at && (late || crosses(f, k, at))
}

/** Zooming out, one gesture long. It leaves after real travel, past half of what shows the whole canvas. */
export function leaving() {
  let [out, last] = [0, -Infinity]
  return (f: number, k: number, all: number, now: number) => {
    if (f >= 1 || now - last > 800) out = 0
    last = now
    if (f < 1) out -= Math.log(f)
    if (out < 0.3 || k > all * 0.55) return false
    out = 0
    return true
  }
}
/** The zoom that shows everything inside, as the button does. */
export const allAt = (inner: Rect, view: Size) => Math.max(0.02, Math.min(1.25, (view.w - 112) / inner.w, (view.h - 112) / inner.h))
