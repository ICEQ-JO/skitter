import assert from 'node:assert/strict'
import test from 'node:test'
import { here, met, nameOf } from '../src/crew.ts'

const all = () => here([], () => false, () => undefined, () => true)
const of = (id: string) => all().find((m) => m.id === id)

test('an agent has the name its program gives', () => {
  assert.equal(nameOf('claude-code'), 'Claude Code')
  assert.equal(nameOf('My%20agent%0A'), 'My agent')
  for (const none of ['', undefined, '%', '%00']) assert.equal(nameOf(none), 'An agent')
  assert.equal(nameOf('constructor'), 'constructor')
  assert.equal(nameOf('x'.repeat(90)).length, 40)
})

test('an agent is here now only while a request of its is open', () => {
  const [one, two] = [met('a', 'A', 'p', 'c', 'read'), met('a', 'A', 'p', 'c', 'write')]
  assert.equal(of('a')?.now, true)
  one([])
  assert.equal(of('a')?.now, true)
  two(['box'])
  assert.equal(of('a')?.now, undefined)
  assert.deepEqual([of('a')?.did, of('a')?.ids], ['changed', ['box']])
})

test('looking again keeps what an agent changed, and going elsewhere does not', () => {
  met('b', 'B', 'p', 'c', 'edit')(['x'])
  met('b', 'B', 'p', 'c', 'see')([])
  assert.deepEqual([of('b')?.did, of('b')?.ids], ['changed', ['x']])
  met('b', 'B', 'p', 'other', 'read')([])
  assert.deepEqual([of('b')?.did, of('b')?.ids, of('b')?.canvas], ['looked', [], 'other'])
})

test('those at work are first, and a canvas that is gone takes its agents along', () => {
  met('c', 'C', 'p', 'gone', 'read')([])
  const done = met('d', 'D', 'p', 'c', 'changes')
  met('e', 'E', 'p', 'c', 'read')([])
  const list = here([], () => false, () => undefined, (_, canvas) => canvas !== 'gone')
  assert.deepEqual([list[0].id, list[0].did, list[0].now], ['d', 'waits', true])
  assert.ok(!list.some((m) => m.id === 'c'))
  done([])
  // An agent of the chat works as long as its turn runs, also between two requests.
  const chat = here([{ id: 'e', name: 'Claude Code', project: 'p', canvas: 'c', at: 1 }], (m) => m.id === 'e', () => undefined, () => true)
  assert.deepEqual([chat[0].id, chat[0].now, chat[0].chat, chat[0].name], ['e', true, true, 'Claude Code'])
})

test('the list stays short, and never forgets one that is at work', () => {
  const done = met('busy', 'Busy', 'p', 'c', 'changes')
  for (let n = 0; n < 80; n++) met(`m${n}`, 'M', 'p', 'c', 'read')([])
  assert.ok(all().length <= 41)
  assert.ok(of('busy') && of('m79') && !of('m0'))
  done([])
})
