import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { diagram, edit, read } from '../src/agent.ts'
import { pack, unpack, wrap } from '../src/send.ts'
import { Store } from '../src/store.ts'
import { view } from '../src/window.ts'

const made = async () => {
  const s = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
  const [plan, talk] = [s.get('demo', 'plan', true), s.get('demo', 'talk', true)]
  await diagram(plan, 'group Flow {\n  a: One\n  b: Two\n}\nc: Secret\na > b\nb > c', {})
  talk.apply([{ op: 'add', item: { id: 'w', type: 'text', text: '[[plan#Flow]]', card: true, view: true, x: 0, y: 0, w: 800, h: 300 } }], 'user')
  return { s, plan, talk, look: () => view(s, { project: 'demo', canvas: 'talk' }, 'plan#Flow') }
}

test('a window shows what is in the section, and keeps up with it', async () => {
  const { s, plan, look } = await made()
  const was = look()!
  assert.deepEqual([was.canvas, was.name, was.items.map((i) => i.id).toSorted(), was.arrows.length], ['plan', 'Flow', ['a', 'b'], 1])
  assert.equal(look()!.tag, was.tag)
  await edit(plan, [{ id: 'a', text: 'First' }])
  assert.notEqual(look()!.tag, was.tag)
  assert.equal(look()!.items.find((i) => i.id === 'a')!.text, 'First')
  // A question or a mark is for the canvas it is on.
  plan.apply([{ op: 'add', item: { id: 'mark-1', type: 'mark', text: 'x', on: 'a', x: was.box.x + 50, y: was.box.y + 50, w: 4, h: 4 } }], 'user')
  assert.equal(look()!.items.length, 2)
  // Only sections, and only of this project.
  assert.equal(view(s, { project: 'demo', canvas: 'talk' }, 'plan'), null)
  assert.equal(view(s, { project: 'demo', canvas: 'talk' }, 'plan#One'), null)
  assert.equal(view(s, { project: 'demo', canvas: 'talk' }, 'nope#Flow'), null)
})

test('a window follows a new name, and an agent reads only where it leads', async () => {
  const { s, plan, talk } = await made()
  const flow = plan.snap.doc.items.find((i) => i.type === 'section')!.id
  plan.apply([{ op: 'set', id: flow, props: { title: 'Sign in' } }], 'user')
  const text = talk.snap.doc.items[0].text!
  assert.match(text, /Sign in/)
  assert.equal(view(s, { project: 'demo', canvas: 'talk' }, text.slice(2, -2).split('|')[0])!.name, 'Sign in')
  const said = await read(talk)
  assert.ok(said.includes('Sign in') && !said.includes('One'))
})

test('a sent file shows the window, and nothing else of that canvas', async () => {
  const { s } = await made()
  const p = pack(s, 'demo', 'talk', { css: '', js: '' })
  assert.deepEqual(Object.keys(p.views!), ['talk plan#Flow'])
  assert.ok(JSON.stringify(p).includes('One') && !JSON.stringify(p).includes('Secret'))
  assert.deepEqual(p.sheets.map((x) => x.name), ['talk'])
  const got = unpack(s, wrap('<script type="application/json" id="skitter-pack"></script>', p))
  assert.equal(s.get(got.project, got.canvas).snap.doc.items[0].view, true)
})

test('a window keeps its width when a size from before comes in late', async () => {
  const { talk } = await made()
  talk.measure('w', 292, 320)
  assert.deepEqual([talk.snap.doc.items[0].w, talk.snap.doc.items[0].h], [800, 292])
  talk.measure('w', 664, 800)
  assert.equal(talk.snap.doc.items[0].h, 664)
})
