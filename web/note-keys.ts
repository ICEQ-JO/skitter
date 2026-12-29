// The typing helpers of a note, in a field on the canvas or on the note's own page.
import { editKey, type Key } from '../src/notes.ts'

const size = (n: Node): number => (n.nodeType === 3 ? n.textContent!.length : n.nodeName === 'BR' ? 1 : [...n.childNodes].reduce((sum, c) => sum + size(c), 0))
/** How many letters stand before a point in the field. A line break counts as one. */
export function offsetOf(field: Node, node: Node, at: number): number {
  let n = node.nodeType === 3 ? at : [...node.childNodes].slice(0, at).reduce((sum, c) => sum + size(c), 0)
  for (let c = node; c !== field && c.parentNode; c = c.parentNode) for (let s = c.previousSibling; s; s = s.previousSibling) n += size(s)
  return n
}
export const textOf = (n: Node): string => (n.nodeType === 3 ? n.textContent! : n.nodeName === 'BR' ? '\n' : [...n.childNodes].map(textOf).join(''))

function pointAt(field: Node, offset: number): [Node, number] {
  for (const [n, c] of [...field.childNodes].entries()) {
    const long = size(c)
    if (offset <= long) return c.nodeType === 3 ? [c, offset] : c.nodeName === 'BR' ? [field, n + (offset ? 1 : 0)] : pointAt(c, offset)
    offset -= long
  }
  return [field, field.childNodes.length]
}
export function select(field: Node, start: number, end = start) {
  const [s, r] = [getSelection()!, document.createRange()]
  r.setStart(...pointAt(field, start))
  r.setEnd(...pointAt(field, end))
  s.removeAllRanges()
  s.addRange(r)
}
/** Where the selection is in the field, or null when it is somewhere else. */
export function selected(field: Node): [number, number] | null {
  const s = getSelection()
  if (!s?.rangeCount) return null
  const r = s.getRangeAt(0)
  return field.contains(r.startContainer) && field.contains(r.endContainer) ? [offsetOf(field, r.startContainer, r.startOffset), offsetOf(field, r.endContainer, r.endOffset)] : null
}

type Press = { key: string; code: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }
const keyOf = (e: Press): Key | undefined => {
  if (e.altKey) return
  if (e.ctrlKey || e.metaKey) return e.shiftKey ? undefined : e.code === 'KeyB' ? 'Bold' : e.code === 'KeyI' ? 'Italic' : undefined
  return e.key === 'Tab' ? (e.shiftKey ? 'ShiftTab' : 'Tab') : e.key === 'Enter' && !e.shiftKey ? 'Enter' : undefined
}

/** Over the selection, as if typed. A line break has a command of its own: inside plain text, inserted words lose theirs. */
export function put(words: string) {
  if (!words) return void (getSelection()?.isCollapsed || document.execCommand('delete'))
  words.split('\n').forEach((line, n) => (n && document.execCommand('insertLineBreak'), line && document.execCommand('insertText', false, line)))
}
/** True when the key was taken care of here. Typed through the browser, so Ctrl+Z takes it back. */
export function noteKey(e: Press & { preventDefault(): void }, field: HTMLElement) {
  const key = keyOf(e)
  const at = key && selected(field)
  const edit = at && editKey(textOf(field), at[0], at[1], key)
  if (!edit) return false
  e.preventDefault()
  select(field, edit.from, edit.to)
  put(edit.insert)
  select(field, edit.start, edit.end)
  return true
}
