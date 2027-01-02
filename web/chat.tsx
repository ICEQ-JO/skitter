/** One chat in two places: a line in the middle of the canvas, and a panel beside it. The box you write in travels between them. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, Map, MousePointerClick, PanelBottom, Plus, Presentation, Undo2, Workflow } from 'lucide-react'
import type { Chat, Msg, State } from '../src/types.ts'
import { post, type Where } from './api.ts'
import { brainNow } from './brain.tsx'
import { Wave } from './dither.tsx'
import { Composer, take, type Asking } from './chat/composer.tsx'
import { Flow } from './chat/flow.tsx'
import type { Act, How } from './chat/message.tsx'
import { PlanRow } from './chat/plan.tsx'
import { AskRow } from './asks.tsx'
import { SuggestRow } from './suggested.tsx'
import { Queue } from './chat/queue.tsx'
import { Strip } from './chat/strip.tsx'
import { useTravel } from './chat/travel.ts'
import { deleting, draftKey, hushed, jump, look, meet, setDraft, unremove, unseen, useStore } from './chat/store.ts'
import { Threads } from './chat/threads.tsx'
import { goVersion } from './versions.tsx'
import type { Say } from './util.ts'

const IDEAS: [string, string, typeof Map][] = [
  ['Draw a system', 'Draw how a web request travels from browser to database', Workflow],
  ['Explain an idea', 'Explain binary search with something I can click through', MousePointerClick],
  ['Make slides', 'Make a 5 slide deck about why sleep matters', Presentation],
  ['Map a flow', 'Map a login flow, with what can go wrong at each step', Map],
]
const NEXT = ['Summarize this canvas', 'What is missing here?', 'Connect the parts that belong together', 'Turn this into a short slide deck']
const CHOSEN = ['Explain how this works', 'What could go wrong here?', 'Turn this into a diagram', 'Make a slide about this']
const phone = () => innerWidth <= 760

type Props = Asking & {
  where: Where; state: State; say: Say; onVersion: (canvas: string, chat: string) => void; onSee: (ids: string[]) => void; onUnsketch: (screens: string[]) => Promise<unknown>; chats: Chat[]; ready: boolean; blank: boolean
  docked: boolean; setDocked: (on: boolean) => void; width: number; setWidth: (w: number) => void; open: string | null; setOpen: (id: string | null) => void
  onGo: (id: string) => void; goName: (name: string) => (() => void) | undefined; onConnect: () => void
}

export function ChatPanel(p: Props) {
  const { where, ready, blank, docked, setDocked, open, setOpen } = p
  useStore()
  const box = useRef<HTMLElement>(null)
  const leave = useTravel(box, docked)
  // The thread of a worker is opened from the worker.
  const chats = p.chats.filter((c) => !deleting.has(c.id) && (!c.job || c.id === open))
  const chat = chats.find((c) => c.id === open)
  const [listing, setListing] = useState(false)
  const [editing, setEditing] = useState<string | null>(null) // a sent message, or one that waits
  const [sent, setSent] = useState(0)
  const [over, setOver] = useState(false) // files held above the chat
  const title = useRef<HTMLButtonElement>(null)
  const latest = useRef({ p, chat, chats })
  latest.current = { p, chat, chats }
  const busy = !!chat?.busy
  const last = chat?.msgs.at(-1)
  const others = chats.filter((c) => c.id !== chat?.id && (c.busy || c.held))

  // A reload comes back to the thread that was open, and so to what was being written in it.
  const [kept] = useState(() => `skitter-thread:${where.project}/${where.canvas}`)
  useEffect(() => {
    meet(where, p.chats)
    const id = localStorage.getItem(kept)
    if (!open && p.chats.some((c) => c.id === id)) setOpen(id)
  }, [])
  // Another version came in place of this canvas, with its own thread.
  useEffect(() => {
    const hear = (e: Event) => setOpen((e as CustomEvent<string>).detail)
    addEventListener('skitter-thread', hear)
    return () => removeEventListener('skitter-thread', hear)
  }, [])
  const opened = useRef(false)
  useEffect(() => {
    if (open) localStorage.setItem(kept, open)
    else if (opened.current) localStorage.removeItem(kept)
    opened.current = true
  }, [open])
  useEffect(() => { if (chat && !listing) look(where, chat) })
  // Another thread was asked for, so show it. Deleting the open one leaves the list where it is.
  useEffect(() => (setEditing(null), void (open && setListing(false))), [open])
  useEffect(() => { if (!docked) setListing(false) }, [docked])

  // Said once when the agent starts or finishes, never word by word.
  const [news, setNews] = useState('')
  const was = useRef({ id: chat?.id, busy })
  useEffect(() => {
    if (was.current.id === chat?.id && was.current.busy !== busy) setNews(busy ? 'The agent is working' : last?.error ? 'Something went wrong' : last?.stopped ? 'Stopped' : 'Reply ready')
    was.current = { id: chat?.id, busy }
  }, [chat?.id, busy])

  const show = () => {
    // At once: a moment later the person may be somewhere else already, and the cursor would be taken from there.
    flushSync(() => {
      if (!chat && chats.length) setOpen(chats[0].id)
      setDocked(!docked)
    })
    document.getElementById('ask')?.focus({ preventScroll: true })
  }
  // On a phone the tools stand on top of the bar, so they need to know how high it is right now.
  useLayoutEffect(() => {
    if (docked) return
    const [el, root] = [box.current!, document.documentElement.style]
    const seen = new ResizeObserver(() => root.setProperty('--ask', `${el.offsetHeight}px`))
    seen.observe(el)
    return () => (seen.disconnect(), void root.removeProperty('--ask'))
  }, [docked])
  // What was there to read beside the canvas has been read.
  const end = chat?.msgs.findLast((m) => !m.steered)
  useEffect(() => { if (docked && !listing && !busy && end) hushed.add(`${chat!.id}${end.id}`) }, [docked, listing, busy, end?.id])

  const closeDock = () => (setDocked(false), document.querySelector<HTMLElement>('.stage')?.focus({ preventScroll: true }))
  const toAsk = () => requestAnimationFrame(() => document.getElementById('ask')?.focus())
  const fresh = () => (setOpen(null), setListing(false), toAsk())
  const use = (say: string) => (setDraft(draftKey(where, chat?.id), { text: say }), toAsk())

  /** Another way is a copy of the canvas with its own thread. What it came from is never changed. */
  const forkAt = async (msg: Msg, more: object = {}) => {
    const { p, chat } = latest.current
    const r = await post<{ chat: string; canvas: string }>('chat-fork', { ...p.where, chat: chat!.id, msg: msg.id, ...more })
    if (r && r.canvas !== p.where.canvas) p.onVersion(r.canvas, r.chat)
    else if (r) p.setOpen(r.chat), setSent((n) => n + 1), toAsk()
    return r
  }
  /** The sheet on a phone covers what you want to go to. */
  const uncover = () => phone() && latest.current.p.setDocked(false)
  const [act] = useState<Act>(() => ({
    go: (id) => (uncover(), latest.current.p.onGo(id)),
    goName: (name) => { const go = latest.current.p.goName(name); return go && (() => (uncover(), go())) },
    fork: (m) => forkAt(m),
    edit: (m, text) => forkAt(m, { text, pics: m.pics, ...brainNow(latest.current.chat) }),
    again: (reply, how?: How) => {
      const msgs = latest.current.chat!.msgs
      const asked = msgs.slice(0, msgs.findIndex((m) => m.id === reply.id)).findLast((m) => m.role === 'user' && !m.steered)
      return asked ? forkAt(asked, { text: asked.text, pics: asked.pics, ...(how ?? { brain: reply.brain, model: reply.model, effort: reply.effort }) }) : Promise.resolve()
    },
    undo: (m) => post('chat-undo', { ...latest.current.p.where, msg: m.id }),
    editing: (id) => setEditing(id),
    keep: (way) => post('chat-keep', { ...latest.current.p.where, chat: latest.current.chat!.id, way }),
    back: (m) => post('chat-back', { ...latest.current.p.where, chat: latest.current.chat!.id, msg: m.id }),
    unsketch: (screens) => latest.current.p.onUnsketch(screens),
    see: (ids) => (uncover(), latest.current.p.onSee(ids)),
  }))
  /** Arrow up goes back to what you said last: what still waits, or what was sent. */
  const editLast = () => {
    const id = chat?.queue?.at(-1)?.id ?? chat?.msgs.findLast((m) => m.role === 'user')?.id
    if (!id) return
    if (!docked) setDocked(true)
    setEditing(id)
  }
  const drag = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const move = (m: PointerEvent) => p.setWidth(Math.max(320, Math.min(innerWidth * 0.6, innerWidth - m.clientX)))
    const el = e.currentTarget as HTMLElement
    el.addEventListener('pointermove', move)
    el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', move), { once: true })
  }
  // Files dropped on the chat stay in the chat, and never also land on the canvas.
  const drops = {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(), e.stopPropagation(), setOver(true) },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) },
    onDrop: (e: React.DragEvent) => {
      setOver(false)
      const files = [...e.dataTransfer.files]
      if (files.length) e.preventDefault(), e.stopPropagation(), take({ where, chat, onFiles: p.onFiles }, files), toAsk()
    },
  }

  const gone = [...deleting].at(-1)
  const closed = useRef('') // the open thread, if it was the one deleted
  const undone = gone && <div className="undone" role="alert"><span>Deleted {gone[1].title}</span><button type="button" onClick={() => (unremove(gone[0]), closed.current === gone[0] && setOpen(gone[0]), toAsk())}><Undo2 />Undo</button></div>
  const about = p.about.length ? CHOSEN : blank ? IDEAS : NEXT
  const empty = (
    <div className="start">
      <h2>{p.about.length ? 'Ask about what you picked' : blank ? 'What are we making?' : 'Ask about this canvas'}</h2>
      {ready ? <ul>{about.map((i) => { const [, say, I] = typeof i === 'string' ? ['', i] as const : i; return <li key={say}><button type="button" onClick={() => use(say)}>{I && <I aria-hidden />}<span>{say}</span></button></li> })}</ul>
        : <><p>To chat here, install Claude Code, Codex or OpenCode and sign in to it once, then reload.</p><button type="button" onClick={p.onConnect}>Connect another agent</button></>}
    </div>
  )
  const ideas = blank && !chat && ready && <div className="strip ideas">{IDEAS.map(([name, say, I]) => <button type="button" key={name} title={say} onClick={() => use(say)}><I aria-hidden />{name}</button>)}</div>
  const working = busy || (!docked && p.chats.some((c) => c.busy))

  return (
    <>
      {docked && <div className="scrim" onClick={closeDock} />}
      <section ref={box} className={`ui chat ${docked ? `dock ${p.width < 372 ? 'slim' : ''}` : 'bar-chat'} ${over ? 'dropping' : ''}`} aria-label="Agent chat" style={docked ? { width: p.width } : undefined} {...drops}
        onKeyDown={(e) => {
          if (!docked || e.key !== 'Escape' || e.defaultPrevented) return
          e.preventDefault()
          e.stopPropagation()
          closeDock()
        }}>
        {docked && <i className="sheet" aria-hidden />}
        {docked && <i className="grip" onPointerDown={drag} onDoubleClick={() => p.setWidth(400)} title="Drag to resize" />}
        {docked && (
          <header {...leave(closeDock)}>
            <button type="button" ref={title} className="title" aria-expanded={listing} disabled={!chats.length} onClick={() => setListing(!listing)} title="All threads">
              <span dir="auto">{listing ? 'Threads' : chat?.title ?? 'New thread'}</span>{!!chats.length && <ChevronDown className="tiny" />}{!!others.length && !listing && <i className="live" />}
            </button>
            <button type="button" className="icon" title="New thread" aria-label="New thread" onClick={fresh}><Plus /></button>
            <button type="button" className="icon" title="Back to the middle (Esc)" aria-label="Close chat" onClick={closeDock}>{phone() ? <ChevronDown /> : <PanelBottom />}</button>
          </header>
        )}
        {docked && (listing ? (
          <Threads chats={chats} where={where} open={open} removed={(id) => id === open && ((closed.current = id), setOpen(null))} close={() => (setListing(false), title.current?.focus())}
            pick={(id) => (delete jump.msg, setOpen(id), setListing(false), toAsk())} />
        ) : <Flow key={chat?.id ?? 'new'} chat={chat} state={p.state} say={p.say} where={where} act={act} editing={editing} sent={sent} empty={empty} />)}
        <div className="foot" key="foot">
          <p className="sr" role="status">{news}</p>
          {docked ? (
            <div className="waiting">
              {undone}
              <SuggestRow state={p.state} where={where} onSee={act.see} />
              {chat && !listing && <>
                <AskRow chat={chat} state={p.state} where={where} onGo={act.go} />
                <PlanRow chat={chat} state={p.state} where={where} />
                <Queue key={chat.id} chat={chat} where={where} editing={chat.queue?.some((q) => q.id === editing) || !chat.msgs.some((m) => m.id === editing) ? editing : null} setEditing={setEditing} />
              </>}
            </div>
          ) : <Strip chat={chat} state={p.state} where={where} act={act} undone={undone} ideas={ideas} show={show} />}
          <Composer key="ask" {...p} chat={chat} working={working} others={!!others.length || chats.some((c) => c.id !== chat?.id && unseen(where)(c))} openPanel={show} editLast={editLast} onFresh={fresh}
            onSent={(id) => (setOpen(id), setListing(false), setSent((n) => n + 1))} />
        </div>
      </section>
    </>
  )
}
