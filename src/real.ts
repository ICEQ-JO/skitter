// "Make it real": what counts as a sketch, what goes along with it, and what the agent is asked. Shared by the app and the server.
import { bounds, hits, inside, type Rect } from './geometry.ts'
import type { Doc, Item } from './types.ts'

const RULES = `Use the colors and fonts of the project's design.css. Make buttons, fields and tabs work. Notes and marks beside the sketch are instructions, not part of the screen. Invent no facts, names or numbers: where the sketch gives none, leave a plain placeholder.`
export const MAKE = `Make this real. The picture and the selected items are a rough wireframe of one screen. Build it as one working frame next to the item furthest right, sized for the screen it shows. Keep its words, order and layout. ${RULES}`
export const AGAIN = `Make the screen real again. The selected frame is the screen made before. The picture and the other items are the sketch and what to change. Change that frame with edit, do not make a second one. Keep what nothing asks you to change. ${RULES}`

export const SHAPED = `Make this real, as a clean drawing on the canvas. The picture and the selected items are a rough sketch. Redraw it beside the item furthest right with shapes, lines and words I can move and edit one by one, not as a frame. Keep its words and layout, and make crooked lines straight. Notes and marks beside the sketch are instructions, not part of the drawing. Invent no facts, names or numbers.`

/** The selection, with what is in a selected section. */
const spread = (items: Item[], sel: string[]) => {
  const areas = items.filter((i) => i.type === 'section' && sel.includes(i.id))
  return items.filter((i) => i.type !== 'mark' && (sel.includes(i.id) || areas.some((s) => s !== i && inside(s, i))))
}

/** Whether a screen made before is in it. */
export const screened = (items: Item[], sel: string[]) => spread(items, sel).some((i) => i.type === 'html')

/** Offered for pen strokes, or two shapes, or a screen made before with something drawn or written next to it. */
export function sketchy(items: Item[], sel: string[]) {
  const picked = spread(items, sel)
  const n = (...types: Item['type'][]) => picked.filter((i) => types.includes(i.type)).length
  return !!n('ink') || n('shape') >= 2 || (!!n('html') && !!n('shape', 'note', 'text', 'image'))
}

const BESIDE = 160
const near = (r: Rect, i: Item) => i.x < r.x + r.w + BESIDE && i.x + i.w > r.x - BESIDE && i.y < r.y + r.h + BESIDE && i.y + i.h > r.y - BESIDE

/** What goes to the agent. Notes and words written beside the sketch come along, and so do marks on it or beside it. */
export function sketchOf({ items }: Doc, sel: string[]) {
  const picked = spread(items, sel)
  const room = bounds(picked)
  if (!room) return { ids: [], marks: [], screen: false }
  const more = items.filter((i) => (i.type === 'note' || i.type === 'text') && !picked.includes(i) && near(room, i))
  const ids = [...picked, ...more].map((i) => i.id)
  const marks = items.filter((i) => i.type === 'mark' && !i.asks && (i.on ? ids.includes(i.on) : near(room, i))).map((i) => i.id)
  return { ids, marks, screen: picked.some((i) => i.type === 'html') }
}

/** Where the arrow to a new screen starts: the biggest drawn box or picture, else a stroke. Notes are what was asked, not the sketch. */
export function fromOf(items: Item[], about: string[]) {
  const rank = (i: Item) => (i.type === 'shape' || i.type === 'image' ? 2 : i.type === 'ink' ? 1 : 0)
  return items.filter((i) => about.includes(i.id) && i.type !== 'html' && i.type !== 'section').sort((a, b) => rank(b) - rank(a) || b.w * b.h - a.w * a.h)[0]?.id
}

/** What can go once the screen is there: what was drawn, and the words in it. Words beside it stay, they may be about something else. */
export function drawnOf(items: Item[], about: string[]) {
  const mine = items.filter((i) => about.includes(i.id))
  const drawn = mine.filter((i) => i.type === 'ink' || i.type === 'shape' || i.type === 'image')
  const room = bounds(drawn)
  return room ? mine.filter((i) => drawn.includes(i) || ((i.type === 'text' || i.type === 'note') && hits(i, room))).map((i) => i.id) : []
}
