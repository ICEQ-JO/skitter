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
const { brought, line, madeBy, mouths, shapeOf } = await import('../src/job.ts')
const { diagram } = await import('../src/agent.ts')
const { inside, route } = await import('../src/geometry.ts')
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

/** A note and three workers in a row, as agents draw them, with an arrow that skips one. */
const chain = async (b: Board) => {
  await agentOf.run('x', () => diagram(b, 'idea: A chess cafe\none: Find the problems (worker)\ntwo: Rewrite the idea (worker)\nthree: Write a post (worker)\nidea > one\nidea > two\none > two\ntwo > three'))
  return (id: string) => box(b, id)
}
const middle = (i: { x: number; w: number }) => i.x + i.w / 2

test('what a worker makes stays with it, and not past the workers after it', async () => {
  const b = canvas()
  const at = await chain(b)
  for (const id of ['one', 'two', 'three']) {
    b.fence('run')
    agentOf.run('run', () => b.apply([1, 2].map((k) => ({ op: 'add' as const, item: { type: 'note' as const, id: `${id}-${k}`, text: 'Made' }, near: id })), 'agent'))
    b.unfence('run')
  }
  for (const id of ['one', 'two']) for (const k of [1, 2]) {
    const [w, n] = [at(id), at(`${id}-${k}`)]
    assert.ok(n.y >= w.y + w.h && n.x === w.x, `${n.id} is not under ${id}`)
  }
  assert.ok(at('three-1').x >= at('three').x + at('three').w, 'there was room beside the last one')
  assert.ok(at('three-2').x > at('three-1').x, 'one run keeps to one side')
})

test('cards under a worker are one column, so they leave room for the next', async () => {
  const b = canvas()
  const at = await chain(b)
  await agentOf.run('x', () => diagram(b, 'a | First\nb | Second\nc | Third\nd | Fourth\ne | Fifth', { near: 'one', title: 'Five ways this could go wrong' }))
  const cards = ['a', 'b', 'c', 'd', 'e'].map(at)
  assert.equal(new Set(cards.map((c) => c.x)).size, 1)
  const heading = b.snap.doc.items.find((i) => i.type === 'text')!.id
  assert.deepEqual(mouths(b.snap.doc, [heading, 'a', 'b', 'c', 'd', 'e']), [heading])
  const title = b.snap.doc.items.find((i) => i.type === 'text')!
  assert.ok(Math.max(...[...cards, title].map((c) => c.x + c.w)) <= at('two').x)
})

test('of two workers above each other, neither puts its result under the other', async () => {
  const b = canvas()
  await agentOf.run('x', () => diagram(b, 'a: Rewrite (worker)\nup: Write a poster (worker)\nlow: Write a post (worker)\na > up\na > low'))
  const [up, low] = ['up', 'low'].map((id) => box(b, id)).sort((p, q) => p.y - q.y)
  for (const w of [low, up]) b.apply([{ op: 'add', item: { type: 'note', id: `${w.id}-made`, text: 'Made' }, near: w.id }], 'agent')
  for (const w of [low, up]) assert.ok(box(b, `${w.id}-made`).x >= w.x + w.w)
})

test('a section under a worker stays out of the way of the next one', async () => {
  const b = canvas()
  const at = await chain(b)
  await agentOf.run('x', () => diagram(b, 'group Problems (red): a, b\na | First\nb | Second', { near: 'one' }))
  await agentOf.run('x', () => diagram(b, 'c | Third', { near: 'two' }))
  const s = b.snap.doc.items.find((i) => i.type === 'section')!
  assert.equal(middle(s), middle(at('one')))
  assert.ok(inside(s, at('a')) && inside(s, at('b')))
  assert.ok(at('c').y < at('two').y + at('two').h + 120, 'the next result had to go far down')
})

test('a result goes further down before it goes past other workers', async () => {
  const b = canvas()
  const at = await chain(b)
  b.apply([{ op: 'add', item: { type: 'note', id: 'wide', text: 'In the way', x: at('one').x, y: at('one').y + 200, w: 700, h: 400 } }], 'user')
  await agentOf.run('x', () => diagram(b, 'a | First', { near: 'two' }))
  assert.ok(middle(at('a')) < at('two').x + at('two').w && at('a').y >= at('wide').y + 400)
})

test('an arrow that skips a worker does not run behind it', async () => {
  const b = canvas()
  const at = await chain(b)
  const a = b.snap.doc.arrows.find((a) => a.from === 'idea' && a.to === 'two')!
  const { pts } = route(a, at)!
  const one = at('one')
  assert.ok(!pts.some((p) => p.x > one.x && p.x < one.x + one.w && p.y > one.y && p.y < one.y + one.h))
  // One with a free way is left as it is.
  assert.equal(b.snap.doc.arrows.find((a) => a.from === 'one')!.fromSide, undefined)
})

test('the chat knows how workers run, and only when there are some', async () => {
  const b = canvas()
  const told = async () => {
    const r = chat.ask(b, { text: 'hi' }, port) as { chat: string }
    await idle(b)
    return fs.readFileSync(path.join(process.env.SKITTER_FAKE_DIR!, `claude-${b.side.chats.find((c) => c.id === r.chat)!.session}.json`), 'utf8')
  }
  assert.doesNotMatch(await told(), /Workers:/)
  await chain(b)
  assert.match(await told(), /Workers: one \(made nothing yet\).*Only the user can run one/)
})
