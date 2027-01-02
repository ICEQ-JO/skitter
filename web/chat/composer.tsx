// Where you write, the same in the bar and in the panel.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, ImagePlus, MapPin, PanelRight, Square, X } from 'lucide-react'
import type { Chat } from '../../src/types.ts'
import { post, type Where } from '../api.ts'
import { BrainPicker, brainNow, Careful, settle } from '../brain.tsx'
import { addPicture, drop, isPicture, picUrl, uploads } from './pics.ts'
import { Wave } from '../dither.tsx'
import { How, type HowTo } from './how.tsx'
import { linksIn, lone } from '../../src/linkcard.ts'
import { LinkCardView } from './links.tsx'
import { Pop } from './pop.tsx'
import { draftKey, draftOf, plural, setDraft, useStore } from './store.ts'
import { Viewer } from './viewer.tsx'

const QUICK = [
  ['Variations', 'Make 3 clearly different variations of this.'],
  ['Simplify', 'Make this simpler and easier to understand.'],
  ['Go deeper', 'Expand on this with the next level of detail, beside it.'],
  ['Explain', 'Explain this to me in chat, in plain words. Do not change the canvas.'],
]
/** One tap, instead of finding words for a look. */
const STYLE = ['Use this style', 'Take the look of this project from this picture: its colors, type, shapes and mood. Put it in design.css first, then bring what is on the canvas in line with it. If the canvas is empty, show the look in one frame.']
const FROM_PICTURE = [STYLE, ['Rebuild it here', 'Rebuild what this picture shows here, as real things I can move and change.'], ['Explain it', 'Explain what this picture shows, on the canvas, beside what is there.']]

export type Asking = { about: { id: string; title: string; image?: boolean; arrow?: boolean }[]; pick: { id: string; el: string; text: string } | null; marks: string[]; onDrop: (id?: string) => void; onClearPick: () => void; onFiles: (files: File[]) => Promise<string[]> }
type Props = Asking & {
  where: Where; chat?: Chat; ready: boolean; docked: boolean; width: number; others: boolean; working?: boolean
  here?: { more?: ReactNode } // at the selection: a draft of its own, and more to press
  onSent: (chat: string, said: string, typed: boolean) => void; openPanel: () => void; editLast: () => void; onFresh: () => void
}

/** Pictures go to the agent, everything else goes on the canvas and comes along as a selected thing. */
export const HERE = 'here'
export function take(p: { where: Where; chat?: Chat; here?: object; onFiles: Asking['onFiles'] }, files: File[]) {
  const key = draftKey(p.where, p.here ? HERE : p.chat?.id)
  files.filter(isPicture).forEach((f) => addPicture(p.where, key, f))
  const rest = files.filter((f) => !isPicture(f))
  if (rest.length) p.onFiles(rest)
}

/** The text once typing pauses, so half an address is never looked up. */
function useSettled(text: string) {
  const [now, setNow] = useState(text)
  useEffect(() => {
    const t = setTimeout(() => setNow(text), 500)
    return () => clearTimeout(t)
  }, [text])
  return now
}

export function Composer(p: Props) {
  const { where, chat, ready, about, pick, marks, onDrop, onClearPick, docked } = p
  useStore()
  const key = draftKey(where, p.here ? HERE : chat?.id)
  const { text, pics, links = [] } = draftOf(key)
  const written = useSettled(text)
  const inText = linksIn(written).filter((u) => text.includes(u) && !links.includes(u)).slice(0, 3)
  const [big, setBig] = useState<number | null>(null)
  const going = uploads.filter((u) => u.key === key)
  const busy = !!chat?.busy
  const [without, setWithout] = useState<string>('') // the marks that were left out
  const [how, setHow] = useState<HowTo>(1)
  const plan = how === 'plan'
  const [error, setError] = useState('')
  const sending = busy || without === marks.join() ? [] : marks // sent ones are with the agent already
  const sent = useRef(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const something = !!(text.trim() || links.length || pics.length || sending.length)
  const waiting = going.some((u) => !u.error)

  useLayoutEffect(() => {
    const el = input.current!
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text, docked, p.width, key])

  const send = async (say?: string, now?: boolean) => {
    const words = say ?? text
    const whole = [words.trim() && words, ...links].filter(Boolean).join('\n')
    if ((!whole && !pics.length && !sending.length) || sent.current || waiting) return
    sent.current = true
    setError('')
    const r = await post<{ chat: string; said: string }>('chat', {
      ...where, chat: chat?.id, text: whole, marks: sending, about: about.map((i) => i.id), pics: pics.length ? pics : undefined, ...brainNow(chat),
      pick: pick ? `${pick.el} in ${pick.id}${pick.text ? `, "${pick.text}"` : ''}` : undefined, now: busy && now ? true : undefined, ways: typeof how === 'number' && how > 1 && !busy ? how : undefined, plan: plan && !busy ? true : undefined,
    }, setError)
    sent.current = false
    if (!r) return
    if (chat) settle(chat.id)
    // Only what was sent goes. Anything written meanwhile stays.
    const d = draftOf(key)
    setDraft(key, { text: d.text === words ? '' : d.text, pics: d.pics.filter((x) => !pics.includes(x)), links: d.links?.filter((x) => !links.includes(x)) })
    setHow(1)
    p.onSent(r.chat, r.said, say === undefined)
  }

  const keys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'Enter' && !e.shiftKey) e.preventDefault(), send(undefined, e.ctrlKey || e.metaKey)
    // In the dock, Esc closes the chat. In the bar, it only leaves the box. Stopping the agent takes the button.
    if (e.key === 'Escape') {
      if (!p.docked) e.stopPropagation(), e.currentTarget.blur()
      return
    }
    if (e.key === 'ArrowUp' && !text && !pics.length && !links.length) e.preventDefault(), p.editLast()
  }
  const paste = (e: React.ClipboardEvent) => {
    const files = [...e.clipboardData.files]
    if (files.length) return e.preventDefault(), take(p, files)
    // A link pasted before any words is something to talk about, like a picture. In a sentence it stays where it is.
    const url = lone(e.clipboardData.getData('text/plain'))
    if (url && !text.trim()) e.preventDefault(), setDraft(key, { text: '', links: [...links.filter((x) => x !== url), url] })
  }
  const full = chat?.full ?? 0
  const quick = pics.length ? FROM_PICTURE : about.length === 1 && about[0].image ? [STYLE, ...QUICK] : about.length && about.every((i) => i.arrow) ? QUICK.slice(-1) : about.length ? QUICK : []

  const back = () => input.current?.focus()
  const held = !!(pics.length || going.length || links.length || inText.length)
  const chosen = !!((about.length && !p.here) || pick || sending.length) // at the selection its outline says what it is about
  return (
    <form className={`composer ${text || held || (busy && something) ? 'filled' : ''}`} onSubmit={(e) => (e.preventDefault(), send())}>
      {p.working && <Wave />}
      {(chosen || held || (!!quick.length && !busy)) && (
        <div className="tray">
          {chosen && (
            <div className="chips">
              {!!sending.length && <span className="hot"><MapPin aria-hidden />{plural(sending.length, 'mark')}<button type="button" aria-label="Leave marks out" onClick={() => (setWithout(marks.join()), back())}><X /></button></span>}
              {p.here ? null : about.length > (docked ? 3 : 1) ? <span>{about.length} things<button type="button" aria-label="Clear selection" onClick={() => (onDrop(), back())}><X /></button></span>
                : about.map((i) => <span key={i.id}><em>{i.title || i.id}</em><button type="button" aria-label={`Remove ${i.id}`} onClick={() => (onDrop(i.id), back())}><X /></button></span>)}
              {pick?.el && <span className="hot"><em>{pick.text.slice(0, 24) || pick.el}</em><button type="button" aria-label="Remove element" onClick={() => (onClearPick(), back())}><X /></button></span>}
            </div>
          )}
          {!!(pics.length || going.length) && (
            <ul className="thumbs" aria-label="Pictures to send">
              {pics.map((name, at) => <li key={name}><button type="button" className="see" aria-label={`Open picture ${at + 1}`} onClick={() => setBig(at)}><img src={picUrl(where, name)} alt="" /></button><button type="button" aria-label="Remove picture" onClick={() => (setDraft(key, { pics: pics.filter((x) => x !== name) }), back())}><X /></button></li>)}
              {going.map((u) => (
                <li key={u.id} className={u.error ? 'bad' : 'going'}>
                  <img src={u.url} alt="" />
                  {!u.error && <progress value={u.done} max={1} aria-label={`Adding ${u.name}`} />}
                  <button type="button" aria-label="Remove picture" onClick={() => (drop(u), back())}><X /></button>
                </li>
              ))}
            </ul>
          )}
          {!!(links.length || inText.length) && (
            <div className="link-cards" aria-label="Links to send">
              {links.map((u) => <LinkCardView key={u} url={u} mine onRemove={() => (setDraft(key, { links: links.filter((x) => x !== u) }), back())} />)}
              {inText.map((u) => <LinkCardView key={u} url={u} mine />)}
            </div>
          )}
          {!!quick.length && !busy && !waiting && (!text || p.here) && <div className="quick">{quick.map(([name, say]) => <button type="button" key={name} title={say} onClick={() => send(say)}>{name}</button>)}{p.here?.more}</div>}
        </div>
      )}
      {big !== null && pics[big] && <Viewer pics={pics.map((x) => picUrl(where, x))} at={big} onClose={() => setBig(null)} />}
      {(error || going.some((u) => u.error)) && <p className="wrong" role="alert">{error || going.find((u) => u.error)!.error}</p>}
      <textarea
        id={p.here ? 'ask-here' : 'ask'} ref={input} rows={1} value={text} dir="auto" aria-label="Message" enterKeyHint="send"
        placeholder={!ready ? 'Chat needs Claude Code, Codex or OpenCode' : busy ? 'Working. Write what comes next' : sending.length ? 'Add a note, or just send the marks' : pics.length || links.length ? 'What is it for?' : plan ? 'What should be planned?' : about.length ? 'What should change?' : chat?.msgs.some((m) => m.ways && !m.kept) ? 'Ask for a mix, or keep one' : chat ? 'Reply' : 'Ask for a diagram, slides, anything'}
        onChange={(e) => (setError(''), setDraft(key, { text: e.target.value }))} onKeyDown={keys} onPaste={paste}
      />
      {/* The box opens up as the cursor goes in. A press on a button must not do that, or the button moves away from under it. */}
      <div className="compose" onMouseDown={(e) => !docked && e.currentTarget.contains((e.target as Element).closest('.compose > button, .compose > :not([popover]) > button')) && !(e.target as Element).closest('[popover]') && e.preventDefault()}>
        <button type="button" className="icon" title="Add a picture or file" aria-label="Add a picture or file" onClick={() => file.current!.click()}><ImagePlus /></button>
        <input ref={file} type="file" multiple hidden onChange={(e) => (take(p, [...e.target.files!]), (e.target.value = ''), input.current?.focus())} />
        {!(busy && something) && <BrainPicker chat={chat} />}
        {!(busy && something) && <How how={busy ? 1 : how} busy={busy} pick={(h) => (setHow(h), back())} />}
        <Careful />
        <span className="gap" />
        {full > 0.6 && (
          <Pop role="dialog" className="icon full" label={`Memory ${Math.round(full * 100)}% full`} button={<svg viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="7" pathLength="100" strokeDasharray={`${Math.min(100, full * 100)} 100`} /></svg>}>
            {(close) => <>
              <p>The agent’s memory of this thread is {Math.round(full * 100)}% full. It may start to forget how it began.</p>
              <button type="button" onClick={() => (close(), p.onFresh())}>Start fresh from here</button>
            </>}
          </Pop>
        )}
        {(!docked || p.here) && <button type="button" className="icon" title={p.here ? 'Go on in the chat' : 'Open the chat beside the canvas (/)'} aria-label="Open chat" onClick={p.openPanel}><PanelRight />{p.others && <i className="live" />}</button>}
        {busy && something && <>
          <button type="button" className="later" title="Goes out when the agent is done (Enter)" disabled={waiting} onClick={() => (send(), back())}>Queue</button>
          <button type="button" className="later" title="The agent hears it in the middle of its work (Ctrl Enter)" disabled={waiting} onClick={() => (send(undefined, true), back())}>Say now</button>
        </>}
        {busy && <button type="button" className="stop" aria-label="Stop" title="Stop" onClick={() => (post('chat-stop', { ...where, chat: chat!.id }), input.current?.focus())}><Square fill="currentColor" /></button>}
        {!busy && <button className={`send ${sending.length ? 'word' : ''}`} aria-label={sending.length ? `Send ${plural(sending.length, 'mark')}` : 'Send'} disabled={!something || waiting}>{!!sending.length && `Send ${sending.length}`}<ArrowUp /></button>}
      </div>
    </form>
  )
}
