// A plan first: numbers on its cards, and Go on the canvas and in the chat.
import { Play, Plus } from 'lucide-react'
import type { Chat, Item, State } from '../../src/types.ts'
import { heading } from '../../src/areas.ts'
import { begun, openPlan, planned } from '../../src/plan.ts'
import type { Rect } from '../../src/geometry.ts'
import { post, type Where } from '../api.ts'
import { bounds } from '../camera.ts'
import { brainNow } from '../brain.tsx'
import { plural } from './store.ts'

export const goPlan = (where: Where, chat: Chat, plan: string, fail?: (why: string) => void) => post('chat', { ...where, chat: chat.id, go: plan, ...brainNow(chat) }, fail)
const word = (chat: Chat, plan: string) => (begun(chat, plan) ? 'Go on' : 'Go')

/** The title right above the cards. */
const headOf = (items: Item[], r: Rect) => items.find((i) => heading(i) && i.y < r.y && i.y + i.h > r.y - 120 && i.x < r.x + r.w && i.x + i.w > r.x)
/** The label of a plan says what it is, so the names of places leave it alone. */
export const planNames = (state: State) => state.chats.flatMap((c) => {
  const plan = !c.busy && openPlan(c, state.doc.items)
  const cards = plan ? planned(state.doc.items, plan.id) : []
  return cards.length ? [...cards.map((i) => i.id), headOf(state.doc.items, bounds(cards)!)?.id ?? ''] : []
})

/** Above the box you write in, as long as cards are left. */
export function PlanRow({ chat, state, where }: { chat: Chat; state: State; where: Where }) {
  const plan = !chat.busy && !chat.queue?.length && openPlan(chat, state.doc.items)
  if (!plan) return null
  const n = planned(state.doc.items, plan.id).length
  const again = begun(chat, plan.id)
  return (
    <div className="plan-row">
      <span><b>{again ? `${plural(n, 'part')} left` : `A plan with ${plural(n, 'part')}`}</b><small>{again ? 'Go on when you are ready' : 'Change the cards as you like'}</small></span>
      <button type="button" className="solid" onClick={() => void goPlan(where, chat, plan.id)}><Play />{word(chat, plan.id)}</button>
    </div>
  )
}

/** On the canvas: a number on each card, and what to do with the plan above them. */
export function PlanTags({ state, where, quiet, onAdd }: { state: State; where: Where; quiet: boolean; onAdd: (last: Item, plan: string) => void }) {
  if (!state.doc.items.some((i) => i.plan)) return null
  return state.chats.filter((c) => !c.way).flatMap((c) => {
    const plan = openPlan(c, state.doc.items)
    if (!plan) return []
    const cards = planned(state.doc.items, plan.id)
    const r = bounds(cards)!
    // Not over the title of the plan.
    const head = headOf(state.doc.items, r)
    return [
      ...cards.map((i, n) => <i key={i.id} className="plan-n" style={{ left: i.x, top: i.y }}>{n + 1}</i>),
      ...(quiet || c.busy ? [] : [
        <div key={plan.id} className="ui way-tag plan-tag" style={{ left: r.x, top: head?.y ?? r.y }}>
          <b>{plural(cards.length, 'part')}</b>
          <button type="button" className="plan-add" onClick={() => onAdd(cards.at(-1)!, plan.id)}><Plus />Add</button>
          <button type="button" onClick={() => void goPlan(where, c, plan.id)}>{word(c, plan.id)}</button>
        </div>,
      ]),
    ]
  })
}
