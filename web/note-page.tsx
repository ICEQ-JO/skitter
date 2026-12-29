// A note opened as a page: room to read and write it, with the canvas behind. It saves as you type,
// and what someone else writes in the same note meanwhile is put together with yours, not over it.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Copy, PenLine, X } from 'lucide-react'
import type { Linked } from '../src/backlinks.ts'
import { asMarkdown, merge, plainLooking, TEMPLATES, titleIn, toggleTask, type Template } from '../src/notes.ts'
import type { Item } from '../src/types.ts'
import type { Ref } from '../src/wiki.ts'
import { ops, post, type Where } from './api.ts'
import { copyText } from './md.tsx'
import { rich } from './docs.tsx'
import { noteKey, offsetOf, select, selected, textOf } from './note-keys.ts'
import { NoteText } from './note-md.tsx'
import { Suggest } from './suggest.tsx'
import { keepWords } from './unsaved.tsx'
import { Kind, placeOf } from './wl.tsx'
import { keys, pretty, type Say } from './util.ts'

type Props = {
  where: Where; id: string; fresh?: boolean; item?: Item; rev: number; say: Say; onClose: () => void
  onGo: (r: Ref) => void; onFollow: (target: string) => Promise<{ missing: () => void } | null>; onTag: (tag: string) => void
}
/** In a field, an empty last line needs one more break to be seen. */
const inField = (s: string) => (s.endsWith('\n') ? `${s}\n` : s)
const read = (field: HTMLElement) => textOf(field).replace(/\n$/, '')
/** Where the caret belongs after the words around it changed. */
function moved(was: string, now: string, at: number) {
  if (now.startsWith(was.slice(0, at))) return at
  const rest = was.slice(at)
  return now.endsWith(rest) ? now.length - rest.length : Math.min(now.length, Math.max(0, at + now.length - was.length))
}
/** The line a note is called by, when nothing else names it. */
const firstLine = (s: string) => s.split('\n').find((l) => l.trim()) ?? ''

/** Where writing starts in words that are waiting to be filled in: after the first box, bullet or prompt. */
function blank(s: string) {
  const m = s.match(/^(- (\[ \] )?|By:|## What it is\n|> )/m)
  return m ? m.index! + m[0].length : s.length
}

/** A note that was only just made takes a moment to arrive. */
export function NotePage(props: Props) {
  const had = useRef(false)
  if (props.item) had.current = true
  return had.current ? <Page {...props} /> : null
}

function Page({ where, id, fresh, item, rev, say, onClose, onGo, onFollow, onTag }: Props) {
  const text = item?.text ?? ''
  const draftKey = `skitter-note:${where.project}/${where.canvas}/${id}`
  const base = useRef(text) // the words as the server had them last
  const draft = useRef(text) // the words as they stand here
  const [shown, setShown] = useState(text)
  // Nothing to read yet, or only just made: start writing.
  const [writing, setWriting] = useState(fresh || /^(#[^\n]*)?\s*$/.test(text))
  const [state, setState] = useState('') // why it is not saved, or ''
  const [back, setBack] = useState<Linked['back']>([])
  const [missing, setMissing] = useState<{ name: string; make: () => void } | null>(null)
  const field = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const suggest = useRef<(e: React.KeyboardEvent) => boolean>(null)
  const latest = useRef({ item, rev, back })
  latest.current = { item, rev, back }
  const seen = useRef(rev)
  const busy = useRef(false)
  const chain = useRef(Promise.resolve())
  const timer = useRef(0)
  const since = useRef(0) // when the oldest word that is not saved yet was typed
  const caret = useRef<number | null>(fresh ? blank(text) : null)
  const began = useRef(!text.trim() && !item?.title)

  const keepDraft = () => {
    try {
      if (draft.current === base.current) localStorage.removeItem(draftKey)
      else localStorage.setItem(draftKey, JSON.stringify({ base: base.current, draft: draft.current }))
    } catch {} // A full store still leaves the words on screen.
  }
  /** Puts new words here, and keeps the caret with the words it stood by. */
  const show = (next: string) => {
    const was = draft.current
    draft.current = next
    setShown(next)
    const el = field.current
    if (!el || read(el) === next) return
    const at = document.activeElement === el ? selected(el) : null
    el.textContent = inField(next)
    if (at) select(el, moved(was, next, at[0]), moved(was, next, at[1]))
  }
  /** What the server has now, put together with what is being typed. */
  const hear = () => {
    const { item, rev } = latest.current
    if (!item || busy.current || rev <= seen.current) return
    seen.current = rev
    const now = item.text ?? ''
    if (now === base.current) return
    const next = merge(base.current, draft.current, now)
    base.current = now
    show(next)
    keepDraft()
  }
  const once = async () => {
    if (draft.current === base.current || !latest.current.item) return
    const [sent, was] = [draft.current, base.current]
    since.current = 0
    busy.current = true
    let why = ''
    const r = await post<{ text: string; rev: number }>('note-save', { ...where, id, text: sent, was }, (m) => (why = m))
    busy.current = false
    if (!r) {
      setState(`Not saved yet. ${why}`)
      timer.current = window.setTimeout(save, 3000)
      return
    }
    setState('')
    base.current = r.text
    seen.current = r.rev
    show(draft.current === sent ? r.text : merge(sent, draft.current, r.text))
    keepDraft()
    hear()
    if (draft.current !== base.current) later()
  }
  const save = () => (clearTimeout(timer.current), (chain.current = chain.current.then(once)))
  /** Soon. A first line that others link to waits until it is done, so their links do not follow half a word. */
  const later = () => {
    clearTimeout(timer.current)
    const el = field.current
    const at = el && selected(el)
    const naming = !latest.current.item?.title && latest.current.back.length && firstLine(draft.current) !== firstLine(base.current)
    if (naming && at && !draft.current.slice(0, at[0]).trim().includes('\n')) return
    since.current ||= Date.now()
    // After a short pause, and every few seconds while there is none.
    timer.current = window.setTimeout(save, Math.max(0, Math.min(600, since.current + 3000 - Date.now())))
  }
  const type = (next: string) => (show(next), keepDraft(), later())

  useEffect(hear, [rev, text])
  // What was typed when the page was closed by surprise, and never arrived.
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(draftKey) ?? 'null')
      if (kept) type(merge(kept.base, kept.draft, base.current))
    } catch {}
  }, [])
  useEffect(() => {
    const leave = () => draft.current !== base.current && void fetch('/api/note-save', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ ...where, id, text: draft.current, was: base.current }) })
    const caretMoved = () => field.current && selected(field.current) && draft.current !== base.current && later()
    addEventListener('pagehide', leave)
    document.addEventListener('selectionchange', caretMoved)
    return () => {
      removeEventListener('pagehide', leave)
      document.removeEventListener('selectionchange', caretMoved)
      // Made just now and left empty, it goes away again.
      if (began.current && !draft.current.trim() && latest.current.item && !latest.current.item.title) return clearTimeout(timer.current), void (chain.current = chain.current.then(async () => void (await ops(where, [{ op: 'del', ids: [id] }]))))
      void save()
    }
  }, [])
  // Deleted by someone else while it was open.
  useEffect(() => {
    if (item) return
    if (draft.current !== base.current) keepWords(where, { op: 'add', item: { type: 'note', md: true, text: draft.current } }, draft.current, 'It was deleted while you typed.')
    localStorage.removeItem(draftKey)
    onClose()
  }, [!item])
  useEffect(() => {
    const off = new AbortController()
    fetch(`/api/linked?${new URLSearchParams({ ...where, id })}`, { signal: off.signal }).then((r) => (r.ok ? r.json() : null)).then((r) => r && setBack(r.back), () => {})
    return () => off.abort()
  }, [where, id, rev])
  useLayoutEffect(() => {
    const el = field.current
    if (!writing || !el) return void sheet.current?.focus({ preventScroll: true })
    el.textContent = inField(draft.current)
    el.focus({ preventScroll: true })
    select(el, caret.current ?? draft.current.length)
    caret.current = null
  }, [writing])

  const write = (at?: number) => ((caret.current = at ?? null), setWriting(true))
  /** A click in what is being read starts writing where it was, unless it meant something else. */
  const click = async (e: React.MouseEvent) => {
    const t = e.target as HTMLElement
    const act = t.closest<HTMLElement>('[data-wl], [data-href], [data-task], [data-tag]')
    if (act) {
      e.stopPropagation()
      const { wl, href, task, tag } = act.dataset
      if (task !== undefined) return void (type(toggleTask(draft.current, +task)), save(), sheet.current?.focus({ preventScroll: true }))
      if (tag) return onTag(tag)
      if (href) return void (/^https?:/i.test(href) && window.open(href, '_blank', 'noopener,noreferrer'))
      await save()
      const r = await onFollow(wl!)
      if (r) setMissing({ name: wl!, make: r.missing })
      return
    }
    if (t.closest('button, a, input, .code') || String(getSelection())) return
    const line = t.closest<HTMLElement>('[data-line]')?.dataset.line
    const ends = draft.current.split('\n').map((l, n, all) => all.slice(0, n).join('\n').length + (n ? 1 : 0) + l.length)
    write(line === undefined ? undefined : ends[+line])
  }
  const keyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    const el = e.target as HTMLElement
    if (el === field.current) {
      if (suggest.current?.(e)) return
      if (noteKey(e, el)) return
    }
    if (e.key === 'Escape') e.preventDefault(), onClose()
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyE') e.preventDefault(), writing ? (setWriting(false), void save()) : write()
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') e.preventDefault(), void save()
    else if (e.key === 'Enter' && el === sheet.current && !writing) e.preventDefault(), write()
    // The keys stay on the page while it is open.
    else if (e.key === 'Tab') {
      const all = [...sheet.current!.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), input, [contenteditable]')]
      const n = all.indexOf(el)
      e.preventDefault()
      all[n < 0 ? 0 : (n + (e.shiftKey ? all.length - 1 : 1)) % all.length]?.focus()
    }
  }
  /** A name typed above the words is their first big heading, so the canvas shows it too. */
  const name = (v: string) => {
    if (!item || v.trim() === item.title) return
    if (item.title || (!item.md && !plainLooking(draft.current))) return void ops(where, [{ op: 'set', id, props: { title: v.trim() } }])
    if (v.trim()) type(`# ${v.trim()}\n\n${draft.current}`), void save()
  }
  const template = (t: Template) => {
    const next = TEMPLATES[t].text
    type(next)
    write(blank(next))
    requestAnimationFrame(() => field.current && (field.current.focus(), select(field.current, blank(next))))
  }
  if (!item) return null
  const markdown = item.md || plainLooking(base.current)
  const heading = markdown ? titleIn(shown) : undefined
  const words: ReactNode = markdown ? <NoteText>{shown}</NoteText> : <div className="plain-words" dir="auto">{rich(shown)}</div>
  return (
    <div className="note-page" onPointerDown={(e) => e.target === e.currentTarget && onClose()} onClick={(e) => e.stopPropagation()} onKeyDown={keyDown} onContextMenu={(e) => e.stopPropagation()}>
      <div className="note-sheet" role="dialog" aria-modal="true" aria-label={heading || item.title || 'Note'} tabIndex={-1} ref={sheet} style={{ '--c': `var(--c-${item.color || 'yellow'})` } as React.CSSProperties}>
        <header>
          <button className="icon" aria-label="Back to the canvas" title="Back to the canvas (Esc)" onClick={onClose}><X /></button>
          <span className="from">{pretty(where.canvas)}{item.title && heading ? ` · ${item.title}` : ''}</span>
          <span className="saved" role="status">{state}</span>
          <button title={`${writing ? 'Read' : 'Write'} (${keys('Ctrl E')})`} aria-label={writing ? 'Read' : 'Write'} onPointerDown={(e) => e.preventDefault()} onClick={() => (writing ? (setWriting(false), void save()) : write())}>{writing ? <><BookOpen />Read</> : <><PenLine />Write</>}</button>
          <button className="icon" aria-label="Copy as Markdown" title="Copy as Markdown" onClick={async () => say((await copyText(asMarkdown({ title: item.title, text: draft.current }))) ? 'Copied as Markdown.' : 'Could not copy it.')}><Copy /></button>
        </header>
        <div className="note-scroll">
          <article onClick={click}>
            {!heading && <input key={item.title} className="note-title" dir="auto" defaultValue={item.title} placeholder="Title" aria-label="Title" onClick={(e) => e.stopPropagation()} onBlur={(e) => name(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), name(e.currentTarget.value), write())} />}
            {writing
              ? <div key="write" ref={field} className="note-write" dir="auto" role="textbox" aria-multiline="true" aria-label="Note" contentEditable="plaintext-only" suppressContentEditableWarning spellCheck data-empty={!shown || undefined} onInput={(e) => type(read(e.currentTarget))} onBlur={() => void save()} />
              : <div key="read" className="note-read">{words}</div>}
            {writing && <Suggest field={field} keys={suggest} where={where} id={id} />}
            {!shown.trim() && <div className="note-start" onClick={(e) => e.stopPropagation()}><span>Start with</span>{(Object.keys(TEMPLATES) as Template[]).map((t) => <button key={t} onClick={() => template(t)}>{TEMPLATES[t].name}</button>)}</div>}
          </article>
          {!!back.length && (
            <section className="note-back" aria-label="Linked from">
              <h3>Linked from</h3>
              {back.map((r) => (
                <button key={`${r.project}/${r.canvas}/${r.id}`} onClick={async () => (await save(), onGo(r))}>
                  <b><Kind type={r.type} /><span>{r.name}</span><small>{placeOf(r, where)}</small></b>
                  {r.said.map((s, n) => <q key={n} dir="auto">{s.before}<mark>{s.link}</mark>{s.after}</q>)}
                </button>
              ))}
            </section>
          )}
        </div>
        {missing && <div className="note-missing" role="alert"><p>Nothing is called “{missing.name.slice(0, 40)}” yet.</p><button className="solid" autoFocus onClick={() => (setMissing(null), missing.make())}>Make this note</button><button onClick={() => (setMissing(null), sheet.current?.focus())}>Not now</button></div>}
      </div>
    </div>
  )
}
