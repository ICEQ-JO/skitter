// What the chat keeps in the browser: unsent drafts, what was looked at, deletes that can still be taken back.
import { useSyncExternalStore } from 'react'
import type { Chat } from '../../src/types.ts'
import type { Where } from '../api.ts'

const heard = new Set<() => void>()
let turn = 0
export const changed = () => (turn++, heard.forEach((f) => f()))
/** Draws again whenever anything in here changes. */
export const useStore = () => useSyncExternalStore((f) => (heard.add(f), () => void heard.delete(f)), () => turn)

const read = <T>(key: string, or: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? or
  } catch {
    return or
  }
}
const keep = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {} // a full or private store only loses the convenience
}

/** links: pasted on their own, shown as cards. Drafts from before have none. */
export type Draft = { text: string; pics: string[]; links?: string[] }
export const written = (d: Draft) => !!(d.text || d.pics.length || d.links?.length)
const drafts = new Map<string, Draft>()
export const draftKey = (w: Where, chat?: string | null) => `skitter-draft:${w.project}/${w.canvas}:${chat ?? 'new'}`
export const draftOf = (key: string) => {
  if (!drafts.has(key)) drafts.set(key, read<Draft>(key, { text: '', pics: [] }))
  return drafts.get(key)!
}
export function setDraft(key: string, part: Partial<Draft>) {
  const d = { ...draftOf(key), ...part }
  drafts.set(key, d)
  keep(key, written(d) ? d : null)
  changed()
}

export const when = (c: Chat) => c.at ?? c.msgs.at(-1)?.at ?? 0
const mark = (c: Chat) => `${c.msgs.length}.${when(c)}`
const seenKey = (w: Where) => `skitter-seen:${w.project}/${w.canvas}`
/** The first visit counts everything as read, or old threads would all ask for attention. */
export function meet(w: Where, chats: Chat[]) {
  if (localStorage.getItem(seenKey(w)) === null) keep(seenKey(w), Object.fromEntries(chats.map((c) => [c.id, mark(c)])))
}
export function look(w: Where, c: Chat) {
  const all = read<Record<string, string>>(seenKey(w), {})
  if (c.busy || all[c.id] === mark(c)) return
  keep(seenKey(w), { ...all, [c.id]: mark(c) })
  changed()
}
export function unseen(w: Where) {
  const all = read<Record<string, string>>(seenKey(w), {})
  return (c: Chat) => !c.busy && all[c.id] !== mark(c)
}

/** A deleted thread is only hidden for a moment, so Undo has something to bring back. */
export const deleting = new Map<string, { title: string; send: () => void; timer: ReturnType<typeof setTimeout> }>()
export function remove(w: Where, c: Chat) {
  const send = () => {
    clearTimeout(deleting.get(c.id)?.timer)
    fetch('/api/chat-delete', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ ...w, chat: c.id }) })
      .then((r) => { if (!r.ok) deleting.delete(c.id), changed() }, () => (deleting.delete(c.id), changed()))
  }
  deleting.set(c.id, { title: c.title, send, timer: setTimeout(send, 6000) })
  changed()
}
export function unremove(id: string) {
  clearTimeout(deleting.get(id)?.timer)
  deleting.delete(id)
  changed()
}
// Leaving the page must not bring a deleted thread back.
if (typeof window !== 'undefined') addEventListener('pagehide', () => deleting.forEach((d) => d.send()))

/** Replies that were read, or put away. */
export const hushed = new Set<string>()

/** Where each thread was being read: the message at the top, or nothing for the end. */
export const places = new Map<string, { msg: string; off: number }>()
/** The way that is being looked at, here and on the canvas. */
export const looking: { way?: string } = {}
export const lookAt = (way?: string) => ((looking.way = way), changed())

/** A message to show when its thread is opened next. */
export const jump: { msg?: string } = {}

const began = new Map<string, number>()
/** When this turn started, as near as we know. */
export function since(c: Chat) {
  const at = c.msgs.findLast((m) => m.role === 'agent')?.at
  const key = `${c.id}.${c.msgs.filter((m) => !m.steered).length}`
  if (!began.has(key)) began.set(key, at && at <= Date.now() ? at : Date.now())
  return began.get(key)!
}
export const lasted = (secs: number) => (secs < 60 ? `${secs} s` : `${Math.floor(secs / 60)} min ${secs % 60} s`)
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** What was asked at a selection, to show the answer there. live: the agent is on it. typed: in your own words. r: where the things were last. seen: it is in sight now. */
export type Asked = { said: string; chat: string; ids: string[]; typed?: boolean; queued?: boolean; met?: boolean; back?: boolean; live?: boolean; seen?: boolean; r?: { x: number; y: number; w: number; h: number } }
const spots = new Map<string, Asked[]>()
const spot = (w: Where) => `${w.project}/${w.canvas}`
const NONE: Asked[] = []
export const asked = (w: Where) => spots.get(spot(w)) ?? NONE
export const setAsked = (w: Where, list: Asked[]) => (spots.set(spot(w), list), changed())
/** The reply to one message. Something said in the middle of the work is answered by what comes after it. */
export function replyTo(c: Chat | undefined, said: string) {
  const at = c?.msgs.findIndex((m) => m.id === said) ?? -1
  return at < 0 ? undefined : c!.msgs.slice(at + 1).find((m) => m.role === 'agent')
}
