import { useCallback, useEffect, useRef, useState } from 'react'
import { Bot } from 'lucide-react'
import type { Mate } from '../src/crew.ts'
import { baseOf } from '../src/names.ts'
import { ago, pretty } from './util.ts'

const EVERY = 10_000

const doing = (m: Mate) => {
  if (m.asks) return 'Waits for your answer'
  if (m.now) return m.did === 'waits' && !m.chat ? 'Waits for your changes' : 'Working now'
  const n = m.ids.length
  return `${m.did === 'changed' ? (n ? `Changed ${n === 1 ? '1 thing' : `${n} things`}` : 'Changed something') : 'Looked'}, ${ago(m.at).toLowerCase()}`
}

/** To its canvas, at what it changed last. */
export const goToMate = (m: Mate) => {
  if (!m.asks && m.ids[0]) sessionStorage.setItem('skitter-goto', m.ids[0])
  location.hash = `${m.project}/${m.canvas}`
}

/** Who else is here: every agent, its canvas and what it did last. Nothing at all when there was none. */
export function Crew({ onGo }: { onGo: (m: Mate) => void }) {
  const [list, setList] = useState<Mate[]>([])
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const look = useCallback(() => void (document.hidden || fetch('/api/agents').then((r) => r.json(), () => null).then((r) => r?.agents && setList(r.agents))), [])
  useEffect(() => {
    look()
    const t = setInterval(look, open ? 2000 : EVERY)
    return () => clearInterval(t)
  }, [look, open])
  useEffect(() => {
    if (!open) return
    const out = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), setOpen(false))
    addEventListener('pointerdown', out, true)
    addEventListener('keydown', key, true)
    return () => (removeEventListener('pointerdown', out, true), removeEventListener('keydown', key, true))
  }, [open])
  if (!list.length) return null
  const busy = list.filter((m) => m.now || m.asks).length
  return (
    <div className="crew" ref={box}>
      <button className="icon" title="Agents" aria-label={busy ? `Agents, ${busy} here now` : 'Agents'} aria-expanded={open} onClick={() => setOpen(!open)}><Bot />{!!busy && <i>{busy}</i>}</button>
      {open && (
        <div className="ui popover">
          <h3>Agents</h3>
          <ul>{list.map((m) => (
            <li key={m.id}><button onClick={() => (setOpen(false), onGo(m))}>
              <b className={m.now || m.asks ? 'busy' : ''}>{m.name}{m.chat && <small> in the chat</small>}</b>
              <span>{pretty(m.project)}, {pretty(baseOf(m.canvas))}</span>
              <small>{doing(m)}</small>
            </button></li>
          ))}</ul>
        </div>
      )}
    </div>
  )
}
