// Questions agents pin to things, and the answers. On the canvas and above the box you write in.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUp, MapPin } from 'lucide-react'
import type { Chat, Item, State } from '../src/types.ts'
import { nameOf } from '../src/areas.ts'
import { post, type Where } from './api.ts'
import { careful } from './brain.tsx'

export const asksIn = (state: State) => state.doc.items.filter((i) => i.type === 'mark' && i.asks)

function Answers({ q, where, onDone }: { q: Item; where: Where; onDone?: () => void }) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const say = async (answer: string) => {
    if (sent) return
    setSent(true)
    if (await post('answer', { ...where, id: q.id, text: answer, careful: careful() || undefined })) onDone?.()
    else setSent(false)
  }
  return (
    <form onSubmit={(e) => (e.preventDefault(), text.trim() && void say(text))} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation() }}>
      {!!q.picks?.length && <div className="picks">{q.picks.map((p) => <button key={p} type="button" dir="auto" disabled={sent} onClick={() => void say(p)}>{p}</button>)}</div>}
      <div className="own">
        <input dir="auto" value={text} disabled={sent} onChange={(e) => setText(e.target.value)} placeholder={q.picks?.length ? 'Or say it yourself' : 'Your answer'} aria-label="Your answer" />
        {text.trim() ? <button className="icon solid" aria-label="Answer" disabled={sent}><ArrowUp /></button> : <button type="button" className="soft" disabled={sent} onClick={() => void say('')}>You decide</button>}
      </div>
    </form>
  )
}

/** One stands open at a time, under what it is about so it does not hide it. A click on a pin opens or closes it. */
export function Asks({ asks, where, small, find }: { asks: Item[]; where: Where; small: boolean; find: (id: string) => Item | undefined }) {
  const [chosen, choose] = useState<string | null>() // nothing chosen yet: the first one. null: all closed
  const [stage, setStage] = useState<Element | null>(null) // not there yet while the canvas is drawn for the first time
  useEffect(() => setStage(document.querySelector('.stage')), [])
  const now = chosen === null ? undefined : asks.find((q) => q.id === chosen) ?? asks[0]
  return asks.map((q) => {
    const [open, on] = [q === now, q.on ? find(q.on) : undefined]
    const card = open && <><h4 dir="auto">{q.text}</h4><Answers q={q} where={where} /></>
    return (
      <div key={q.id} className={`pin asks ${open ? 'open' : ''}`} style={{ left: q.x, top: q.y }}>
        <button aria-expanded={open} aria-label={`Question: ${q.text}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => choose(open ? null : q.id)}><b>?</b></button>
        {!open ? <span dir="auto">{q.text}</span>
          : small ? stage && createPortal(<div className="ui ask-sheet">{card}</div>, stage)
          : <div className={`ui mark-card ${on ? 'under' : ''}`} style={on && { left: on.x - q.x, top: on.y + on.h - q.y }}>{card}</div>}
      </div>
    )
  })
}

/** The same questions in the thread of the agent that asked. */
export function AskRow({ chat, state, where, onGo }: { chat: Chat; state: State; where: Where; onGo: (id: string) => void }) {
  return asksIn(state).filter((q) => q.asks === chat.id).map((q) => {
    const on = state.doc.items.find((i) => i.id === q.on)
    return (
      <div key={q.id} className="ask-row">
        <p dir="auto"><b>{q.text}</b>{on && <button type="button" onClick={() => onGo(on.id)}><MapPin aria-hidden />{nameOf(on)}</button>}</p>
        <Answers q={q} where={where} />
      </div>
    )
  })
}
