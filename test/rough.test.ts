import assert from 'node:assert/strict'
import { test } from 'node:test'
import { meant } from '../src/rough.ts'

type P = { x: number; y: number }
/** The same shaky hand each time. */
function hand(corners: P[], shake = 3) {
  let seed = 7
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * shake
  return corners.slice(1).flatMap((b, i) => {
    const a = corners[i]
    const n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 8))
    return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n + r(), y: a.y + ((b.y - a.y) * k) / n + r() }))
  })
}
const at = (...xy: number[]) => Array.from({ length: xy.length / 2 }, (_, i) => ({ x: xy[i * 2], y: xy[i * 2 + 1] }))
const round = (w: number, h: number, turns = 1, start = -1.5) => Array.from({ length: 60 }, (_, i) => { const t = start + (i / 59) * turns * 2 * Math.PI; return { x: (w / 2) * Math.cos(t), y: (h / 2) * Math.sin(t) } })
const kind = (p: P[]) => meant(p)?.kind ?? null

test('a rough shape is seen for what it was meant to be', () => {
  // Corners that do not meet, one that goes past where it began, and one that leans.
  assert.equal(kind(hand(at(0, 0, 200, 6, 196, 110, 4, 104, 2, 8))), 'rect')
  assert.equal(kind(hand(at(0, 0, 0, 90, 300, 92, 305, 3, -14, 2))), 'rect')
  assert.equal(kind(hand(at(10, 0, 210, 14, 200, 130, 0, 116, 10, 4))), 'rect')
  for (const [w, h] of [[120, 120], [260, 110], [60, 160]]) for (const turns of [0.95, 1, 1.12]) assert.equal(kind(hand(round(w, h, turns))), 'ellipse', `${w}x${h} ${turns}`)
  assert.equal(kind(hand(at(100, 0, 200, 70, 100, 140, 0, 70, 98, 4))), 'diamond')
  assert.equal(kind(hand(at(0, 70, 100, 0, 200, 70, 100, 140, 4, 74))), 'diamond')
})

test('an arrow has a head, and a line has none', () => {
  const one = meant(hand(at(0, 0, 300, 100, 270, 70, 300, 100, 262, 112), 1))
  assert.equal(one?.kind, 'arrow')
  assert.ok(one!.kind === 'arrow' && Math.hypot(one.to.x - 300, one.to.y - 100) < 8 && Math.hypot(one.from.x, one.from.y) < 4)
  assert.equal(kind(hand(at(0, 0, 60, 40, 150, 60, 300, 60, 275, 40, 300, 60, 275, 82), 1)), 'arrow') // bent
  assert.equal(kind(hand(at(0, 0, 0, -260, -20, -235, 18, -236), 1)), 'arrow') // across, not back to the tip
  assert.equal(kind(hand(at(0, 0, 300, 80), 1.5)), 'line')
})

test('anything else stays as it was drawn', () => {
  const no = {
    dot: at(0, 0, 1, 1, 2, 0), small: hand(at(0, 0, 20, 0, 20, 20, 0, 20, 0, 0), 0.5), triangle: hand(at(100, 0, 200, 160, 0, 160, 100, 0)), corner: hand(at(0, 0, 0, 150, 200, 150)),
    wave: hand(at(0, 0, 40, 60, 80, 0, 120, 60, 160, 0, 200, 60)), open: hand(at(0, 0, 200, 0, 200, 100, 0, 100)), eight: Array.from({ length: 80 }, (_, i) => ({ x: 100 * Math.sin((i / 79) * 2 * Math.PI), y: 60 * Math.sin((i / 79) * 4 * Math.PI) })),
    spiral: Array.from({ length: 200 }, (_, i) => ({ x: i * 0.6 * Math.cos(i / 12), y: i * 0.6 * Math.sin(i / 12) })), arc: hand(round(200, 200, 0.45)), scribble: hand(at(0, 0, 200, 20, 10, 40, 190, 60, 0, 80, 200, 100, 10, 120)), still: at(5, 5, 5, 5, 5, 5, 5, 5),
  }
  for (const [name, p] of Object.entries(no)) assert.equal(kind(p), null, name)
})
