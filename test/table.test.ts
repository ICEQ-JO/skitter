// What a table holds, how it survives being written and read, and what it sends along arrows.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { edit, read, write } from '../src/agent.ts'
import { arriving, MOST } from '../src/live.ts'
import { pack, safe } from '../src/send.ts'
import { Store } from '../src/store.ts'
import * as T from '../src/table.ts'
import type { Item } from '../src/types.ts'

const board = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-table-'))).get('demo', 'main', true)
const hard = [['Name', 'With, comma', 'Say "hi"'], ['a|b', 'one\ntwo', '12" pipe'], ['مرحبا بالعالم', '🍐👩‍👩‍👧', '  spaces  '], ['', '', ''], ['"quoted"', 'tab\there', 'cr\r\nlf']]

test('what is hard to write comes back as it was, as CSV and as table text', () => {
  assert.deepEqual(T.parse(T.csv(hard)), hard)
  assert.deepEqual(T.parse(T.tsv(hard), '\t'), hard)
  for (const rows of [[['only']], [['h'], [''], ['']], [['a', ''], ['', '']], [['']]]) assert.deepEqual(T.parse(T.csv(rows)), rows)
  assert.deepEqual(T.parse('a,b\r\nc,d\r\n'), [['a', 'b'], ['c', 'd']])
  assert.deepEqual(T.parse('\uFEFFsize\n12" pipe\n"open,x'), [['size'], ['12" pipe'], ['"open', 'x']])
  assert.match(T.markdown(T.square(hard)), /^\| Name \| With, comma \| Say "hi" \|\n\| --- \| --- \| --- \|\n\| a\\\|b \| one<br>two \|/)
})

test('kinds are guessed, chosen ones are kept by name, and columns keep theirs when they move', () => {
  assert.deepEqual([['1,200', '$3', '-4.5'], ['007', '12'], ['2026-03-01'], ['2026-13-01'], ['yes', 'no'], ['yes'], ['a', 'b', 'a', 'b'], ['a', 'b', 'c', 'd'], ['', '']].map(T.guess), ['number', 'text', 'date', 'text', 'check', 'text', 'choice', 'text', 'text'])
  assert.equal(T.num('١٢٫٥'), 12.5)
  assert.equal(T.num('1,2'), null)
  assert.equal(T.asDate('4 Mar 2026'), '2026-03-04')
  assert.equal(T.asDate('March 4, 2026'), '2026-03-04')
  assert.equal(T.asDate('5'), '5')
  let t = T.read({ text: 'A,B\n1,x', cols: { A: { kind: 'text', foot: 'count' } } })
  t = T.moveCol(T.addCol(t, 0), 1, 2)
  assert.deepEqual(T.keep(t), { text: ',B,A\n,x,1', cols: { A: { kind: 'text', foot: 'count' } } })
  assert.equal(T.keep(T.setCell(t, -1, 2, 'Z')).cols?.Z.kind, 'text')
  assert.equal(T.keep(T.delCol(t, 2)).cols, undefined)
})

test('sorting reorders the rows, numbers as numbers, with empty ones last', () => {
  const t = T.read({ text: 'n,name\n10,b\n,c\n9,a' })
  assert.deepEqual(T.sort(t, 0).rows.map((r) => r[1]), ['a', 'b', 'c'])
  assert.deepEqual(T.sort(t, 0, true).rows.map((r) => r[1]), ['b', 'a', 'c'])
  assert.equal(T.foot(T.setCol(t, 0, { foot: 'sum' }), 0), 'Sum 19')
  assert.equal(T.foot(T.setCol(t, 1, { foot: 'count' }), 1), '3 filled')
})

test('pasted cells are a table, indented code and plain words are not', () => {
  assert.deepEqual(T.pasted('Name\tQty\r\nApples\t3\r\n'), [['Name', 'Qty'], ['Apples', '3']])
  assert.deepEqual(T.pasted('a\t"two\nlines"\nb\tc'), [['a', 'two\nlines'], ['b', 'c']])
  assert.equal(T.pasted('function x() {\n\treturn 1\n}'), null)
  assert.equal(T.pasted('a, b and c'), null)
  assert.deepEqual(T.fill(T.square([['a'], ['']]), 0, 0, [['1', '2'], ['3', '4']]).rows, [['1', '2'], ['3', '4']])
  assert.deepEqual(T.fromFile('x.csv', 'a;b\n1,5;2'), [['a', 'b'], ['1,5', '2']])
  assert.equal(T.fromFile('x.csv', `a\n${'1\n'.repeat(600)}`), null)
  assert.equal(T.fromFile('x.csv', `a\n${'y'.repeat(70_000)}`), null)
  assert.equal(T.fromFile('x.txt', 'a,b'), null)
})

test('a table sends rows and columns along its arrows, typed, without empty rows', () => {
  const table = { id: 't', type: 'table', title: '', x: 0, y: 0, w: 400, h: 100, text: 'Name,Unit price,Done,rows\nA,"1,500",yes,q\nB,,no,r\n,,,', cols: { Done: { kind: 'check' } } } as Item
  const got = arriving({ items: [table], arrows: [{ id: 'a', from: 't', to: 'f' }] }, {}, 'f') as Record<string, any>
  assert.deepEqual(got.rows, [{ Name: 'A', 'Unit price': 1500, Done: true, rows: 'q' }, { Name: 'B', 'Unit price': null, Done: false, rows: 'r' }])
  assert.deepEqual([got.Name, got.Done, got['Unit price']], [['A', 'B'], [true, false], undefined])
  assert.deepEqual(arriving({ items: [table], arrows: [] }, {}, 'f'), {})
})

test('a table too big to send whole sends the first rows that fit, and knows how many', () => {
  const text = T.csv([['Name', 'n'], ...Array.from({ length: 2000 }, (_, n) => [`item number ${n}`, String(n)])])
  const part = T.sends({ text }, MOST, /^\w+$/)
  assert.equal(part.of, 2000)
  assert.ok(part.rows > 100 && part.rows < 2000)
  assert.ok(JSON.stringify(part.got).length <= MOST)
  assert.equal((part.got.rows as unknown[]).length, part.rows)
})

test('an agent writes a table, reads it, changes one cell, and sees it in one line', async () => {
  const b = board()
  await write(b, [{ id: 't', title: 'Fruit', table: T.csv([['Name', 'Qty'], ['Apples, red', '3'], ['Plums', '5']]) }], undefined, false)
  const [item] = b.snap.doc.items
  assert.deepEqual([item.type, item.auto, item.w], ['table', true, 360])
  assert.match(await read(b), /t table @0,0 360x\d+ "Fruit" columns: Name, Qty; 2 rows/)
  assert.ok((await read(b, ['t'])).includes('Name,Qty\n"Apples, red",3\nPlums,5'))
  await edit(b, [{ id: 't', find: 'Plums,5', replace: 'Plums,8' }])
  assert.equal(b.snap.doc.items[0].text, 'Name,Qty\n"Apples, red",3\nPlums,8')
  await assert.rejects(edit(b, [{ id: 't', find: 'Kiwi', replace: '' }]), /not found/)
  b.undo()
  assert.match(b.snap.doc.items[0].text!, /Plums,5/)
})

test('a person changing a cell tells the agent only that', async () => {
  const b = board()
  await write(b, [{ id: 't', table: 'Name,Qty\nApples,3' }], undefined, false)
  b.news()
  b.apply([{ op: 'set', id: 't', props: { text: 'Name,Qty\nApples,4' } }], 'user')
  assert.match(b.news(), /t: table: row 1 "Qty" is now "4"/)
})

test('a table is found by its cells, opens again after a restart, and goes along in a sent file', async () => {
  const b = board()
  await write(b, [{ id: 't', table: 'Name,Note\nApples,"crisp, ""sweet"""' }], undefined, false)
  b.apply([{ op: 'set', id: 't', props: { cols: { Note: { kind: 'choice' } } } }], 'user')
  assert.match(b.store.search('crisp "sweet"')[0].text, /Apples · crisp, "sweet"/)
  const again = new Store(b.store.dir).get('demo', 'main').snap.doc.items[0]
  assert.deepEqual([again.text, again.cols], [b.snap.doc.items[0].text, { Note: { kind: 'choice' } }])
  const sent = pack(b.store, 'demo', 'main', { css: '', js: '' }).sheets[0].items[0]
  assert.deepEqual(safe(sent, new Map())?.cols, { Note: { kind: 'choice' } })
  assert.equal(safe({ ...sent, cols: { Note: { kind: 'evil' } } as never }, new Map())?.cols, undefined)
})

test('a new name keeps a link in a cell whole, even with a comma in it', async () => {
  const b = board()
  await write(b, [{ id: 'n', text: 'Old' }, { id: 't', table: 'A,B\n[[Old]],x' }], undefined, false)
  b.apply([{ op: 'set', id: 'n', props: { text: 'New, better' } }], 'user')
  assert.deepEqual(T.parse(b.snap.doc.items.find((i) => i.id === 't')!.text!)[1], ['[[New, better]]', 'x'])
})

test('a chart needs a column of numbers, and takes the first of words', () => {
  assert.equal(T.chart({ text: 'a,b\nx,y' }), null)
  const made = T.chart({ text: 'Done,Fruit,"Q""ty"\nyes,A,1\nno,B,2' })!
  assert.equal(made.title, 'Q"ty by Fruit')
  assert.match(made.html, /label="Fruit" value="Q&quot;ty"/)
})
