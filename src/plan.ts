// Plan first: cards that stand for parts nobody has made yet. Shared by the browser and the server.
import { reading } from './areas.ts'
import type { Rect } from './geometry.ts'
import type { Chat, Item, Msg } from './types.ts'

const [WIDE, SPACE] = [4, 40]

/** The cards of a plan that are left, in the order they are read on the canvas. That order is the plan. */
export const planned = (items: Item[], plan: string) => reading(items.filter((i) => i.plan === plan))

/** The newest plan in a thread that still has cards. */
export const openPlan = (c: Chat, items: Item[]): Msg | undefined => {
  const open = new Set(items.flatMap((i) => i.plan ?? []))
  return open.size ? c.msgs.findLast((m) => open.has(m.id)) : undefined
}
/** Whether its parts were being made before. */
export const begun = (c: Chat, plan: string) => c.msgs.some((m) => m.go === plan)

/** Rows from the left, so the cards are read in the order they were written. */
export function layoutPlan(cards: { id: string; w: number; h: number }[]) {
  const wide = Math.max(...cards.map((c) => c.w)) + SPACE
  const out = new Map<string, { x: number; y: number }>()
  for (let n = 0, y = 0; n < cards.length; n += WIDE) {
    const row = cards.slice(n, n + WIDE)
    row.forEach((c, k) => out.set(c.id, { x: k * wide, y }))
    y += Math.max(...row.map((c) => c.h)) + SPACE
  }
  return out
}

/** How far the cards that still wait have to go, now that a part stands where a card was: aside in its row, and down in the rows below. */
export function makeRoom(cards: Item[], was: Rect, part: Rect, gap: number) {
  const beside = cards.filter((c) => c.x > was.x && c.y < was.y + was.h && c.y + c.h > was.y)
  const below = cards.filter((c) => c.y >= was.y + was.h)
  const [dx, dy] = [part.x + part.w + gap - Math.min(...beside.map((c) => c.x)), part.y + part.h + gap - Math.min(...below.map((c) => c.y))]
  return new Map([...(dx > 0 ? beside.map((c) => [c.id, { x: Math.round(c.x + dx), y: c.y }] as const) : []), ...(dy > 0 ? below.map((c) => [c.id, { x: c.x, y: Math.round(c.y + dy) }] as const) : [])])
}

export const PLAN = `The user wants to see a plan before anything is made. Draw only the plan, with one diagram call: a title that names the thing itself, without the word "plan", and one card for each part you would make, in order: "Name | one short line on what goes in it". Three to eight cards. No arrows, no groups, nothing else, and do not start on the parts. Skitter numbers the cards, so write no numbers. Reply with one short sentence. The user changes the cards, then presses Go.`

const said = (i: Item) => (i.text || i.title || '').replace(/\s*\n+\s*/g, ' | ')
const listed = (cards: Item[]) => cards.map((c, n) => `${n + 1}. ${c.id}: ${said(c)}`).join('\n')

export const build = (cards: Item[], again: boolean) => !cards.length ? 'The user pressed Go, but no cards of the plan are left. Say so, and make nothing.'
  : `The user pressed Go. Make ${again ? 'what is left of the plan' : 'the plan'}, one part after the other, in this order. This is the plan as it is now, with the user's changes:\n${listed(cards)}\nMake each part for real, not as another card. Give everything you make for a part near: its card's id, like near: "${cards[0].id}". The part then takes the place of the card, and the card goes away by itself. Finish a part before you start the next.${again ? ' Parts without a card are done. If you were stopped in the middle of one, finish that first.' : ''} Reply with one or two short sentences at the end.`

export const waits = (cards: Item[]) => `The plan is not made yet, the user has not pressed Go. Its cards now:\n${listed(cards)}\nIf this message is about the plan, change only its cards: edit, delete, or add one with diagram, near one of them. Do not make the parts.`
