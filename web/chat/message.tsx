// One message: what was asked, or what the agent did and said.
import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronRight, Copy, CornerDownRight, Eraser, GitFork, Pencil, RotateCcw } from 'lucide-react'
import type { Brain, Chat, Effort, Msg, State } from '../../src/types.ts'
import type { Where } from '../api.ts'
import { brainsHere, byline, HARD } from '../brain.tsx'
import { copyText, Markdown } from '../md.tsx'
import { lone, pieces } from '../../src/linkcard.ts'
import { LinkCardView, LinkChip } from './links.tsx'
import { Pop } from './pop.tsx'
import { Shots } from './viewer.tsx'
import { Ways } from './ways.tsx'
import { picUrl } from './pics.ts'
import { Receipt, Steps, useNamed, Working } from './receipt.tsx'
import { lasted, plural } from './store.ts'

export type How = { brain?: Brain; model?: string; effort?: Effort }
/** What a message can ask for. One object for the whole list, so old messages do not draw again. */
export type Act = {
  go: (id: string) => void; goName: (name: string) => (() => void) | undefined
  fork: (m: Msg) => Promise<unknown>; edit: (m: Msg, text: string) => Promise<unknown>; again: (reply: Msg, how?: How) => Promise<unknown>; undo: (m: Msg) => Promise<unknown>
  editing: (id: string | null) => void
  keep: (way: string) => Promise<unknown>; back: (m: Msg) => Promise<unknown>; see: (ids: string[]) => void; unsketch: (screens: string[]) => Promise<unknown>
}
type Props = { m: Msg; state?: State; where: Where; act: Act; working?: Chat; last: boolean; editing: boolean; sketch?: boolean }

/** An error in words. Programs often hand back the raw reply of their service. */
export function readable(text: string) {
  const out = text.replace(/(?:API Error:?\s*)?(?:\d{3}\s*)?\{[\s\S]*\}/g, (json) => {
    const said = [...json.matchAll(/"(?:message|detail)"\s*:\s*"((?:\\.|[^"\\])*)"/g)].at(-1)?.[1]
    return said ? said.replace(/\\n/g, ' ').replace(/\\(.)/g, '$1') : 'The agent’s service sent back an error.'
  })
  return out.length > 700 ? `${out.slice(0, 700).trimEnd()}…` : out.trim()
}

function Edit({ m, act }: { m: Msg; act: Act }) {
  const [text, setText] = useState(m.text)
  const [sending, setSending] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    box.current!.focus()
    box.current!.setSelectionRange(1e6, 1e6)
    box.current!.scrollIntoView({ block: 'nearest' })
  }, [])
  const done = () => (act.editing(null), document.getElementById('ask')?.focus())
  const send = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    if (await act.edit(m, text.trim())) done()
    else setSending(false)
  }
  return (
    <div className="edit">
      <textarea ref={box} dir="auto" value={text} rows={Math.min(8, text.split('\n').length + 1)} aria-label="Edit message" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation(), done()
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) e.preventDefault(), send()
      }} />
      <div><small>In a copy of the canvas</small><button type="button" onClick={done}>Cancel</button><button type="button" className="solid" disabled={!text.trim() || sending} onClick={send}>Send</button></div>
    </div>
  )
}

/** Again means from the same place, in a copy of the canvas. So all of it is in one menu. */
function Again({ m, act, words }: { m: Msg; act: Act; words?: boolean }) {
  const others = () => brainsHere().filter((b) => b.brain !== m.brain || (b.model && b.model !== m.model))
  return (
    <Pop className={words ? '' : 'icon'} wide label={words ? 'Another agent' : 'Try again'} title={words ? 'Ask another agent' : 'Try again, or go another way from here'} button={words ? <>Another agent<ChevronDown className="tiny" /></> : <RotateCcw />}>
      {(close) => <>
        <p>In a copy of the canvas. This one stays as it is.</p>
        {!words && <button type="button" role="menuitem" onClick={() => (close(), act.again(m))}><RotateCcw /><span>Try again<small>{byline(m.brain, m.model)}</small></span></button>}
        {others().map((b) => <button type="button" role="menuitem" key={b.brain} onClick={() => (close(), act.again(m, { brain: b.brain, model: b.model, effort: b.effort }))}><RotateCcw /><span>Try with {b.name}</span></button>)}
        {!m.error && <button type="button" role="menuitem" onClick={() => (close(), act.fork(m))}><GitFork /><span>Try something else from here<small>You say what</small></span></button>}
      </>}
    </Pop>
  )
}

/** The quiet line under a reply: how it went, and what you can do with it. */
function Foot({ m, act }: { m: Msg; act: Act }) {
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState(false)
  const n = m.steps?.length ?? 0
  const took = [n && plural(n, 'step'), m.secs !== undefined && lasted(m.secs)].filter(Boolean).join(', ')
  return (
    <>
      <div className="acts">
        {took && <button type="button" className="took" aria-expanded={open} title="What it did, and what it cost" onClick={() => setOpen(!open)}><span>{took}</span><ChevronRight aria-hidden /></button>}
        <span className="gap" />
        {m.text && <button type="button" className="icon" title="Copy" aria-label={copied ? 'Copied' : 'Copy reply'} onClick={async () => (await copyText(m.text)) && (setCopied(true), setTimeout(() => setCopied(false), 1200))}>{copied ? <Check /> : <Copy />}</button>}
        {!m.ways && !m.error && <Again m={m} act={act} />}
      </div>
      {open && (
        <div className="how-it-went">
          {!!n && <Steps steps={m.steps!} act={act} />}
          <p>{m.brain && <>{byline(m.brain, m.model)}{m.effort && `, ${HARD[m.effort].toLowerCase()}`}. </>}{m.tokens && `${m.tokens.fresh.toLocaleString()} new tokens read, ${m.tokens.cached.toLocaleString()} reread from cache at a tenth of the price, ${m.tokens.out.toLocaleString()} written.`}</p>
        </div>
      )}
    </>
  )
}

/** Long words of earlier messages are cut, so a thread can be looked over. What you saw whole stays whole. */
const LONG = 620
function Fold({ long, children }: { long: boolean; children: ReactNode }) {
  const [was] = useState(long)
  const [cut, setCut] = useState(long)
  if (!was) return children
  // Going into it by keyboard opens it. A mouse on a link only follows the link.
  return <div className={`fold ${cut ? 'cut' : ''}`}><div onFocus={(e) => e.target.matches(':focus-visible') && setCut(false)}>{children}</div>{cut && <button type="button" onClick={() => setCut(false)}>Show all<ChevronDown aria-hidden /></button>}</div>
}

/** What a person wrote. A link on its own line is a card under it, one in a sentence stays in the sentence. */
function Said({ m, act }: { m: Msg; act: Act }) {
  const named = useNamed()
  const rows = m.text.split('\n')
  const cards = [...new Set(rows.flatMap((r) => lone(r) ?? []))]
  const rest = rows.filter((r) => !lone(r)).join('\n').trim()
  return (
    <>
      {(rest || m.re) && <p className="said" dir="auto">{m.re && <small>{m.re}</small>}{pieces(rest).map((p, i) => (p.link ? <LinkChip key={i} url={p.text} mine /> : p.text))}</p>}
      {!!cards.length && <div className="link-cards">{cards.map((u) => <LinkCardView key={u} url={u} mine />)}</div>}
      {!!m.about?.length && <p className="on"><CornerDownRight aria-hidden /><span>{m.about.slice(0, 4).map((a) => <button type="button" key={a} disabled={!named(a)} title="Show on the canvas" onClick={() => act.go(a)}>{named(a) ?? a}</button>)}{m.about.length > 4 && <em>and {m.about.length - 4} more</em>}</span></p>}
    </>
  )
}

export const Message = memo(function Message({ m, state, where, act, working, last, editing, sketch }: Props) {
  const mine = m.role === 'user'
  const said = m.stopped ? m.text.replace(/\n*Stopped\.$/, '') : m.text
  const pics = !!m.pics?.length && <Shots pics={m.pics.map((p) => picUrl(where, p))} />
  const marks = !!m.marks?.length && (m.marks.length > 1 || m.text !== m.marks[0].text) && <ol className="sent">{m.marks.map((x) => <li key={x.id}><b>{x.id.replace(/\D+/g, '') || 1}</b><span dir="auto">{x.text}{x.on && <i> {x.on}</i>}</span></li>)}</ol>
  if (mine)
    return (
      <div className={`msg user ${m.steered ? 'steered' : ''} ${last ? 'last' : ''}`} data-msg={m.id}>
        {editing ? <Edit m={m} act={act} /> : <>
          {pics}
          <Fold long={m.text.length > LONG}><Said m={m} act={act} /></Fold>
          {marks}
          {m.steered && <p className="aside">Said while working</p>}
          <button type="button" className="icon change" title="Edit and send again, in a copy of the canvas" aria-label="Edit" onClick={() => act.editing(m.id)}><Pencil /></button>
        </>}
      </div>
    )
  return (
    <div className={`msg agent ${m.error ? 'bad' : ''} ${last ? 'last' : ''}`} data-msg={m.id}>
      {pics}
      {working ? <Working chat={working} steps={m.steps} act={act} /> : (!m.ways || m.kept) && <Receipt m={m} act={act} />}
      {m.error ? <div className="oops" role="group" aria-label="Something went wrong"><p dir="auto">{readable(said) || 'Something went wrong.'}</p><div><button type="button" onClick={() => act.again(m)}><RotateCcw />Try again</button><Again m={m} act={act} words /></div></div>
        : said && <Fold long={!last && !working && said.length > LONG}><Markdown go={act.goName} live={!!working}>{said}</Markdown></Fold>}
      {marks}
      {m.stopped && <p className="aside">Stopped</p>}
      {m.ways && state && <Ways m={m} act={act} state={state} />}
      {sketch && !working && <button type="button" className="other" title="Takes your drawing away and leaves what came of it. Undo brings it back." onClick={() => act.unsketch(m.made!.map((x) => x.id))}><Eraser />Remove the sketch</button>}
      {!working && <Foot m={m} act={act} />}
    </div>
  )
}, (a, b) => a.act === b.act && a.last === b.last && a.editing === b.editing && a.sketch === b.sketch && !a.working && !b.working && a.state?.doc === b.state?.doc && shape(a.m) === shape(b.m))

/** Everything that can change about a message. Each push brings new objects for the same ones. */
const shape = (m: Msg) => `${m.id}|${m.text}|${m.steps?.length}|${m.made?.length}|${m.secs}|${m.error}|${m.stopped}|${m.undo}|${m.steered}|${m.tokens?.out}|${m.kept}|${m.back}|${m.ways && JSON.stringify(m.ways)}`
