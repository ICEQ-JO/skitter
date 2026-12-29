// Workers, with a pretend agent: what they are told, in which order they go, and what they may touch.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'

process.env.SKITTER_CLAUDE = path.join(import.meta.dirname, 'agents/claude.mjs')
process.env.SKITTER_FAKE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-fake-'))
const chat = await import('../src/chat.ts')
const { gather, halt, work } = await import('../src/work.ts')
const { brought, line, madeBy, shapeOf } = await import('../src/job.ts')
const { diagram } = await import('../src/agent.ts')
const { agentOf, Store } = await import('../src/store.ts')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-work-'))
const store = new Store(dir)
let port = 0
const server = http.createServer(async (req, res) => {
  let s = ''
  for await (const c of req) s += c
  const d = JSON.parse(s || '{}')
  const [p, c] = String(d.canvas).split('/')
  try {
    res.end(JSON.stringify({ text: await agentOf.run(String(req.headers['x-agent']), () => diagram(store.get(p, c), d.text, d)) }))
  } catch (e) {
    res.writeHead(400).end(JSON.stringify({ error: (e as Error).message }))
  }
})
before(() => new Promise<void>((r) => server.listen(0, '127.0.0.1', () => ((port = (server.address() as { port: number }).port), r()))))
after(() => (chat.stopAll(), server.close(), server.closeAllConnections(), fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })))

let n = 0
const canvas = () => store.get('p', `w${++n}`, true)
type Board = ReturnType<typeof canvas>
const slow = process.env.CI ? 4 : 1
async function until(ok: () => unknown, what: string) {
  for (const end = Date.now() + 8000 * slow; !ok(); await new Promise((r) => setTimeout(r, 10))) if (Date.now() > end) assert.fail(`never happened: ${what}`)
}
const box = (b: Board, id: string) => b.snap.doc.items.find((i) => i.id === id)!
const thread = (b: Board, id: string) => b.side.chats.find((c) => c.job === id)
const idle = (b: Board) => until(() => b.side.chats.every((c) => !c.busy && !c.waits), 'all workers are done')
const seen = (b: Board) => ({ doc: b.snap.doc, v: b.state().v, lives: b.lives })
const how = (b: Board, id: string) => shapeOf(seen(b), box(b, id))
const worker = (b: Board, id: string, text: string, ...from: string[]) =>
  b.apply([{ op: 'add', item: { type: 'shape', card: true, job: {}, id, text } }, ...from.map((f) => ({ op: 'arrow' as const, arrow: { from: f, to: id } }))], 'user')
const note = (b: Board, id: string, text: string) => b.apply([{ op: 'add', item: { type: 'note', id, text } }], 'user')

test('a worker makes something from what its arrows bring, and knows when that changed', async () => {
  const b = canvas()
  note(b, 'fruit', 'Apples are red')
  note(b, 'other', 'Nobody asked about this')
  worker(b, 'one', 'draw apple', 'fruit')
  assert.equal(how(b, 'one'), 'new')
  const told = await gather(b, box(b, 'one'))
  assert.match(told, /Apples are red/)
  assert.doesNotMatch(told, /Nobody asked/)
  work(b, { id: 'one' }, port)
  await idle(b)
  assert.deepEqual(madeBy(b.snap.doc, box(b, 'one')).map((i) => i.id), ['apple'])
  assert.ok(b.snap.doc.arrows.some((a) => a.from === 'one' && a.to === 'apple'))
  assert.equal(how(b, 'one'), 'done')
  assert.ok(!JSON.stringify(b.side.chats).includes('Apples are red'), 'what it was told is not kept')
  b.apply([{ op: 'set', id: 'fruit', props: { text: 'Apples are green' } }], 'user')
  assert.equal(how(b, 'one'), 'old')
  b.apply([{ op: 'set', id: 'fruit', props: { text: 'Apples are red', x: 900 } }], 'user')
  assert.equal(how(b, 'one'), 'done', 'moving things is not news')
  assert.match(await gather(b, box(b, 'one')), /Last time you made: apple/)
})

test('one that needs another waits for it, and works from what that one made', async () => {
  const b = canvas()
  worker(b, 'first', 'draw seed')
  worker(b, 'second', 'draw tree', 'first')
  worker(b, 'third', 'draw wood', 'second')
  assert.deepEqual(line(seen(b), 'third'), ['first', 'second', 'third'])
  work(b, { id: 'second' }, port)
  assert.ok(thread(b, 'second')!.waits)
  await idle(b)
  assert.deepEqual(brought(b.snap.doc, 'second').flatMap((x) => x.items.map((i) => i.id)), ['seed'])
  assert.match(await gather(b, box(b, 'second')), /what "draw seed" made/)
  assert.ok(!box(b, 'wood'))
  assert.deepEqual(line(seen(b), 'third'), ['third'], 'the ones that are up to date do not go again')
  assert.deepEqual(line(seen(b), 'first', true), ['first', 'second', 'third'])
})

test('when one fails the ones after it do not go', async () => {
  const b = canvas()
  worker(b, 'first', 'fail')
  worker(b, 'second', 'draw tree', 'first')
  work(b, { id: 'second' }, port)
  await idle(b)
  assert.ok(thread(b, 'first')!.msgs.at(-1)!.error)
  assert.equal(thread(b, 'second')!.msgs.length, 0)
  assert.ok(!box(b, 'tree'))
})

test('a worker that waits can be stopped, and one that runs too', async () => {
  const b = canvas()
  worker(b, 'first', 'slow draw')
  worker(b, 'second', 'draw tree', 'first')
  work(b, { id: 'second' }, port)
  halt(b, 'second', port)
  await until(() => thread(b, 'first')!.busy, 'the first one runs')
  halt(b, 'first', port)
  await idle(b)
  assert.ok(thread(b, 'first')!.msgs.at(-1)!.stopped)
  assert.ok(!box(b, 'tree'))
})

test('a worker cannot change what is not its own', async () => {
  const b = canvas()
  note(b, 'mine', 'Keep this')
  worker(b, 'one', 'draw apple')
  work(b, { id: 'one' }, port)
  const id = thread(b, 'one')!.id
  await until(() => thread(b, 'one')!.busy, 'it runs')
  assert.throws(() => agentOf.run(id, () => b.apply([{ op: 'del', ids: ['mine'] }], 'agent')), /cannot be changed/)
  await idle(b)
  assert.equal(box(b, 'mine').text, 'Keep this')
})

test('a ring of arrows ends, a copy has made nothing, and an empty job says so', () => {
  const b = canvas()
  worker(b, 'a', 'draw a')
  worker(b, 'b', 'draw b', 'a')
  b.apply([{ op: 'arrow', arrow: { from: 'b', to: 'a' } }], 'user')
  assert.deepEqual(line(seen(b), 'a').sort(), ['a', 'b'])
  b.apply([{ op: 'add', item: { ...box(b, 'a'), id: 'copy', job: { made: ['b'] } } }], 'user')
  assert.deepEqual(box(b, 'copy').job, {})
  worker(b, 'blank', '')
  assert.throws(() => work(b, { id: 'blank' }, port), /Say what this worker should do/)
})

test('three answers side by side: the kept one is what it made', async () => {
  const b = canvas()
  worker(b, 'one', 'draw apple')
  worker(b, 'two', 'draw pie', 'one')
  work(b, { id: 'one', ways: 3 }, port)
  await idle(b)
  const c = thread(b, 'one')!
  assert.equal(c.msgs.at(-1)!.ways!.length, 3)
  assert.throws(() => work(b, { id: 'two' }, port), /Choose one/)
  chat.keep(b, { chat: c.id, way: c.msgs.at(-1)!.ways![1].chat }, port)
  assert.equal(madeBy(b.snap.doc, box(b, 'one')).length, 1)
  assert.equal(how(b, 'one'), 'done')
})

test('agents can draw a worker, but only a person can start it', async () => {
  const b = canvas()
  await agentOf.run('x', () => diagram(b, 'text: Some text\nsum: Pull out the key ideas (worker)\ntext > sum'))
  assert.deepEqual(box(b, 'sum').job, {})
  assert.match(b.outline(), /sum worker/)
  assert.equal(b.side.chats.length, 0)
})
