// Play: screens joined by arrows are a demo you can click. A frame only says that something was pressed. Here the page works out where that leads.
import { inside } from './geometry.ts'
import { pairs } from './live.ts'
import type { Doc, Item } from './types.ts'

/** A screen is a frame, a picture, or a section drawn with boxes. */
const isScreen = (i: Item) => (i.type === 'html' && !i.stress?.of) || i.type === 'section' || i.type === 'image'

/** The screen a thing is, or is drawn on. */
export function screenOf(doc: Doc, id: string): string | undefined {
  const item = doc.items.find((i) => i.id === id)
  if (!item || isScreen(item)) return item?.id
  return doc.items.filter((s) => s.type === 'section' && inside(s, item)).sort((a, b) => a.w * a.h - b.w * b.h)[0]?.id
}

/** What lies on a screen that is not a frame. */
export const onScreen = (doc: Doc, screen: Item) => (screen.type === 'html' ? [] : doc.items.filter((i) => i !== screen && i.type !== 'mark' && inside(screen, i)))

export type Way = { from: string; to: string; label: string }

/** Where a screen leads: arrows from it, and from what is drawn on it. */
export function ways(doc: Doc, id: string): Way[] {
  const screen = doc.items.find((i) => i.id === id)
  if (!screen) return []
  const own = new Set([id, ...onScreen(doc, screen).map((i) => i.id)])
  return doc.arrows.flatMap((a) =>
    pairs(a).flatMap(([from, end]) => {
      const to = own.has(from) ? screenOf(doc, end) : undefined
      return to && to !== id ? [{ from, to, label: a.label ?? '' }] : []
    }),
  )
}

/** Is there anything to click through from or to here? */
export const playable = (doc: Doc, id: string) => {
  const item = doc.items.find((i) => i.id === id)
  return !!item && isScreen(item) && (ways(doc, id).length > 0 || doc.items.some((s) => isScreen(s) && ways(doc, s.id).some((w) => w.to === id)))
}

/** Words as they are compared: no case, arrows or punctuation. */
const norm = (s = '') => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
const name = (i?: Item) => norm(i?.title || (i?.type === 'section' ? '' : i?.id))

/**
 * Where a press goes. data-go names an arrow's label or a screen. Without it the button's words do,
 * and a screen with one arrow that has no label follows that with any button.
 */
export function follow(doc: Doc, id: string, press: { words?: string; go?: string }): string | undefined {
  const list = ways(doc, id)
  const go = norm(press.go)
  const words = go || norm(press.words)
  const screen = (to: string) => doc.items.find((i) => i.id === to)
  const by = (ok: (w: Way) => boolean) => list.find(ok)?.to
  if (words) {
    const exact = by((w) => norm(w.label) === words) ?? by((w) => name(screen(w.to)) === words || norm(w.to) === words)
    if (exact || go) return exact
    // "Sign in to Acme" follows the arrow labelled "Sign in". The longest label that fits wins.
    const part = list.filter((w) => norm(w.label) && ` ${words} `.includes(` ${norm(w.label)} `)).sort((a, b) => norm(b.label).length - norm(a.label).length)[0]
    if (part) return part.to
  }
  // An arrow that starts at one drawn box belongs to that box alone.
  return !go && list.length === 1 && !list[0].label && list[0].from === id ? list[0].to : undefined
}

/** A click on a drawn shape: its own arrow, or else the arrow labelled like it. */
export function tap(doc: Doc, screen: string, on?: string): string | undefined {
  const own = on && on !== screen ? ways(doc, screen).find((w) => w.from === on) : undefined
  return own?.to ?? follow(doc, screen, { words: doc.items.find((i) => i.id === on)?.text })
}
