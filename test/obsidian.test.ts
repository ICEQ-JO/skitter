import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { colorOf, openObsidian } from '../src/obsidian.ts'
import { Store } from '../src/store.ts'

const fresh = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-')))
const node = (id: string, type: string, x: number, more: object = {}) => ({ id, type, x, y: 0, width: 300, height: 200, ...more })
const open = (all: object | string, name = 'My plan.canvas') => {
  const store = fresh()
  const got = openObsidian(store, typeof all === 'string' ? all : JSON.stringify(all), name)
  return { ...got, store, ...store.get(got.project, got.canvas).snap.doc }
}

test('an Obsidian canvas opens with every kind of card in its place', () => {
  const { project, canvas, missing, items, arrows } = open({
    nodes: [
      node('g1', 'group', -50, { y: -50, width: 900, height: 700, label: 'Ideas', color: '4', background: 'art/wall.png' }), node('g2', 'group', 0, { label: 'Inside' }),
      node('a', 'text', 0, { text: 'A **bold** idea', color: '1' }), node('b', 'text', 400, { text: '# Plan\n\n- one\n- two' }), node('c', 'text', 800, { text: '## Only a heading' }),
      node('d', 'file', 1200, { file: 'Folder/Meeting notes.md', subpath: '#Next' }), node('e', 'link', 1600, { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }), node('f', 'link', 2000, { url: 'https://example.com/a', color: '#8800ff' }),
      node('h', 'text', 2400, { text: 'word '.repeat(400) }),
    ],
    edges: [{ id: 'x', fromNode: 'a', fromSide: 'right', toNode: 'b', toSide: 'left', label: 'so', color: '2' }, { id: 'y', fromNode: 'b', toNode: 'g1', fromEnd: 'arrow', toEnd: 'none' }, { id: 'z', fromNode: 'a', toNode: 'nowhere' }],
  })
  assert.deepEqual([project, canvas, missing], ['my-plan', 'my-plan', ['wall.png', 'Meeting notes']])
  const by = (x: number, type?: string) => items.find((i) => i.x === x && (!type || i.type === type))!
  assert.deepEqual(items.map((i) => i.type), ['section', 'section', 'shape', 'file', 'shape', 'shape', 'youtube', 'web', 'file'])
  assert.deepEqual([by(-50).title, by(-50).color, by(-50).w, by(-50).h], ['Ideas', 'green', 900, 700])
  assert.deepEqual([by(0, 'shape').text, by(0, 'shape').color, by(0, 'shape').w], ['A bold idea', 'red', 300])
  assert.deepEqual([by(400).title, by(400).text], ['Plan.md', '# Plan\n\n- one\n- two'])
  assert.deepEqual([by(800).text, by(800).size], ['Only a heading', 24])
  assert.deepEqual([by(1200).text, by(1200).dash], ['Meeting notes', 'dashed'])
  assert.deepEqual([by(2000).src, by(2000).color], ['https://example.com/a', 'violet'])
  assert.equal(by(2400).text!.length, 2000)
  assert.deepEqual(arrows.map((a) => [a.from, a.to, a.label, a.fromSide, a.toSide, a.start, a.end, a.color]), [
    [by(0, 'shape').id, by(400).id, 'so', 'right', 'left', 'none', 'arrow', 'orange'], [by(400).id, by(-50).id, '', undefined, undefined, 'arrow', 'none', undefined],
  ])
})

test('a broken or hostile Obsidian canvas says so and leaves nothing', () => {
  const store = fresh()
  const no = (text: string, why: RegExp) => assert.throws(() => openObsidian(store, text, 'x.canvas'), why)
  no('{"nodes": [', /damaged/)
  for (const t of ['3', 'null', '[]', '{"nodes": 3}', '{"nodes": [null, 7, {"id": "a"}]}']) no(t, /not an Obsidian canvas|nothing on/)
  for (const t of ['', '{}']) no(t, /nothing on/)
  no(JSON.stringify({ nodes: Array.from({ length: 50_001 }, (_, i) => node(`n${i}`, 'text', i, { text: '' })) }), /too much/)
  assert.deepEqual(fs.readdirSync(store.dir), [])
  // Written to keep Skitter busy.
  const from = Date.now()
  const many = open({ nodes: [...Array.from({ length: 3000 }, (_, i) => node(`n${i}`, 'text', i, { text: '' })), node('gaps', 'text', 0, { text: '\n'.repeat(3e5) }), node('stars', 'text', 0, { text: '**a '.repeat(1e5), width: 1e6, height: 1e6 })] })
  assert.equal(new Set(many.items.map((i) => i.id)).size, 3002)
  assert.ok(Date.now() - from < 10_000, `${Date.now() - from} ms`)
})

test('addresses and values that do harm do not come along', () => {
  const urls = ['javascript:alert(1)', 'http://127.0.0.1:4747/api/tree', 'http://localhost/', 'file:///etc/passwd', '<iframe src="https://evil.example/x"></iframe>', 'https://linkedin.com/in/%E0%A4%A', '']
  const { items, arrows, project } = open({
    nodes: [...urls.map((url, i) => node(`u${i}`, 'link', i * 400, { url })), node('../../up', 'text', 1e99, { text: 'far', width: -5, height: 'tall', color: 'url(x)' }), node('__proto__', 'text', 9000, { text: 'p', color: '__proto__' }), node('__proto__', 'text', 9400, { text: 'twice' })],
    edges: [null, 4, { fromNode: 'u0', toNode: 'u1', fromSide: 'up', color: 5, label: {} }, { fromNode: 'u0', toNode: 'u0' }],
  }, '../../CON.canvas')
  assert.ok(items.every((i) => i.type === 'shape' && i.src === undefined), JSON.stringify(items.filter((i) => i.type !== 'shape')))
  assert.equal(items.length, urls.length + 2)
  assert.equal(items[0].text, urls[0]) // still there to read
  assert.ok(items.every((i) => Number.isFinite(i.x) && i.w > 0 && i.h > 0 && /^[\p{L}\p{N}-]+$/u.test(i.id)))
  assert.equal(arrows.length, 1)
  assert.match(project, /^[a-z-]+\d?$/)
})

test('colors from Obsidian become the nearest of ours', () => {
  const as = { 1: 'red', 5: 'teal', 6: 'violet', '#ff0000': 'red', '#f0f': 'pink', '#2266ff': 'blue', '#ffaa00': 'orange', '#ffdd00': 'yellow', '#22aa44': 'green', '#777': 'gray', '#ff0022': 'red' }
  for (const [from, to] of Object.entries(as)) assert.equal(colorOf(from), to, from)
  for (const no of ['7', 'red', '#12', undefined, 3]) assert.equal(colorOf(no), undefined)
})
