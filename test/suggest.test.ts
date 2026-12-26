import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { diagram, edit, write } from '../src/agent.ts'
import { pack } from '../src/send.ts'
import { agentOf, Store } from '../src/store.ts'
import { suggestions } from '../src/suggest.ts'
import type { Item, Op } from '../src/types.ts'

const made = async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-'))
  const s = new Store(dir)
  const b = s.get('demo', 'main', true)
  await diagram(b, 'a: One\nb: Two\nc: Three\na > b\nb > c', {})
  const me = <T>(f: () => T) => agentOf.run('me', f)
  const turn = () => b.careful.set('me', new Set())
  turn()
  const item = (id: string) => b.snap.doc.items.find((i) => i.id === id)
  const does = () => suggestions(b.side.was?.doc, b.snap.doc).map((x) => `${x.id} ${x.does}`).toSorted()
  const user = (...ops: Op[]) => b.apply(ops, 'user')
  return { dir, s, b, me, turn, item, does, user, set: (id: string, props: Partial<Item>) => user({ op: 'set', id, props }) }
}

test('changes to what was there wait for a yes, new things do not', async () => {
  const { b, me, item, does } = await made()
  const doc = JSON.stringify(b.snap.doc)
  await me(() => edit(b, [{ id: 'a', text: 'First' }, { id: 'b', x: 900 }, { id: 'c', delete: true }]))
  await me(() => diagram(b, 'new: Fresh', {}))
  await me(() => edit(b, [{ id: 'new', text: 'Fresher' }]))
  // The arrow that went with c is not one of its own.
  assert.deepEqual(does(), ['a Changed', 'b Moved', 'c Deleted'])
  assert.equal(item('a')!.text, 'First')
  b.decide(false)
  assert.deepEqual(does(), [])
  assert.equal(b.side.was, undefined)
  assert.equal(item('new')!.text, 'Fresher')
  b.apply([{ op: 'del', ids: ['new'] }], 'user')
  assert.equal(JSON.stringify(b.snap.doc), doc) // each in its old place, arrows too
  assert.match(me(() => b.news()), /a: the user rejected your change/)
})

test('each thing is decided on its own', async () => {
  const { b, me, item, does } = await made()
  await me(() => edit(b, [{ id: 'a', text: 'First' }, { id: 'b', delete: true }, { id: 'c', delete: true }]))
  b.decide(true, ['a'])
  b.decide(false, ['c'])
  // The arrow between them waits for b.
  assert.deepEqual([item('a')!.text, !!item('c'), b.snap.doc.arrows.length], ['First', true, 0])
  assert.deepEqual(does(), ['b Deleted'])
  b.decide(false, ['b'])
  assert.equal(b.snap.doc.arrows.length, 2)
  assert.throws(() => b.decide(false, ['b']), /nothing left/)
  // A reject is one step to undo.
  b.undo()
  assert.equal(item('b'), undefined)
})

test('what a person does meanwhile stays, whatever they decide', async () => {
  const { b, me, item, does, set, user } = await made()
  await me(() => edit(b, [{ id: 'a', text: 'First' }, { id: 'b', color: 'red' }, { id: 'c', color: 'blue' }]))
  set('a', { x: 77 })
  set('b', { color: 'green' }) // the same thing: theirs counts
  user({ op: 'del', ids: ['c'] })
  assert.deepEqual(does(), ['a Changed'])
  b.decide(false)
  assert.deepEqual([item('a')!.text, item('a')!.x, item('b')!.color, item('c')], ['One', 77, 'green', undefined])
})

test('a later turn keeps the first version, and undo or taking back leaves nothing to decide', async () => {
  const { b, me, turn, item, does } = await made()
  await me(() => edit(b, [{ id: 'a', text: 'First' }]))
  turn()
  await me(() => edit(b, [{ id: 'a', text: 'Second' }]))
  b.decide(false)
  assert.equal(item('a')!.text, 'One')
  me(() => b.news())
  await me(() => edit(b, [{ id: 'a', delete: true }]))
  b.undo()
  assert.deepEqual(does(), [])
  assert.equal(b.snap.doc.arrows.length, 2)
  // An agent that does not ask changes things at once.
  await agentOf.run('other', () => (b.news(), edit(b, [{ id: 'a', text: 'Other' }])))
  assert.deepEqual(does(), [])
})

test('frames and links come back as they were', async () => {
  const { b, me, item, does, user } = await made()
  await agentOf.run('other', () => write(b, [{ id: 'page', title: 'Page', html: '<p>old</p>' }], undefined, false))
  user({ op: 'add', item: { id: 'n', type: 'note', text: 'see [[Page]]', x: 0, y: 900 } })
  await me(() => edit(b, [{ id: 'page', find: 'old', replace: 'new' }, { id: 'page', title: 'Sheet' }]))
  assert.match(item('n')!.text!, /\[\[Sheet/)
  assert.deepEqual(does(), ['page Changed']) // the link only followed
  b.decide(false)
  assert.equal(b.snap.html.page, '<p>old</p>')
  assert.equal(item('n')!.text, 'see [[Page]]')
})

test('suggestions outlive a restart, and a sent file does not have the old version', async () => {
  const { dir, s, b, me } = await made()
  await me(() => edit(b, [{ id: 'a', text: 'First' }, { id: 'b', delete: true }]))
  assert.ok(!JSON.stringify(pack(s, 'demo', undefined, { css: '', js: '' })).includes('"One"'))
  const again = new Store(dir).get('demo', 'main')
  assert.equal(again.state().was!.items.length, 2)
  again.decide(false)
  assert.deepEqual(again.snap.doc.items.map((i) => i.text).toSorted(), ['One', 'Three', 'Two'])
  assert.equal(again.snap.doc.arrows.length, 2)
})
