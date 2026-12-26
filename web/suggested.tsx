// What an agent changed on your things, to keep or reject. On the canvas, and above the box you write in.
import { useSyncExternalStore } from 'react'
import { Check, Eye, X } from 'lucide-react'
import type { Item, State } from '../src/types.ts'
import { nameOf } from '../src/areas.ts'
import { route } from '../src/geometry.ts'
import { reject, suggestions, type Suggestion } from '../src/suggest.ts'
import { post, type Where } from './api.ts'
import { DRAWN, still } from './items.tsx'
import { ArrowView } from './shapes.tsx'
import { Shown } from './window.tsx'
import { plural } from './chat/store.ts'

const heard = new Set<() => void>()
let older = false
const setOlder = (v: boolean) => { if (v !== older) (older = v), heard.forEach((f) => f()) }
/** Whether a person holds Before, to see how it was. */
export const useOlder = () => useSyncExternalStore((f) => (heard.add(f), () => void heard.delete(f)), () => older)
/** The canvas as it would be with everything rejected. Only to look at. */
export const asBefore = (s: State) => (s.was ? reject({ doc: s.was, html: {} }, { doc: s.doc, html: {} }).snap.doc : s.doc)

const decide = (where: Where, keep: boolean, ids?: string[]) => (setOlder(false), void post('decide', { ...where, keep, ids }))

export function SuggestRow({ state, where, onSee }: { state: State; where: Where; onSee: (ids: string[]) => void }) {
  const older = useOlder()
  const list = suggestions(state.was, state.doc)
  if (!list.length) return null
  const on = () => setOlder(true)
  const off = () => setOlder(false)
  return (
    <div className="plan-row suggest-row">
      <button type="button" className="what" title="Show them" onClick={() => onSee(list.flatMap((s) => ('x' in s.was ? [s.id] : [s.was.from, s.was.to].filter((e) => typeof e === 'string'))))}><b>{plural(list.length, 'change')} to your things</b><small>Keep or reject each one on the canvas, or all here</small></button>
      <button type="button" className={`icon ${older ? 'on' : ''}`} title="Hold to see how it was" aria-label="Hold to see how it was" aria-pressed={older}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), on())} onPointerUp={off} onPointerCancel={off} onLostPointerCapture={off} onBlur={off} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') e.preventDefault(), on() }} onKeyUp={off}><Eye /></button>
      <button type="button" onClick={() => decide(where, false)}>Reject all</button>
      <button type="button" className="solid" onClick={() => decide(where, true)}>Keep all</button>
    </div>
  )
}

/** What was there, faded, and what to do with each change. tiny: too small on the screen for buttons. */
export function SuggestTags({ state, where, k, quiet, moved }: { state: State; where: Where; k: number; quiet: boolean; moved: (i: Item) => Item }) {
  const list = suggestions(state.was, state.doc)
  if (!list.length) return null
  // An arrow stood between things as they were.
  const were = new Map([...state.doc.items, ...state.was!.items].map((i) => [i.id, i]))
  const now = new Map(state.doc.items.map((i) => [i.id, moved(i)]))
  // Arrows that went with a deleted thing are not decided on by themselves.
  const along = state.was!.arrows.filter((a) => !state.doc.arrows.some((o) => o.id === a.id) && !list.some((s) => s.id === a.id)).flatMap((a) => { const r = route(a, (e) => were.get(e)); return r ? [<ArrowView key={a.id} a={a} r={r} />] : [] })
  const draw = ({ id, was, now: is, does }: Suggestion) => {
    const name = 'x' in was ? nameOf(was) : was.label || 'this arrow'
    const tag = (at: { left: number; top: number }) => !quiet && (
      <div key={`tag ${id}`} className="ui suggest-tag" style={at} role="group" aria-label={`${does}: ${name}`}>
        <span>{does}</span>
        <button type="button" className="icon" title="Reject" aria-label={`Reject the change to ${name}`} onClick={() => decide(where, false, [id])}><X /></button>
        <button type="button" className="icon yes" title="Keep" aria-label={`Keep the change to ${name}`} onClick={() => decide(where, true, [id])}><Check /></button>
      </div>
    )
    if (!('x' in was)) {
      const line = is && !('x' in is) ? is : undefined
      const r = line ? route(line, (e) => now.get(e)) : route(was, (e) => were.get(e))
      return r && [!line && <svg key={id} className="lines ghost"><ArrowView a={was} r={r} /></svg>, tag({ left: r.mid.x, top: r.mid.y + 14 })]
    }
    const here = is && 'x' in is ? now.get(id)! : undefined
    const box = here ?? was
    // A box that only grew with its text would get two outlines.
    const away = !here || does === 'Moved' || Math.abs(here.x - was.x) + Math.abs(here.y - was.y) > 8
    return [
      away && (here || !(DRAWN.has(was.type) || was.type === 'image')
        ? <div key={id} className="ghost place" style={{ left: was.x, top: was.y, width: was.w, height: was.h }}>{!here && <b dir="auto">{name}</b>}</div>
        : <div key={id} className="ghost"><Shown.Provider value>{still(was, where, '')}</Shown.Provider></div>),
      here && <div key={`now ${id}`} className="suggested" style={{ left: here.x, top: here.y, width: here.w, height: here.h }} />,
      box.w * k > 70 && tag({ left: box.x, top: box.y + box.h }),
    ]
  }
  return <><svg className="lines ghost">{along}</svg>{list.map(draw)}</>
}
