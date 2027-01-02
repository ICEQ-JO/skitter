// Where everything goes on the small map: how much of the world it shows, and which names fit. No page needed.
import type { Rect } from './camera.ts'

export type Fit = { k: number; x: number; y: number } // world to map: n * k + x
export const AIR = 10 // around what is on the map, so names and the view box have room

const over = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const within = (o: Rect, r: Rect) => r.x >= o.x && r.y >= o.y && r.x + r.w <= o.x + o.w && r.y + r.h <= o.y + o.h
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** As big as it may be, in the shape of the canvas, so a wide one does not take a square. */
export function sizeFor(b: Rect, most: { w: number; h: number }, least: { w: number; h: number }) {
  const k = Math.min((most.w - AIR * 2) / Math.max(1, b.w), (most.h - AIR * 2) / Math.max(1, b.h), 0.22)
  return { w: Math.round(clamp(b.w * k + AIR * 2, least.w, most.w)), h: Math.round(clamp(b.h * k + AIR * 2, least.h, most.h)) }
}

/** The part of the world on the map: the canvas, and the view when it hangs out. Far away the view stops at the rim, or the canvas would become a dot. */
export function reach(b: Rect, v: Rect, ratio: number): Rect {
  const [far, tall] = [Math.max(b.w, b.h * ratio) * 0.6, Math.max(b.h, b.w / ratio) * 0.6]
  const [x, y] = [clamp(v.x, b.x - far, b.x), clamp(v.y, b.y - tall, b.y)]
  return { x, y, w: clamp(v.x + v.w, b.x + b.w, b.x + b.w + far) - x, h: clamp(v.y + v.h, b.y + b.h, b.y + b.h + tall) - y }
}

/** lean: a thin tall canvas stands at the left, which leaves the right to its names. */
export function fitTo(r: Rect, w: number, h: number, lean = false): Fit {
  const k = Math.min((w - AIR * 2) / Math.max(1, r.w), (h - AIR * 2) / Math.max(1, r.h))
  return { k, x: (w - r.w * k) / (lean ? 8 : 2) - r.x * k, y: (h - r.h * k) / 2 - r.y * k }
}
export const onMap = (r: Rect, f: Fit): Rect => ({ x: r.x * f.k + f.x, y: r.y * f.k + f.y, w: r.w * f.k, h: r.h * f.k })

/** The view box, always whole inside the map and never too small to grab. */
export function frameOn(v: Rect, f: Fit, w: number, h: number): Rect {
  const r = onMap(v, f)
  const [x, y] = [clamp(r.x, 2, w - 14), clamp(r.y, 2, h - 14)]
  return { x, y, w: Math.max(12, Math.min(w - 2, r.x + r.w) - x), h: Math.max(12, Math.min(h - 2, r.y + r.h) - y) }
}

/** Whole words only. Nothing at all when too little would be left to know it by. */
export function wordsIn(text: string, room: number, wide: (s: string) => number): string {
  const all = text.replace(/\s+/g, ' ').trim()
  if (!all || wide(all) <= room) return all
  const words = all.split(' ')
  while (words.length > 1) {
    words.pop()
    // A name does not end on a small word or a loose sign.
    while (words.length > 1 && /^(\W+|and|or|the|a|an|of|to|in|on|for|with|we|our|is|und|der|die|das|et|de|la|y)$/i.test(words.at(-1)!)) words.pop()
    const cut = `${words.join(' ').replace(/[\s,;:.–-]+$/, '')}…`
    if (cut.length < 7) return ''
    if (wide(cut) <= room) return cut
  }
  return ''
}

export type Named = { id: string; text: string; r: Rect; big: boolean } // r: in the pixels of the map
export type Label = { id: string; text: string; x: number; y: number; w: number; big: boolean }
export const TALL = 13

/** Which names stand on the map, and where. They never cover each other; the bigger the thing, the sooner it gets its name. */
export function labels(all: Named[], solid: Rect[], w: number, h: number, wide: (s: string, big: boolean) => number): Label[] {
  const taken: Rect[] = []
  const out: Label[] = []
  const boxes = all.filter((n) => !n.big)
  // A heading may touch what is next to it a little, since it says more than the names of its sections.
  const order = all.toSorted((a, b) => +b.big - +a.big || b.r.w * b.r.h - a.r.w * a.r.h)
  for (const n of order) {
    const { r } = n
    const full = wide(n.text, n.big)
    const others = boxes.filter((b) => b !== n && !within(b.r, r) && !within(r, b.r)).map((b) => b.r)
    const spots = n.big
      ? [{ x: r.x, y: r.y + (r.h - TALL) / 2, room: w - r.x }, { x: r.x, y: r.y + r.h - TALL, room: w - r.x }, { x: r.x, y: r.y - TALL, room: w - r.x }]
      : [{ x: r.x, y: r.y - TALL, room: w - r.x }, { x: r.x + r.w + 4, y: r.y + r.h / 2 - TALL / 2, room: w - r.x - r.w - 4 }, ...(r.h > TALL + 3 ? [{ x: r.x + 3, y: r.y + 1, room: r.w - 5 }] : []), { x: r.x, y: r.y - TALL, room: r.w }]
    let done: Label | undefined
    for (const s of spots) {
      for (const room of full <= Math.min(s.room, r.w) ? [s.room] : [s.room, Math.min(s.room, r.w)]) {
        const text = wordsIn(n.text, room - 2, (t) => wide(t, n.big))
        if (!text) continue
        const at = { x: s.x, y: s.y, w: wide(text, n.big) + 2, h: TALL }
        if (at.x < 1 || at.y < 0 || at.x + at.w > w - 1 || at.y + at.h > h) continue
        if (taken.some((t) => over(t, { ...at, w: at.w + 4 })) || solid.some((t) => over(t, at)) || (s.x !== r.x + 3 && others.some((t) => over(t, n.big ? { ...at, y: at.y + 4, h: 5 } : { ...at, y: at.y + 2, h: TALL - 4 })))) continue
        done = { id: n.id, text, x: at.x, y: at.y, w: at.w, big: n.big }
        taken.push(at)
        break
      }
      if (done) break
    }
    if (done) out.push(done)
  }
  return out
}
