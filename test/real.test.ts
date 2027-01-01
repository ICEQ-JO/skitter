import assert from 'node:assert/strict'
import test from 'node:test'
import { AGAIN, drawnOf, fromOf, MAKE, SHAPED, sketchOf, sketchy } from '../src/real.ts'
import type { Item } from '../src/types.ts'

const item = (id: string, type: Item['type'], x = 0, y = 0, more: Partial<Item> = {}) => ({ id, type, title: '', x, y, w: 100, h: 60, ...more }) as Item
const items = [item('line', 'ink'), item('a', 'shape', 0, 100), item('b', 'shape', 120, 100), item('pic', 'image', 0, 200), item('note', 'note', 280, 100), item('far', 'note', 2000, 0), item('screen', 'html', 0, 400), item('area', 'section', -20, -20, { w: 300, h: 200 }), item('fix', 'mark', 500, 500, { on: 'a' }), item('other', 'mark', 3000, 0)]

test('make it real is offered for a sketch, and not for any one thing', () => {
  assert.ok(sketchy(items, ['line']))
  assert.ok(sketchy(items, ['a', 'b']))
  assert.ok(sketchy(items, ['area']), 'what is in a section counts')
  assert.ok(sketchy(items, ['screen', 'note']), 'a screen made before and a word about it')
  for (const one of [['a'], ['note'], ['pic'], ['screen'], ['note', 'far'], []]) assert.ok(!sketchy(items, one), one.join())
})

test('notes and marks beside the sketch come along', () => {
  const got = sketchOf({ items, arrows: [] }, ['a', 'b'])
  assert.deepEqual([got.ids, got.marks, got.screen], [['a', 'b', 'note'], ['fix'], false])
  assert.ok(sketchOf({ items, arrows: [] }, ['screen', 'a']).screen)
  assert.equal(fromOf(items, got.ids), 'a')
})

test('what the agent is asked is short enough for any of them', () => {
  for (const p of [MAKE, AGAIN, SHAPED]) assert.ok(p.length < 700, String(p.length))
})

test('the sketch that can go is what was drawn, not the words beside it or the screen', () => {
  const word = item('word', 'text', 10, 110)
  assert.deepEqual(drawnOf([...items, word], ['a', 'b', 'note', 'word', 'screen', 'area']), ['a', 'b', 'word'])
  assert.deepEqual(drawnOf(items, ['screen', 'note']), [])
})
