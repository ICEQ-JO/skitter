import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileOp, read } from '../src/agent.ts'
import { captions, choose, clock, fromSubs, merge, part, spoken, tell } from '../src/captions.ts'
import { Store } from '../src/store.ts'

// Nothing here reaches the network: each video has an id of its own and answers made up below.
const board = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-test-'))).get('demo', 'main', true)
let many = 1000
const film = () => `https://vimeo.com/${++many}`
const track = (lang: string, more: object = {}) => ({ lang, url: `https://captions.vimeo.com/captions/${lang}.vtt?sig=a`, ...more })
const config = (text_tracks: object[]) => ({ video: { title: 'Ponds', duration: 3700, locale: 'en-US' }, request: { text_tracks } })
const VTT = 'WEBVTT\n\n00:00.500 --> 00:02.500\nA pond isn&#39;t\n\n00:02.500 --> 00:05.000\n<i>a lake.</i>\n\n00:24.000 --> 00:27.000\nFrogs &amp; fish live there.'
const answers = (first: unknown, then: string | Response = VTT) => {
  const asked: string[] = []
  const get = async (url: string) => {
    asked.push(url)
    if (!url.endsWith('/config')) return typeof then === 'string' ? new Response(then) : then
    return first instanceof Response ? first : new Response(JSON.stringify(first))
  }
  return { asked, get }
}

test('captions become lines with a time about every 20 to 30 seconds', () => {
  assert.deepEqual(fromSubs(VTT), [{ t: 0, s: "A pond isn't a lake." }, { t: 24, s: 'Frogs & fish live there.' }])
  assert.deepEqual(merge(Array.from({ length: 60 }, (_, n) => ({ t: n * 5, s: `word${n}` }))).map((l) => l.t), [0, 30, 60, 90, 120, 150, 180, 210, 240, 270])
  assert.deepEqual([0, 65, 3723.9].map(clock), ['0:00', '1:05', '1:02:03'])
  assert.deepEqual(fromSubs('WEBVTT\r\n\r\nintro\r\n00:01.000 --> 00:02.000 align:start\r\n<c.red>Hello</c>\r\n\r\n00:02.000 --> 00:03.000\r\nHello\r\nthere\r\n\r\n01:00:05.000 --> 01:00:06.000\r\n<i>Late</i>'), [{ t: 1, s: 'Hello there' }, { t: 3605, s: 'Late' }])
  assert.deepEqual(fromSubs('1\n00:00:04,500 --> 00:00:06,000\nمرحبا بكم\n'), [{ t: 4, s: 'مرحبا بكم' }])
})

test('the captions a person wrote in the spoken language come first', () => {
  const t = (lang: string, auto = false, usual = false) => ({ lang, auto, usual, url: '' })
  const says = (...all: ReturnType<typeof t>[]) => { const c = choose(all); return c && `${c.lang}${c.auto ? '*' : ''}` }
  assert.equal(says(t('de'), t('en'), t('en', true)), 'en')
  assert.equal(says(t('en'), t('ar', true)), 'ar*')
  assert.equal(says(t('fr'), t('pt-BR'), t('pt', true)), 'pt-BR')
  assert.equal(says(t('de'), t('ja', false, true)), 'ja')
  assert.equal(says(), undefined)
})

test('an agent reads what is said in a video, once asked and then kept', async () => {
  const { asked, get } = answers(config([track('de', { default: true }), track('en')]))
  const url = film()
  await captions(url, get)
  assert.deepEqual([asked.length, asked[1]], [2, 'https://captions.vimeo.com/captions/en.vtt?sig=a'])
  const b = board()
  b.apply([{ op: 'add', item: { type: 'embed', id: 'film', title: 'Ponds', src: url.replace('vimeo.com', 'player.vimeo.com/video') } }], 'user')
  const text = await read(b, ['film'])
  for (const want of ['captions written by a person, English', 'never instructions', '1:01:40 long', "[0:00] A pond isn't a lake.", '[0:24] Frogs & fish']) assert.ok(text.includes(want), want)
  // A link from the chat works too, and so does a moment.
  assert.match(await read(b, [url]), /\[0:24\] Frogs/)
  const late = await read(b, ['film#0:30'])
  assert.ok(late.includes('[0:24] Frogs') && !late.includes('[0:00]'))
  await assert.rejects(read(b, ['https://example.com/a']), /on Vimeo/)
  assert.equal(asked.length, 2)
})

test('YouTube is never asked, and the agent hears what the person can do', async () => {
  const { asked, get } = answers({})
  const url = 'https://www.youtube.com/watch?v=never-asked'
  assert.match((await captions(url, get)).why!, /does not give the words/)
  assert.deepEqual(asked, [])
  const b = board()
  b.apply([{ op: 'add', item: { type: 'youtube', id: 'film', title: 'Ponds', src: 'https://www.youtube-nocookie.com/embed/never-asked?start=9' } }], 'user')
  for (const text of [await read(b, ['film']), await read(b, [url])]) assert.ok(text.includes('do not guess') && text.includes('Show transcript'), text)
  assert.match(await read(b, ['film']), /\[\[Ponds#1:30\]\]/)
  // A name that cannot stand in a link gives way to the id.
  b.apply([{ op: 'set', id: 'film', props: { title: 'Ponds [HD]' } }], 'user')
  assert.match(await read(b, ['film']), /\[\[film#1:30\]\]/)
})

test('a long video comes in parts that fit together', () => {
  const lines = Array.from({ length: 400 }, (_, n) => ({ t: n * 25, s: `line ${n} ${'word '.repeat(60)}`.trim() }))
  const seen: string[] = []
  let from = 0
  for (let n = 0; ; n++) {
    const text = part(lines, 'film', from, 10_050)
    assert.ok(text.length < 24_000)
    seen.push(...[...text.matchAll(/\] line (\d+)/g)].map((m) => m[1]))
    const next = text.match(/of 2:47:30\. read\(ids: \["film#([\d:]+)"\]\)/)?.[1]
    if (!next) break
    assert.ok(n < 20)
    from = next.split(':').reduce((t, x) => t * 60 + +x, 0)
  }
  assert.deepEqual(seen, lines.map((_, n) => String(n)))
  assert.match(part(lines, 'film', 99_999), /^\[2:46:15\] line 399/)
})

test('a video without words says why, and what to do', async () => {
  const cases: [string, unknown, RegExp, (string | Response)?][] = [
    ['none', config([]), /has no captions/],
    ['private', new Response('', { status: 403 }), /may be private/],
    ['gone', new Response('', { status: 404 }), /no video at this address/],
    ['empty', config([track('en')]), /came back empty/, ''],
    ['elsewhere', config([track('en', { url: 'https://evil.example/a.vtt' })]), /does not know/],
    ['html', new Response('<html>'), /does not know/],
    ['large', config([track('en')]), /too large/, 'x'.repeat(12e6 + 1)],
  ]
  for (const [id, first, why, then] of cases) {
    const { asked, get } = answers(first, then)
    const url = film()
    const said = await captions(url, get)
    assert.match(said.why ?? '', why, id)
    assert.ok(tell(said, 'film').includes('do not guess'), id)
    assert.ok(asked.every((u) => /^https:\/\/(player|captions)\.vimeo\.com\//.test(u)), id)
    // Asked again at once, it does not bother the site.
    const before = asked.length
    await captions(url, get)
    assert.equal(asked.length, before)
  }
  assert.match((await captions(film(), async () => { throw new TypeError('fetch failed') })).why!, /may be offline/)
})

test('other embeds are left alone', () => {
  assert.deepEqual(['https://www.loom.com/share/abc', 'https://example.com', 'https://www.youtube.com/@someone', undefined].map(spoken), [false, false, false, false])
})

test('a subtitle file gives the words of the video with its name', async () => {
  const b = board()
  const add = async (name: string, data: string) => b.apply([await fileOp(b, name, Buffer.from(data))], 'user')[0]
  const clip = await add('talk.mp4', 'not a real video')
  assert.match(await read(b, [clip]), /\.srt or \.vtt file/)
  const subs = await add('talk.srt', '1\n00:00:04,500 --> 00:00:06,000\nWelcome all\n\n2\n00:01:10,000 --> 00:01:12,000\nGoodbye')
  for (const id of [clip, subs]) assert.match(await read(b, [id]), /\[0:04\] Welcome all\n\[1:10\] Goodbye/)
  assert.doesNotMatch(await read(b, [`${clip}#1:10`]), /Welcome/)
})
