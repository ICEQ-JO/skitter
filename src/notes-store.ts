// What the server does for notes: saving one that others write in too, today's note, and finding tags.
import { DAY, dayText, hasTag, merge, plainLooking } from './notes.ts'
import { Oops, type Board, type Store } from './store.ts'
import { linkName } from './wiki.ts'

const written = new WeakMap<Board, { id: string; rev: number; at: number }>()

/**
 * Saves a note that was typed over `was`. What someone else changed meanwhile stays, so nobody's words are lost.
 * One sitting of writing is one step to undo, not one per pause.
 */
export function saveText(board: Board, id: string, text: string, was: string) {
  if (typeof text !== 'string' || typeof was !== 'string') throw new Oops('text and was must be text')
  const item = board.need(board.snap.doc, id)
  const now = item.text ?? ''
  const next = merge(was, text, now)
  if (next !== now) {
    const last = written.get(board)
    const goingOn = last?.id === id && last.rev === board.side.rev && Date.now() - last.at < 60_000
    board.apply([{ op: 'set', id, props: { text: next, ...(item.type === 'note' && item.md === undefined && plainLooking(now) && { md: true }) } }], 'user')
    if (goingOn) board.fold()
    written.set(board, { id, rev: board.side.rev, at: Date.now() })
  }
  return { text: next, rev: board.side.rev }
}

export const DAILY = 'daily-notes'
const [W, GAP] = [360, 40]
/**
 * Today's note, made when it is not there. Daily notes have a canvas of their own in the project, laid out like
 * a calendar: a column for each weekday and a row for each week, the newest at the bottom.
 */
export function today(store: Store, project: string, day: string) {
  if (!DAY.test(day) || Number.isNaN(Date.parse(day))) throw new Oops('day looks like 2026-12-29')
  const board = store.get(project, DAILY, true)
  const { items } = board.snap.doc
  const id = `day-${day}`
  const found = items.find((i) => i.id === id || i.title === day)
  if (found) return { canvas: DAILY, id: found.id, made: false }
  const date = new Date(`${day}T12:00:00Z`)
  const weekday = (date.getUTCDay() + 6) % 7
  const monday = (d: string) => { const t = new Date(`${d}T12:00:00Z`); return t.getTime() - ((t.getUTCDay() + 6) % 7) * 86_400_000 }
  const beside = items.find((i) => i.title && DAY.test(i.title) && monday(i.title) === monday(day))
  const y = beside ? beside.y : items.length ? Math.max(...items.map((i) => i.y + i.h)) + GAP * 2 : 0
  const [made] = board.apply([{ op: 'add', item: { id, type: 'note', md: true, title: day, text: dayText(day), auto: true, x: weekday * (W + GAP), y, w: W, h: 260 } }], 'user')
  return { canvas: DAILY, id: made, made: true }
}

/** Everything that has a tag, on every canvas, this project first. */
export function tagged(boards: Board[], tag: string, project = '') {
  return boards.toSorted((a, b) => +(b.project === project) - +(a.project === project))
    .flatMap((b) => b.snap.doc.items.flatMap((i) => (i.type !== 'mark' && i.text && hasTag(i.text, tag) ? [{ project: b.project, canvas: b.canvas, id: i.id, name: linkName(i), type: i.shape ?? i.type }] : [])))
    .slice(0, 200)
}
