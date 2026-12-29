// The small facts on cards, such as status: todo: how they look, and the panel where people change them.
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { counts, factful, isDay, late } from '../src/facts.ts'
import type { Item, Op } from '../src/types.ts'

/** A bare number or yes says nothing without its name. */
const bare = (v: string) => /^([\p{P}\p{S}\d\s]+|yes|no)$/iu.test(v) && !/^\d{4}-\d/.test(v)
const two = (n: number) => String(n).padStart(2, '0')
const today = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }
/** 31 Jan, with the year when it is another one. In the words of this computer. */
const day = (v: string) => new Date(`${v}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(v.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) })
const said = (v: string) => (isDay(v) ? day(v) : v)
const DATED = /^(due|deadline|until|start|date|day)$/
/** Only shown to this person, and only now: nothing on the canvas changes. */
export type Only = { k: string; v: string } | null

export function OnlyPill({ only, n, onClose }: { only: NonNullable<Only>; n: number; onClose: () => void }) {
  return <div className="ui only-pill" role="status"><span dir="auto">{n} with <b>{only.k}: {said(only.v)}</b></span><button type="button" onClick={onClose}>Show all</button></div>
}
export function Facts({ of }: { of: Record<string, string> }) {
  const now = today()
  return <div className="facts">{Object.entries(of).map(([k, v]) => <span key={k} dir="auto" className={late(of, k, now) || k === 'change' ? 'late' : undefined} title={`${k}: ${v}${late(of, k, now) ? ', gone by' : ''}`}>{bare(v) && <i>{k} </i>}{said(v)}</span>)}</div>
}

const USUAL = { status: 'todo', owner: 'Sam', priority: 'high', due: '2027-01-31' }
/** picked: the cards to change. With only one, grouping and coloring is about every card that has facts. */
export function FactsPanel({ picked, all, run, only, setOnly }: { picked: Item[]; all: Item[]; run: (...ops: Op[]) => void; only: Only; setOnly: (o: Only) => void }) {
  const [adding, setAdding] = useState('')
  const cards = all.filter(factful)
  const known = counts(cards)
  const mine = counts(picked)
  const some = picked.length > 1 ? picked : cards.filter((i) => i.facts)
  const by = [...counts(some)].map(([k]) => k)
  // On the whole canvas, because cards in other places have the same facts.
  const shows = [...known].filter(([, all]) => all.size > 1 && all.size <= 12)
  const paint = some.length && some.every((i) => i.paint === some[0].paint) ? some[0].paint : undefined
  const put = (k: string, v: string | null) => run(...picked.map((i): Op => ({ op: 'set', id: i.id, props: { facts: { [k]: v } as Record<string, string> } })))
  const ids = some.map((i) => i.id)
  const [name, like] = Object.entries(USUAL).find(([k]) => !mine.has(k)) ?? ['name', '']
  return (
    <>
      <div className="fact-rows">
        {[...mine].map(([k, values]) => {
          const whole = values.size === 1 && [...values.values()][0] === picked.length
          const now = whole ? [...values.keys()][0] : ''
          const save = (v: string) => { if (v.trim() && v.trim() !== now) put(k, v.trim()) }
          return (
            <label key={k}><span>{k}</span>
              <input key={now} defaultValue={now} maxLength={80} type={isDay(now) || (!now && DATED.test(k) && whole) ? 'date' : 'text'} placeholder={whole ? '' : [...values.keys()].join(', ')} list={`known-${k}`} dir="auto" onBlur={(e) => save(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && save(e.currentTarget.value)} />
              <datalist id={`known-${k}`}>{[...known.get(k)!.keys()].map((v) => <option key={v} value={v} />)}</datalist>
              <button className="icon" title={`Remove ${k}`} aria-label={`Remove ${k}`} onClick={(e) => (e.preventDefault(), put(k, null))}><X /></button>
            </label>
          )
        })}
        <form onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const [k, v] = [String(f.get('name')).trim().toLowerCase(), String(f.get('value')).trim()]
          if (!k || !v) return
          put(k, v)
          e.currentTarget.reset()
          setAdding('')
          e.currentTarget.querySelector('input')?.focus()
        }}>
          <input name="name" aria-label="Name of the fact" placeholder={name} maxLength={31} pattern="\p{L}[\p{L}\p{N}\p{M} _\-]*" title="Letters, numbers and spaces" list="known-facts" autoFocus={!mine.size} onChange={(e) => setAdding(e.target.value.trim().toLowerCase())} />
          <datalist id="known-facts">{[...new Set([...known.keys(), ...Object.keys(USUAL)])].filter((k) => !mine.has(k)).map((k) => <option key={k} value={k} />)}</datalist>
          <input name="value" type={DATED.test(adding) ? 'date' : 'text'} aria-label="What it is" placeholder={!adding || adding === name ? like : ''} maxLength={80} dir="auto" list="known-values" />
          <datalist id="known-values">{(adding === 'status' && !known.has('status') ? ['todo', 'doing', 'done'] : [...(known.get(adding)?.keys() ?? [])]).map((v) => <option key={v} value={v} />)}</datalist>
          <button className="icon" title="Add" aria-label="Add"><Plus /></button>
        </form>
      </div>
      {!!by.length && some.length > 1 && <>
        <div role="group" aria-label="Group by"><h3>Put these {some.length} cards in columns by</h3><div className="fact-by">{by.map((k) => <button key={k} onClick={() => run({ op: 'group', ids, by: k })}>{k}</button>)}</div></div>
        <div role="group" aria-label="Color by"><h3>Color them by</h3><div className="fact-by">{by.map((k) => <button key={k} aria-pressed={paint === k} onClick={() => run({ op: 'paint', ids, by: paint === k ? '' : k })}>{k}</button>)}</div></div>
      </>}
      {!!shows.length && <div role="group" aria-label="Show only"><h3>Show only</h3><div className="fact-by">{shows.map(([k, all]) => (
        <select key={k} aria-label={`Show only one ${k}`} value={only?.k === k ? only.v : ''} onChange={(e) => setOnly(e.target.value ? { k, v: e.target.value } : null)}>
          <option value="">{k}</option>{[...all].map(([v, n]) => <option key={v} value={v}>{said(v)} ({n})</option>)}
        </select>
      ))}</div></div>}
    </>
  )
}
