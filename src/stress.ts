// Stress wall: one screen beside itself as a phone, in the dark, empty, right to left and so on.
// Each copy is an ordinary frame that follows the original. What makes it different happens inside its sandbox, in src/frame.js.
import { nameOf } from './areas.ts'
import { tidy } from './tune.ts'
import type { Doc, Item, Op } from './types.ts'

export const STRESS = { phone: 'Phone', tablet: 'Tablet', dark: 'Dark', light: 'Light', empty: 'Empty', loading: 'Loading', error: 'Error', long: 'Very long text (words repeated)', rtl: 'Right to left (made-up Arabic)' } as const
export type Stress = keyof typeof STRESS
export const SIZES: Partial<Record<Stress, [number, number]>> = { phone: [390, 844], tablet: [820, 1180] }

/** The changes that build the wall beside a frame. One request, so one undo takes it away. */
export function wall(doc: Doc, of: Item): Op[] {
  const pad = 40, gap = 60, above = 80
  const copies = Object.keys(STRESS).map((as) => ({ as: as as Stress, w: SIZES[as as Stress]?.[0] ?? of.w, h: SIZES[as as Stress]?.[1] ?? of.h, x: 0, y: 0 }))
  // The two devices stand in the first row, the rest four to a row at the size of the original.
  let [x, y, wide, tall] = [pad, above, 0, 0]
  copies.forEach((c, n) => {
    if (n === 2 || (n > 2 && (n - 2) % 4 === 0)) (x = pad), (y += tall + above), (tall = 0)
    Object.assign(c, { x, y })
    x += c.w + gap
    wide = Math.max(wide, x - gap + pad)
    tall = Math.max(tall, c.h)
  })
  const room = { x: of.x + of.w + 100, y: of.y - above, w: wide, h: y + tall + pad }
  // Further right until nothing is in the way.
  for (let hit; (hit = doc.items.find((i) => i.x < room.x + room.w && i.x + i.w > room.x && i.y < room.y + room.h && i.y + i.h > room.y)); ) room.x = hit.x + hit.w + 100
  return [
    { op: 'add', item: { type: 'section', id: `stress-${of.id}`, title: `Stress wall: ${nameOf(of)}`, skip: true, ...room } },
    ...copies.map((c): Op => ({ op: 'add', item: { type: 'html', id: `${of.id}-${c.as}`, title: STRESS[c.as], x: room.x + c.x, y: room.y + c.y, w: c.w, h: c.h, auto: !SIZES[c.as] && !!of.auto, skip: true, stress: { of: of.id, as: c.as } } })),
  ]
}

/** Copies show what their original holds now. One whose original is gone stays as it was, and follows nothing from then on. */
export function mirror(doc: Doc, html: Record<string, string>) {
  doc.items.forEach((i, n) => {
    if (i.type !== 'html' || !i.stress?.of) return
    const of = i.stress.of
    const from = doc.items.find((o) => o.id === of && o.type === 'html' && !o.stress?.of)
    if (from) {
      html[i.id] = html[of] ?? ''
      // Tuned like the original. A dark or light copy keeps its own colors.
      const { colors, ...rest } = from.tune ?? {}
      const tune = tidy(/^(dark|light)$/.test(i.stress.as) ? rest : { ...rest, colors })
      if (JSON.stringify(i.tune ?? null) !== JSON.stringify(tune)) doc.items[n] = { ...i, tune: tune ?? undefined }
    } else doc.items[n] = { ...i, stress: { ...i.stress, of: '' } }
  })
}
