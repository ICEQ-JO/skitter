import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { asMarkdown, editKey, hasTag, merge, plainLooking, tagsIn, toggleTask, titleIn, type Key } from '../src/notes.ts'
import { saveText, tagged, today } from '../src/notes-store.ts'
import { Store } from '../src/store.ts'
import { linkName } from '../src/wiki.ts'

/** | is the caret, or both ends of a selection. */
const press = (was: string, key: Key) => {
  const a = was.indexOf('|')
  const b = was.lastIndexOf('|')
  const text = was.replaceAll('|', '')
  const e = editKey(text, a, b > a ? b - 1 : a, key)
  if (!e) return null
  const out = text.slice(0, e.from) + e.insert + text.slice(e.to)
  return e.start === e.end ? `${out.slice(0, e.start)}|${out.slice(e.start)}` : `${out.slice(0, e.start)}|${out.slice(e.start, e.end)}|${out.slice(e.end)}`
}

test('Enter goes on with a list, a box, a number and a quote, and ends an empty one', () => {
  assert.equal(press('- milk|', 'Enter'), '- milk\n- |')
  assert.equal(press('  - [x] milk|', 'Enter'), '  - [x] milk\n  - [ ] |')
  assert.equal(press('9. nine|', 'Enter'), '9. nine\n10. |')
  assert.equal(press('> said|', 'Enter'), '> said\n> |')
  assert.equal(press('- a\n- |', 'Enter'), '- a\n|')
  assert.equal(press('- [ ] |', 'Enter'), '|')
  assert.equal(press('words|', 'Enter'), null)
  assert.equal(press('```\n- a|', 'Enter'), null)
})

test('Tab moves lines in and out, Ctrl+B and Ctrl+I wrap and unwrap', () => {
  assert.equal(press('- a|', 'Tab'), '  - a|')
  assert.equal(press('  - a|', 'ShiftTab'), '- a|')
  assert.equal(press('ab|cd', 'Tab'), 'ab  |cd')
  assert.equal(press('|- a\n- b|', 'Tab'), '  |- a\n  - b|')
  assert.equal(press('a |word| b', 'Bold'), 'a **|word|** b')
  assert.equal(press('a **|word|** b', 'Bold'), 'a |word| b')
  assert.equal(press('a |word| b', 'Italic'), 'a *|word|* b')
  assert.equal(press('a **|word|** b', 'Italic'), 'a ***|word|*** b')
})

test('a box is checked in the words, and nothing else changes', () => {
  const text = '# To do\n- [ ] one\n```\n- [ ] not a box\n```\n  * [x] two\n> - [ ] three'
  assert.equal(toggleTask(text, 0), text.replace('- [ ] one', '- [x] one'))
  assert.equal(toggleTask(text, 1), text.replace('[x] two', '[ ] two'))
  assert.equal(toggleTask(text, 2), text.replace('[ ] three', '[x] three'))
  assert.equal(toggleTask(text, 3), text)
})

test('tags are not colors, headings, links or code', () => {
  assert.deepEqual(tagsIn('# Head\n## Two\n#work and (#home/garden) #فكرة #2026 #q3'), ['work', 'home/garden', 'فكرة', 'q3'])
  assert.deepEqual(tagsIn('#fff #2a9d8f #123 canvas#item [[canvas#item]] C# `#no` https://a.example/#no [x](#no)\n```\n#no\n```'), [])
  assert.deepEqual(tagsIn('#face #add'), ['face', 'add'])
  assert.ok(hasTag('a #Work/meetings', 'work'))
  assert.ok(!hasTag('a #workshop', 'work'))
})

test('only words that read the same either way turn into Markdown by themselves', () => {
  for (const s of ['', 'Buy milk', 'two\nlines\n\nand more', 'my_file_name and 2 * 3 * 4', 'See [[other]] https://a.example/x_y_', '- not-a-list?'.slice(2), '{rate} a day']) assert.ok(plainLooking(s), s)
  for (const s of ['- a', '# a', '1. a', '> a', '**a**', 'an _a_ word', '*a*', 'a `b`', '==a==', '#tag', '```', '| a |', '---', 'a \\* b']) assert.ok(!plainLooking(s), s)
})

test('two who write in one note both keep what they wrote', () => {
  const base = '# Plan\n\n- [ ] one\n- [ ] two\n'
  // Apart from each other.
  assert.equal(merge(base, `${base}mine`, base.replace('[ ] one', '[x] one')), '# Plan\n\n- [x] one\n- [ ] two\nmine')
  // In one line, in different words.
  assert.equal(merge('the red fox', 'the red fox jumps', 'the quick red fox'), 'the quick red fox jumps')
  // In lines next to each other.
  assert.equal(merge('a\nb', 'A\nb', 'a\nB'), 'A\nB')
  // The same words changed two ways: both stay.
  assert.equal(merge('title\ncolor: red\nend', 'title\ncolor: blue\nend', 'title\ncolor: green\nend'), 'title\ncolor: blue\ncolor: green\nend')
  // Both write at the end.
  assert.equal(merge('a', 'a\nmine', 'a\ntheirs'), 'a\nmine\ntheirs')
  assert.equal(merge('', 'mine', 'theirs'), 'mine\ntheirs')
  assert.equal(merge('a', 'a', 'b'), 'b')
  assert.equal(merge('a', 'b', 'a'), 'b')
  assert.equal(merge('a', 'b', 'b'), 'b')
})

test('a title is the first big heading, and copying says it', () => {
  assert.equal(titleIn('# Monday\nwords'), 'Monday')
  assert.equal(titleIn('## Not this'), undefined)
  assert.equal(asMarkdown({ title: 'T', text: 'words' }), '# T\n\nwords')
  assert.equal(asMarkdown({ title: 'T', text: '# Own\nwords' }), '# Own\nwords')
})

const open = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-notes-')))

test('saving over an older version keeps both, and one sitting is one step to undo', () => {
  const store = open()
  const b = store.get('demo', 'main', true)
  b.apply([{ op: 'add', item: { id: 'n', type: 'note', text: 'one' } }], 'user')
  saveText(b, 'n', 'one two', 'one')
  saveText(b, 'n', 'one two three', 'one two')
  assert.equal(b.snap.doc.items[0].md, true)
  b.undo()
  assert.equal(b.snap.doc.items[0].text, 'one')
  b.apply([{ op: 'set', id: 'n', props: { text: 'one\nfrom an agent' } }], 'user')
  assert.equal(saveText(b, 'n', 'mine first: one', 'one').text, 'mine first: one\nfrom an agent')
})

test('a note from before keeps its words as they are when it is saved', () => {
  const b = open().get('demo', 'main', true)
  b.apply([{ op: 'add', item: { id: 'n', type: 'note', text: '- old **words**' } }], 'user')
  saveText(b, 'n', '- old **words** more', '- old **words**')
  assert.equal(b.snap.doc.items[0].md, undefined)
  assert.equal(linkName(b.snap.doc.items[0]), '- old words more')
  assert.equal(linkName({ ...b.snap.doc.items[0], md: true, text: '- [ ] ==buy== milk' }), 'buy milk')
})

test("today's note is made once, in a column for its weekday and a row for its week", () => {
  const store = open()
  const first = today(store, 'demo', '2026-12-29')
  assert.deepEqual([first.canvas, first.id, first.made], ['daily-notes', 'day-2026-12-29', true])
  assert.equal(today(store, 'demo', '2026-12-29').made, false)
  today(store, 'demo', '2026-12-31')
  today(store, 'demo', '2027-01-04')
  const [tue, thu, mon] = store.get('demo', 'daily-notes').snap.doc.items
  assert.equal(tue.text!.split('\n')[0], '# Tuesday 29 December')
  assert.deepEqual([tue.x, thu.x, mon.x], [400, 1200, 0])
  assert.equal(thu.y, tue.y)
  assert.ok(mon.y > tue.y + tue.h)
  assert.equal(store.resolve('demo', 'main', '2026-12-29')?.id, 'day-2026-12-29')
  assert.throws(() => today(store, 'demo', 'tomorrow'))
})

test('a tag finds everything that has it, on every canvas', () => {
  const store = open()
  store.get('demo', 'a', true).apply([{ op: 'add', item: { id: 'one', type: 'note', text: 'One #work' } }], 'user')
  store.get('demo', 'b', true).apply([{ op: 'add', item: { id: 'two', type: 'note', text: 'Two #Work/meetings' } }, { op: 'add', item: { id: 'no', type: 'note', text: '#workshop' } }], 'user')
  assert.deepEqual(tagged(store.all(), 'work', 'demo').map((f) => f.id), ['one', 'two'])
})
