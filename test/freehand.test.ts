import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { diagram } from '../src/agent.ts'
import { draft } from '../src/draft.ts'
import { inside } from '../src/geometry.ts'
import { agentOf, Store } from '../src/store.ts'

const board = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-'))).get('demo', 'main', true)
const CHART = `freehand
line 40,40 40,400 560,400 (thick)
curve 40,400 180,310 260,330 480,60
arrow 220,290 200,200 150,90 (red)
arrow 10,10 90,10
ellipse 200,270 60x50 (red)
rect 300,80 160x70 Sign in (blue tint)
text 120,40 MVP (red 48)
text 20,200 C`

test('a freehand drawing is pen lines, shapes, arrows and words in a section, each where it was put', async () => {
  const b = board()
  await agentOf.run('a', () => diagram(b, CHART, { title: 'MVP point', x: 1000, y: 500 }))
  const { items, arrows } = b.snap.doc
  assert.deepEqual(items.map((i) => i.type).sort(), ['ink', 'ink', 'ink', 'section', 'shape', 'shape', 'text', 'text'])
  assert.ok(items.every((i) => i.type === 'section' || inside(items.find((s) => s.type === 'section')!, { ...i, w: 1, h: 1 })))
  assert.equal(new Set(items.map((i) => i.id)).size, items.length)
  const [go, mvp] = [items.find((i) => i.text === 'Sign in')!, items.find((i) => i.text === 'MVP')!]
  assert.deepEqual([go.x - mvp.x, go.y - mvp.y, go.w, go.h, go.color], [180, 40, 160, 70, 'blue'])
  assert.deepEqual([mvp.color, mvp.size], ['red', 48])
  // Two points are a line with ends to pull on.
  assert.equal(arrows.length, 1)
  assert.equal(typeof arrows[0].from, 'object')
  // A curve goes through its points.
  const curve = items.find((i) => i.type === 'ink' && i.h > 300 && i.w < 500)!
  const at = (x: number, y: number) => Math.min(...Array.from({ length: curve.pts!.length / 3 }, (_, k) => Math.hypot(curve.pts![k * 3] + curve.x - mvp.x + 120 - x, curve.pts![k * 3 + 1] + curve.y - mvp.y + 40 - y)))
  for (const [x, y] of [[40, 400], [180, 310], [260, 330], [480, 60]]) assert.ok(at(x, y) < 2, `${x},${y}`)
  b.undo()
  assert.equal(b.snap.doc.items.length, 0)
})

test('a line it cannot read is named, and nothing is drawn', async () => {
  const b = board()
  for (const [text, want] of [['freehand\nline 10,10', /line 2.*two or more points/], ['freehand\nline 1,1 9,9\nblob 4,4', /line 3.*start with/], ['freehand', /empty/], ['freehand\ntext 4,4', /a place and words/]] as const) await assert.rejects(agentOf.run('a', () => diagram(b, text)), want)
  assert.equal(b.snap.doc.items.length, 0)
  await agentOf.run('a', () => diagram(b, 'freehand\ntext 4,4 Top (10 best)\ntext 4,90 Since (2024)'))
  assert.deepEqual(b.snap.doc.items.flatMap((i) => (i.type === 'text' ? [[i.text, i.size]] : [])), [['Top (10 best)', 22], ['Since (2024)', 22]])
  b.undo()
  // A box that is called like that stays a box.
  await agentOf.run('a', () => diagram(b, 'freehand: Freehand work\nfreehand > ship'))
  assert.equal(b.snap.doc.items.filter((i) => i.type === 'shape').length, 2)
})

test('a freehand drawing shows while it is being written', () => {
  const b = board()
  const json = JSON.stringify({ canvas: 'demo/main', title: 'T', text: CHART })
  const ids = draft(b, 'diagram', json.slice(0, 120))!.items.map((i) => i.id)
  assert.ok(ids.length >= 2 && ids.every(Boolean))
})
