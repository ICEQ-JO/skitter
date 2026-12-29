// Workers on the canvas: under the words of each, how it stands and the button that starts it.
import { Check, CornerDownRight, Ellipsis, LoaderCircle, Play, RotateCw, Square, TriangleAlert } from 'lucide-react'
import type { Lives } from '../src/live.ts'
import type { Chat, Item, State } from '../src/types.ts'
import { nameOf } from '../src/areas.ts'
import { before, line, madeBy, shapeOf } from '../src/job.ts'
import { post, type Where } from './api.ts'
import { brainNow } from './brain.tsx'
import type { Action } from './panels.tsx'

export const threadOf = (state: State, id: string) => state.chats.find((c) => c.job === id)
/** With the agent that is picked in the chat. */
export const runWorker = (where: Where, id: string, more: { ways?: number; follow?: boolean } = {}) => {
  const { brain, model, effort } = brainNow()
  return post<{ ids: string[] }>('work', { ...where, id, brain, model, effort, ...more })
}
const choosing = (c?: Chat) => { const m = c?.msgs.at(-1); return !!m?.ways && !m.kept }

/** A section is only where the things stand. */
const made = (state: State, w: Item) => {
  const list = madeBy(state.doc, w)
  const n = list.filter((i) => i.type !== 'section').length || list.length
  return n === 1 ? 'Made one thing' : `Made ${n} things`
}

/** What can be done with one worker, also from its menu. */
export function workerActions(state: State, lives: Lives, where: Where, w: Item, open: (chat: string) => void): Action[] {
  const c = threadOf(state, w.id)
  const last = c?.msgs.at(-1)
  const busy = !!(c?.busy || c?.waits) || choosing(c)
  const seen = { doc: state.doc, v: state.v, lives }
  const all = line(seen, w.id, true)
  return [
    { name: 'Run', off: busy, run: () => void runWorker(where, w.id) },
    { name: 'Run it 3 ways, and keep one', off: busy, run: () => void runWorker(where, w.id, { ways: 3 }) },
    { name: `Run it and what comes after (${all.length})`, off: busy || all.length === line(seen, w.id).length, run: () => void runWorker(where, w.id, { follow: true }) },
    { name: 'See how it went', off: !c?.msgs.length, line: true, run: () => c && open(c.id) },
    { name: 'Take back its last run', off: busy || !last?.undo, run: () => last && void post('chat-undo', { ...where, msg: last.id }) },
  ]
}

export function Workers({ state, lives, where, moved, onMenu, onOpen }: { state: State; lives: Lives; where: Where; moved: (i: Item) => Item; onMenu: (at: { x: number; y: number }, w: Item) => void; onOpen: (chat: string) => void }) {
  const list = state.doc.items.filter((i) => i.job)
  if (!list.length) return null
  const seen = { doc: state.doc, v: state.v, lives }
  return list.map((w) => {
    const c = threadOf(state, w.id)
    const last = c?.msgs.at(-1)
    const i = moved(w)
    const first = line(seen, w.id).length
    const shape = shapeOf(seen, w)
    const [on, waits] = [!!c?.busy, !!c?.waits]
    const failed = !on && !waits && last?.error
    const next = before(state.doc, w.id).map((id) => state.doc.items.find((x) => x.id === id)!).find((x) => { const t = threadOf(state, x.id); return t?.busy || t?.waits })
    const [icon, words] = on ? [<LoaderCircle className="turn" />, c!.status || 'Working']
      : waits ? [<CornerDownRight />, next ? `After “${nameOf(next)}”` : 'Next in line']
      : choosing(c) ? [null, 'Keep the one you like']
      : failed ? [<TriangleAlert />, 'That did not work']
      : last?.stopped ? [null, 'Stopped']
      : shape === 'old' ? [null, 'Something changed since']
      : shape === 'done' ? [<Check />, made(state, w)]
      : [null, '']
    const kind = on ? 'on' : waits ? 'waits' : failed ? 'bad' : shape
    const again = shape !== 'new' || failed
    return (
      <div key={w.id} className={`worker-foot is-${kind}`} data-worker={w.id} style={{ left: i.x, top: i.y + i.h - 46, width: i.w }} onPointerDown={(e) => (e.target as Element).closest('button') && e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        {on || waits
          ? <button type="button" className="run halt" onClick={() => void post('work-stop', { ...where, id: w.id })}><Square />Stop</button>
          : !choosing(c) && <button type="button" className={`run ${shape === 'done' && !failed ? 'quiet' : ''}`} disabled={!w.text?.trim()} title={first > 1 ? `${first - 1} before it ${first === 2 ? 'goes' : 'go'} first` : undefined} onClick={() => void runWorker(where, w.id)}>{again ? <RotateCw /> : <Play />}{first === 2 ? 'Run both' : first > 2 ? `Run all ${first}` : again ? 'Run again' : 'Run'}</button>}
        {words && (c?.msgs.length ? <button type="button" className="say" title="See how it went" onClick={() => onOpen(c.id)}>{icon}<span role={failed ? 'alert' : undefined}>{words}</span></button> : <span className="say">{icon}<span>{words}</span></span>)}
        <button type="button" className="more" aria-label={`More for ${nameOf(w)}`} aria-haspopup="menu" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMenu({ x: r.left, y: r.bottom + 6 }, w) }}><Ellipsis /></button>
      </div>
    )
  })
}
