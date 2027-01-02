// What a reply did: while it works the steps, and after that the things it made, small, to go to or take back.
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ChevronRight, Undo2 } from 'lucide-react'
import type { Chat, Item, Msg, State, Step } from '../../src/types.ts'
import { endsOf, nameOf } from '../../src/areas.ts'
import type { Act } from './message.tsx'
import { lasted, plural, since } from './store.ts'
import { Small } from './ways.tsx'

/** The canvas as it is now. Changes far less often than the words of a reply that is being written. */
export const Now = createContext<Pick<State, 'doc' | 'project' | 'canvas'> | null>(null)
export const useNamed = () => {
  const doc = useContext(Now)?.doc
  return (id: string) => {
    const i = doc?.items.find((i) => i.id === id)
    const a = i ? undefined : doc?.arrows.find((a) => a.id === id)
    return i ? nameOf(i).slice(0, 40) : a && endsOf(a, doc!.items)
  }
}

/** The one line that says what is happening now, counting. */
export function Live({ chat }: { chat: Chat }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return <><span className="doing">{chat.status ?? 'Thinking'}</span><span className="secs">{lasted(Math.max(0, Math.round((Date.now() - since(chat)) / 1000)))}</span></>
}

const Did = ({ s, act }: { s: Step; act: Act }) => {
  const inside = <><span>{s.name}</span>{s.detail && <i>{s.detail}</i>}</>
  return <li>{s.ids?.length ? <button type="button" title="Show on the canvas" onClick={() => act.see(s.ids!)}>{inside}</button> : <div>{inside}</div>}</li>
}
export const Steps = ({ steps, act }: { steps: Step[]; act: Act }) => <ol className="steps">{steps.map((s, i) => <Did key={i} s={s} act={act} />)}</ol>

/** The last few steps in sight, so you can see it move without reading a log. */
export function Working({ chat, steps = [], act }: { chat: Chat; steps?: Step[]; act: Act }) {
  const [all, setAll] = useState(false)
  const more = steps.length - 3
  return (
    <div className="at-work">
      <p className="at"><i className="live" aria-hidden /><Live chat={chat} /></p>
      {!!steps.length && <Steps steps={all ? steps : steps.slice(-3)} act={act} />}
      {more > 0 && !all && <button type="button" className="earlier" onClick={() => setAll(true)}>{plural(more, 'earlier step')}</button>}
    </div>
  )
}

const LONG = 12 // a step names no more things than this
export function Receipt({ m, act }: { m: Msg; act: Act }) {
  const now = useContext(Now)
  const [doing, setDoing] = useState(false)
  const [back, setBack] = useState(false)
  const made = m.made ?? []
  const ids = useMemo(() => new Set([...(m.steps ?? []).flatMap((s) => s.ids ?? []), ...made.map((x) => x.id)]), [m.steps?.length, made.length])
  const items: Item[] = now?.doc.items.filter((i) => ids.has(i.id) && i.type !== 'mark') ?? []
  if (!made.length && !m.undo) return null
  const undo = m.undo && <button type="button" className="undo" disabled={doing} title="Takes back what this reply did to the canvas. Everything after it stays." onClick={async () => (setDoing(true), (await act.undo(m)) && setBack(true), setDoing(false))}><Undo2 />Undo</button>
  const shown = made.filter((x) => items.some((i) => i.id === x.id))
  if (!items.length) return <div className="receipt gone"><p><b dir="auto">{made[0]?.name ?? 'Changed the canvas'}</b><small>{back ? 'Taken back' : made.length ? 'Not on the canvas any more' : 'Took things away'}</small></p>{undo}</div>
  // The picture shows where most of it happened, without the title over it.
  const most = new Set(m.steps?.reduce<string[]>((a, s) => ((s.ids?.length ?? 0) > a.length ? s.ids! : a), []))
  const main = items.filter((i) => most.has(i.id) && i.type !== 'text')
  const face = main.length ? main : items
  const exact = !m.steps?.some((s) => (s.ids?.length ?? 0) >= LONG)
  const first = shown[0]?.name ?? nameOf(items[0]).slice(0, 48)
  return (
    <div className="receipt">
      <button type="button" className="see" title="Show on the canvas" aria-label={`Show ${first} on the canvas`} onClick={() => act.see(items.map((i) => i.id))}>
        <Small items={face} state={now!} near />
        <span><b dir="auto">{first}</b><small>{back ? 'Taken back' : <>{exact && items.length > 1 ? plural(items.length, 'thing') : 'Show'}<ChevronRight aria-hidden /></>}</small></span>
      </button>
      {undo}
      {shown.length > 1 && <div className="made">{shown.map((x) => <button type="button" key={x.id} title="Show on the canvas" onClick={() => act.go(x.id)}>{x.name}</button>)}</div>}
    </div>
  )
}
