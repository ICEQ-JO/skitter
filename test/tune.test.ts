import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { read } from '../src/agent.ts'
import { pack, unpack, wrap } from '../src/send.ts'
import { Store } from '../src/store.ts'
import { isTune, tidy } from '../src/tune.ts'

const board = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-tune-'))).get('demo', 'main', true)

test('only numbers in range and plain colors are knobs, and nothing turned is nothing', () => {
  assert.ok(isTune({ space: 1.5, type: 0.8, radius: 0, colors: { accent: '#ff0000' }, look: 'wire' }))
  for (const bad of [null, 3, { space: 9 }, { radius: '4' }, { look: 'done' }, { colors: { accent: 'red;}' } }, { colors: { line: '#000000' } }, { other: 1 }]) assert.ok(!isTune(bad), JSON.stringify(bad))
  assert.equal(tidy({ space: 1, type: 1, colors: {}, look: undefined }), null)
  assert.deepEqual(tidy({ space: 1, radius: 0 }), { radius: 0 })
})

test('knobs stay off the code, cost one undo, reach a stress wall and go along in a sent file', async () => {
  const b = board()
  b.apply([{ op: 'add', item: { id: 'home', type: 'html', x: 0, y: 0 }, html: '<h1>Hi</h1>' }], 'user')
  b.apply([{ op: 'add', item: { id: 'home-dark', type: 'html', x: 900, y: 0, stress: { of: 'home', as: 'dark' } } }, { op: 'add', item: { id: 'home-phone', type: 'html', x: 1800, y: 0, stress: { of: 'home', as: 'phone' } } }], 'user')
  const tune = { space: 1.5, colors: { bg: '#ffeeee' }, look: 'sketch' as const }
  assert.throws(() => b.apply([{ op: 'set', id: 'home', props: { tune: { space: 40 } } }], 'user'), /tune is/)
  b.apply([{ op: 'set', id: 'home', props: { tune } }], 'user')
  const of = (id: string) => b.snap.doc.items.find((i) => i.id === id)!.tune
  assert.equal(b.snap.html.home, '<h1>Hi</h1>')
  assert.deepEqual(of('home-phone'), tune)
  assert.deepEqual(of('home-dark'), { space: 1.5, look: 'sketch' })
  assert.match(await read(b, ['home']), /tuned by hand, over this code: .*"space":1.5/)
  const got = unpack(b.store, wrap('<script type="application/json" id="skitter-pack"></script>', pack(b.store, 'demo', 'main', { css: '', js: '' })))
  assert.deepEqual(b.store.get(got.project, got.canvas).snap.doc.items.find((i) => i.id === 'home')!.tune, tune)
  b.undo()
  assert.deepEqual([of('home'), of('home-phone'), of('home-dark')], [undefined, undefined, undefined])
})
