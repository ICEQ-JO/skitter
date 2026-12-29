// What an open canvas hears about where agents are working.
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import type { Cursor, Push } from '../src/types.ts'

const root = path.join(import.meta.dirname, '..')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-cursors-'))
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-fake-'))
let app: ChildProcess
let base = ''

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const post = async (p: string, data: object, headers: Record<string, string> = {}) => (await fetch(`${base}/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', ...headers }, body: JSON.stringify(data) })).json() as Promise<any>
const agent = (id: string, name: string, what: string, data: object) => post(`agent/${what}`, data, { 'x-agent': id, 'x-agent-name': name })

before(async () => {
  const s = net.createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  const { port } = s.address() as net.AddressInfo
  s.close()
  await once(s, 'close')
  base = `http://127.0.0.1:${port}`
  const agents = Object.fromEntries(['claude', 'codex', 'opencode'].map((n) => [`SKITTER_${n.toUpperCase()}`, path.join(root, `test/agents/${n}.mjs`)]))
  app = spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, ...agents, SKITTER_PORT: String(port), SKITTER_DIR: dir, SKITTER_FAKE_DIR: fake, SKITTER_FAKE_MS: '50', SKITTER_CURSOR_IDLE: '600' }, stdio: ['ignore', 'ignore', 'inherit'] })
  for (let i = 0; !(await fetch(`${base}/api/health`).then((r) => r.ok, () => false)); i++) {
    assert.ok(i < 200, 'Skitter did not start')
    await sleep(50)
  }
})
after(async () => {
  app.kill()
  await once(app, 'exit')
  for (const d of [dir, fake]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

/** An open page. */
async function watch(canvas: string) {
  const [project, name] = canvas.split('/')
  await post('create', { project, canvas: name })
  const stop = new AbortController()
  const r = await fetch(`${base}/api/events?${new URLSearchParams({ project, canvas: name })}`, { signal: stop.signal })
  const heard: Cursor[] = []
  let text = ''
  void (async () => {
    for await (const part of r.body!.pipeThrough(new TextDecoderStream())) {
      const lines = (text + part).split('\n\n')
      text = lines.pop()!
      for (const l of lines) if (l.startsWith('data: ')) {
        const p: Push = JSON.parse(l.slice(6))
        if ('cursor' in p) heard.push(p.cursor)
      }
    }
  })().catch(() => {})
  const until = async (is: (c: Cursor) => boolean) => {
    for (let i = 0; i < 200; i++) {
      const found = heard.find(is)
      if (found) return found
      await sleep(25)
    }
    throw new Error(`not heard: ${JSON.stringify(heard)}`)
  }
  return { heard, until, close: () => stop.abort() }
}

test('an agent from outside is seen reading, drawing and editing, and leaves by itself', async () => {
  const page = await watch('one/flow')
  const canvas = 'one/flow'
  await agent('a1', 'claude-code', 'diagram', { canvas, text: 'login: Login\nhome: Home\nlogin > home' })
  const drew = await page.until((c) => !!c.mark)
  assert.deepEqual([drew.name, drew.color, drew.does, drew.to!.length], ['Claude', 'orange', 'Drawing', 2])
  assert.deepEqual(Object.keys(drew.to![0]), ['x', 'y', 'w', 'h'])

  await agent('a1', 'claude-code', 'read', { canvas, ids: ['home'] })
  assert.equal((await page.until((c) => c.does === 'Reading')).to!.length, 1)
  await agent('a1', 'claude-code', 'edit', { canvas, changes: [{ id: 'login', text: 'Sign in' }] })
  await page.until((c) => c.does === 'Editing Sign in' && !!c.mark)
  await page.until((c) => !!c.gone)

  // What a person does moves no cursor, and nothing about them is on disk.
  const heard = page.heard.length
  await post('ops', { project: 'one', canvas: 'flow', ops: [{ op: 'set', id: 'home', props: { text: 'Start' } }] })
  await sleep(150)
  assert.equal(page.heard.length, heard)
  assert.ok(!/cursor|orange/.test(fs.readFileSync(path.join(dir, 'one/flow/.local.json'), 'utf8')))
  page.close()
})

test('two of the same get a number and their own color, and a page that opens late hears who is here', async () => {
  const page = await watch('two/flow')
  await Promise.all([agent('b1', 'codex', 'read', { canvas: 'two/flow' }), agent('b2', 'codex', 'read', { canvas: 'two/flow' })])
  await page.until((c) => c.name === 'Codex 2')
  const late = await watch('two/flow')
  const [one, two] = [await late.until((c) => c.name === 'Codex'), await late.until((c) => c.name === 'Codex 2')]
  assert.notEqual(one.color, two.color)
  page.close()
  late.close()
})

test('an agent in the chat is here from the start of its turn until the end', async () => {
  const page = await watch('three/chat')
  const { chat } = await post('chat', { project: 'three', canvas: 'chat', text: 'draw box', brain: 'claude' })
  const first = await page.until((c) => c.id === chat)
  assert.deepEqual([first.name, first.does], ['Claude', 'Thinking'])
  await page.until((c) => c.id === chat && !!c.mark && c.does === 'Drawing')
  await page.until((c) => c.id === chat && !!c.gone)
  page.close()
})

test('each of the 3 ways has a cursor of its own', async () => {
  const page = await watch('four/ways')
  await post('chat', { project: 'four', canvas: 'ways', text: 'draw box', brain: 'claude', ways: 3 })
  const three = await Promise.all(['Claude', 'Claude 2', 'Claude 3'].map((name) => page.until((c) => c.name === name)))
  assert.equal(new Set(three.map((c) => c.color)).size, 3)
  for (const { id } of three) await page.until((c) => c.id === id && !!c.gone)
  page.close()
})
