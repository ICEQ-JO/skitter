import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { read } from '../src/agent.ts'
import { allAt, dives, enterAt, goIn, goOut, leaving, paneOf, roomOf } from '../src/dive.ts'
import { openInside } from '../src/inside.ts'
import { Store } from '../src/store.ts'
import type { Item } from '../src/types.ts'
import { whole } from '../src/window.ts'

const made = () => {
  const s = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
  const shop = s.get('demo', 'shop', true)
  shop.apply([{ op: 'add', item: { id: 'pay', type: 'shape', shape: 'round', text: 'Payments', x: 0, y: 0, w: 200, h: 100 } }], 'user')
  return { s, shop, pay: () => shop.snap.doc.items.find((i) => i.id === 'pay') }
}

test('opening inside makes one canvas, named after the box, and takes no other canvas over', () => {
  const { s, shop, pay } = made()
  assert.equal(openInside(s, shop, 'pay'), 'payments')
  assert.equal(pay()!.inner, 'payments')
  assert.equal(openInside(s, shop, 'pay'), 'payments')
  shop.apply([{ op: 'add', item: { id: 'two', type: 'note', text: 'Payments', x: 0, y: 300 } }], 'user')
  assert.equal(openInside(s, shop, 'two'), 'payments-2')
  shop.apply([{ op: 'add', item: { id: 't', type: 'text', text: 'Words', x: 0, y: 600 } }], 'user')
  assert.throws(() => openInside(s, shop, 't'), /box, note or section/)
  assert.throws(() => shop.apply([{ op: 'set', id: 'pay', props: { inner: '../x' } }], 'user'), /name of a canvas/)
})

test('the box keeps its canvas through a rename, also after undo, and an agent is told where it leads', async () => {
  const { s, shop, pay } = made()
  openInside(s, shop, 'pay')
  shop.apply([{ op: 'set', id: 'pay', props: { x: 50 } }], 'user')
  s.rename('demo', 'payments', 'money')
  assert.equal(pay()!.inner, 'money')
  shop.undo()
  assert.deepEqual([pay()!.inner, pay()!.x], ['money', 0])
  assert.match(await read(shop), /inside: demo\/money/)
  // It is on disk too.
  assert.equal(new Store(s.dir).get('demo', 'shop').snap.doc.items[0].inner, 'money')
})

test('deleting a box keeps the canvas, and deleting the canvas leaves a plain box', () => {
  const { s, shop, pay } = made()
  openInside(s, shop, 'pay')
  assert.ok(whole(s, 'demo', 'payments'))
  s.trash('demo', 'payments')
  assert.equal(whole(s, 'demo', 'payments'), null)
  assert.equal(pay()!.text, 'Payments')
  assert.equal(openInside(s, shop, 'pay'), 'payments')
  shop.apply([{ op: 'del', ids: ['pay'] }], 'user')
  assert.ok(whole(s, 'demo', 'payments'))
})

test('two canvases can be inside each other', () => {
  const { s, shop } = made()
  openInside(s, shop, 'pay')
  const inner = s.get('demo', 'payments')
  inner.apply([{ op: 'add', item: { id: 'back', type: 'shape', shape: 'rect', text: 'Shop', x: 0, y: 0, inner: 'shop' } }], 'user')
  assert.equal(whole(s, 'demo', 'shop')!.items[0].inner, 'payments')
  assert.equal(whole(s, 'demo', 'payments')!.items[0].inner, 'shop')
  s.rename('demo', 'shop', 'store')
  assert.equal(inner.snap.doc.items[0].id, 'back')
  assert.equal(s.get('demo', 'payments').snap.doc.items[0].inner, 'store')
})

test('the eye sees the same inside as it saw in the box, and the way back is the way in', () => {
  const box = { id: 'a', type: 'shape', title: '', x: 100, y: 50, w: 220, h: 120 } as Item
  const inner = roomOf({ items: [{ ...box, x: -900, y: 0, w: 1800, h: 900 }], arrows: [] })
  const eye = { x: 210, y: 115, k: 5 }
  const pane = paneOf(box)
  const inside = goIn(eye, pane, inner)
  // The middle of the pane shows the middle of what is inside.
  const mid = goIn({ x: pane.x + pane.w / 2, y: pane.y + pane.h / 2, k: 1 }, pane, inner)
  assert.deepEqual([mid.x, mid.y], [inner.x + inner.w / 2, inner.y + inner.h / 2])
  const back = goOut(inside, pane, inner)
  for (const k of ['x', 'y', 'k'] as const) assert.ok(Math.abs(back[k] - eye[k]) < 1e-9, k)
})

test('only a zoom that crosses the line, onto what is in the middle, goes in', () => {
  const at = enterAt({ w: 200, h: 100 }, { w: 1280, h: 800 })
  assert.ok(Math.abs(at - 0.92 * 6.4) < 1e-9)
  const step = { f: 1.2, k: at * 1.05, at, middle: true }
  assert.ok(dives(step))
  assert.ok(!dives({ ...step, k: at * 1.3 }), 'was close already')
  assert.ok(!dives({ ...step, k: at * 0.99 }), 'not there yet')
  assert.ok(!dives({ ...step, middle: false }), 'passing by')
  assert.ok(!dives({ ...step, f: 0.8 }), 'zooming out')
  assert.ok(!dives({ ...step, f: 6 }), 'a jump, such as actual size')
  // Zooming stops at 8, so a small box on a big screen still opens.
  assert.equal(enterAt({ w: 100, h: 60 }, { w: 3000, h: 2000 }), 7.5)
})

test('it takes a real zoom out to leave', () => {
  const all = allAt({ x: 0, y: 0, w: 1000, h: 600 }, { w: 1280, h: 800 })
  assert.ok(Math.abs(all - 688 / 600) < 1e-9)
  const out = leaving()
  assert.ok(!out(0.8, all * 0.5, all, 0), 'one notch is not enough')
  assert.ok(out(0.8, all * 0.4, all, 100))
  const near = leaving()
  assert.ok(!near(0.7, all * 0.8, all, 0), 'still near')
  // A pause, or zooming in, starts over.
  const slow = leaving()
  assert.ok(!slow(0.8, all * 0.5, all, 0) && !slow(0.8, all * 0.4, all, 5000) && !slow(1.2, all * 0.4, all, 5100) && !slow(0.8, all * 0.4, all, 5200))
})
