// Asking at the selection, with a real mouse and keyboard, and a stand-in for the agent program.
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
import type { Chat, Doc } from '../../src/types.ts'

const root = path.join(import.meta.dirname, '../..')
const slow = process.env.CI ? 3 : 1 // the computers there are busy
const pictures = path.join(os.tmpdir(), 'skitter-web-tests') // of what went wrong
const look = process.env.SKITTER_LOOK // a folder for pictures of how it looks
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-ask-web-'))
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-fake-'))
const servers: ChildProcess[] = []
let port = 0
let browser: Browser
let page: Page
const errors: string[] = []

async function soon<T>(check: () => T | Promise<T>, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms * slow; ; await new Promise((r) => setTimeout(r, 25))) {
    try {
      return await check()
    } catch (e) {
      if (Date.now() > end) throw e
    }
  }
}
async function serve(agents: Record<string, string>) {
  const s = net.createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  const port = (s.address() as net.AddressInfo).port
  s.close()
  await once(s, 'close')
  servers.push(spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, ...agents, SKITTER_PORT: String(port), SKITTER_DIR: dir, SKITTER_FAKE_DIR: fake, SKITTER_FAKE_MS: '100' }, stdio: ['ignore', 'ignore', 'inherit'] }))
  await soon(async () => assert.ok(await fetch(`http://localhost:${port}/api/health`).then((r) => r.ok, () => false), 'Skitter did not start'), 20_000)
  return port
}
const post = async (what: string, canvas: string, d: object = {}) => {
  const r = await fetch(`http://localhost:${port}/api/${what}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ project: 'ask', canvas, ...d }) })
  assert.ok(r.ok, `${what}: ${await r.text()}`)
}
const doc = (canvas: string): Doc => JSON.parse(fs.readFileSync(path.join(dir, `ask/${canvas}/canvas.json`), 'utf8'))
const chats = (canvas: string): Chat[] => JSON.parse(fs.readFileSync(path.join(dir, `ask/${canvas}/.local.json`), 'utf8')).chats
/** What was last said, in the thread that was used last. */
const heard = (canvas: string) => chats(canvas)[0].msgs.filter((m) => m.role === 'user').at(-1)!

/** Three boxes and an arrow, at a zoom of one with the middle of them in the middle. */
async function canvas(name: string, width = 1280, height = 800, touch = false, dark = false) {
  await post('create', name)
  const box = (id: string, x: number, y: number, text: string) => ({ op: 'add', item: { id, type: 'shape', shape: 'round', x, y, w: 180, h: 80, text } })
  await post('ops', name, { ops: [box('api', 0, 0, 'API gateway'), box('db', 320, 0, 'Database'), box('log', 160, 180, 'Logs'), { op: 'arrow', arrow: { from: 'api', to: 'db', label: 'asks' } }] })
  await page?.browserContext().close()
  page = await (await browser.createBrowserContext()).newPage()
  page.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e)))
  page.setDefaultTimeout(8000 * slow)
  await page.setViewport({ width, height, hasTouch: touch, isMobile: touch })
  await page.emulateFocusedPage(true)
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }])
  await page.goto(`http://localhost:${port}/#ask/${name}`)
  await page.waitForSelector('[data-id="log"]')
}
type Box = { x: number; y: number; w: number; h: number }
const at = (sel: string): Promise<Box> => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const over = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const says = (sel: string, want: RegExp) => soon(async () => assert.match((await page.$$eval(sel, (l) => l.map((e) => e.textContent!.trim()))).at(-1) ?? '', want))
const press = async (keys: string) => {
  const [key, ...held] = keys.split(' ').reverse() as KeyInput[]
  for (const k of held) await page.keyboard.down(k)
  await page.keyboard.press(key)
  for (const k of held) await page.keyboard.up(k)
}
const FIELD = '.ask-here textarea'
const click = (sel: string) => page.locator(sel).click()
const gone = (sel: string) => page.waitForSelector(sel, { hidden: true })
const pick = async (...ids: string[]) => {
  for (const [n, id] of ids.entries()) {
    if (n) await page.keyboard.down('Shift')
    await page.click(`[data-id="${id}"]`, { offset: { x: 12, y: 12 } })
    if (n) await page.keyboard.up('Shift')
  }
  await page.waitForSelector('.ui.bar')
}
const ready = () => page.waitForFunction((s) => document.activeElement === document.querySelector(s), {}, FIELD)
const typed = () => page.$eval(FIELD, (e) => (e as HTMLTextAreaElement).value)
const shot = async (name: string) => { if (look) await new Promise((r) => setTimeout(r, 350)), fs.mkdirSync(look, { recursive: true }), await page.screenshot({ path: path.join(look, `${name}.png`) as `${string}.png` }) }
/** In sight, and not under anything else: what the mouse would hit there belongs to it. */
const inReach = async (sel: string) => {
  const r = await at(sel)
  const size = page.viewport()!
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= size.width && r.y + r.h <= size.height, `${sel} is off the screen: ${JSON.stringify(r)}`)
  assert.ok(await page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [[0.05, 0.1], [0.95, 0.1], [0.5, 0.5], [0.05, 0.9], [0.95, 0.9]].every(([x, y]) => e.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y))) }), `${sel} is under something`)
  return r
}

before(async () => {
  assert.ok(fs.existsSync(path.join(root, 'dist/index.html')), 'Run npm run build first')
  const executablePath = findChrome()
  assert.ok(executablePath, 'This needs Chrome, Chromium or Edge. Set SKITTER_CHROME to its path')
  // No real agent may ever be started from here.
  port = await serve(Object.fromEntries(['claude', 'codex', 'opencode'].map((n) => [`SKITTER_${n.toUpperCase()}`, path.join(root, `test/agents/${n}.mjs`)])))
  browser = await puppeteer.launch({ executablePath, args: process.env.CI ? ['--no-sandbox'] : [] })
})
after(async () => {
  await browser?.close()
  for (const s of servers) if (s.exitCode === null) s.kill(), await once(s, 'exit')
  for (const d of [dir, fake]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

describe('asking at the selection', () => {
  const step = (name: string, run: () => Promise<void>) => it(name, async () => {
    try {
      await run()
      assert.deepEqual(errors, [])
    } catch (e) {
      fs.mkdirSync(pictures, { recursive: true })
      const at = path.join(pictures, `ask-${name.replace(/\W+/g, '-')}.png`)
      await page?.screenshot({ path: at as `${string}.png` })
      throw new Error(`${(e as Error).message}\nPicture: ${at}`, { cause: e })
    }
  })

  step('asks from the toolbar, shows the answer there, and undoes what it drew', async () => {
    await canvas('toolbar')
    await pick('api')
    await shot('light-1-toolbar')
    await new Promise((r) => setTimeout(r, 2600)) // after this long without a touch, the view follows agents
    const stood = await at('[data-id="api"]')
    await click('.ui.bar ::-p-text(Ask)')
    await ready()
    await gone('.ui.bar')
    assert.ok(!over(await inReach('.ask-here'), await at('[data-id="api"]')), 'the field covers what is selected')
    assert.equal(await page.$eval('.bar-chat', (e) => getComputedStyle(e).visibility), 'hidden')
    await shot('light-2-field')
    await page.keyboard.type('draw pear')
    await press('Shift Enter')
    await page.keyboard.type('please')
    // On a busy computer the answer can be there before one looks.
    await page.evaluate(() => {
      const see = () => document.querySelector('.asked.works') && ((window as { worked?: boolean }).worked = true)
      new MutationObserver(see).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
    })
    await press('Enter')
    await gone('.ask-here')
    await page.waitForFunction(() => (window as { worked?: boolean }).worked)
    await shot('light-3-working')
    assert.equal(await page.$('.dock'), null, 'the chat opened by itself')
    await says('.asked.done p', /^Drew pear\.$/)
    assert.deepEqual([heard('toolbar').text, heard('toolbar').about], ['draw pear\nplease', ['api']])
    assert.ok(!over(await inReach('.asked'), await at('[data-id="api"]')))
    assert.ok(!over(await at('.asked'), await at('.ui.bar')))
    assert.equal(await page.$('.answer'), null, 'the same answer also stands at the bottom')
    await shot('light-4-answer')
    await new Promise((r) => setTimeout(r, 1200))
    assert.deepEqual(await at('[data-id="api"]'), stood, 'the view went away from where it was asked')
    assert.ok(doc('toolbar').items.some((i) => i.text === 'pear'))
    await click('.asked ::-p-text(Undo)')
    await says('.asked p', /^Taken back$/)
    await soon(() => assert.ok(!doc('toolbar').items.some((i) => i.text === 'pear')))
    // The answer stays with what it is about, and the bar at the bottom has it when that is out of sight.
    const [line, box] = [await at('.asked'), await at('[data-id="api"]')]
    await page.mouse.move(640, 300)
    // Like a touchpad. A wheel would zoom.
    await page.mouse.wheel({ deltaX: 3, deltaY: 120 })
    await soon(async () => assert.ok((await at('[data-id="api"]')).y < box.y - 20))
    await soon(async () => { const [l, b] = [await at('.asked'), await at('[data-id="api"]')]; assert.ok(Math.abs(l.y - b.y - (line.y - box.y)) < 3) })
    for (let n = 0; n < 8; n++) await page.mouse.wheel({ deltaX: 3, deltaY: 300 })
    await page.waitForSelector('.answer')
  })

  step('asks by key about several things, and opens the thread in the chat', async () => {
    await canvas('several')
    await pick('api', 'db')
    await press('/')
    await ready()
    assert.equal(await typed(), '')
    assert.equal(await page.$eval('.ask-here', (e) => e.getAttribute('aria-label')), 'Ask about 2 things')
    for (const id of ['api', 'db']) assert.ok(!over(await at('.ask-here'), await at(`[data-id="${id}"]`)))
    // A link pasted on its own is a card here as in the chat, and is kept.
    await page.$eval(FIELD, (e) => { const d = new DataTransfer(); d.setData('text/plain', 'https://example.com/a'); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })) })
    await page.waitForSelector('.ask-here .link-cards')
    await press('Escape')
    await page.waitForSelector('.ui.bar .unsent')
    await press('/')
    await page.waitForSelector('.ask-here .link-cards')
    await shot('light-9-link')
    await click('.ask-here .link-cards button')
    await gone('.ask-here .link-cards')
    await page.keyboard.type('compare these')
    await press('Enter')
    await says('.asked.done p', /^ok: compare these$/)
    assert.deepEqual(heard('several').about, ['api', 'db'])
    await click('.asked [aria-label="Open in the chat"]')
    await page.waitForSelector('.dock')
    await says('.dock .msg.agent .md', /^ok: compare these$/)
    // With the chat open it is still asked at the selection, in the same thread.
    await click('.stage')
    await pick('log')
    await press('/')
    await ready()
    await page.waitForSelector('.dock')
    await page.keyboard.type('and this')
    await press('Enter')
    await says('.dock .msg.agent .md', /^ok: and this$/)
    await says('.asked.done p', /^ok: and this$/)
    assert.equal((await page.$$('.asked')).length, 1)
    // Nothing selected: the key is for the chat, as before.
    await press('Escape')
    await gone('.ui.bar')
    await press('/')
    await gone('.dock')
  })

  step('keeps the selection and the words on Esc, also through a reload', async () => {
    await canvas('draft')
    await pick('db')
    await press('/')
    await ready()
    const above = (await at('.ask-here')).y < (await at('[data-id="db"]')).y
    for (let n = 0; n < 9; n++) await press('Shift Enter')
    assert.equal((await at('.ask-here')).y < (await at('[data-id="db"]')).y, above, 'the field changed sides while writing')
    assert.ok(!over(await inReach('.ask-here'), await at('[data-id="db"]')), 'a long text covers what it is about')
    for (let n = 0; n < 9; n++) await press('Backspace')
    await page.keyboard.type('half a thought')
    await press('Escape')
    await gone('.ask-here')
    await page.waitForSelector('.ui.bar .unsent')
    assert.ok(await page.$('.item.on[data-id="db"]'))
    await page.reload()
    await page.waitForSelector('[data-id="log"]')
    await pick('api')
    await click('.ui.bar ::-p-text(Ask)')
    await ready()
    assert.equal(await typed(), 'half a thought')
    // Going on to another thing with words in the field takes them along. Without words it ends.
    await page.click('[data-id="log"]', { offset: { x: 12, y: 12 } })
    await page.waitForSelector('.item.on[data-id="log"]')
    await ready()
    assert.equal(await typed(), 'half a thought')
    // What was written goes along to the chat.
    await click('.ask-here [aria-label="Open chat"]')
    await page.waitForSelector('.dock')
    await soon(async () => assert.equal(await page.$eval('#ask', (e) => (e as HTMLTextAreaElement).value), 'half a thought'))
    await pick('api')
    await press('/')
    await ready()
    assert.equal(await typed(), '')
    await page.click('[data-id="db"]', { offset: { x: 12, y: 12 } })
    await gone('.ask-here')
    await page.waitForSelector('.ui.bar')
  })

  step('waits its turn when the agent is busy, can be changed, and stops', async () => {
    await canvas('busy')
    await pick('api')
    await press('/')
    await ready()
    await page.keyboard.type('slow one')
    await press('Enter')
    await page.waitForSelector('.asked.works')
    await pick('log')
    await press('/')
    await ready()
    await page.keyboard.type('then that')
    const side = (await at('.ask-here')).y < (await at('[data-id="log"]')).y
    for (const line of ['and', 'more', 'of', 'it']) await press('Shift Enter'), await page.keyboard.type(line)
    assert.equal((await at('.ask-here')).y < (await at('[data-id="log"]')).y, side, 'the field jumped while writing')
    assert.ok(!over(await inReach('.ask-here'), await at('[data-id="log"]')))
    await shot('light-5-busy-field')
    for (let n = 0; n < 'and more of it'.length + 1; n++) await press('Backspace')
    await press('Enter')
    await says('.asked.waits p', /^Next, when the agent is done$/)
    const [one, two] = await Promise.all([at('.asked.works'), at('.asked.waits')])
    assert.ok(!over(one, two), 'the two lines cover each other')
    assert.ok(!over(one, await at('[data-id="log"]')), 'a line covers what is selected')
    await shot('light-6-waiting')
    await click('.asked.waits ::-p-text(Change)')
    await ready()
    assert.equal(await typed(), 'then that')
    await gone('.asked.waits')
    await page.keyboard.type(' too')
    await press('Enter')
    await page.waitForSelector('.asked.waits')
    await click('.asked.works [aria-label="Stop"]')
    await says('.asked.held p', /^Waiting for you$/)
    await click('.asked.held ::-p-text(Send)')
    await soon(async () => assert.ok((await page.$$eval('.asked p', (l) => l.map((e) => e.textContent))).includes('ok: then that too')))
    assert.deepEqual(heard('busy').about, ['log'])
  })

  step('says what went wrong in plain words', async () => {
    await pick('db')
    await press('/')
    await ready()
    await page.keyboard.type('fail')
    await press('Enter')
    await says('.asked.bad p', /the model said no/)
    await click('.asked.bad [aria-label="Put away"]')
    await gone('.asked.bad')
  })

  step('asks about an arrow, and one press is enough', async () => {
    await canvas('arrow')
    await click('.arrow-label, [data-id="arrow-1"], .labels ::-p-text(asks)')
    await page.waitForSelector('.ui.bar')
    await press('/')
    await ready()
    assert.deepEqual(await page.$$eval('.ask-here .quick button', (l) => l.map((e) => e.textContent)), ['Explain'])
    await click('.ask-here .quick button')
    await says('.asked.done p', /^ok: Explain this to me/)
    assert.deepEqual(heard('arrow').about, [doc('arrow').arrows[0].id])
    // Agents know an arrow by its ends.
    assert.ok(fs.readdirSync(fake).some((f) => fs.readFileSync(path.join(fake, f), 'utf8').includes('Selected by the user: api > db')))
    // People see its ends too, and come back to it from the chat.
    await press('Escape')
    await click('.asked [aria-label="Read all in the chat"], .asked [aria-label="Open in the chat"]')
    await says('.dock .msg.user .on button', /^API gateway > Database$/)
    await gone('.ui.bar')
    await click('.dock .msg.user .on button')
    await page.waitForSelector('.ui.bar')
    await click('.dock [aria-label="Close chat"]')
    await gone('.dock')
  })

  step('takes Arabic from the right', async () => {
    await pick('api')
    await press('/')
    await ready()
    await page.keyboard.type('اجعل هذا أبسط')
    assert.equal(await page.$eval(FIELD, (e) => getComputedStyle(e).direction), 'rtl')
    await press('Enter')
    await says('.asked.done p', /اجعل هذا أبسط/)
  })

  step('makes a sketch real from the field, without opening the chat', async () => {
    await pick('api', 'db')
    await press('/')
    await ready()
    await shot('light-7-several')
    await click('.ask-here .quick ::-p-text(Make it real)')
    await click('.menu ::-p-text(A working screen)')
    await says('.asked.done p', /^Made it from 1 picture\.$/)
    assert.equal(await page.$('.dock'), null)
  })

  step('stays on the screen and off the things at every edge', async () => {
    await canvas('edges')
    for (const [x, y] of [[0, 0], [1100, 0], [0, 720], [1100, 720], [550, 720], [551, 60]]) { // never straight up or down, which is how a wheel turns
      await press('Escape')
      await press('Escape')
      // The view moves so that the box stands right there.
      const box = await at('[data-id="log"]')
      await page.mouse.move(640, 400)
      await page.mouse.wheel({ deltaX: box.x - x, deltaY: box.y - y })
      await soon(async () => { const b = await at('[data-id="log"]'); assert.ok(Math.abs(b.x - x) < 3 && Math.abs(b.y - y) < 3, `${b.x},${b.y} instead of ${x},${y}`) })
      const spot = await page.$eval('[data-id="log"]', (e) => { const r = e.getBoundingClientRect(); for (let x = r.x + 6; x < r.right; x += 8) for (let y = r.y + 6; y < r.bottom; y += 8) if (e.contains(document.elementFromPoint(x, y))) return { x, y }; throw new Error('no part of the box can be clicked') })
      await page.mouse.click(spot.x, spot.y)
      await page.waitForSelector('.ui.bar')
      await press('/')
      await ready()
      if (!(await typed())) await page.keyboard.type('a few words')
      await soon(async () => assert.ok(!over(await inReach('.ask-here'), await at('[data-id="log"]')), `the field covers the box at ${x},${y}`))
      await shot(`edge-${x}-${y}`)
      await press('Escape')
    }
  })

  step('works on a phone, above the keyboard', async () => {
    await canvas('phone', 390, 780, true)
    await page.touchscreen.tap(...(await at('[data-id="log"]').then((r) => [r.x + 12, r.y + 12] as [number, number])))
    await page.waitForSelector('.ui.bar')
    await (await page.waitForSelector('.ui.bar ::-p-text(Ask)'))!.tap()
    await ready()
    await soon(async () => assert.ok(!over(await inReach('.ask-here'), await at('[data-id="log"]'))))
    const sizes = await page.$$eval('.ask-here button', (l) => l.map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.width, r.height]))
    assert.ok(sizes.every(([w, h]) => w >= 44 && h >= 44), `a button is too small for a finger: ${JSON.stringify(sizes)}`)
    await shot('phone-1-field')
    // A keyboard takes the lower part of the screen, and the page only hears that what can be seen is smaller.
    await page.evaluate(() => { Object.defineProperty(visualViewport, 'height', { value: 440, configurable: true }); visualViewport!.dispatchEvent(new Event('resize')) })
    await soon(async () => { const f = await at('.ask-here'); assert.ok(f.y >= 0 && f.y + f.h <= 440, `the keyboard covers it: ${JSON.stringify(f)}`); const b = await at('[data-id="log"]'); assert.ok(!over(f, b) && b.y + b.h <= 440 && b.y > 100, `the box is hidden: ${JSON.stringify(b)}`) })
    await shot('phone-2-keyboard-440')
    await page.evaluate(() => { Object.defineProperty(visualViewport, 'height', { value: 780, configurable: true }); visualViewport!.dispatchEvent(new Event('resize')) })
    await page.keyboard.type('draw plum')
    await press('Enter')
    await says('.asked.done p', /^Drew plum\.$/)
    await soon(() => inReach('.asked'))
    await shot('phone-3-answer')
  })

  step('looks right in the dark', async () => {
    await canvas('dark', 1280, 800, false, true)
    await pick('api', 'log')
    await press('/')
    await ready()
    await page.keyboard.type('draw fig')
    await shot('dark-1-field')
    await press('Enter')
    await says('.asked.done p', /^Drew fig\.$/)
    await shot('dark-2-answer')
  })

  step('says how to connect when there is no agent', async () => {
    const before = port
    port = await serve(Object.fromEntries(['claude', 'codex', 'opencode'].map((n) => [`SKITTER_${n.toUpperCase()}`, path.join(dir, 'nothing-here')])))
    try {
      await canvas('none')
      await pick('api')
      await press('/')
      await says('.ask-here p', /install Claude Code, Codex or OpenCode/)
      await shot('light-8-no-agent')
      await click('.ask-here .solid')
      await page.waitForSelector('dialog.connect')
    } finally {
      port = before
    }
  })
})
