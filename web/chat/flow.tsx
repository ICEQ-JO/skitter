// The messages of one thread. Stays at the end only while you are there, and remembers where you were.
import { Fragment, useEffect, useMemo, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, Undo2 } from 'lucide-react'
import type { Chat, State } from '../../src/types.ts'
import type { Where } from '../api.ts'
import { Message, type Act } from './message.tsx'
import { Now, Working } from './receipt.tsx'
import { jump, places } from './store.ts'
import { versionOf } from '../../src/names.ts'
import { useVersion } from '../versions.tsx'
import type { Say } from '../util.ts'

type Props = { chat?: Chat; state: State; say: Say; where: Where; act: Act; editing: string | null; sent: number; empty: ReactNode }

export function Flow({ chat, state, say, where, act, editing, sent, empty }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const pinning = useRef(false)
  const lastTop = useRef(0)
  const touchY = useRef(0)
  const [news, setNews] = useState(false)
  const id = chat?.id ?? ''
  const msgs = chat?.msgs ?? []
  const version = !!versionOf(where.canvas) && !!chat?.from
  const before = chat?.from ? state.before : undefined
  const reply = msgs.findLast((m) => !m.steered)
  const writing = chat?.busy && reply?.role === 'agent' ? reply : undefined
  const tail = `${msgs.length}:${msgs.at(-1)?.text.length}:${reply?.steps?.length}`

  const down = () => {
    const el = box.current!
    stick.current = true
    el.scrollTop = el.scrollHeight
    places.delete(id)
    setNews(false)
  }
  const show = (msg: string, off = 0) => {
    const to = inner.current!.querySelector<HTMLElement>(`[data-msg="${CSS.escape(msg)}"]`)
    if (!to) return false
    // Messages out of sight are only estimated, so look once more after they are really there.
    const go = (left: number) => {
      if (!box.current) return
      const by = to.getBoundingClientRect().top - box.current.getBoundingClientRect().top + off
      box.current.scrollTop += by
      if (left) requestAnimationFrame(() => go(left - 1))
    }
    go(4)
    stick.current = false
    return true
  }
  useLayoutEffect(() => {
    const was = places.get(id)
    if (jump.msg && show(jump.msg, -12)) {
      inner.current!.querySelector(`[data-msg="${CSS.escape(jump.msg)}"]`)?.classList.add('found')
      delete jump.msg
    } else if (!was || !show(was.msg, was.off)) down()
    const seen = new ResizeObserver(() => {
      const el = box.current
      if (!el || !stick.current) return
      pinning.current = true
      el.scrollTop = el.scrollHeight
      pinning.current = false
    })
    seen.observe(inner.current!)
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])
  const began = useRef(sent)
  useLayoutEffect(() => { if (sent !== began.current) down() }, [sent])
  const was = useRef(tail)
  useEffect(() => {
    if (was.current !== tail && !stick.current) setNews(true)
    was.current = tail
  }, [tail])
  /** What is at the top now, unless this is the end. */
  const note = () => {
    if (stick.current) return void places.delete(id)
    const top = box.current!.getBoundingClientRect().top
    const rows = inner.current!.querySelectorAll<HTMLElement>('[data-msg]')
    let lo = 0
    let hi = rows.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (rows[mid].getBoundingClientRect().bottom > top) hi = mid
      else lo = mid + 1
    }
    const first = rows[lo]
    if (first) places.set(id, { msg: first.dataset.msg!, off: top - first.getBoundingClientRect().top })
  }
  // Taken again on the way out: the last scroll can come before the messages there have their real height.
  useLayoutEffect(() => () => note(), [])
  const scrolled = () => {
    const el = box.current!
    if (pinning.current) return void (lastTop.current = el.scrollTop)
    // Messages that are drawn late make the thread taller under us. Only going up means you left the end.
    const up = el.scrollTop < lastTop.current - 1
    lastTop.current = el.scrollTop
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) stick.current = true
    else if (up) stick.current = false
    if (stick.current) setNews(false)
    note()
  }

  /** Opening long words further up keeps them where they are, so the end moves away instead. */
  const opening = (e: React.SyntheticEvent) => { if ((e.target as Element).closest('.fold.cut')) stick.current = false }

  /** The quiet line where this copy starts to go its own way. */
  const split = version ? <p className="split"><span>A copy from here on. The original stays as it is.</span></p>
    : before ? <p className="split"><span>This took the place of the original.</span><button type="button" onClick={() => void useVersion(where, before.canvas, say, undefined, true)}><Undo2 />Go back to the original</button></p> : null
  const forked = chat?.from && msgs.some((m) => m.id === chat.from!.msg) ? chat.from.msg : ''

  const now = useMemo(() => ({ doc: state.doc, project: state.project, canvas: state.canvas }), [state.doc, state.project, state.canvas])
  const sketched = new Set(state.doc.items.map((i) => i.sketch))

  return (
    <div className="flow">
      <div className="msgs" ref={box} onScroll={scrolled} tabIndex={-1}
        onClickCapture={opening} onFocusCapture={opening}
        onWheel={(e) => { if (e.deltaY < 0) stick.current = false }}
        onTouchStart={(e) => { touchY.current = e.touches[0]?.clientY ?? 0 }}
        onTouchMove={(e) => { const y = e.touches[0]?.clientY ?? 0; if (y > touchY.current + 8) stick.current = false; touchY.current = y }}>
        <div className="inner" ref={inner}>
          {!chat ? empty : !forked && split}
          <Now value={now}>{msgs.map((m, i) => (
            <Fragment key={m.id ?? i}>
              <Message m={m} state={m.ways ? state : undefined} where={where} act={act} working={m === writing ? chat : undefined} last={i === msgs.length - 1} editing={editing === m.id} sketch={!!m.made?.some((x) => sketched.has(x.id))} />
              {forked === m.id && split}
            </Fragment>
          ))}</Now>
          {chat?.busy && !writing && <Working chat={chat} act={act} />}
        </div>
      </div>
      {news && <button type="button" className="below" onClick={down}><ArrowDown />New below</button>}
    </div>
  )
}
