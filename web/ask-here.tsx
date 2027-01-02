// Asking about what is selected, right where it is: a field in place of its toolbar, and the answer beside the things.
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { ArrowUp, ChevronRight, PanelRight, Pencil, Square, Undo2, X } from 'lucide-react'
import { hits, type Rect } from '../src/geometry.ts'
import type { Chat } from '../src/types.ts'
import { post, type Where } from './api.ts'
import type { Camera } from './camera.ts'
import { Composer, HERE, type Asking } from './chat/composer.tsx'
import { readable } from './chat/message.tsx'
import { Live } from './chat/receipt.tsx'
import { asked, changed, deleting, draftKey, draftOf, hushed, jump, plural, replyTo, setAsked, setDraft, useStore, written, type Asked } from './chat/store.ts'
import { gist } from './md.tsx'

/** A keyboard on a phone lies over the page without making it smaller. */
const keyboard = () => (visualViewport && visualViewport.scale < 1.01 && visualViewport.offsetTop + visualViewport.height < innerHeight - 90 ? visualViewport.offsetTop + visualViewport.height : 0)
/** How far down there is room, on a stage this high: to the chat box, which grows, and the tools on top of it on a phone. */
export function floor(cam: Camera, H: number) {
  const ask = parseFloat(document.documentElement.style.getPropertyValue('--ask')) || 0
  return Math.min(H - Math.max(cam.inset.b, ask && ask + (cam.inset.l ? 20 : 122)), keyboard() || Infinity)
}
const on = (cam: Camera, r: Rect): Rect => ({ ...cam.toScreen(r.x, r.y), w: r.w * cam.k, h: r.h * cam.k })
/** The part of the stage that panels leave free. */
const free = (cam: Camera) => {
  const mid = cam.toScreen(cam.x, cam.y)
  return { w: mid.x * 2, h: mid.y * 2, top: cam.inset.t, left: cam.inset.l + 8, right: mid.x * 2 - cam.inset.r - 8, bottom: floor(cam, mid.y * 2) }
}

/** The field never lies on what it is about when there is room at one of its sides. */
export function beside(cam: Camera, box: Rect, r: Rect): Rect {
  const [s, { top, left, right, bottom }] = [on(cam, r), free(cam)]
  if (!hits(box, s)) return box
  const y = Math.max(top, Math.min(s.y, bottom - box.h - 8))
  const x = [s.x + s.w + 20, s.x - box.w - 20].find((x) => x >= left && x + box.w <= right)
  return x === undefined ? box : { ...box, x, y }
}
/** The field stays on the side it opened on, and grows only as far as there is room. Then the words scroll. */
export function keepSide(el: HTMLElement, above: boolean, h: number, up: number, down: number, measure: boolean) {
  const was = el.dataset.side
  const full = h + (el.querySelector('.stop') ? 60 : 20) // a second line, and what comes in as you write to a busy agent
  if (was) above = was === 'up' ? up >= h || down < h : up >= h && down < h
  else if ((above ? up : down) < full && (above ? down : up) >= full) above = !above
  el.dataset.side = above ? 'up' : 'down'
  const text = measure && el.querySelector('textarea')
  if (text) el.style.setProperty('--write', `${Math.max(40, Math.floor((above ? up : down) - h + text.offsetHeight) - 3)}px`)
  return above
}
/** With no room around the things, the view moves just enough to make some. */
function makeRoom(cam: Camera, el: HTMLElement, r: Rect) {
  const [s, { top, bottom }, w, h] = [on(cam, r), free(cam), el.offsetWidth, el.offsetHeight]
  const keys = keyboard()
  // Where the things can stand with the field above them, and with it below. What is behind a keyboard comes up too.
  const into = (from: number, to: number) => Math.max(from, Math.min(s.y, to)) - s.y
  const [above, below] = [into(top + h + 33, keys ? bottom - s.h - 12 : Infinity), into(keys ? top : -Infinity, bottom - s.h - h - 35)]
  const by = Math.abs(above) <= Math.abs(below) ? above : below
  const box = { x: s.x + s.w / 2 - w / 2, y: s.y, w, h }
  if (Math.abs(by) < 1 || s.h + h + 46 > bottom - top || (!keys && beside(cam, box, r) !== box)) return
  cam.to({ x: cam.x, y: cam.y - by / cam.k, k: cam.k })
}

type Field = Asking & {
  where: Where; chat?: Chat; ready: boolean; cam: Camera; at: RefObject<Rect | null>; box: (el: HTMLDivElement) => () => void; more?: ReactNode
  onSent: (r: { chat: string; said: string }, typed: boolean) => void; onClose: () => void; onChat: () => void; onConnect: () => void
}

export function AskHere(p: Field) {
  const root = useRef<HTMLDivElement>(null)
  const { where, about, chat, cam, at, box } = p
  const ids = about.map((i) => i.id)
  const was = useRef(ids)
  const focus = () => {
    const el = root.current?.querySelector<HTMLElement>('textarea, .solid')
    if (!el || el === document.activeElement) return
    el.focus({ preventScroll: true })
    if (el instanceof HTMLTextAreaElement) el.setSelectionRange(1e6, 1e6)
  }
  const holds = useCallback((el: HTMLDivElement) => {
    root.current = el
    const away = box(el)
    const room = () => at.current && makeRoom(cam, el, at.current)
    const ro = new ResizeObserver(room)
    ro.observe(el)
    visualViewport?.addEventListener('resize', room)
    // A long text scrolls. The canvas stays where it is.
    const wheel = (e: WheelEvent) => { const t = el.querySelector('textarea'); if (!e.ctrlKey && !e.metaKey && t?.contains(e.target as Node) && t.scrollHeight > t.clientHeight) e.stopPropagation() }
    el.addEventListener('wheel', wheel)
    return () => (away(), ro.disconnect(), visualViewport?.removeEventListener('resize', room), void (root.current = null))
  }, [box, cam, at])
  useLayoutEffect(() => {
    delete root.current!.dataset.side
    focus()
    const late = setTimeout(focus, 40) // a menu or a click on the canvas takes it once more
    return () => clearTimeout(late)
  }, [ids.join()])
  // Going on to something else ends it, unless there are words to keep.
  useEffect(() => {
    if (!written(draftOf(draftKey(where, HERE))) && !was.current.some((id) => ids.includes(id))) p.onClose()
    was.current = ids
  }, [ids.join()])
  const toChat = () => {
    const [from, to] = [draftKey(where, HERE), draftKey(where, chat?.id)]
    const [d, old] = [draftOf(from), draftOf(to)]
    setDraft(to, { text: [old.text, d.text].filter(Boolean).join('\n'), pics: [...old.pics, ...d.pics], links: [...(old.links ?? []), ...(d.links ?? [])] })
    setDraft(from, { text: '', pics: [], links: [] })
    p.onChat()
  }
  return (
    <div className="ui chat ask-here" ref={holds} role="dialog" aria-label={`Ask about ${about.length === 1 ? about[0].title : plural(about.length, 'thing')}`}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) e.preventDefault(), e.stopPropagation(), p.onClose() }}>
      {p.ready ? (
        <Composer {...p} docked width={0} others={false} here={{ more: p.more }} openPanel={toChat} editLast={() => {}} onFresh={toChat} onSent={(chat, said, typed) => p.onSent({ chat, said }, typed)} />
      ) : (
        <div className="no-agent">
          <p>To ask here, install Claude Code, Codex or OpenCode and sign in to it once, then reload.</p>
          <div><button type="button" className="solid" onClick={p.onConnect}>Connect another agent</button><button type="button" onClick={p.onClose}>Close</button></div>
        </div>
      )}
    </div>
  )
}

// ---------- the answer ----------

type How = { is: 'waits' | 'held' | 'works' | 'done' | 'gone'; chat?: Chat }
function how(a: Asked, chats: Chat[]): How {
  const chat = deleting.has(a.chat) ? undefined : chats.find((c) => c.id === a.chat)
  if (!chat) return { is: a.met ? 'gone' : a.queued ? 'waits' : 'works' }
  const [waits, reply] = [chat.queue?.some((q) => q.id === a.said), replyTo(chat, a.said)]
  if (!waits && !reply) return { is: a.met ? 'gone' : a.queued && chat.busy ? 'waits' : 'works', chat }
  a.met = true
  return { is: waits ? (chat.held ? 'held' : 'waits') : chat.busy && reply === chat.msgs.findLast((m) => m.role === 'agent') ? 'works' : 'done', chat }
}
/** A new question puts older answers away. What is not answered yet stays. */
export const askedNow = (where: Where, a: Asked, chats: Chat[]) => setAsked(where, [...asked(where).filter((o) => /waits|held|works/.test(how(o, chats).is)), a])

/** The view stays where someone asked and waits. The name in the answer leads to what was made. */
export const waitsHere = (where: Where) => asked(where).some((a) => a.seen && a.live)

type Lines = {
  where: Where; chats: Chat[]; cam: Camera; near: RefObject<() => void>; bar: RefObject<Rect | null>; chosen: RefObject<Rect | null>; at: (ids: string[]) => Rect | null
  reading: string | null // the thread that is open beside the canvas
  onOpen: (chat: string) => void; onAgain: (ids: string[]) => void; onGo: (id: string) => void
}

export function Answers(p: Lines) {
  useStore()
  const { where, chats, cam, near, bar, chosen } = p
  const els = useRef(new Map<string, { el: HTMLElement; w: number; h: number }>())
  const list = asked(where).map((a) => ({ a, now: how(a, chats) })).filter(({ now }) => now.is !== 'gone')
  for (const { a, now } of list) (a.r = p.at(a.ids) ?? a.r), (a.live = now.is === 'works')
  /** Under the things, or above them, and never on the toolbar or on one another. Out of sight when they are. */
  const place = () => {
    const { w: W, h: H, top, left, right, bottom } = free(cam)
    const taken: Rect[] = bar.current && chosen.current ? [bar.current, on(cam, chosen.current)] : []
    let news = false
    for (const a of asked(where)) {
      const e = els.current.get(a.said)
      const s = e && a.r && on(cam, a.r)
      const seen = !!s && hits(s, { x: 0, y: 0, w: W, h: H })
      if (seen !== !!a.seen) (a.seen = seen), (news = true)
      if (!e) continue
      e.el.style.visibility = seen ? '' : 'hidden'
      if (!seen) continue
      const { w, h } = e
      const x = Math.max(left, Math.min(s.x + s.w / 2 - w / 2, right - w))
      const clear = (y: number, way: 1 | -1) => {
        for (let hit; (hit = taken.find((t) => hits({ x, y, w, h }, t, 5))); ) y = way > 0 ? hit.y + hit.h + 6 : hit.y - h - 6
        return y
      }
      const [under, over] = [s.y + s.h + 14, s.y - h - 32]
      const spots = [[clear(under, 1), under], [clear(over, -1), over]].filter(([y]) => y >= top && y + h <= bottom).sort((a, b) => Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]))
      const y = spots[0]?.[0] ?? Math.max(top, clear(bottom - h, -1))
      taken.push({ x, y, w, h })
      e.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
    if (news) changed()
  }
  near.current = place
  useLayoutEffect(place)
  useEffect(() => () => { asked(where).forEach((a) => (a.seen = false)), (near.current = () => {}) }, [])
  const hold = useCallback((el: HTMLDivElement) => {
    const id = el.dataset.said!
    const size = () => (els.current.set(id, { el, w: el.offsetWidth, h: el.offsetHeight }), near.current())
    size()
    const ro = new ResizeObserver(size)
    ro.observe(el)
    return () => (ro.disconnect(), void els.current.delete(id))
  }, [])
  const said = list.map(({ a, now }) => (now.is === 'waits' ? 'The agent is busy. Your message is next.' : now.is === 'done' ? words(a, now.chat) : '')).filter(Boolean).at(-1)
  return <><p className="sr" role="status">{said}</p>{list.map(({ a, now }) => <Line key={a.said} {...p} a={a} now={now} hold={hold} />)}</>
}

function words(a: Asked, chat?: Chat) {
  const m = replyTo(chat, a.said)
  if (!m) return ''
  if (a.back) return 'Taken back'
  if (m.error) return readable(m.text) || 'Something went wrong.'
  if (m.ways && !m.kept) return `${m.ways.filter((w) => w.ids.length).length} to choose from. Keep one on the canvas.`
  return m.stopped ? 'Stopped' : gist(m.text) || 'Done'
}

function Line({ a, now: { is, chat }, hold, where, reading, onOpen, onAgain, onGo }: Lines & { a: Asked; now: How; hold: (el: HTMLDivElement) => () => void }) {
  const reply = replyTo(chat, a.said)
  const say = words(a, chat)
  const away = () => (reply && hushed.add(`${a.chat}${reply.id}`), setAsked(where, asked(where).filter((o) => o !== a)))
  const undo = async () => { if (await post('chat-undo', { ...where, msg: reply!.id })) (a.back = true), changed() }
  // Its words go back to where they were written.
  const takeBack = async () => {
    const q = chat?.queue?.find((x) => x.id === a.said)
    if (!q || !(await post('chat-queue', { ...where, chat: a.chat, id: a.said, gone: true }))) return
    const [key, d] = [draftKey(where, HERE), draftOf(draftKey(where, HERE))]
    if (a.typed) setDraft(key, { text: [q.text, d.text].filter(Boolean).join('\n'), pics: [...(q.pics ?? []), ...d.pics] })
    away()
    if (a.typed) onAgain(a.ids)
  }
  const open = () => (reply && reply !== chat?.msgs.at(-1) && (jump.msg = reply.id), onOpen(a.chat))
  const more = !!reply && (reply.error || reply.text.replace(/\*\*|`/g, '').trim().length > say.length + 2)
  return (
    <div className={`ui chat asked ${is} ${reply?.error ? 'bad' : ''}`} ref={hold} data-said={a.said} role="group" aria-label="What you asked here">
      {is === 'works' ? <p>{chat?.busy ? <Live chat={chat} /> : <span className="doing">Thinking</span>}</p>
        : <p dir="auto">{is === 'held' ? 'Waiting for you' : is === 'waits' ? 'Next, when the agent is done' : say}</p>}
      <div>
        {is === 'works' && <button type="button" className="icon" title="Stop" aria-label="Stop" disabled={!chat?.busy} onClick={() => void post('chat-stop', { ...where, chat: a.chat })}><Square fill="currentColor" /></button>}
        {is === 'held' && <button type="button" onClick={() => void post('chat-go', { ...where, chat: a.chat })}><ArrowUp />Send</button>}
        {(is === 'waits' || is === 'held') && chat && <button type="button" onClick={() => void takeBack()}>{a.typed ? <><Pencil />Change</> : <><X />Remove</>}</button>}
        {is === 'done' && reply?.undo && !a.back && <button type="button" title="Takes back what this reply did to the canvas. Everything after it stays." onClick={() => void undo()}><Undo2 />Undo</button>}
        {is === 'done' && !a.back && reply?.made?.slice(0, 1).map((m) => <button type="button" className="go" key={m.id} title="Show on the canvas" onClick={() => onGo(m.id)}>{m.name}</button>)}
        {reading !== a.chat && (more && is === 'done' ? <button type="button" className="read" aria-label="Read all in the chat" onClick={open}>Read all<ChevronRight /></button>
          : <button type="button" className="icon" title="Open in the chat" aria-label="Open in the chat" onClick={open}><PanelRight /></button>)}
        {is === 'done' && <button type="button" className="icon" title="Put away" aria-label="Put away" onClick={away}><X /></button>}
      </div>
    </div>
  )
}
