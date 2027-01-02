// The chat, used like a person would, in a real browser, with a stand-in for the agent program.
// npm run build && npm run test:web   It makes its own server and folder, and never touches real canvases.
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import puppeteer, { type Browser, type KeyInput, type Page } from 'puppeteer-core'
import { findChrome } from '../../src/shot.ts'
import type { Doc } from '../../src/types.ts'

const root = path.join(import.meta.dirname, '../..')
const slow = process.env.CI ? 3 : 1 // the computers there are busy
const pictures = path.join(os.tmpdir(), 'skitter-web-tests') // of what went wrong

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-chat-web-'))
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-fake-'))
let port = 0
let app: ChildProcess
let browser: Browser
let page: Page
const errors: string[] = []

/** Tries again until it holds. The last reason it did not is the one you see. */
async function soon<T>(check: () => T | Promise<T>, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms * slow; ; await new Promise((r) => setTimeout(r, 25))) {
    try {
      return await check()
    } catch (e) {
      if (Date.now() > end) throw e
    }
  }
}
const saved = (): Doc => JSON.parse(fs.readFileSync(path.join(dir, 'web/chat/canvas.json'), 'utf8'))
const texts = () => saved().items.map((i) => i.text)

async function visit(width = 1280, height = 800, touch = false) {
  const p = await (await browser.createBrowserContext()).newPage()
  p.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e)))
  if (+(process.env.SKITTER_THROTTLE ?? 1) > 1) await p.emulateCPUThrottling(+process.env.SKITTER_THROTTLE!)
  p.setDefaultTimeout(8000 * slow)
  await p.setViewport({ width, height, hasTouch: touch, isMobile: touch })
  await p.emulateFocusedPage(true)
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await p.goto(`http://localhost:${port}/#web/chat`)
  await p.waitForSelector('#ask')
  return p
}
const all = (sel: string) => page.$$eval(sel, (els) => els.map((e) => e.textContent!.trim()))
/** The last thing matching says this. */
const says = (sel: string, want: string | RegExp) => soon(async () => {
  const now = (await all(sel)).at(-1) ?? ''
  typeof want === 'string' ? assert.equal(now, want) : assert.match(now, want)
})
const click = async (sel: string, n = -1) => {
  await page.waitForSelector(sel)
  const els = await page.$$(sel)
  await els.at(n)!.click()
}
const press = async (keys: string) => {
  const [key, ...held] = keys.split(' ').reverse() as KeyInput[]
  for (const k of held) await page.keyboard.down(k)
  await page.keyboard.press(key)
  for (const k of held) await page.keyboard.up(k)
}
const write = async (text: string, keys = 'Enter') => {
  await page.focus('#ask')
  await page.keyboard.type(text)
  await press(keys)
}
/** How the next message is answered: '3' ways, or 'plan'. */
const how = async (h: string) => (await click('.compose .how'), await click(`.chat-pop [data-how="${h}"]`))
const idle = () => page.waitForSelector('.compose .stop', { hidden: true })
const reply = '.msg.agent .md'

before(async () => {
  assert.ok(fs.existsSync(path.join(root, 'dist/index.html')), 'Run npm run build first')
  const executablePath = findChrome()
  assert.ok(executablePath, 'This needs Chrome, Chromium or Edge. Set SKITTER_CHROME to its path')
  const s = net.createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  port = (s.address() as net.AddressInfo).port
  s.close()
  await once(s, 'close')
  // No real agent may ever be started from here.
  const agents = Object.fromEntries(['claude', 'codex', 'opencode'].map((n) => [`SKITTER_${n.toUpperCase()}`, path.join(root, `test/agents/${n}.mjs`)]))
  app = spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, ...agents, SKITTER_PORT: String(port), SKITTER_DIR: dir, SKITTER_FAKE_DIR: fake, SKITTER_FAKE_MS: '100' }, stdio: ['ignore', 'ignore', 'inherit'] })
  await soon(async () => assert.ok(await fetch(`http://localhost:${port}/api/health`).then((r) => r.ok, () => false), 'Skitter did not start'), 20_000)
  const r = await fetch(`http://localhost:${port}/api/create`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ project: 'web', canvas: 'chat' }) })
  assert.ok(r.ok)
  browser = await puppeteer.launch({ executablePath, args: process.env.CI ? ['--no-sandbox'] : [] })
})
after(async () => {
  await browser?.close()
  if (app && app.exitCode === null) app.kill(), await once(app, 'exit')
  for (const d of [dir, fake]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

describe('the chat', () => {
  const step = (name: string, run: () => Promise<void>) => it(name, async () => {
    try {
      await run()
      assert.deepEqual(errors, [])
    } catch (e) {
      fs.mkdirSync(pictures, { recursive: true })
      const at = path.join(pictures, `chat-${name.replace(/\W+/g, '-')}.png`)
      await page?.screenshot({ path: at as `${string}.png` })
      throw new Error(`${(e as Error).message}\nPicture: ${at}`, { cause: e })
    }
  })

  step('sends, and shows HTML in a reply as words', async () => {
    page = await visit()
    const place = () => page.evaluate(() => {
      const pan = document.querySelector('.pan') as HTMLElement
      const x = Number(/translate\(([-\d.]+)px/.exec(pan.style.transform)?.[1] ?? NaN)
      return { x, w: document.querySelector('.stage')!.getBoundingClientRect().width, dock: !!document.querySelector('.dock') }
    })
    const before = await place()
    await page.keyboard.press('Slash')
    await page.waitForSelector('.dock')
    await soon(async () => assert.equal(await page.evaluate(() => document.activeElement?.id), 'ask'))
    const open = await place()
    assert.ok(Math.abs(open.x - before.x) < 1.5, `the canvas moved from ${before.x} to ${open.x}`)
    assert.ok(before.w - open.w > 100, `the stage did not make room: ${before.w} to ${open.w}`)
    await page.keyboard.press('Escape')
    await page.waitForSelector('.dock', { hidden: true })
    const shut = await place()
    assert.ok(Math.abs(shut.x - before.x) < 1.5, `the canvas did not come back: ${before.x} to ${shut.x}`)
    assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('stage')))
    await click('[aria-label="Open chat"]')
    await write('hello')
    await says(reply, 'ok: hello')
    await idle()
    const [send, box] = await page.evaluate(() => ['.dock .send', '.dock .composer'].map((s) => document.querySelector(s)!.getBoundingClientRect().right))
    assert.ok(send <= box, `the button to send is cut off: ${send} of ${box}`)
    await write('<img src=x onerror="window.ran=1">')
    await says(reply, /^ok: <img/)
    assert.equal(await page.evaluate(() => (window as { ran?: number }).ran), undefined)
    await idle()
  })

  step('is one box: it keeps the cursor and the words between the bar and the panel', async () => {
    await press('Escape')
    await page.waitForSelector('.bar-chat')
    await page.focus('#ask')
    await page.keyboard.type('on my way')
    await page.evaluate(() => ((window as { box?: Element }).box = document.activeElement!))
    const same = () => page.evaluate(() => [(window as { box?: Element }).box === document.activeElement, (document.activeElement as HTMLTextAreaElement).value, document.querySelectorAll('.dock-ghost').length])
    await click('[aria-label="Open chat"]')
    await page.waitForSelector('.dock')
    await soon(async () => assert.deepEqual(await same(), [true, 'on my way', 0]))
    await press('Escape')
    await page.waitForSelector('.bar-chat')
    await page.focus('#ask')
    await page.evaluate(() => (document.activeElement as HTMLTextAreaElement).select())
    await press('Backspace')
    // What was read in the panel does not come back on the bar, and at rest the bar is one line.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await soon(async () => assert.ok(await page.$eval('.bar-chat', (e) => e.getBoundingClientRect().height) < 52))
    await click('[aria-label="Open chat"]')
    await page.waitForSelector('.dock')
  })

  step('stays where you scrolled while a reply is still coming', async () => {
    await click('[aria-label="New thread"]')
    await write('slow')
    await page.waitForSelector('.compose .stop')
    await page.$eval('.msgs .inner', (e) => ((e as HTMLElement).style.minHeight = '4000px'))
    const box = await page.$eval('.msgs', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + 30, y: r.y + 40 } })
    await page.mouse.move(box.x, box.y)
    await page.mouse.wheel({ deltaY: -240 })
    await page.$eval('.msgs', (e) => ((e as HTMLElement).scrollTop = 0))
    await new Promise((r) => setTimeout(r, 350))
    const gap = await page.$eval('.msgs', (e) => e.scrollHeight - e.scrollTop - e.clientHeight)
    assert.ok(gap > 40, `the reply pulled the list back to the end (${gap})`)
    await click('.compose .stop')
    await idle()
  })

  step('keeps what was not sent through a reload', async () => {
    await page.focus('#ask')
    await page.keyboard.type('half a thought')
    await page.reload()
    await page.waitForSelector('#ask')
    await soon(async () => assert.equal(await page.$eval('#ask', (e) => (e as HTMLTextAreaElement).value), 'half a thought'))
    await page.focus('#ask')
    await page.evaluate(() => (document.activeElement as HTMLTextAreaElement).select()) // Ctrl+A does not do this on a Mac
    await press('Backspace')
  })

  step('queues, lets a waiting message be changed, stops, and holds it until sent', async () => {
    await write('slow one')
    await page.waitForSelector('.compose .stop')
    await write('next thing')
    await says('.queue li p', 'next thing')
    await click('[aria-label="Edit waiting message"]')
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Edit waiting message' && document.activeElement.tagName === 'TEXTAREA')
    await page.keyboard.type(' changed')
    await press('Enter')
    await says('.queue li p', 'next thing changed')
    await click('.compose .stop')
    await says('.queue.held header b', 'Waiting for you')
    await says('.msg.agent .aside', 'Stopped')
    await click('.queue header .solid')
    await says(reply, 'ok: next thing changed')
    await idle()
  })

  step('says something in the middle of the work', async () => {
    await write('use tools')
    await page.waitForSelector('.compose .stop')
    await write('go left', 'Control Enter')
    await says(reply, 'Changed course: go left')
    await says('.msg.user .aside', 'Said while working')
    await idle()
  })

  step('edits a message in a copy of the canvas, uses it, and goes back', async () => {
    await page.$eval('.msg.user [aria-label="Edit"]', (e) => (e as HTMLElement).click())
    await page.waitForSelector('.edit textarea:focus')
    await page.evaluate(() => (document.activeElement as HTMLTextAreaElement).select()) // Ctrl+A does not do this on a Mac
    await page.keyboard.type('draw pear')
    await press('Enter')
    await says('.versions .version[aria-current]', 'Draw pear')
    await says(reply, 'Drew pear.')
    await idle()
    assert.ok(!texts().includes('pear'), 'the copy also drew on the original')
    await click('.versions .version', 0)
    await soon(async () => assert.ok((await all(reply)).includes('ok: next thing changed')))
    await click('.versions .version')
    await says(reply, 'Drew pear.')
    await click('.versions .solid')
    await soon(() => assert.ok(texts().includes('pear')))
    await page.waitForSelector('.versions', { hidden: true })
    await click('.split button')
    await soon(() => assert.ok(!texts().includes('pear')))
    await soon(async () => assert.ok((await all(reply)).includes('ok: next thing changed')))
    await click('.versions .version')
    await says(reply, 'Drew pear.')
    await click('[aria-label="Delete this version"]')
    await page.waitForSelector('.versions', { hidden: true })
    await soon(async () => assert.ok((await all(reply)).includes('ok: next thing changed')))
  })

  step('leaves the cursor in the box after a menu, also while the menu fades', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
    await how('3')
    await page.keyboard.type('straight on')
    await page.waitForSelector('.chat-pop', { hidden: true })
    await page.keyboard.type(' and more')
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLTextAreaElement).value), 'straight on and more')
    await page.evaluate(() => (document.activeElement as HTMLTextAreaElement).select())
    await press('Backspace')
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await how('1')
  })

  step('draws 3 ways in one thread, keeps one, and brings the others back', async () => {
    await click('[aria-label="New thread"]')
    await how('3')
    await write('draw way')
    await soon(async () => assert.equal((await page.$$('.ways .keep')).length, 3))
    await soon(async () => assert.equal((await page.$$('.way-tag')).length, 3))
    const ways = () => texts().filter((t) => t === 'way').length
    await soon(() => assert.equal(ways(), 3))
    await click('.way-tag button', 1)
    await soon(() => assert.equal(ways(), 1))
    await page.waitForSelector('.way-tag', { hidden: true })
    await click('.kept button')
    await soon(() => assert.equal(ways(), 3))
    await click('.ways .see', 0)
    await page.waitForSelector('.way-tag.on')
    await click('.ways .keep', 0)
    await soon(() => assert.equal(ways(), 1))
    await write('recall')
    await says(reply, /draw way/)
    await idle()
  })

  step('shows a plan first, takes a new card, and makes the parts on Go', async () => {
    await click('[aria-label="New thread"]')
    await how('plan')
    await write('parts Uno Dos Tres')
    await page.waitForSelector('.plan-tag')
    assert.equal((await page.$$('.plan-n')).length, 3)
    await click('.plan-add')
    await soon(async () => assert.equal((await page.$$('.plan-n')).length, 4))
    await page.waitForSelector('[contenteditable], .item textarea')
    await page.keyboard.press('Escape')
    await click('.plan-row .solid')
    await soon(() => assert.ok(texts().includes('made Uno')))
    await click('[aria-label="Stop"]')
    await idle()
    await says('.plan-row b', /left/)
    await click('.plan-tag button:last-child')
    await idle()
    await soon(() => assert.deepEqual(['Uno', 'Dos', 'Tres', 'New part'].filter((t) => texts().includes(`made ${t}`)).length, 4))
    await page.waitForSelector('.plan-row', { hidden: true })
    await soon(async () => assert.equal((await page.$$('.plan-n')).length, 0))
  })

  step('undoes what an older reply drew, and keeps the newer', async () => {
    await click('[aria-label="New thread"]')
    await write('draw alpha')
    await says(reply, 'Drew alpha.')
    await idle()
    await write('draw beta')
    await says(reply, 'Drew beta.')
    await idle()
    await soon(() => assert.ok(texts().includes('alpha') && texts().includes('beta')))
    await soon(async () => assert.equal((await page.$$('.receipt .undo')).length, 2))
    await page.$eval('.receipt .undo', (e) => (e as HTMLElement).click())
    await soon(() => assert.deepEqual([texts().includes('alpha'), texts().includes('beta')], [false, true]))
    await says('.receipt.gone small', 'Taken back')
  })

  step('cuts long words of earlier messages, and a link in them still works', async () => {
    await click('[aria-label="New thread"]')
    await write(`go to **beta** ${`${'long'.repeat(20)} `.repeat(9)}end`) // the stand-in takes its time for each word
    await says(reply, /end$/)
    await idle()
    await write('short')
    await says(reply, 'ok: short')
    await idle()
    assert.equal(await page.$('.msg.agent .fold.cut'), null) // seen whole, so it stays whole
    const title = await page.$eval('.dock .title span', (e) => e.textContent)
    await click('[aria-label="New thread"]')
    await click('.dock .title')
    await page.locator(`.threads .row ::-p-text(${title})`).click()
    await page.waitForSelector('.msg.agent .fold.cut')
    const pan = () => page.$eval('.pan', (e) => (e as HTMLElement).style.transform)
    // An earlier step left the view at beta.
    const there = await pan()
    await page.mouse.move(400, 300)
    await page.mouse.wheel({ deltaY: 130 })
    await soon(async () => assert.notEqual(await pan(), there))
    const was = await pan()
    await page.locator('.msg.agent .fold .jump').click()
    await soon(async () => assert.notEqual(await pan(), was))
    // Opening it leaves what you read where it is, also at the end of the thread.
    const top = () => page.$eval('.msgs', (e) => Math.round(e.scrollTop))
    const stood = await top()
    await page.locator('.msg.agent .fold.cut > button').click()
    await page.waitForSelector('.msg.agent .fold.cut', { hidden: true })
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(await top(), stood, 'the thread scrolled away as the words opened')
  })

  step('asks before it changes what is there, and each change is kept or rejected', async () => {
    const at = (id: string) => saved().items.find((i) => i.id === id)
    await click('[aria-label="New thread"]')
    await write('draw kept')
    await says(reply, 'Drew kept.')
    await idle()
    await write('draw other')
    await says(reply, 'Drew other.')
    await idle()
    const other = saved().items.find((i) => i.text === 'other')!
    await click('.compose .how')
    await click('.careful')
    await page.waitForSelector('.careful[aria-checked="true"]')
    await press('Escape')
    await write(`edit ${JSON.stringify([{ id: 'kept', text: 'new words' }, { id: other.id, delete: true }])}`)
    await says(reply, 'Changed.')
    await idle()
    await says('.suggest-row b', '2 changes to your things')
    await soon(() => assert.deepEqual([at('kept')!.text, at(other.id)], ['new words', undefined]))
    // Holding the eye shows the old one.
    const eye = (await (await page.waitForSelector('.suggest-row .icon'))!.boundingBox())!
    await page.mouse.move(eye.x + 8, eye.y + 8)
    await page.mouse.down()
    await says('[data-id="kept"] .label', 'kept')
    await page.mouse.up()
    await says('[data-id="kept"] .label', 'new words')
    await click('.what')
    await click('[aria-label="Keep the change to new words"], [aria-label="Keep the change to kept"]')
    await says('.suggest-row b', '1 change to your things')
    await page.$$eval('.suggest-row button', (all) => (all.find((b) => b.textContent === 'Reject all') as HTMLElement).click())
    await page.waitForSelector('.suggest-row', { hidden: true })
    await soon(() => assert.deepEqual([at('kept')!.text, at(other.id)?.text], ['new words', 'other']))
    // One press turns it off again.
    await click('.compose [aria-label="Ask before changing my things"]')
    await page.waitForSelector('.compose [aria-label="Ask before changing my things"]', { hidden: true })
  })

  const paste = async () => {
    await page.focus('#ask')
    await page.evaluate(async () => {
      const c = document.createElement('canvas')
      c.width = 2400
      c.height = 1200
      c.getContext('2d')!.fillRect(100, 100, 900, 500)
      const data = new DataTransfer()
      data.items.add(new File([await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!)))], 'shot.png', { type: 'image/png' }))
      document.querySelector('#ask')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await page.waitForSelector('.thumbs li:not(.going) img')
  }
  step('takes a pasted picture to the agent', async () => {
    await paste()
    await write('look')
    await says(reply, 'ok: look (1 pictures)')
    // Made smaller on the way, and still there to see.
    await soon(async () => assert.equal(await page.$eval('.msg.user .pics img', (e) => (e as HTMLImageElement).naturalWidth), 1568))
    assert.ok(!saved().items.some((i) => i.type === 'image'), 'the picture also landed on the canvas')
  })

  step('takes the style of a picture with one press', async () => {
    await idle()
    await paste()
    await page.click('.quick ::-p-text(Use this style)')
    await soon(async () => assert.match(await page.$eval('.msg.agent:last-of-type, .msg.agent', () => [...document.querySelectorAll('.msg.agent')].at(-1)!.textContent!), /Take the look of this project.*\(1 pictures\)/s))
    assert.equal(await page.$('.thumbs'), null)
  })

  step('shows links as what they lead to, and pictures large', async () => {
    const put = (text: string) => page.$eval('#ask', (el, t) => {
      const data = new DataTransfer()
      data.setData('text/plain', t)
      if (el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))) document.execCommand('insertText', false, t)
    }, text)
    const doc = 'https://docs.google.com/document/d/abc123/edit'
    const post = 'https://x.com/ada/status/12345'
    // On its own it is a card, and the box stays free for words.
    await page.focus('#ask')
    await put(doc)
    await says('.composer .link-card b', 'Google Doc')
    assert.equal(await page.$eval('#ask', (e) => (e as HTMLTextAreaElement).value), '')
    await click('.composer .link-card button')
    await page.waitForSelector('.composer .link-card', { hidden: true })
    // In a sentence it stays where it is.
    await put(doc)
    await page.keyboard.type('compare it with ')
    await put(post)
    await soon(async () => assert.deepEqual(await all('.composer .link-card b'), ['Google Doc', 'Post by @ada']))
    await press('Enter')
    await says('.msg.user .said', 'compare it with Post by @ada')
    await says('.msg.user .link-card b', 'Google Doc')
    assert.equal(await page.$('.composer .link-card'), null)
    await says(reply, /compare it with Post by @ada/)
    await idle()
    const local = JSON.parse(fs.readFileSync(path.join(dir, 'web/chat/.local.json'), 'utf8')) as { chats: { msgs: { text: string }[] }[] }
    assert.ok(local.chats.some((c) => c.msgs.some((m) => m.text === `compare it with ${post}\n${doc}`)), 'the agent did not get the whole addresses')
    await click('.msg.user .pics button')
    await page.waitForSelector('dialog.viewer[open] > img')
    await page.keyboard.press('Escape')
    await page.waitForSelector('dialog.viewer', { hidden: true })
    assert.ok(await page.$('.dock'), 'Esc closed the chat too')
  })
  step('answers a question of its agent from the chat', async () => {
    await idle()
    await write('ask me')
    await says(reply, /ask me/)
    await idle()
    const on = saved().items.find((i) => i.type !== 'mark')?.id
    assert.ok(on)
    const { chats } = JSON.parse(fs.readFileSync(path.join(dir, 'web/chat/.local.json'), 'utf8')) as { chats: { id: string; msgs: { text: string }[] }[] }
    const id = chats.find((c) => c.msgs.some((m) => m.text === 'ask me'))!.id
    const r = await fetch(`http://localhost:${port}/api/agent/edit`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': id }, body: JSON.stringify({ canvas: 'web/chat', ask: { on, text: 'Which one?', picks: ['Red', 'Blue'] } }) })
    assert.match(await r.text(), /End your turn now/)
    await click('.ask-row .picks button')
    await says('.msg.user .said', 'Which one?Blue')
    await page.waitForSelector('.ask-row', { hidden: true })
    await idle()
  })

  step('gives a note to a worker, runs it, and runs it again when the note changed', async () => {
    await idle()
    const post = (what: string, d: object) => fetch(`http://localhost:${port}/api/${what}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ project: 'web', canvas: 'jobs', ...d }) })
    const ops = (list: object[]) => post('ops', { ops: list })
    const saved = (): Doc => JSON.parse(fs.readFileSync(path.join(dir, 'web/jobs/canvas.json'), 'utf8'))
    const item = (id: string) => saved().items.find((i) => i.id === id)
    await post('create', {})
    await ops([{ op: 'add', item: { type: 'note', id: 'source', text: 'Plums', x: 0, y: 0, w: 220, h: 140 } }])
    await page.goto(`http://localhost:${port}/#web/jobs`)
    await page.waitForSelector('[data-id="source"]')
    await page.click('[data-id="source"]')
    await page.waitForSelector('.frame')
    await press('w')
    await page.waitForSelector('.item [contenteditable]')
    await page.keyboard.type('draw plum')
    await press('Escape')
    await soon(() => assert.equal(item('worker')?.text, 'draw plum'))
    assert.ok(saved().arrows.some((a) => a.from === 'source' && a.to === 'worker'))
    const foot = '[data-worker="worker"]'
    await page.waitForSelector(`${foot} .run:not(:disabled)`)
    // With the mouse, as a person does. A click from code also works on a button that something covers.
    await page.locator(`${foot} .run`).click()
    await page.waitForSelector(`${foot}.is-done`)
    assert.ok(item('plum'), 'nothing was drawn')
    assert.match(await page.$eval(`${foot} .say`, (e) => e.textContent!), /Made one thing/)
    await ops([{ op: 'set', id: 'source', props: { text: 'Peaches' } }])
    await page.waitForSelector(`${foot}.is-old`)
    // Its thread opens from the worker, and is not in the list.
    await page.locator(`${foot} .more`).click()
    await page.waitForSelector('.menu')
    await press('Escape')
    await page.locator(`${foot} button.say`).click()
    await says('.msg.user .said', 'draw plum')
    // The button of the last one says that both go, and one press does it.
    await ops([{ op: 'add', item: { type: 'shape', card: true, job: {}, id: 'next', text: 'draw pear', x: 0, y: 400, w: 300, h: 110 } }, { op: 'arrow', arrow: { from: 'worker', to: 'next' } }])
    await page.goto(`http://localhost:${port}/#web/jobs`)
    await page.reload()
    await page.waitForFunction(() => document.querySelector('[data-worker="next"] .run')?.textContent === 'Run both')
    await page.locator('[data-worker="next"] .run').click()
    await page.waitForSelector('[data-worker="next"].is-done')
    await page.waitForSelector(`${foot}.is-done`)
    assert.ok(item('pear'), 'nothing was drawn')
  })

  step('works on a phone', async () => {
    await page.browserContext().close()
    page = await visit(390, 780, true)
    await page.keyboard.press('Slash')
    await page.waitForSelector('.dock')
    const sheet = await page.$eval('.dock', (e) => { const r = e.getBoundingClientRect(); return { width: r.width, height: r.height } })
    assert.ok(sheet.width >= 380 && sheet.height >= 700, `the chat is not a full sheet: ${sheet.width}×${sheet.height}`)
    await page.keyboard.press('Escape')
    await page.waitForSelector('.dock', { hidden: true })
    // Going to a thing puts the sheet away, which would lie over it.
    await write('draw phone')
    await page.waitForSelector('.answer .go')
    await click('[aria-label="Open chat"]')
    await click('.receipt .see')
    await page.waitForSelector('.dock', { hidden: true })
    await write('from a phone', 'Enter')
    await says('.answer p', 'ok: from a phone')
    await page.focus('#ask')
    await page.keyboard.type('x')
    await page.waitForSelector('.bar-chat .send:not(:disabled)')
    const [send, bar] = await page.$$eval('.bar-chat .send, .bar-chat', (els) => els.sort((x) => (x.matches('.send') ? -1 : 1)).map((e) => e.getBoundingClientRect().right))
    assert.ok(send <= bar, `Send hangs out of the bar: ${send} past ${bar}`)
    await page.keyboard.press('Backspace')
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    const sizes = await page.$$eval('.bar-chat button', (els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.width, r.height]))
    assert.ok(sizes.every(([w, h]) => w >= 44 && h >= 44), `a button is too small for a finger: ${JSON.stringify(sizes)}`)
    const box = await page.$eval('.bar-chat', (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, height: r.height } })
    assert.ok(box.left >= 0 && box.right <= 390 && box.height <= 780 * 0.4 + 1, JSON.stringify(box))
  })

  step('makes a sketch real, and the same screen again with a note', async () => {
    await fetch(`http://localhost:${port}/api/create`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ project: 'web', canvas: 'sketch' }) })
    const r = await fetch(`http://localhost:${port}/api/ops`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ project: 'web', canvas: 'sketch', ops: [
      { op: 'add', item: { id: 'head', type: 'shape', shape: 'rect', text: 'Sign in', x: 0, y: 0, w: 300, h: 60 } },
      { op: 'add', item: { id: 'go', type: 'shape', shape: 'round', text: 'Go', x: 0, y: 90, w: 300, h: 60 } },
      { op: 'add', item: { id: 'say', type: 'note', text: 'Make the button blue', x: 340, y: 0, w: 200, h: 120 } },
    ] }) })
    assert.ok(r.ok)
    page = await visit()
    await page.goto(`http://localhost:${port}/#web/sketch`)
    await page.waitForSelector('[data-id="go"]')
    const sketch = (): Doc => JSON.parse(fs.readFileSync(path.join(dir, 'web/sketch/canvas.json'), 'utf8'))
    const pick = async (...ids: string[]) => {
      await press('Escape')
      await page.keyboard.down('Shift')
      for (const id of ids) await page.click(`[data-id="${id}"]`, { offset: { x: 8, y: 8 } })
      await page.keyboard.up('Shift')
    }
    const button = () => page.$$eval('.ui.bar button', (all) => all.map((b) => b.textContent).filter((t) => t === 'Make it real').length)
    await pick('head')
    assert.equal(await button(), 0)
    // The chat stays open beside the canvas, to read along.
    await click('[aria-label="Open chat"]')
    await page.waitForFunction(() => document.activeElement?.id === 'ask')
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await pick('head', 'go')
    await page.locator('.ui.bar button ::-p-text(Make it real)').click()
    await page.locator('.menu button ::-p-text(A working screen)').click()
    await says(reply, 'Made it from 1 picture.')
    await says('.msg.user', /Make this real/)
    await soon(() => {
      const doc = sketch()
      assert.equal(doc.items.filter((i) => i.type === 'html').length, 1)
      assert.ok(doc.arrows.some((a) => a.to === 'screen' && ['head', 'go'].includes(a.from as string)), JSON.stringify(doc.arrows))
    })
    await idle()
    await page.waitForSelector('[data-id="screen"]')
    await pick('screen', 'say')
    await page.locator('.ui.bar button ::-p-text(Make it real)').click()
    await says(reply, 'Made it from 1 picture.')
    await soon(() => assert.match(fs.readFileSync(path.join(dir, 'web/sketch/screen.html'), 'utf8'), /Made again/))
    assert.equal(sketch().items.filter((i) => i.type === 'html').length, 1)
    assert.equal(sketch().arrows.length, 1)
    await idle()
    const left = (...ids: string[]) => soon(() => assert.deepEqual(sketch().items.map((i) => i.id).sort(), ids))
    await page.locator('.msg.agent.last ::-p-text(Remove the sketch)').click()
    await left('say', 'screen')
    await page.waitForSelector('.msg.agent .other ::-p-text(Remove the sketch)', { hidden: true })
    await page.locator('.toast button ::-p-text(Undo)').click()
    await left('go', 'head', 'say', 'screen')
    // The whole drawing with its arrow, by key.
    await page.waitForSelector('[data-id="go"]')
    await page.click('.stage', { offset: { x: 500, y: 745 } })
    await press('Control a')
    await press('Delete')
    await left()
    // The same sketch as shapes, without a frame.
    await press('Control z')
    await left('go', 'head', 'say', 'screen')
    await page.waitForSelector('[data-id="go"]')
    await fetch(`http://localhost:${port}/api/ops`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ project: 'web', canvas: 'sketch', ops: [{ op: 'del', ids: ['screen', 'say'] }] }) })
    await page.waitForSelector('[data-id="screen"]', { hidden: true })
    await press('Control a')
    await page.locator('.ui.bar button ::-p-text(Make it real)').click()
    await page.locator('.menu button ::-p-text(A drawing you can edit)').click()
    await soon(() => assert.deepEqual(['ink', 'section', 'text', 'html'].map((k) => sketch().items.filter((i) => i.type === k).length), [2, 1, 1, 0]))
    await idle()
    await page.locator('.msg.agent.last ::-p-text(Remove the sketch)').click()
    await soon(() => assert.ok(!sketch().items.some((i) => i.id === 'head' || i.id === 'go')))
    assert.ok(sketch().items.some((i) => i.type === 'section' && i.title === 'Clean'))
  })
})
