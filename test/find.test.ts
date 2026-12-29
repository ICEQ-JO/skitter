import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { diagram, write } from '../src/agent.ts'
import { find, list, locate } from '../src/find.ts'
import { Oops, Store } from '../src/store.ts'

async function filled() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
  const put = (p: string, c: string, ...items: Parameters<typeof write>[1]) => write(store.get(p, c, true), items, undefined, false)
  await put('infra', 'servers', { id: 'web', text: 'Web server is patched every Friday.' }, { id: 'bk', text: 'The Postgres dump is taken every Thursday at 02:00.' })
  await put('infra', 'network', { id: 'lb', text: 'Load balancer' })
  await put('home', 'notes', { id: 'bins', text: 'Bins go out on Monday.' }, { id: 'key', html: '<style>.dump{}</style><p>Spare key is with the neighbour</p>' })
  await put('work', 'notes', { id: 'standup', text: 'Standup at 9:30 on Monday' })
  return store
}

test('the list gives every canvas by the name a tool takes', async () => {
  const store = await filled()
  assert.equal(list(store), 'home/notes\ninfra/network, infra/servers\nwork/notes')
  assert.match(list(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))), /No projects yet/)
})

test('a very long list is the newest canvases, and says how to reach the rest', async () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
  for (let n = 0; n < 205; n++) store.get('many', `c${n}`, true)
  const said = list(store)
  assert.equal(said.match(/many\//g)!.length, 100)
  assert.match(said, /105 older ones are not shown\. list\(find:/)
})

test('words are found on every canvas, all of them or else the closest', async () => {
  const store = await filled()
  assert.match(find(store, 'postgres thursday'), /^infra\/servers bk \(note\): The Postgres dump is taken/)
  // No one thing says backup, so the places with the other words come first.
  const near = find(store, 'which day is the database backup dump')
  assert.match(near, /^No one thing has all of these words\. The closest:\ninfra\/servers bk /)
  assert.doesNotMatch(near, /home\/notes/, 'what is only in a frame\'s style is not words on it')
  // The name of the canvas counts, and a plural finds the one.
  assert.match(find(store, 'server dumps'), /^infra\/servers bk /)
  assert.match(find(store, 'neighbour'), /^home\/notes key \(html\)/)
  assert.match(find(store, 'network'), /Canvases with it in their name: infra\/network/)
  assert.match(find(store, 'zebra'), /^Nothing on any canvas has "zebra"\. Try another word[\s\S]*infra\/servers/)
})

test('what is found stays short', async () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
  for (let c = 0; c < 8; c++) await write(store.get('p', `c${c}`, true), Array.from({ length: 6 }, (_, n) => ({ id: `n${n}`, text: `apple ${'long words '.repeat(60)}` })), undefined, false)
  const said = find(store, 'apple')
  assert.equal(said.split('\n').filter((l) => l.startsWith('p/')).length, 12)
  assert.equal(said.match(/^p\/c0 /gm)!.length, 3)
  assert.match(said, /36 more places/)
  assert.ok(said.length < 2400, `${said.length}`)
})

test('a canvas is known by its name alone when only one has it', async () => {
  const store = await filled()
  assert.deepEqual(locate(store, 'servers', false), { project: 'infra', name: 'servers', short: true })
  assert.deepEqual(locate(store, 'Servers', true), { project: 'infra', name: 'servers', short: true })
  assert.deepEqual(locate(store, 'Infra/Servers', true), { project: 'infra', name: 'servers', short: false })
  assert.deepEqual(locate(store, 'http://localhost:4747/#infra/servers', false), { project: 'infra', name: 'servers', short: false })
  // A new canvas is still made by writing to its full name.
  assert.deepEqual(locate(store, 'infra/backups', true), { project: 'infra', name: 'backups', short: false })
  const says = (given: string, writes: boolean, want: RegExp) => assert.throws(() => locate(store, given, writes), (e: Error) => e instanceof Oops && want.test(e.message), given)
  says('notes', true, /Several canvases are called "notes": home\/notes, work\/notes/)
  says('infra', false, /"infra" is a project\. Its canvases: infra\/network, infra\/servers/)
  says('serverz', false, /no canvas "serverz"\. Close names: infra\/servers\. list\(find:/)
  says('infra/server', false, /no canvas "infra\/server"\. Close names: infra\/servers/)
  says('zoo/giraffes', false, /^no canvas "zoo\/giraffes"\. To make it, just draw or write on it\.$/)
  says('checkout', true, /canvas must be "project\/canvas"/)
  says('a/b/c', false, /canvas must be "project\/canvas", not "a\/b\/c"/)
  says('infra/New Thing', true, /such as "infra\/new-thing"/)
  says('', true, /canvas must be/)
})

test('an agent finds, reads by a short name and gets ready-made asks over MCP', async (t) => {
  const { dir } = await filled()
  const port = 20_000 + Math.floor(Math.random() * 20_000)
  const env = { ...process.env, SKITTER_PORT: String(port), SKITTER_DIR: dir, SKITTER_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')) } as Record<string, string>
  const { spawn } = await import('node:child_process')
  const server = spawn(process.execPath, [path.join(import.meta.dirname, '../src/server.ts')], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => server.kill())
  await new Promise((yes, no) => (server.stdout.once('data', yes), server.once('exit', () => no(new Error('the server did not start')))))
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(import.meta.dirname, '../src/mcp.ts')], env }))
  t.after(() => client.close())
  const call = async (name: string, args: object) => {
    const r = await client.callTool({ name, arguments: args as Record<string, unknown> })
    return { text: (r.content as { text: string }[]).map((c) => c.text).join('\n'), bad: !!r.isError }
  }

  assert.match((await call('list', {})).text, /infra\/network, infra\/servers/)
  assert.match((await call('list', { find: 'thursday' })).text, /^infra\/servers bk /)
  assert.match((await call('read', { canvas: 'servers' })).text, /^infra\/servers: 2 items/)
  assert.match((await call('write', { canvas: 'network', items: [{ id: 'n', text: 'green note', color: 'green' }] })).text, /^On infra\/network\.\nok: n /)
  assert.match((await call('read', { canvas: 'infra/network' })).text, /n note green /)
  assert.deepEqual(await call('read', { canvas: 'infra/netwrk' }), { text: 'no canvas "infra/netwrk". Close names: infra/network. To make it, just draw or write on it.', bad: true })
  assert.match((await call('edit', { canvas: 'network', changes: [{ id: 'lb > n', delete: true }] })).text, /no arrow "lb > n"\. To add one, use arrows: \["lb > n"\]/)

  const { tools } = await client.listTools()
  for (const tool of tools) assert.ok(tool.title && tool.annotations && tool.annotations.openWorldHint !== undefined, tool.name)
  assert.equal(tools.find((x) => x.name === 'edit')!.annotations!.destructiveHint, true)
  assert.ok((tools.find((x) => x.name === 'write')!.inputSchema as any).properties.items.items.properties.color.enum.includes('green'))

  const { prompts } = await client.listPrompts()
  assert.deepEqual(prompts.map((p) => p.name), ['explain', 'plan', 'review', 'notes', 'map', 'update-map'])
  const map = (await client.getPrompt({ name: 'map', arguments: {} })).messages[0].content as { text: string }
  assert.match(map.text, /^Map the code of this repo on a Skitter canvas/)
  const got = await client.getPrompt({ name: 'explain', arguments: { topic: 'how DNS works' } })
  assert.match((got.messages[0].content as { text: string }).text, /^Explain how DNS works on a Skitter canvas/)
})

test('an agent on a version finds what is on its version', async () => {
  const store = await filled()
  const main = store.get('infra', 'servers')
  const copy = store.branch(main, main.snap, 'Try')
  await write(copy, [{ id: 'new', text: 'Certificates renew in May' }], undefined, false)
  assert.match(find(store, 'certificates'), /^Nothing on any canvas/)
  assert.match(find(store, 'certificates', copy), /^infra\/servers new /)
})

test('a card drawn in a group that is there already goes into that section', async () => {
  const b = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-'))).get('work', 'board', true)
  await diagram(b, 'group Tasks {\nBuild | the API\nTest | the load\nShip | the page\n}', {})
  const count = () => b.snap.doc.items.filter((i) => i.type === 'section').length
  await diagram(b, 'group tasks {\nNotes | release notes {status: todo}\n}\nBuild > Notes', {})
  const s = b.snap.doc.items.find((i) => i.id === 'tasks')!
  const card = b.snap.doc.items.find((i) => i.id === 'notes')!
  assert.equal(count(), 1)
  assert.ok(card.x >= s.x && card.y >= s.y && card.x + card.w <= s.x + s.w && card.y + card.h <= s.y + s.h, 'inside its section')
  assert.equal(b.clashes(['notes']).length, 0)
  assert.equal(card.facts!.status, 'todo')
  assert.ok(b.snap.doc.arrows.some((a) => a.from === 'build' && a.to === 'notes'))
})

test('a section that is boxed in is left as it is, and nothing is moved', async () => {
  const b = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-'))).get('work', 'board', true)
  await diagram(b, 'group Tasks {\nBuild | the API\n}', {})
  const s = b.snap.doc.items.find((i) => i.id === 'tasks')!
  b.apply([{ op: 'add', item: { id: 'below', type: 'note', text: 'mine', x: s.x, y: s.y + s.h + 4, w: 600, h: 100 } }, { op: 'add', item: { id: 'beside', type: 'note', text: 'mine', x: s.x + s.w + 4, y: s.y, w: 100, h: 100 } }], 'user')
  const was = b.snap.doc.items.map((i) => `${i.id} ${i.x},${i.y} ${i.w}x${i.h}`)
  await diagram(b, 'group Tasks {\nNotes | release notes\n}', {})
  assert.deepEqual(b.snap.doc.items.filter((i) => was.some((w) => w.startsWith(`${i.id} `))).map((i) => `${i.id} ${i.x},${i.y} ${i.w}x${i.h}`).sort(), was.sort())
})
