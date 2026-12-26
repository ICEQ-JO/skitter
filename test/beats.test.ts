import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { diagram, edit } from '../src/agent.ts'
import { beatsOf } from '../src/beats.ts'
import { deck, seenAt, walk } from '../src/deck.ts'
import { pack, unpack, wrap } from '../src/send.ts'
import { Store } from '../src/store.ts'
import type { Arrow, Item } from '../src/types.ts'

const store = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
const box = (id: string, x: number, y = 0): Item => ({ id, type: 'shape', shape: 'rect', title: '', text: id, x, y, w: 180, h: 90 })
const line = (from: string, to: string, more: Partial<Arrow> = {}): Arrow => ({ id: `${from}-${to}`, from, to, ...more })
const row = (...ids: string[]) => ids.map((id, n) => box(id, n * 300))

test('a diagram tells itself along its arrows, wherever its boxes stand', () => {
  const items = [box('c', 0), box('a', 300), box('b', 600)]
  assert.deepEqual(beatsOf(items, [line('a', 'b'), line('b', 'c')]), [['a'], ['b'], ['c']])
  // One whose only tip is at its start is read backwards.
  assert.deepEqual(beatsOf(row('a', 'b'), [line('a', 'b', { start: 'arrow', end: 'none' })]), [['b'], ['a']])
})

test('circles end, and everything comes once', () => {
  for (const arrows of [[line('a', 'b'), line('b', 'c'), line('c', 'a')], [line('a', 'b'), line('b', 'a')], []]) {
    const all = beatsOf(row('a', 'b', 'c'), arrows).flat()
    assert.deepEqual(all.toSorted(), ['a', 'b', 'c'])
  }
  const many = Array.from({ length: 60 }, (_, n) => `n${n}`)
  const beats = beatsOf(row(...many), many.slice(1).map((id, n) => line(many[n], id)))
  assert.ok(beats.length > 1 && beats.length <= 9)
  assert.equal(new Set(beats.flat()).size, 60)
})

test('an order of your own stays, and what came later goes with what it is tied to', () => {
  const items = row('a', 'b', 'c', 'new')
  assert.deepEqual(beatsOf(items, [line('a', 'b'), line('b', 'new')], [['c'], ['gone', 'b'], ['a']]), [['c'], ['b', 'new'], ['a']])
})

test('steps go on, back, and never show an arrow before both its ends', async () => {
  const b = store().get('demo', 'main', true)
  await diagram(b, 'a: One\nb: Two\nc: Three\na > b\nb > c', {})
  const said = await edit(b, [], undefined, undefined, undefined, { steps: ['a'] })
  assert.match(said, /builds up in 3 steps: a, b, c/)
  const stops = deck(b.snap.doc.items, b.snap.doc.arrows)
  assert.equal(stops.length, 1)
  let at = { id: stops[0].id, n: 0, m: -1 }
  const seen = () => seenAt(stops, at)!.ids.toSorted().join()
  const go = (key: string) => { const to = walk(stops, at, key); if (Array.isArray(to)) at = { ...at, n: to[0], m: to[1] }; return to }
  assert.equal(seen(), 'a')
  go('ArrowRight')
  assert.equal(seen(), 'a,b')
  go('ArrowRight')
  assert.equal(seen(), 'a,b,c')
  assert.equal(go('ArrowRight'), 'end')
  go('ArrowLeft')
  assert.equal(seen(), 'a,b')
  assert.deepEqual([...stops[0].lines!.values()], [1, 2])
  await edit(b, [], undefined, undefined, undefined, { steps: ['a: off'] })
  assert.equal(deck(b.snap.doc.items, b.snap.doc.arrows)[0].first, undefined)
  await assert.rejects(edit(b, [], undefined, undefined, undefined, { steps: ['a: a, nope'] }), /"nope" is not in/)
})

test('a sent file keeps the steps', async () => {
  const s = store()
  const b = s.get('demo', 'main', true)
  await diagram(b, 'a: One\nb: Two\na > b', {})
  await edit(b, [], undefined, undefined, undefined, { steps: ['a: b, a'] })
  const got = unpack(s, wrap('<script type="application/json" id="skitter-pack"></script>', pack(s, 'demo', undefined, { css: '', js: '' })))
  assert.notEqual(got.project, 'demo')
  const there = s.get(got.project, got.canvas).snap.doc
  assert.deepEqual(there.items.find((i) => i.beats)?.beats, [['b'], ['a']])
  assert.equal(deck(there.items, there.arrows)[0].more.length, 1)
})
