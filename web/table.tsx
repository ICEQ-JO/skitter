// A table that is typed in right on the canvas. What it holds and how it changes is in src/table.ts.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, GripVertical, Plus } from 'lucide-react'
import * as T from '../src/table.ts'
import { MOST, NAME } from '../src/live.ts'
import type { Item } from '../src/types.ts'
import { measure, ops, post, type Where } from './api.ts'
import { hasLinks, rich } from './docs.tsx'
import { nest, type Action } from './panels.tsx'
import { keepWords } from './unsaved.tsx'
import { useShown } from './window.tsx'

type Spot = { r: number; c: number } // r: -1 is the names of the columns
type Edit = Spot & { draft: string; was: string; n: number }
type Kept = { text?: string; cols?: T.Cols }

/** The cell that was clicked, for the table to start in once it is open. */
let wanted: (Spot & { tick?: boolean }) | null = null
export function aim(x: number, y: number) {
  const hit = document.elementsFromPoint(x, y)
  const [r, c] = hit.flatMap((e) => (e as HTMLElement).closest?.<HTMLElement>('[data-cell]')?.dataset.cell?.split(',') ?? []).map(Number)
  wanted = c === undefined ? null : { r, c, tick: hit.some((e) => e.closest('[role=checkbox]')) }
}

/** The canvas owns the menu. */
const menu = (at: Element, actions: Action[]) => {
  const b = at.getBoundingClientRect()
  dispatchEvent(new CustomEvent('skitter:menu', { detail: { at: { x: b.left, y: b.bottom + 4 }, actions } }))
}
const sig = (k: Kept) => `${k.text ?? ''}\n${JSON.stringify(k.cols ?? null)}`
/** One after the other, or a quick second edit could arrive first. */
let queue: Promise<unknown> = Promise.resolve()

const date = (s: string) => (T.isDate(s) ? new Date(`${s}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : s)
const NAMES: Record<T.Kind, string> = { text: 'Text', number: 'Number', check: 'Checkbox', date: 'Date', choice: 'Choice' }

function Value({ value, kind }: { value: string; kind: T.Kind }) {
  if (kind === 'check') return <span role="checkbox" aria-checked={T.ticked(value)} className="tick">{T.ticked(value) && <Check aria-hidden />}</span>
  if (kind === 'choice' && value.trim()) return <span className="chip" style={{ '--c': `var(--c-${T.hue(value)})` } as React.CSSProperties}>{value}</span>
  const shown = kind === 'date' ? date(value) : value
  return <>{hasLinks(shown) ? rich(shown) : shown}</>
}

/** wired: arrows lead from it, so what is typed is passed on at once. */
export function TableView({ item, where, editing, wired }: { item: Item; where: Where; editing: boolean; wired: boolean }) {
  const [local, setLocal] = useState<Kept | null>(null) // saved, and not heard back yet
  const sent = useRef<string[]>([])
  const shown = local ?? item
  const table = T.read(shown)
  const latest = useRef(table)
  latest.current = table
  const [edit, setEdit] = useState<Edit | null>(null)
  const now = useRef<Edit | null>(edit)
  const field = useRef<HTMLTextAreaElement & HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const count = useRef(0)
  const put = (e: Edit | null) => ((now.current = e), setEdit(e))

  // What comes back is our own, or somebody else's change and then theirs counts.
  const theirs = sig(item)
  useLayoutEffect(() => {
    const n = sent.current.indexOf(theirs)
    if (n < 0) sent.current = []
    else sent.current.splice(0, n + 1)
    if (!sent.current.length) setLocal(null)
  }, [theirs])

  const save = (next: T.Table) => {
    const was = latest.current
    const kept = T.keep(next)
    if (sig(kept) === sig(T.keep(was))) return
    latest.current = next
    sent.current.push(sig(kept))
    setLocal(kept)
    // Columns that come or go take their room along, so the others stay as wide as they were.
    const w = next.head.length !== was.head.length && { w: Math.max(280, Math.min(2400, Math.round((item.w * next.head.length) / was.head.length))) }
    queue = queue.then(() => ops(where, [{ op: 'set', id: item.id, props: { text: kept.text, cols: kept.cols ?? (null as unknown as undefined), ...w } }], (why) => {
      sent.current = []
      setLocal(null)
      keepWords(where, { op: 'set', id: item.id, props: { text: kept.text } }, kept.text, why)
    }))
  }
  const valueAt = (s: Spot, t = latest.current) => (s.r < 0 ? t.head[s.c] : t.rows[s.r][s.c]) ?? ''
  const commit = () => {
    const e = now.current
    if (!e || e.draft === e.was || e.c >= latest.current.head.length || e.r >= latest.current.rows.length) return
    const value = e.r >= 0 && T.kindOf(latest.current, e.c) === 'date' ? T.asDate(e.draft) : e.draft
    now.current = { ...e, draft: value, was: value }
    setEdit(now.current)
    save(T.setCell(latest.current, e.r, e.c, value))
  }
  const open = (r: number, c: number) => {
    const t = latest.current
    c = Math.max(0, Math.min(t.head.length - 1, c))
    r = Math.max(-1, Math.min(t.rows.length - 1, r))
    const value = valueAt({ r, c })
    put({ r, c, draft: value, was: value, n: ++count.current })
  }
  const go = (r: number, c: number) => (commit(), open(r, c))
  const toggle = (r: number, c: number) => (save(T.setCell(latest.current, r, c, T.ticked(latest.current.rows[r][c]) ? 'no' : 'yes')), open(r, c))
  /** Down or on, with a new row when there is none left. */
  const onward = (r: number, c: number) => {
    commit()
    if (r >= latest.current.rows.length) save(T.addRow(latest.current))
    open(r, c)
  }
  const change = (f: (t: T.Table) => T.Table, then?: Spot) => {
    commit()
    save(f(latest.current))
    const at = then ?? now.current
    if (at) open(at.r, at.c)
  }

  useEffect(() => {
    if (!editing) return commit(), put(null)
    const at = wanted
    wanted = null
    if (at?.tick && at.r >= 0 && T.kindOf(latest.current, at.c) === 'check') toggle(at.r, at.c)
    else open(at?.r ?? (latest.current.rows.length ? 0 : -1), at?.c ?? 0)
  }, [editing])
  // Also when the canvas is left or the table goes, what was typed is kept.
  const last = useRef(commit)
  last.current = commit
  useEffect(() => () => last.current(), [])
  useLayoutEffect(() => {
    const el = field.current
    el?.focus({ preventScroll: true })
    if (el instanceof HTMLTextAreaElement) el.select()
  }, [edit?.n])
  // Somebody else changed the cell that is open, and nothing was typed in it yet.
  useEffect(() => {
    const e = now.current
    if (!e) return
    if (e.r >= table.rows.length || e.c >= table.head.length) return open(e.r, e.c)
    const value = valueAt(e)
    if (e.draft === e.was && value !== e.was) put({ ...e, draft: value, was: value })
  }, [table])

  // What is being typed goes along the arrows before it is saved.
  useEffect(() => {
    if (!wired) return
    const typed = edit && edit.draft !== edit.was && edit.r < table.rows.length && edit.c < table.head.length ? T.keep(T.setCell(table, edit.r, edit.c, edit.draft)) : local
    dispatchEvent(new CustomEvent('skitter:preview', { detail: { id: item.id, item: typed ? { ...item, ...typed } : null } }))
  }, [wired, edit?.draft, edit?.was, local, item])
  useEffect(() => () => void dispatchEvent(new CustomEvent('skitter:preview', { detail: { id: item.id, item: null } })), [])

  const inWindow = useShown()
  useEffect(() => {
    if (inWindow) return // it is measured on its own canvas
    const el = box.current!
    const ro = new ResizeObserver(() => {
      const h = el.offsetHeight
      if (h && item.auto && Math.abs(h - item.h) > 3) measure(where, { id: item.id, h })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [item.auto, item.h, item.id, where, inWindow])

  const kinds = table.head.map((_, c) => T.kindOf(table, c))
  const feet = table.head.map((_, c) => T.foot(table, c))
  const part = wired ? T.sends(shown, MOST, NAME) : null

  const colMenu = (at: Element, c: number) => {
    const t = latest.current
    const own = t.cols[c]?.kind
    const kind = T.kindOf(t, c)
    const foot = (f?: T.Col['foot']) => () => change((t) => T.setCol(t, c, { foot: f }))
    menu(at, [
      nest('Kind', [undefined, ...T.KINDS].map((k): Action => ({ name: k ? NAMES[k] : `Guess (${NAMES[T.guess(t.rows.map((r) => r[c]))]})`, keys: own === k ? '✓' : undefined, run: () => change((t) => T.setCol(t, c, { kind: k })) }))),
      { name: 'Sort A to Z', line: true, run: () => change((t) => T.sort(t, c)) },
      { name: 'Sort Z to A', run: () => change((t) => T.sort(t, c, true)) },
      ...(t.cols[c]?.foot ? [{ name: 'Hide the last line', line: true, run: foot() }] : [...(kind === 'number' ? [{ name: 'Show the sum', line: true, run: foot('sum') }] : []), { name: 'Show the count', line: kind !== 'number', run: foot('count') }]),
      { name: 'Add column left', line: true, run: () => change((t) => T.addCol(t, c), { r: -1, c }) },
      { name: 'Add column right', run: () => change((t) => T.addCol(t, c + 1), { r: -1, c: c + 1 }) },
      { name: 'Move left', off: c < 1, run: () => change((t) => T.moveCol(t, c, c - 1), { r: -1, c: c - 1 }) },
      { name: 'Move right', off: c >= t.head.length - 1, run: () => change((t) => T.moveCol(t, c, c + 1), { r: -1, c: c + 1 }) },
      { name: 'Delete column', line: true, off: t.head.length < 2, run: () => change((t) => T.delCol(t, c)) },
    ])
  }
  const rowMenu = (at: Element, r: number) => {
    const c = now.current?.c ?? 0
    menu(at, [
      { name: 'Add row above', run: () => change((t) => T.addRow(t, r), { r, c }) },
      { name: 'Add row below', run: () => change((t) => T.addRow(t, r + 1), { r: r + 1, c }) },
      { name: 'Move up', line: true, off: r < 1, run: () => change((t) => T.moveRow(t, r, r - 1), { r: r - 1, c }) },
      { name: 'Move down', off: r >= latest.current.rows.length - 1, run: () => change((t) => T.moveRow(t, r, r + 1), { r: r + 1, c }) },
      { name: 'Delete row', line: true, run: () => change((t) => T.delRow(t, r)) },
    ])
  }

  const key = (e: React.KeyboardEvent<HTMLElement>) => {
    const at = now.current
    if (!at || e.nativeEvent.isComposing) return
    const k = e.key
    const mod = e.ctrlKey || e.metaKey
    // Nothing typed here to take back, so it is the last change to the canvas that is meant.
    if (mod && /^[zy]$/i.test(k) && at.draft === at.was) return e.preventDefault(), e.stopPropagation(), void (queue = queue.then(() => post(k.toLowerCase() === 'y' || e.shiftKey ? 'redo' : 'undo', where)))
    if (k === 'Escape') return commit() // the canvas closes the table
    if (mod || e.altKey && k !== 'Enter') return
    const done = () => (e.preventDefault(), e.stopPropagation())
    const [cols, rows] = [latest.current.head.length, latest.current.rows.length]
    if (k === 'Tab') {
      done()
      if (e.shiftKey) return void (at.c ? go(at.r, at.c - 1) : at.r >= 0 && go(at.r - 1, cols - 1))
      return at.c < cols - 1 ? go(at.r, at.c + 1) : onward(at.r + 1, 0)
    }
    if (k === 'Enter') {
      if (e.shiftKey || e.altKey) {
        if (e.altKey) done(), document.execCommand('insertText', false, '\n')
        return
      }
      return done(), onward(at.r + 1, at.c)
    }
    if (k === ' ' && at.r >= 0 && kinds[at.c] === 'check') return done(), toggle(at.r, at.c)
    if (!k.startsWith('Arrow') || e.shiftKey) return
    // Arrows move the caret, and leave the cell only from its edge, or when all of it is selected.
    const el = e.currentTarget instanceof HTMLTextAreaElement ? e.currentTarget : null
    const [a, z, len] = el ? [el.selectionStart, el.selectionEnd, el.value.length] : [0, 0, 0]
    const all = !el || (a === 0 && z === len)
    const rtl = !!el && el.matches(':dir(rtl)')
    const [first, end] = [all || z === 0, all || a === len]
    const to = k === 'ArrowUp' ? (all || (a === z && !el!.value.slice(0, a).includes('\n'))) && at.r >= 0 && { r: at.r - 1, c: at.c }
      : k === 'ArrowDown' ? (all || (a === z && !el!.value.slice(z).includes('\n'))) && at.r < rows - 1 && { r: at.r + 1, c: at.c }
      : k === 'ArrowLeft' ? (rtl ? end : first) && at.c > 0 && { r: at.r, c: at.c - 1 }
      : (rtl ? first : end) && at.c < cols - 1 && { r: at.r, c: at.c + 1 }
    if (to) done(), go(to.r, to.c)
  }
  const paste = (e: React.ClipboardEvent) => {
    const at = now.current!
    const text = e.clipboardData.getData('text/plain')
    const grid = T.parse(text, '\t')
    const one = grid.length < 2 && (grid[0]?.length ?? 0) < 2
    if (one && !/[\r\n]$/.test(text)) return
    e.preventDefault()
    if (one) return void document.execCommand('insertText', false, grid[0]?.[0] ?? '')
    put({ ...at, draft: at.was })
    save(T.fill(latest.current, at.r, at.c, grid))
    open(at.r, at.c)
  }

  const cell = (r: number, c: number) => {
    const at = editing && edit && edit.r === r && edit.c === c ? edit : null
    const kind = r < 0 ? 'text' : kinds[c]
    const value = r < 0 ? table.head[c] : table.rows[r][c]
    const Tag = r < 0 ? 'th' : 'td'
    return (
      <Tag key={c} data-cell={`${r},${c}`} className={`k-${kind}${at ? ' at' : ''}`} onPointerDown={(e) => {
        if (!editing || (e.target as Element).closest('button, textarea, input, .choices, [data-wl], [data-href]')) return
        e.preventDefault() // the open cell keeps the keys until this one has them
        kind === 'check' && (e.target as Element).closest('[role=checkbox]') ? (commit(), toggle(r, c)) : go(r, c)
      }}>
        {at && kind === 'check' ? (
          <button ref={field} className="tick" role="checkbox" aria-checked={T.ticked(value)} aria-label={table.head[c] || `Column ${c + 1}`} onKeyDown={key} onClick={(e) => (e.preventDefault(), e.detail && toggle(r, c))} onKeyUp={(e) => e.preventDefault()}>{T.ticked(value) && <Check aria-hidden />}</button>
        ) : at ? (
          <div className="typing">
            <span aria-hidden>{at.draft}&#8203;</span>
            <textarea ref={field} rows={1} dir="auto" spellCheck={false} value={at.draft} aria-label={r < 0 ? `Name of column ${c + 1}` : `${table.head[c] || `Column ${c + 1}`}, row ${r + 1}`} placeholder={r < 0 ? `Column ${c + 1}` : kind === 'date' ? '2026-12-31' : undefined}
              onChange={(e) => put({ ...at, draft: e.target.value })} onKeyDown={key} onPaste={paste} onBlur={() => last.current()} />
          </div>
        ) : (
          <div className="value" dir="auto">{r < 0 ? value || (editing && <em>Column {c + 1}</em>) : <Value value={value} kind={kind} />}</div>
        )}
        {at && kind === 'date' && (
          <label className="pick-date" title="Pick a date"><CalendarDays aria-hidden />
            <input type="date" aria-label="Pick a date" tabIndex={-1} value={T.isDate(at.draft) ? at.draft : ''} onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => (put({ ...at, draft: e.target.value }), commit())} />
          </label>
        )}
        {at && kind === 'choice' && T.choices(table, c).length > 0 && (
          <div className="choices" role="listbox" aria-label="Choices">
            {T.choices(table, c).slice(0, 12).map((v) => <button key={v} role="option" aria-selected={v === at.draft} tabIndex={-1} onPointerDown={(e) => (e.preventDefault(), e.stopPropagation(), put({ ...at, draft: v }), commit())}><Value value={v} kind="choice" /></button>)}
          </div>
        )}
        {r < 0 && editing && <button className="col-menu" tabIndex={-1} aria-label={`Column ${value || c + 1}`} onClick={(e) => colMenu(e.currentTarget, c)}><ChevronDown aria-hidden /></button>}
        {r >= 0 && c === 0 && editing && <button className="row-menu" tabIndex={-1} aria-label={`Row ${r + 1}`} onClick={(e) => rowMenu(e.currentTarget, r)}><GripVertical aria-hidden /></button>}
      </Tag>
    )
  }

  return (
    <div className={`tbl ${editing ? 'editing' : ''}`} ref={box}>
      {(editing || item.title) && (
        <div className="name">
          {editing ? <input key={item.title} defaultValue={item.title} aria-label="Name of the table" placeholder="Add a title" dir="auto" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())} onBlur={(e) => e.target.value.trim() !== item.title && ops(where, [{ op: 'set', id: item.id, props: { title: e.target.value.trim() } }])} /> : <span dir="auto">{item.title}</span>}
        </div>
      )}
      <table>
        <colgroup>{T.widths(table).map((w, c) => <col key={c} style={{ width: `${w}%` }} />)}</colgroup>
        <thead><tr>{table.head.map((_, c) => cell(-1, c))}</tr></thead>
        <tbody>{table.rows.map((row, r) => <tr key={r}>{row.map((_, c) => cell(r, c))}</tr>)}</tbody>
        {feet.some(Boolean) && <tfoot><tr>{feet.map((f, c) => <td key={c} className={`k-${kinds[c]}`}>{f}</td>)}</tr></tfoot>}
      </table>
      {part && part.rows < part.of && <p className="part-sent">Arrows carry the first {part.rows} of {part.of} rows. That is all that fits.</p>}
      {editing && (
        <>
          <button className="add-col" aria-label="Add column" title="Add column" onClick={() => change((t) => T.addCol(t), { r: -1, c: latest.current.head.length })}><Plus aria-hidden /></button>
          <button className="add-row" onClick={() => change((t) => T.addRow(t), { r: latest.current.rows.length, c: 0 })}><Plus aria-hidden />New row</button>
        </>
      )}
    </div>
  )
}
