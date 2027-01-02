// One line on top of the bar: the most pressing thing, and nothing else. The rest is a press away in the panel.
import { useState, type ReactNode } from 'react'
import { ArrowUp, ChevronRight, RotateCcw, Undo2, X } from 'lucide-react'
import type { Chat, State } from '../../src/types.ts'
import { openPlan } from '../../src/plan.ts'
import { suggestions } from '../../src/suggest.ts'
import { post, type Where } from '../api.ts'
import { asksIn } from '../asks.tsx'
import { gist } from '../md.tsx'
import { SuggestRow } from '../suggested.tsx'
import { readable, type Act } from './message.tsx'
import { PlanRow } from './plan.tsx'
import { Live } from './receipt.tsx'
import { asked as askedHere, hushed, plural, replyTo } from './store.ts'

type Props = { chat?: Chat; state: State; where: Where; act: Act; undone: ReactNode; ideas: ReactNode; show: () => void }

export function Strip({ chat, state, where, act, undone, ideas, show }: Props) {
  const [, redraw] = useState(0)
  const last = chat?.msgs.findLast((m) => !m.steered)
  const key = `${chat?.id}${last?.id}`
  const put = () => (hushed.add(key), redraw((n) => n + 1), document.getElementById('ask')?.focus())
  const asked = chat && asksIn(state).find((q) => q.asks === chat.id)
  // What is shown beside the things it is about is not said a second time down here.
  const there = askedHere(where).some((a) => a.seen && a.chat === chat?.id && replyTo(chat, a.said)?.id === last?.id)
  const waits = chat?.queue?.length ?? 0
  const all = <ChevronRight aria-hidden />
  const rows: ReactNode[] = []
  if (undone) rows.push(undone)
  if (asked) rows.push(<button type="button" className="now" onClick={show}><b className="q" aria-hidden>?</b><span className="doing" dir="auto">{asked.text}</span><small>Answer</small>{all}</button>)
  if (chat?.busy && !there) rows.push(<button type="button" className="now" title="Open the chat" onClick={show}><i className="live" aria-hidden /><Live chat={chat} /><small>{[last?.steps?.length && `step ${last.steps.length}`, waits && `${waits} next`].filter(Boolean).join(', ')}</small>{all}</button>)
  if (chat?.held && waits) rows.push(<div className="answer held"><p dir="auto"><b>{plural(waits, 'message')} waiting</b> {chat.queue![0].text}</p><div><button type="button" className="solid" onClick={() => void post('chat-go', { ...where, chat: chat.id })}>Send<ArrowUp /></button><button type="button" className="icon" title="See and change them" aria-label="See what waits" onClick={show}>{all}</button></div></div>)
  if (suggestions(state.was, state.doc).length) rows.push(<SuggestRow state={state} where={where} onSee={act.see} />)
  if (chat && !chat.busy && !waits && openPlan(chat, state.doc.items)) rows.push(<PlanRow chat={chat} state={state} where={where} />)
  const choose = !chat?.busy && last?.ways && !last.kept ? last.ways.filter((w) => w.ids.length) : []
  if (choose.length) rows.push(<button type="button" className="now" onClick={show}><span className="doing">{choose.length} to choose from</span><small>Keep one on the canvas</small>{all}</button>)
  if (!there && !choose.length && !chat?.busy && !chat?.held && last?.role === 'agent' && !hushed.has(key)) {
    const short = last.error ? readable(last.text) : gist(last.text) || last.text.slice(0, 200)
    const made = last.made?.[0]
    rows.push(
      <div className={`answer ${last.error ? 'bad' : ''}`}>
        <button type="button" className="read" title="Read all" onClick={show}><p dir="auto">{short || (last.stopped ? 'Stopped' : 'Done')}</p><ChevronRight className="tiny" aria-hidden /></button>
        <div>
          {last.error && <button type="button" title="Try again, in a copy of the canvas" onClick={() => void act.again(last)}><RotateCcw />Try again</button>}
          {made && <button type="button" className="go" title="Show on the canvas" onClick={() => act.go(made.id)}>{made.name}</button>}
          {last.undo && <button type="button" className="icon" title="Undo what this drew" aria-label="Undo what this drew" onClick={() => void act.undo(last)}><Undo2 /></button>}
          <button type="button" className="icon" title="Put away" aria-label="Put away" onClick={put}><X /></button>
        </div>
      </div>,
    )
  }
  if (!rows.length) return ideas
  return <div className="strip">{rows[0]}{rows.length > 1 && <button type="button" className="rest" title="See all of it in the chat" aria-label={`${rows.length - 1} more in the chat`} onClick={show}>+{rows.length - 1}</button>}</div>
}
