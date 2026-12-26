import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { diagram, edit, read } from '../src/agent.ts'
import { pack } from '../src/send.ts'
import { agentOf, Store } from '../src/store.ts'

const made = async () => {
  const s = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
  const b = s.get('demo', 'main', true)
  await diagram(b, 'a: One\nb: Two\na > b', {})
  const as = <T>(who: string, f: () => T) => agentOf.run(who, f)
  const ask = (who: string, q: object) => as(who, () => edit(b, [], undefined, undefined, undefined, { ask: q as never }))
  return { s, b, as, ask }
}

test('an agent asks, waits, and hears the answer of the person', async () => {
  const { b, as, ask } = await made()
  assert.match(await ask('me', { on: 'a', text: 'Which one?', picks: ['Red', 'Blue'] }), /Asked\. changes\(wait/)
  const waits = as('me', () => b.wait(5, new AbortController().signal))
  b.apply([{ op: 'answer', id: 'ask', text: ' Blue ' }], 'user')
  await waits
  assert.match(as('me', () => b.news()), /answer to ask, "Which one\?": "Blue"/)
  assert.equal(b.asked().length, 0)
  await ask('me', { on: 'a > b', text: 'Why?' })
  b.apply([{ op: 'answer', id: 'ask', text: '' }], 'user')
  assert.match(as('me', () => b.news()), /leaves it to you/)
  // Undo brings a question back.
  b.undo()
  assert.equal(b.asked('me').length, 1)
})

test('a question is no mark: nobody does it as work, and it does not leave with a sent file', async () => {
  const { s, b, as, ask } = await made()
  await ask('me', { on: 'a', text: 'Which one?' })
  assert.equal(b.marks(), '')
  assert.match(await as('other', () => read(b)), /wait for the user, do not decide these yourself:\n  ask on a: "Which one\?"/)
  assert.ok(!JSON.stringify(pack(s, 'demo', undefined, { css: '', js: '' })).includes('Which one?'))
  assert.throws(() => b.apply([{ op: 'answer', id: 'a', text: 'x' }], 'user'), /not a question/)
  // It goes with what it is about.
  await as('me', () => edit(b, [{ id: 'a', delete: true }]))
  assert.equal(b.asked().length, 0)
})

test('questions stay few and short', async () => {
  const { b, ask } = await made()
  await assert.rejects(ask('me', { on: 'nope', text: 'Which?' }), /nope/)
  await assert.rejects(ask('me', { on: 'a', text: ' ' }), /one or two sentences/)
  await assert.rejects(ask('me', { on: 'a', text: 'Which?', picks: ['1', '2', '3', '4'] }), /up to 3/)
  for (let n = 0; n < 3; n++) await ask('me', { on: 'a', text: `Which ${n}?` })
  await assert.rejects(ask('me', { on: 'a', text: 'And?' }), /3 questions open/)
  assert.equal(new Set(b.asked().map((q) => q.x)).size, 3)
})
