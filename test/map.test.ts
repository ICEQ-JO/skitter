import assert from 'node:assert/strict'
import test from 'node:test'
import { fitTo, frameOn, labels, onMap, reach, sizeFor, wordsIn, type Named } from '../web/mapping.ts'

const wide = (s: string) => s.length * 6

test('a name on the small map keeps whole words or is left out', () => {
  assert.equal(wordsIn('Ship first', 200, wide), 'Ship first')
  assert.equal(wordsIn('MVP and what we leave for later', 90, wide), 'MVP and what…')
  assert.equal(wordsIn('Plan for the spring', 80, wide), '')
  assert.equal(wordsIn('Research, ideas and more', 120, wide), 'Research, ideas…')
  assert.equal(wordsIn('Uninterruptedly', 40, wide), '')
})

test('the view box is always whole inside the small map', () => {
  const b = { x: 0, y: 0, w: 4000, h: 2000 }
  const { w, h } = sizeFor(b, { w: 216, h: 148 }, { w: 148, h: 64 })
  for (const x of [-90000, -3000, -200, 1000, 3900, 90000]) for (const y of [-90000, -900, 500, 90000]) for (const s of [0.05, 1, 30]) {
    const v = { x, y, w: 1400 * s, h: 900 * s }
    const r = frameOn(v, fitTo(reach(b, v, w / h), w, h), w, h)
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h && r.w >= 12 && r.h >= 12, JSON.stringify({ v, r }))
  }
  // However far the view went, the canvas stays big enough to see.
  const far = { x: 90000, y: 90000, w: 1400, h: 900 }
  assert.ok(onMap(b, fitTo(reach(b, far, w / h), w, h)).w > w / 4)
})

test('a wide canvas gets a wide small map and a tall one a narrow one', () => {
  const [most, least] = [{ w: 216, h: 148 }, { w: 148, h: 64 }]
  assert.deepEqual(sizeFor({ x: 0, y: 0, w: 20000, h: 700 }, most, least), { w: 216, h: 64 })
  assert.deepEqual(sizeFor({ x: 0, y: 0, w: 1000, h: 12000 }, most, least), { w: 148, h: 148 })
})

test('names on the small map never cover each other or a picture, and the biggest come first', () => {
  const all: Named[] = Array.from({ length: 24 }, (_, n) => ({ id: `s${n}`, text: `Part ${n}`, r: { x: (n % 6) * 34 + 5, y: Math.floor(n / 6) * 33 + 16, w: 28, h: 18 }, big: false }))
  all.push({ id: 'head', text: 'Everything', r: { x: 5, y: 1, w: 60, h: 13 }, big: true })
  const solid = [{ x: 100, y: 40, w: 60, h: 40 }]
  const on = labels(all, solid, 216, 148, wide)
  assert.ok(on.length > 5 && on.length < 25 && on[0].id === 'head')
  const cross = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  const boxes = on.map((n) => ({ x: n.x, y: n.y, w: n.w, h: 13 }))
  boxes.forEach((a, n) => {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 216 && a.y + a.h <= 148)
    assert.ok(!boxes.some((b, m) => m !== n && cross(a, b)) && !solid.some((b) => cross(a, b)))
  })
})
