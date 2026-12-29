import assert from 'node:assert/strict'
import { test } from 'node:test'
import { follow, playable, tap, ways } from '../src/play.ts'
import type { Doc, Item } from '../src/types.ts'

const item = (id: string, type: Item['type'], x = 0, more: Partial<Item> = {}): Item => ({ id, type, x, y: 0, w: 100, h: 100, title: '', ...more })
const arrow = (from: string, to: string, label?: string) => ({ id: `${from}-${to}`, from, to, ...(label && { label }) })

test('a press follows the arrow labelled like the button, or the screen it names', () => {
  const doc: Doc = { items: [item('home', 'html'), item('in', 'html', 200, { title: 'Sign in' }), item('buy', 'html', 400, { title: 'Checkout' })], arrows: [arrow('home', 'in', 'Log in'), arrow('home', 'buy', 'Buy')] }
  assert.equal(follow(doc, 'home', { words: 'Log in →' }), 'in')
  assert.equal(follow(doc, 'home', { words: 'Buy now' }), 'buy')
  assert.equal(follow(doc, 'home', { words: 'Buyer' }), undefined)
  assert.equal(follow(doc, 'home', { words: 'Checkout' }), 'buy')
  assert.equal(follow(doc, 'home', { words: 'Buy', go: 'log in' }), 'in')
  assert.equal(follow(doc, 'home', { words: 'Buy', go: 'nowhere' }), undefined)
  assert.equal(follow(doc, 'home', {}), undefined)
})

test('one arrow without a label takes any button, and a line or a way back takes none', () => {
  const doc: Doc = { items: [item('a', 'html'), item('b', 'html', 200)], arrows: [arrow('a', 'b')] }
  assert.equal(follow(doc, 'a', { words: 'Next' }), 'b')
  assert.equal(follow(doc, 'b', { words: 'Next' }), undefined)
  assert.equal(follow({ ...doc, arrows: [{ ...doc.arrows[0], end: 'none' }] }, 'a', { words: 'Next' }), undefined)
  assert.ok(playable(doc, 'a') && playable(doc, 'b'))
  assert.ok(!playable({ ...doc, arrows: [] }, 'a'))
})

test('boxes in a section are screens, and a shape follows its own arrow', () => {
  const doc: Doc = {
    items: [
      item('one', 'section', 0, { w: 300, h: 300 }),
      item('go', 'shape', 10, { w: 80, h: 40, text: 'Go' }),
      item('help', 'shape', 100, { w: 80, h: 40, text: 'Help' }),
      item('two', 'section', 400, { w: 300, h: 300 }),
      item('inner', 'shape', 410, { w: 80, h: 40 }),
      item('faq', 'html', 900),
    ],
    arrows: [arrow('go', 'inner'), arrow('one', 'faq', 'help')],
  }
  assert.deepEqual(ways(doc, 'one').map((w) => [w.from, w.to]), [['go', 'two'], ['one', 'faq']])
  assert.equal(tap(doc, 'one', 'go'), 'two')
  assert.equal(tap(doc, 'one', 'help'), 'faq')
  assert.equal(tap(doc, 'one'), undefined)
  assert.equal(tap({ ...doc, arrows: [arrow('go', 'inner')] }, 'one', 'help'), undefined)
})
