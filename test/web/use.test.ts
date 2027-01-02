// Uses Skitter like a person would, in a real browser, and checks both the screen and what was saved.
// npm run build && npm run test:web   It makes its own server and folder, and never touches real canvases.
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import puppeteer, { type Browser, type ElementHandle, type Frame, type KeyInput, type Page } from 'puppeteer-core'
import { findChrome } from '../../src/shot.ts'
import type { Doc, Draft, Item, Op } from '../../src/types.ts'

const root = path.join(import.meta.dirname, '../..')
const slow = process.env.CI ? 3 : 1 // the computers there are busy
const pictures = path.join(os.tmpdir(), 'skitter-web-tests') // of what went wrong

// ---------- a server, and what it saved ----------

type Server = { dir: string; port: number; app: ChildProcess }
const freePort = async () => {
  const s = net.createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  const { port } = s.address() as net.AddressInfo
  s.close()
  await once(s, 'close')
  return port
}
const start = async (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-web-')), at?: number): Promise<Server> => {
  const port = at ?? (await freePort())
  const app = spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, SKITTER_PORT: String(port), SKITTER_DIR: dir }, stdio: ['ignore', 'ignore', 'inherit'] })
  await soon(async () => assert.ok(await fetch(`http://localhost:${port}/api/health`).then((r) => r.ok, () => false), 'Skitter did not start'), 20_000)
  return { dir, port, app }
}
const stop = async (s: Server) => {
  if (s.app.exitCode !== null || s.app.signalCode !== null) return
  s.app.kill()
  await once(s.app, 'exit')
}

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

let main: Server
let browser: Browser

const post = async (action: string, data: object) => {
  const r = await fetch(`http://localhost:${main.port}/api/${action}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': 'tester' }, body: JSON.stringify(data) })
  assert.ok(r.ok, `${action}: ${await r.clone().text()}`)
  return r.json()
}
const file = (canvas: string, name = 'canvas.json') => fs.readFileSync(path.join(main.dir, 'web', canvas, name), 'utf8')
const saved = (canvas: string): Doc => JSON.parse(file(canvas))
const one = (canvas: string, id: string) => saved(canvas).items.find((i) => i.id === id) ?? assert.fail(`${id} is not saved`)
const place = ({ x, y, w, h }: Item) => [x, y, w, h]

const box = (id: string, x: number, y: number, more: Partial<Item> = {}): Op => ({ op: 'add', item: { id, type: 'shape', shape: 'round', text: id, x, y, w: 180, h: 90, ...more } })
/** It keeps its size. One that fits its content shrinks a moment after it loads, and a click on its middle can miss. */
const frame = (id: string, x: number, html: string, [w, h] = [1280, 720]): Op => ({ op: 'add', item: { id, type: 'html', title: id, x, y: 0, w, h, auto: false }, html })

const clip = () => fs.readFileSync(path.join(import.meta.dirname, 'files/clip.webm'))
/** A PDF with one line of words on each page. */
const pdf = (pages: string[]) => {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]/Count ${pages.length}>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  pages.forEach((words, i) => {
    const draw = `BT /F1 40 Tf 60 700 Td (${words}) Tj ET`
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${draw.length}>>stream\n${draw}\nendstream`)
  })
  let out = '%PDF-1.4\n'
  const at = objects.map((o, i) => { const here = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return here })
  const table = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`
  return Buffer.from(out)
}
const put = async (canvas: string, name: string, data: Buffer, x: number, y: number, w: number, h: number) => {
  const q = new URLSearchParams({ project: 'web', canvas, name, x: String(x), y: String(y), w: String(w), h: String(h) })
  const r = await fetch(`http://localhost:${main.port}/api/upload?${q}`, { method: 'POST', headers: { 'x-skitter': '1' }, body: new Uint8Array(data) })
  assert.ok(r.ok, await r.clone().text())
}

// ---------- a person ----------

type Person = Awaited<ReturnType<typeof visit>>
async function visit(canvas: string, { width = 1280, height = 800, motion = false, touch = false, server = main, first = () => {} } = {}) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e)))
  if (+(process.env.SKITTER_THROTTLE ?? 1) > 1) await page.emulateCPUThrottling(+process.env.SKITTER_THROTTLE!)
  page.setDefaultTimeout(8000 * slow)
  await page.setViewport({ width, height, hasTouch: touch })
  // Several pages are open at the same time, and each has to believe it is the one in front.
  await page.emulateFocusedPage(true)
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion ? 'no-preference' : 'reduce' }])
  await page.evaluateOnNewDocument(first)
  await page.goto(`http://localhost:${server.port}/#${canvas && `web/${canvas}`}`)
  await page.waitForSelector(canvas ? '.stage' : '.home')

  const see = (sel: string) => page.waitForSelector(sel)
  const gone = (sel: string) => page.waitForSelector(sel, { hidden: true })
  const count = (sel: string) => page.$$eval(sel, (all) => all.length)
  const says = (sel: string, text: string | RegExp) => soon(async () => {
    const now = await page.$eval(sel, (el) => el.textContent)
    typeof text === 'string' ? assert.equal(now.trim(), text) : assert.match(now, text)
  })
  /** Where something is on the screen, once it stands still. dx and dy go from its top left corner, or its middle without them. */
  const at = async (sel: string, dx?: number, dy?: number) => {
    await see('.world:not(.moving)')
    await see(sel)
    const r = await page.evaluate(async (sel) => {
      const now = () => { const { x, y, width, height } = document.querySelector(sel)?.getBoundingClientRect() ?? new DOMRect(); return { x, y, width, height } }
      for (let was = now(); ; ) {
        // Two pictures later. With less motion every change still takes 1 ms, so the first one shows where it was.
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const is = now()
        if (is.width && JSON.stringify(is) === JSON.stringify(was)) return is
        was = is
      }
    }, sel)
    return { x: r.x + (dx ?? r.width / 2), y: r.y + (dy ?? r.height / 2) }
  }
  type Spot = { x: number; y: number }
  const drag = async (a: Spot, b: Spot, during?: () => Promise<unknown>) => {
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
    await page.mouse.move(b.x, b.y, { steps: 4 })
    await during?.()
    await page.mouse.up()
  }
  const click = async (sel: string, dx?: number, dy?: number) => {
    const p = await at(sel, dx, dy)
    await page.mouse.click(p.x, p.y)
  }
  const press = async (keys: string) => {
    const [key, ...held] = keys.split(' ').reverse() as KeyInput[]
    for (const k of held) await page.keyboard.down(k)
    await page.keyboard.press(key)
    for (const k of held) await page.keyboard.up(k)
  }
  const pick = async (key: string, tool: string) => (await press(key), await see(`.board.tool-${tool}`))
  const inside = (id: string): Promise<Frame> => soon(async () => {
    const f = await (await page.$(`[data-frame="${id}"][data-current]`))?.contentFrame()
    assert.ok(f && (await f.evaluate(() => document.readyState === 'complete' && !!document.body.children.length)), `${id} did not load`)
    return f
  })
  /** The middle of the view on the canvas, and how close it is. */
  const view = () => soon(() => page.evaluate(() => {
    const [stage, world] = [document.querySelector('.stage')!.getBoundingClientRect(), document.querySelector<HTMLElement>('.pan')!]
    if (!world.style.transform) throw new Error('The canvas has no place yet')
    // With less motion every change takes 1 ms, and the computed style would still be the old place in that moment.
    const m = new DOMMatrix(world.style.transform)
    return { x: Math.round((stage.width / 2 - m.e) / m.a), y: Math.round((stage.height / 2 - m.f) / m.a), k: +m.a.toFixed(3) }
  }))
  return { page, context, errors, see, gone, count, says, at, drag, click, press, pick, inside, view }
}

/** One canvas with these things on it, and a person looking at it. */
function use(name: string, canvas: string, ops: Op[], run: (me: Person, join: typeof visit) => Promise<unknown>, how: Parameters<typeof visit>[1] = {}) {
  it(name, { timeout: 45_000 * slow }, async () => {
    const here: Person[] = []
    const join: typeof visit = async (...a) => { const p = await visit(...a); here.push(p); return p }
    if (canvas) await post('create', { project: 'web', canvas })
    if (ops.length) await post('ops', { project: 'web', canvas, ops })
    try {
      await run(await join(canvas, how), join)
      assert.deepEqual(here.flatMap((p) => p.errors), [], 'the page had errors')
    } catch (e) {
      fs.mkdirSync(pictures, { recursive: true })
      for (const [n, p] of here.entries()) {
        const to = path.join(pictures, `${canvas || 'home'}-${n + 1}.png`)
        await p.page.screenshot({ path: to }).then(() => console.error(`${name}: ${to}`, ...p.errors), () => {})
      }
      throw e
    } finally {
      await Promise.all(here.map((p) => p.context.close()))
    }
  })
}

before(async () => {
  assert.ok(fs.existsSync(path.join(root, 'dist/index.html')), 'Run npm run build first')
  const executablePath = findChrome()
  assert.ok(executablePath, 'This needs Chrome, Chromium or Edge. Set SKITTER_CHROME to its path')
  main = await start()
  await post('create', { project: 'web', canvas: 'start' })
  browser = await puppeteer.launch({ executablePath, args: process.env.CI ? ['--no-sandbox'] : [] })
})
after(async () => {
  await browser?.close()
  if (!main) return
  await stop(main)
  fs.rmSync(main.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

describe('a person', { concurrency: 4 }, () => {
  use('copies the ask that maps a repo, and opens the code from a card', '', [], async (me, join) => {
    const press = (p: typeof me, name: string) => p.page.locator(`::-p-aria([name="${name}"][role="button"])`).click()
    await press(me, 'Map a repo')
    await me.says('.repomap', /Map the code of this repo/)
    await me.says('.repomap', /git diff --name-status/)
    await press(me, 'Connect an agent')
    await me.see('.connect:not(.repomap)')
    await me.gone('.repomap')

    await post('create', { project: 'web', canvas: 'repo-map' })
    await post('ops', { project: 'web', canvas: 'repo-map', ops: [box('store', 0, 0, { card: true, clean: true, w: 270, h: 130, text: 'Store\nKeeps canvases [open code](https://example.com/src/store.ts)' })] })
    const card = await join('repo-map', { first: () => void (window.open = (url) => ((document.body.dataset.opened = String(url)), null)) })
    await card.says('[data-id="store"] [data-href]', 'open code')
    await card.click('[data-id="store"] [data-href]')
    await soon(async () => assert.equal(await card.page.evaluate(() => document.body.dataset.opened), 'https://example.com/src/store.ts'))
  })
  // ---------- stress wall ----------

  const screen = `<style>body{background:#fff;color:#111}@media (prefers-color-scheme: dark){body{background:#000;color:#eee}} #none{display:none} html[data-state=empty] #list{display:none} html[data-state=empty] #none{display:block}</style><main style="padding:24px"><h1>Orders</h1><ul id="list"><li>Coffee beans</li></ul><p id="none">No orders yet</p><input placeholder="Search"></main>`

  use('presses Stress wall, sees the screen in every shape, and takes it back at once', 'stress', [frame('home', 0, screen, [640, 480])], async ({ page, see, count, click, at, press, inside }) => {
    await click('.item[data-id="home"] .tag')
    await see('.ui.bar')
    const b = await at('button[title^="This screen as a phone"]')
    await page.mouse.click(b.x, b.y)
    await soon(() => assert.equal(saved('stress').items.filter((i) => i.stress).length, 9))
    await soon(async () => assert.equal(await count('[data-frame][data-current]'), 10))
    const ask = async <T>(id: string, js: string) => (await inside(id)).evaluate(js) as Promise<T>
    const says = (id: string, js: string, want: unknown) => soon(async () => assert.deepEqual(await ask(id, js), want, id))
    const note = `document.querySelector('.sk-stress')?.textContent ?? ''`
    await says('home-phone', 'innerWidth', 390)
    await says('home-dark', 'getComputedStyle(document.body).backgroundColor', 'rgb(0, 0, 0)')
    await says('home-light', 'getComputedStyle(document.body).backgroundColor', 'rgb(255, 255, 255)')
    await says('home-dark', note, '')
    await says('home-empty', `document.getElementById('list').getClientRects().length + ' ' + document.getElementById('none').getClientRects().length`, '0 1')
    await says('home-empty', note, '')
    await says('home-loading', note, 'This screen has no loading state yet. Ask an agent to add one.')
    await says('home-error', note, 'This screen has no error state yet. Ask an agent to add one.')
    await says('home-long', `document.querySelector('h1').textContent`, 'Orders Orders Orders Orders')
    await says('home-rtl', `document.documentElement.dir + ' ' + /^[\\u0600-\\u06ff ]+$/.test(document.querySelector('h1').textContent) + ' ' + /[a-z]/i.test(document.body.innerText)`, 'rtl true false')
    // A change to the screen reaches them all.
    await post('ops', { project: 'web', canvas: 'stress', ops: [{ op: 'replace', id: 'home', find: 'Orders', replace: 'Sales' }] })
    await says('home-phone', `document.querySelector('h1').textContent`, 'Sales')
    await says('home-long', `document.querySelector('h1').textContent`, 'Sales Sales Sales Sales')
    await press('Control z')
    await says('home-phone', `document.querySelector('h1').textContent`, 'Orders')
    await press('Control z')
    await soon(() => assert.deepEqual(saved('stress').items.map((i) => i.id), ['home']))
  })

  // ---------- knobs ----------

  const tunable = `<style>main{padding:20px;display:grid;gap:16px}.card{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:14px}button{background:#1f5eff;color:#fff;justify-self:start}h1{font-size:30px}.pic{height:60px;background:url(data:image/gif;base64,R0lGODlhAQABAIAAAP8AAAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==)}</style><main><h1>Orders</h1><div class="card"><p>Coffee beans</p><p style="color:var(--accent)">Two bags</p></div><div class="pic"></div><input placeholder="Search"><button>Order again</button></main>`

  use('turns the knobs of a screen with the mouse, goes rough and back, and takes each back', 'knobs', [frame('shop', 0, tunable, [640, 480])], async ({ page, see, gone, at, click, press, inside, drag }) => {
    await click('.item[data-id="shop"] .tag')
    await click('button[title^="Spacing, corners"]')
    await see('.knobs')
    const css = async (sel: string, prop: string) => (await inside('shop')).evaluate((sel, prop) => getComputedStyle(document.querySelector(sel)!).getPropertyValue(prop), sel, prop)
    const is = (sel: string, prop: string, want: string | RegExp) => soon(async () => { const got = await css(sel, prop); typeof want === 'string' ? assert.equal(got, want, `${sel} ${prop}`) : assert.match(got, want) })
    const tune = () => one('knobs', 'shop').tune
    // Held down, the screen changes already and nothing is saved yet. Letting go saves.
    const from = await at('input[aria-label="Spacing"]'), to = await at('input[aria-label="Spacing"]', 4000, 4)
    const end = await page.$eval('input[aria-label="Spacing"]', (e) => e.getBoundingClientRect().right - 2)
    await drag(from, { x: end, y: from.y }, async () => {
      await is('main', 'padding-top', '40px')
      assert.equal(tune(), undefined)
    })
    assert.ok(to)
    await soon(() => assert.deepEqual(tune(), { space: 2 }))
    await is('.card', 'padding-left', '28px')
    const round = await page.$eval('input[aria-label="Corners"]', (e) => e.getBoundingClientRect().width - 2)
    await click('input[aria-label="Corners"]', round)
    await soon(() => assert.equal(tune()?.radius, 32))
    await is('.card', 'border-top-left-radius', '32px')
    const size = await page.$eval('input[aria-label="Text size"]', (e) => e.getBoundingClientRect().width - 2)
    await click('input[aria-label="Text size"]', size)
    await soon(() => assert.equal(tune()?.type, 1.6))
    await is('h1', 'font-size', '48px')
    await press('Control z')
    await is('h1', 'font-size', '30px')
    await is('.card', 'border-top-left-radius', '32px')
    assert.equal(file('knobs', 'shop.html'), tunable)

    const look = async (name: string) => {
      const all = await page.$$('.knobs .looks button')
      for (const b of all) if ((await b.evaluate((e) => e.textContent)) === name) {
        const r = (await b.boundingBox())!
        return page.mouse.click(r.x + r.width / 2, r.y + r.height / 2)
      }
    }
    await look('Wireframe')
    await soon(() => assert.equal(tune()?.look, 'wire'))
    await is('button', 'background-color', 'rgb(216, 216, 216)')
    await is('.pic', 'background-image', /linear-gradient/)
    await look('Sketch')
    await is('.card', 'border-image-source', /^url\("data:image\/svg/)
    await is('h1', 'font-family', /^sk-hand/)
    await soon(async () => assert.ok(await (await inside('shop')).evaluate(() => [...document.fonts].some((f) => f.family === 'sk-hand' && f.status === 'loaded'))))
    await look('Finished')
    await is('button', 'background-color', 'rgb(31, 94, 255)')
    await is('.card', 'border-image-source', 'none')
    await soon(() => assert.equal(tune()?.look, undefined))
    // Two presses in a row, while the first is still being saved: the last one counts.
    await look('Sketch')
    await soon(() => assert.equal(tune()?.look, 'sketch'))
    await page.waitForFunction(() => document.querySelector('.knobs .looks [aria-pressed=true]')?.textContent === 'Sketch')
    const held: (() => void)[] = []
    let open = false
    let saves = 0
    page.on('response', (r) => void (r.url().endsWith('/api/ops') && saves++))
    await page.setRequestInterception(true)
    page.on('request', (r) => void (!open && r.url().endsWith('/api/ops') ? held.push(() => void r.continue()) : r.continue()))
    await look('Finished')
    await soon(() => assert.equal(held.length, 1))
    await look('Sketch')
    open = true
    held.forEach((go) => go())
    await soon(() => assert.equal(saves, 2))
    await soon(() => assert.equal(tune()?.look, 'sketch'))
    // Loaded again, it opens as it was left.
    await page.reload()
    await is('h1', 'font-family', /^sk-hand/)
    await is('main', 'padding-top', '40px')
    await click('.item[data-id="shop"] .tag')
    await click('button[title^="Spacing, corners"]')
    await click('.knobs .link')
    await soon(() => assert.equal(tune(), undefined))
    await is('main', 'padding-top', '20px')
    await is('h1', 'font-family', /^(?!sk-hand)/)
    await press('Escape')
    await gone('.knobs')
  })

  // ---------- drawing ----------

  use('draws a box, types in it, drags it, and takes it back', 'box', [], async ({ page, see, gone, says, at, drag, press, pick, count, click }) => {
    await see('.hello')
    await pick('r', 'shape')
    await drag({ x: 400, y: 300 }, { x: 620, y: 420 }, () => see('.marquee.shape'))
    await see('.item.is-shape [contenteditable]')
    await see('.board.tool-select')
    await page.keyboard.type('Hello')
    await press('Escape')
    await gone('[contenteditable]')
    await says('.item.is-shape', 'Hello')
    const was = await soon(() => { const i = saved('box').items[0]; assert.equal(i.text, 'Hello'); return i })
    assert.deepEqual([was.type, was.shape, was.w, was.h], ['shape', 'round', 220, 120])

    const from = await at('.item')
    await drag(from, { x: from.x + 150, y: from.y + 80 }, () => gone('.ui.bar'))
    await soon(() => assert.deepEqual(place(one('box', was.id)), [was.x + 150, was.y + 80, 220, 120]))
    await see('.ui.bar')
    assert.deepEqual(await at('.item'), { x: from.x + 150, y: from.y + 80 })

    await press('Control z')
    await soon(() => assert.deepEqual(place(one('box', was.id)), place(was)))
    await soon(async () => assert.deepEqual(await at('.item'), from))
    await press('Control Shift z')
    await soon(async () => assert.deepEqual(await at('.item'), { x: from.x + 150, y: from.y + 80 }))
    assert.equal(one('box', was.id).x, was.x + 150)
    // The buttons do the same: the drag, the words, and the box itself.
    for (const left of [1, 1, 0]) {
      const { rev } = JSON.parse(file('box', '.local.json'))
      await click('[aria-label="Undo"]')
      await soon(() => assert.ok(JSON.parse(file('box', '.local.json')).rev > rev))
      await soon(async () => assert.equal(await count('.item'), left))
    }
    await see('[aria-label="Undo"]:disabled')
    assert.deepEqual(saved('box').items, [])
  })

  use('draws an arrow between two boxes, and moves its end to a third', 'arrow', [box('one', 0, 0), box('two', 400, 0), box('three', 400, 260)], async ({ see, at, drag, click, pick, count }) => {
    await pick('a', 'arrow')
    await drag(await at('[data-id=one]'), await at('[data-id=two]'), () => see('[data-id=two].target'))
    const a = await soon(() => { const { arrows } = saved('arrow'); assert.equal(arrows.length, 1); return arrows[0] })
    assert.deepEqual([a.from, a.to], ['one', 'two'])
    await see(`g.arrow.on[data-id=${a.id}]`)
    await see('.board.tool-select')
    await drag(await at('[data-end=to]'), await at('[data-id=three]'))
    await soon(() => assert.deepEqual([saved('arrow').arrows[0].from, saved('arrow').arrows[0].to], ['one', 'three']))
    assert.equal(await count('g.arrow'), 1)
    // It holds on to what it is tied to.
    const line = () => at('g.arrow .hit')
    const was = await line()
    const p = await at('[data-id=three]')
    await drag(p, { x: p.x, y: p.y + 90 })
    await soon(async () => assert.ok((await line()).y > was.y + 30))
    await click('.stage', 300, 200)
    await see('.stage:not(:has(.item.on))')
  })

  use('pulls new boxes out of the dots of a box', 'dots', [box('one', 0, 0)], async ({ page, see, gone, at, drag, click, press, count }) => {
    await click('[data-id=one]')
    const dot = await at('.dot.at-right')
    await drag(dot, { x: dot.x + 250, y: dot.y + 250 }) // far enough that its toolbar does not cover the first
    await see('.item.is-shape [contenteditable]')
    await press('Escape')
    await gone('[contenteditable]')
    await soon(() => assert.equal(saved('dots').items.length, 2))
    await click('[data-id=one]')
    await see('[data-id=one].on')
    await click('.dot.at-bottom[data-of=one]')
    await see('.item.is-shape [contenteditable]')
    await page.keyboard.type('Below')
    await press('Escape')
    await soon(() => assert.ok(saved('dots').items.some((i) => i.text === 'Below' && i.y > 90)))
    assert.deepEqual(saved('dots').arrows.map((a) => a.from), ['one', 'one'])
    assert.equal(await count('g.arrow'), 2)
  })

  use('resizes from a corner and from a side', 'resize', [box('one', 0, 0)], async ({ see, at, drag, click }) => {
    await click('[data-id=one]')
    await see('.frame [data-handle=se]')
    const from = await at('[data-handle=se]')
    await drag(from, { x: from.x + 60, y: from.y + 40 })
    await soon(() => assert.deepEqual(place(one('resize', 'one')), [0, 0, 240, 130]))
    await see('.frame [data-handle=w]')
    const side = await at('[data-handle=w]')
    await drag(side, { x: side.x - 50, y: side.y + 30 })
    await soon(() => assert.deepEqual(place(one('resize', 'one')), [-50, 0, 290, 130]))
  })

  use('selects a few things with a box around them, moves and deletes them', 'marquee', [box('one', 0, 0), box('two', 0, 140), box('far', 500, 0)], async ({ page, see, gone, at, drag, press, count }) => {
    await drag(await at('[data-id=one]', -30, -30), await at('[data-id=two]', 220, 120), () => see('.marquee'))
    await gone('.marquee')
    await see('.frame.many')
    assert.deepEqual(await page.$$eval('.item.on', (all) => all.map((i) => (i as HTMLElement).dataset.id)), ['one', 'two'])
    const p = await at('[data-id=one]')
    await page.keyboard.down('Alt') // without lining up
    await drag(p, { x: p.x + 40, y: p.y + 33 })
    await page.keyboard.up('Alt')
    await soon(() => assert.deepEqual([place(one('marquee', 'one')), place(one('marquee', 'two')), place(one('marquee', 'far'))], [[40, 33, 180, 90], [40, 173, 180, 90], [500, 0, 180, 90]]))
    await press('Delete')
    await gone('[data-id=one]')
    await soon(() => assert.deepEqual(saved('marquee').items.map((i) => i.id), ['far']))
    await press('Control z')
    await soon(async () => assert.equal(await count('.item'), 3))
    assert.equal(saved('marquee').items.length, 3)
  })

  use('lines things up while dragging, and a section takes along what is in it', 'slide', [{ op: 'add', item: { id: 'part', type: 'section', title: 'Part', x: 0, y: 0, w: 400, h: 290 } }, box('in', 100, 100), box('out', 600, 100)], async ({ at, drag, see }) => {
    const p = await at('[data-id=out]')
    await drag(p, { x: p.x - 60, y: p.y + 4 }, () => see('.guide'))
    await soon(() => assert.deepEqual(place(one('slide', 'out')), [540, 100, 180, 90]))
    const tag = await at('[data-id=part] .tag')
    await drag(tag, { x: tag.x - 80, y: tag.y + 171 })
    await soon(() => assert.notEqual(one('slide', 'part').x, 0))
    const part = one('slide', 'part')
    assert.deepEqual(place(one('slide', 'in')), [part.x + 100, part.y + 100, 180, 90])
    assert.deepEqual(place(one('slide', 'out')), [540, 100, 180, 90])
  })

  use('makes a real shape or arrow of a rough one when you hold still, and undo gives the pen line back', 'rough', [box('one', 0, 0), box('two', 0, 300)], async ({ page, see, gone, at, press, pick }) => {
    const [a, b] = [await at('[data-id=one]'), await at('[data-id=two]')]
    const kinds = () => saved('rough').items.map((i) => i.shape ?? i.type).slice(2)
    const draw = async (...way: [number, number][]) => {
      await page.mouse.move(...way[0])
      await page.mouse.down()
      for (const [x, y] of way.slice(1)) await page.mouse.move(x, y, { steps: 12 })
    }
    await pick('p', 'pen')
    const [x, y] = [a.x + 200, a.y]
    await draw([x, y], [x + 150, y + 4], [x + 146, y + 90], [x + 3, y + 86], [x + 2, y + 6])
    await see('.marquee.shape')
    await gone('.live-ink')
    // Going on after all: it is a pen line again.
    await page.mouse.move(x + 60, y + 40, { steps: 4 })
    await see('.live-ink')
    await gone('.marquee.shape')
    await page.mouse.move(x + 2, y + 6, { steps: 4 })
    await page.mouse.up()
    await soon(() => assert.deepEqual(kinds(), ['ink']))
    await press('Control z')
    await soon(() => assert.deepEqual(kinds(), []))

    await draw([x, y], [x + 150, y + 4], [x + 146, y + 90], [x + 3, y + 86], [x + 2, y + 6])
    await see('.marquee.shape')
    await page.mouse.up()
    await soon(() => assert.deepEqual(kinds(), ['round']))
    await gone('.marquee')
    await press('Control z')
    await soon(() => assert.deepEqual(kinds(), ['ink']))
    await press('Control z')
    await soon(() => assert.deepEqual(kinds(), []))

    await draw([a.x, a.y], [b.x, b.y], [b.x - 16, b.y - 22], [b.x, b.y], [b.x + 16, b.y - 22])
    await gone('.live-ink')
    await page.mouse.up()
    await soon(() => assert.deepEqual(saved('rough').arrows.map((r) => [r.from, r.to, r.end]), [['one', 'two', 'arrow']]))
    assert.deepEqual(kinds(), [])
  })
  use('draws with the pen, and rubs it out', 'pen', [box('one', 0, 0), box('two', 0, 300)], async ({ page, see, gone, at, drag, pick }) => {
    const [a, b] = [await at('[data-id=one]', 300, 20), await at('[data-id=one]', 420, 90)]
    await pick('p', 'pen')
    // A zigzag, because a straight line on a slow computer is held still long enough to become a real line.
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    for (const [x, y] of [[b.x, a.y], [a.x, b.y], [b.x, b.y]]) await page.mouse.move(x, y, { steps: 4 })
    await see('.live-ink')
    await page.mouse.up()
    const ink = await soon(() => saved('pen').items.find((i) => i.type === 'ink') ?? assert.fail('no drawing is saved'))
    assert.ok(Math.abs(ink.w - 120) < 3 && Math.abs(ink.h - 70) < 3 && ink.pts!.length >= 9, JSON.stringify(ink))
    await see('.item.is-ink path')
    await gone('.live-ink')
    await pick('e', 'eraser')
    // From the drawing over the first box. The second stays.
    await drag({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, await at('[data-id=one]'), () => see('[data-id=one].rubbed'))
    await soon(() => assert.deepEqual(saved('pen').items.map((i) => i.id), ['two']))
    await soon(async () => assert.deepEqual(await page.$$eval('.item', (all) => all.map((i) => (i as HTMLElement).dataset.id)), ['two']))
  })

  use('writes text on an empty place, and a note and a section', 'words', [], async ({ page, see, gone, drag, press, pick }) => {
    await page.mouse.click(500, 300, { count: 2 })
    await see('.item.is-text [contenteditable]')
    await page.keyboard.type('A heading')
    await press('Escape')
    await gone('[contenteditable]')
    await pick('n', 'note')
    await page.mouse.click(500, 500)
    await see('.item.is-note [contenteditable]')
    await press('Escape') // left empty, so it goes away again
    await gone('.item.is-note')
    await pick('s', 'section')
    await drag({ x: 700, y: 200 }, { x: 1000, y: 400 })
    await see('.item.is-section [contenteditable]')
    await page.keyboard.type('Part one')
    await press('Enter')
    await soon(() => assert.deepEqual(saved('words').items.map((i) => [i.type, i.text ?? i.title]), [['section', 'Part one'], ['text', 'A heading']]))
  })

  // ---------- moving around ----------

  use('pans and zooms without changing anything', 'view', [box('one', 0, 0)], async ({ page, see, at, view, drag, pick, press, says }) => {
    await see('.world:not(.moving)')
    const was = await view()
    assert.equal(was.k, 1)
    const doc = file('view')
    await pick('h', 'hand')
    const p = await at('[data-id=one]')
    // Let go while moving and the canvas glides on, so hold still first.
    const still = () => new Promise((r) => setTimeout(r, 120 * slow * 2))
    await drag(p, { x: p.x + 120, y: p.y + 60 }, still)
    await soon(async () => { const v = await view(); assert.ok(v.x < was.x - 80 && v.y < was.y - 40 && v.k === 1, JSON.stringify(v)) })
    await pick('v', 'select')
    await page.keyboard.down('Space')
    await see('.stage.panning')
    await drag(p, { x: p.x - 120, y: p.y - 60 }, still)
    await page.keyboard.up('Space')
    await soon(async () => assert.deepEqual(await view(), was))
    await page.mouse.wheel({ deltaX: 40, deltaY: 30 })
    await soon(async () => { const v = await view(); assert.ok(v.x > was.x && v.y > was.y && v.k === 1, JSON.stringify(v)) })
    await page.keyboard.down('Control')
    await page.mouse.wheel({ deltaY: -120 })
    await page.keyboard.up('Control')
    await soon(async () => assert.ok((await view()).k > 1))
    await says('.zoom .pct', `${Math.round((await view()).k * 100)}%`)
    await press('Shift 1')
    await soon(async () => assert.equal((await view()).k, 1.25)) // everything, as close as it gets
    await see('[aria-label="Undo"]:not(:disabled)') // adding the box is still the last step
    assert.equal(file('view'), doc)
  })

  use('zooms with the wheel, moves with the right button, and keeps its menu', 'mouse-moves', [box('one', 0, 0)], async ({ page, see, gone, view, at, drag }) => {
    await see('.world:not(.moving)')
    const p = await at('[data-id=one]')
    const was = await view()
    await page.mouse.move(p.x, p.y)
    await page.mouse.wheel({ deltaY: -120 })
    await soon(async () => assert.ok((await view()).k > was.k * 1.1, 'the wheel did not zoom'))
    await see('.world:not(.moving)')
    const near = await at('[data-id=one]')
    assert.ok(Math.hypot(near.x - p.x, near.y - p.y) < 3, 'it did not zoom where the mouse is')
    await page.keyboard.down('Shift')
    await page.mouse.wheel({ deltaY: 120 })
    await page.keyboard.up('Shift')
    await soon(async () => assert.ok((await at('[data-id=one]')).x < near.x - 60, 'Shift and the wheel did not move sideways'))
    await see('.world:not(.moving)')
    const from = await at('[data-id=one]')
    const before = await view()
    await page.mouse.move(from.x, from.y)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(from.x + 60, from.y + 40, { steps: 4 })
    await see('.stage.panning')
    await page.mouse.up({ button: 'right' })
    await gone('.stage.panning')
    await soon(async () => { const v = await view(); assert.ok(v.x < before.x - 20 && v.y < before.y - 10 && v.k === before.k, JSON.stringify(v)) })
    assert.equal(await page.$('.menu'), null)
    assert.equal(await page.$('.item.on'), null)
    await see('.world:not(.moving)')
    const q = await at('[data-id=one]')
    await page.mouse.click(q.x, q.y, { button: 'right' })
    await see('.menu')
    await see('[data-id=one].on')
    await page.keyboard.press('Escape')
    await gone('.menu')
    await page.keyboard.down('Control')
    await page.keyboard.down('Space')
    await drag(q, { x: q.x + 80, y: q.y })
    await page.keyboard.up('Space')
    await page.keyboard.up('Control')
    await soon(async () => assert.ok((await view()).k > before.k * 1.3, 'dragging with Ctrl and Space did not zoom'))
  })

  use('zooms the canvas over a frame in use, and leaves its own scrolling alone', 'frame-zoom', [frame('page', 0, '<div style="height:3000px">long</div>', [640, 480])], async ({ page, see, view, at, click, inside }) => {
    await see('.world:not(.moving)')
    const f = await inside('page')
    await click('[data-id=page]')
    await see('[data-id=page].inside')
    const was = await view()
    const p = await at('[data-id=page]')
    await page.mouse.move(p.x, p.y)
    await page.mouse.wheel({ deltaY: 120 })
    await soon(async () => assert.ok((await f.evaluate(() => scrollY)) > 50, 'the page did not scroll'))
    assert.deepEqual(await view(), was)
    await page.keyboard.down('Control')
    await page.mouse.wheel({ deltaY: -120 })
    await page.keyboard.up('Control')
    await soon(async () => assert.ok((await view()).k > was.k * 1.1, 'the canvas did not zoom'))
    await see('.world:not(.moving)')
    const now = await at('[data-id=page]')
    assert.ok(Math.hypot(now.x - p.x, now.y - p.y) < 3, 'it did not zoom where the mouse is')
  })

  use('a resting hand does not zoom while the pen draws', 'pen-and-palm', [box('one', 0, 0)], async ({ page, see, count, view, pick }) => {
    await see('.world:not(.moving)')
    await pick('p', 'pen')
    const was = await view()
    const send = (type: string, pointerType: string, id: number, x: number, y: number, button = 0) => page.evaluate((type, pointerType, pointerId, clientX, clientY, button) => {
      const el = document.querySelector('.stage')!
      el.setPointerCapture = () => {} // made up pointers cannot be held
      el.dispatchEvent(new PointerEvent(type, { pointerType, pointerId, clientX, clientY, button, buttons: type === 'pointerup' ? 0 : button === 2 ? 2 : 1, pressure: 0.5, bubbles: true, cancelable: true, isPrimary: true }))
    }, type, pointerType, id, x, y, button)
    await send('pointerdown', 'touch', 11, 900, 600)
    await send('pointerdown', 'pen', 12, 300, 500)
    for (let i = 1; i <= 6; i++) await send('pointermove', 'pen', 12, 300 + i * 20, 500 + (i % 2) * 20), await send('pointermove', 'touch', 11, 900 + i * 9, 600)
    await send('pointerup', 'pen', 12, 420, 500)
    await send('pointerup', 'touch', 11, 960, 600)
    await soon(async () => assert.equal(await count('.item.is-ink'), 1))
    assert.deepEqual(await view(), was)
    // The side button moves, and draws nothing.
    await send('pointerdown', 'pen', 12, 300, 500, 2)
    for (let i = 1; i <= 4; i++) await send('pointermove', 'pen', 12, 300 + i * 20, 500, 2)
    await send('pointerup', 'pen', 12, 380, 500, 2)
    await soon(async () => assert.ok((await view()).x < was.x - 20, 'the side button did not move the canvas'))
    await soon(async () => assert.equal(await count('.item.is-ink'), 1))
  })

  use('moves the canvas with one finger, and a thing only when it is selected', 'finger', [box('one', 0, 0)], async ({ page, see, view, at }) => {
    const swipe = async (x: number, y: number) => {
      const t = await page.touchscreen.touchStart(x, y)
      for (let i = 1; i <= 4; i++) await t.move(x + i * 20, y)
      // Held still first. A quick swipe glides on, and can take the box off the screen.
      await new Promise((r) => setTimeout(r, 150))
      await t.end()
    }
    /** On a slow computer a swipe goes on arriving after it was sent, and what is measured before that has moved. */
    const moved = async () => {
      await soon(async () => assert.notDeepEqual(await view(), was))
      for (let last = was, now = await view(); JSON.stringify(now) !== JSON.stringify(last); now = await view()) (last = now), await new Promise((r) => setTimeout(r, 400))
    }
    const before = file('finger')
    let was = await view()
    await swipe(500, 550)
    await moved()
    was = await view()
    let p = await at('[data-id=one]')
    await swipe(p.x, p.y)
    await moved()
    assert.equal(file('finger'), before)
    p = await at('[data-id=one]')
    await page.touchscreen.tap(p.x, p.y)
    await see('[data-id=one].on')
    was = await view()
    await swipe(p.x, p.y)
    await soon(() => assert.ok(one('finger', 'one').x > 20))
  }, { touch: true })
  use('moves and zooms with two fingers, and a finger that was drawing leaves nothing', 'touch', [box('one', 0, 0)], async ({ page, see, gone, view, pick }) => {
    await see('.world:not(.moving)')
    const was = await view()
    const doc = file('touch')
    await pick('p', 'pen')
    const a = await page.touchscreen.touchStart(500, 550)
    for (const x of [480, 460, 440]) await a.move(x, 560)
    await see('.live-ink')
    const b = await page.touchscreen.touchStart(700, 550)
    for (const x of [430, 420, 400, 380]) await a.move(x, 560)
    await soon(async () => assert.ok((await view()).k > was.k * 1.1))
    await a.end()
    await b.end()
    await gone('.live-ink')
    assert.equal(file('touch'), doc)
    // One finger draws again after that.
    const c = await page.touchscreen.touchStart(500, 550)
    for (const x of [480, 460, 440, 420]) await c.move(x, 570)
    await c.end()
    await soon(() => assert.equal(saved('touch').items.filter((i) => i.type === 'ink').length, 1))
  }, { touch: true })

  // ---------- copying ----------

  /** The events a browser sends for Ctrl C and Ctrl V. The computer's own clipboard is left alone. */
  const clipboard = (page: Page, type: 'copy' | 'cut' | 'paste', text?: string) => page.evaluate((type, text) => {
    const w = window as unknown as { held?: DataTransfer }
    if (type !== 'paste' || text !== undefined) w.held = new DataTransfer()
    if (text !== undefined) w.held!.setData('text/plain', text)
    ;(document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent(type, { clipboardData: w.held, bubbles: true, cancelable: true }))
  }, type, text)

  use('copies boxes with their arrow, here and to another canvas', 'copy', [box('one', 0, 0), box('two', 300, 0), { op: 'arrow', arrow: { from: 'one', to: 'two', label: 'to' } }], async ({ page, see, press, count }) => {
    await post('create', { project: 'web', canvas: 'copy-to' })
    await see('g.arrow')
    await press('Control a')
    await see('.frame.many')
    await clipboard(page, 'copy')
    await clipboard(page, 'paste')
    await soon(() => assert.equal(saved('copy').items.length, 4))
    const { items, arrows } = saved('copy')
    assert.deepEqual(items.slice(2).map((i) => [i.text, i.x, i.y]), [['one', 32, 32], ['two', 332, 32]])
    assert.deepEqual([arrows[1].from, arrows[1].to, arrows[1].label], [items[2].id, items[3].id, 'to'])
    await soon(async () => assert.deepEqual([await count('.item'), await count('.item.on')], [4, 2]))
    await press('Control d')
    await soon(() => assert.equal(saved('copy').items.length, 6))

    await page.evaluate(() => void (location.hash = 'web/copy-to'))
    await see('.hello')
    await clipboard(page, 'paste')
    await soon(() => assert.deepEqual([saved('copy-to').items.map((i) => i.text), saved('copy-to').arrows.length], [['one', 'two'], 1]))
    await clipboard(page, 'paste', 'Words from elsewhere')
    await soon(() => assert.ok(saved('copy-to').items.some((i) => i.type === 'note' && i.text === 'Words from elsewhere')))
  })

  use('pastes a Mermaid flowchart as shapes, and keeps other kinds as a note', 'mermaid', [], async ({ page, see, count, press }) => {
    await see('.hello')
    await clipboard(page, 'paste', '```mermaid\nflowchart LR\n  a["<img src=x> Ask"] -->|then| b{Sure?}\n```')
    await soon(async () => assert.deepEqual([await count('.item.on'), await count('g.arrow')], [2, 1]))
    assert.deepEqual(saved('mermaid').items.map((i) => [i.shape, i.text]), [['rect', 'Ask'], ['diamond', 'Sure?']])
    await press('Control z')
    await soon(() => assert.equal(saved('mermaid').items.length, 0))
    await clipboard(page, 'paste', 'sequenceDiagram\n  A->>B: hi')
    await soon(() => assert.deepEqual(saved('mermaid').items.map((i) => i.type), ['note']))
  })

  // ---------- others change it too ----------

  use('sees what an agent does at once, also while typing', 'agent', [box('one', 0, 0), box('two', 0, 200)], async ({ page, see, says, at, press }) => {
    await see('[data-id=two]')
    await post('agent/edit', { canvas: 'web/agent', changes: [{ id: 'two', text: 'Changed' }] })
    await says('[data-id=two]', 'Changed')
    await see('[data-id=two].flash')
    const p = await at('[data-id=one]')
    await page.mouse.click(p.x, p.y, { count: 2 })
    await see('[data-id=one] [contenteditable]')
    await page.keyboard.type('Mine')
    await post('agent/write', { canvas: 'web/agent', items: [{ id: 'three', type: 'note', text: 'New', x: 300, y: 0 }] })
    await see('[data-id=three]')
    await page.keyboard.type(' and more')
    await press('Escape')
    await soon(() => assert.equal(one('agent', 'one').text, 'Mine and more'))
    await says('[data-id=one]', 'Mine and more')
    // The new note is saved once more with the height it turned out to have. Writing in that same moment would be lost.
    await soon(() => assert.notEqual(one('agent', 'three').h, 180))
    // Another program, such as git, changes the file.
    fs.writeFileSync(path.join(main.dir, 'web/agent/canvas.json'), file('agent').replace('Changed', 'From the file'))
    await says('[data-id=two]', 'From the file')
  })

  use('sees an agent draw before it is done', 'draft', [box('one', 0, 0)], async ({ page, see, gone, says, view, count }) => {
    const hear = (draft: Draft) => page.evaluate((d) => (window as unknown as { line: EventSource }).line.dispatchEvent(new MessageEvent('message', { data: d })), JSON.stringify({ draft }))
    const item = { id: 'far', type: 'shape', shape: 'round', title: '', text: 'Soon', x: 3000, y: 0, w: 180, h: 90 } as Item
    await see('.world:not(.moving)')
    await hear({ chat: 'c', items: [item], arrows: [], html: {} })
    await says('.sketches [data-id=far]', 'Soon')
    await soon(async () => assert.ok((await view()).x > 2000, 'the view did not follow'))
    await post('agent/write', { canvas: 'web/draft', items: [{ id: 'far', type: 'shape', text: 'Done', x: 3000, y: 0 }] }).catch(() => post('agent/diagram', { canvas: 'web/draft', text: 'far: Done' }))
    await says('.world > .item[data-id=far]', 'Done')
    await gone('.sketches [data-id=far]')
    assert.equal(await count('[data-id=far]'), 1)
  }, { first: () => { window.EventSource = class extends EventSource { constructor(url: string | URL) { super(url); Object.assign(window, { line: this }) } } } })

  use('shares the canvas with a second page', 'two', [box('one', 0, 0)], async (me, join) => {
    const other = await join('two')
    await other.see('[data-id=one]')
    const p = await me.at('[data-id=one]')
    await me.drag(p, { x: p.x + 90, y: p.y + 50 })
    await soon(async () => assert.deepEqual(await other.at('[data-id=one]'), { x: p.x + 90, y: p.y + 50 }))
    await other.click('[data-id=one]')
    await other.press('Delete')
    await me.gone('[data-id=one]')
    // Something that is gone is not selected any more.
    await me.gone('.ui.bar')
    assert.deepEqual(saved('two').items, [])
    await post('trash', { project: 'web', canvas: 'two' })
    await me.says('.toast', /renamed or moved to the trash/)
  })

  const card = (id: string, y: number, status: string) => box(id, 0, y, { card: true, text: `${id}\nWords`, w: 270, facts: { status } })
  use('puts cards in columns by a fact, and a card dropped in another column takes it', 'facts', [card('one', 0, 'todo'), card('two', 140, 'done')], async ({ see, gone, click, press, page, at, drag, count }) => {
    await click('[data-id="one"]')
    await press('Control a')
    const button = (name: string) => page.locator(`::-p-aria([name="${name}"][role="button"])`).click()
    await button('Facts')
    await page.type('[aria-label="Name of the fact"]', 'owner')
    await page.type('[aria-label="What it is"]', 'Sam')
    await press('Enter')
    await soon(() => assert.deepEqual([one('facts', 'one').facts, one('facts', 'two').facts], [{ status: 'todo', owner: 'Sam' }, { status: 'done', owner: 'Sam' }]))
    await page.locator('[aria-label="Group by"] button').click()
    await see('[data-id="done"]')
    await press('Escape')
    await press('Escape')
    await press('Shift 1')
    assert.equal(await count('.facts'), 2)
    await drag(await at('[data-id="one"]', 40, 20), await at('[data-id="done"]'))
    await soon(() => assert.equal(one('facts', 'one').facts!.status, 'done'))
    await press('Control z')
    await soon(() => assert.equal(one('facts', 'one').facts!.status, 'todo'))
    // Showing some of them changes nothing on the canvas.
    const was = JSON.stringify(saved('facts'))
    await click('[data-id="one"]', 40, 20)
    await button('Facts')
    await page.select('[aria-label="Show only one status"]', 'done')
    await see('[data-id="one"].unlike')
    await see('[data-id="two"]:not(.unlike)')
    await page.locator('.only-pill button').click()
    await gone('.unlike')
    assert.equal(JSON.stringify(saved('facts')), was)
  })

  it('says when Skitter stopped, and goes on when it is back', { timeout: 45_000 * slow }, async () => {
    let server = await start()
    const dir = path.join(server.dir, 'web/gone')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'canvas.json'), JSON.stringify({ items: [{ ...box('one', 0, 0), id: 'one', type: 'shape', title: '', text: 'Before', x: 0, y: 0, w: 180, h: 90 }], arrows: [] }))
    const me = await visit('gone', { server })
    try {
      await me.says('[data-id=one]', 'Before')
      await stop(server)
      await me.says('.toast', /Lost the connection/)
      fs.writeFileSync(path.join(dir, 'canvas.json'), fs.readFileSync(path.join(dir, 'canvas.json'), 'utf8').replace('Before', 'After'))
      server = await start(server.dir, server.port)
      await soon(async () => assert.equal(await me.page.$eval('[data-id=one]', (e) => (e as HTMLElement).innerText.trim()), 'After'), 15_000)
      await me.gone('.toast')
      assert.deepEqual(me.errors, [])
    } finally {
      await me.context.close()
      await stop(server)
      fs.rmSync(server.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  })

  // ---------- presenting ----------

  const slide = (n: number) => frame(`s${n}`, n * 1500, `<h1>Slide ${n}</h1>`)
  use('plans a talk, presents it, and comes back', 'talk', [slide(1), slide(2), slide(3)], async ({ page, see, gone, says, click, press, count, at, view }) => {
    await see('[data-id=s3]')
    await see('.world:not(.moving)')
    const was = await view()
    await press('Shift P')
    await see('.board.planning .plan')
    assert.equal(await count('.plan li.in'), 3)
    await press('Escape')
    await gone('.plan')
    await soon(async () => assert.deepEqual(await view(), was))
    // Leave one out, and take it back in.
    await page.click('.top.right ::-p-text(Present)')
    await see('.plan')
    await click('.plan [aria-label="Leave out s2"]')
    await soon(() => assert.equal(one('talk', 's2').skip, true))
    await soon(async () => assert.equal(await count('.plan li.in'), 2))
    await click('.plan .rest button')
    await see('.plan [aria-label="Put in s2"]')
    await click('.plan [aria-label="Put in s2"]')
    await soon(async () => assert.equal(await count('.plan li.in'), 3))
    assert.ok(!one('talk', 's2').skip)

    await press('Enter')
    await see('.board.presenting')
    await says('.deck .count', '1 / 3')
    await see('[data-id=s1].showing')
    await press('ArrowRight')
    await says('.deck .count', '2 / 3')
    await see('[data-id=s2].showing')
    // It fills the screen.
    await soon(async () => assert.ok(await page.$eval('[data-id=s2]', (el) => { const r = el.getBoundingClientRect(); return Math.abs(r.x + r.width / 2 - innerWidth / 2) < 2 && Math.abs(r.width - innerWidth) < 2 || Math.abs(r.height - innerHeight) < 2 })))
    await press('ArrowRight')
    await says('.deck .count', '3 / 3')
    await press('ArrowRight')
    await says('.curtain', /The end/)
    await press('ArrowLeft')
    await gone('.curtain')
    await press('ArrowLeft')
    await says('.deck .count', '2 / 3')
    await press('g')
    await see('.overview')
    await press('Escape')
    await gone('.overview')
    await see('.board.presenting')
    await press('Escape')
    await see('.board:not(.presenting)')
    await see('.ui.tools')
    await at('[data-id=s2]')
  }, { motion: true })

  // The third slide listens for clicks itself. Our own listeners in src/frame.js must not count as that, or no click turns a slide.
  use('goes on with a click on a plain slide, but not on something to use', 'clicks', [slide(1), frame('s2', 1500, '<h1>Two</h1><button onclick="this.textContent = \'Pressed\'">Press</button>'), frame('s3', 3000, '<h1>Three</h1><p>-</p><script>document.body.style.minHeight = "90vh"; document.body.addEventListener("click", () => (document.querySelector("p").textContent += "x"))</script>'), slide(4)], async ({ page, see, says, press, inside, at }) => {
    await see('[data-id=s4]')
    await press('Shift P')
    await see('.plan')
    await press('Enter')
    await says('.deck .count', '1 / 4')
    await inside('s1')
    const middle = async (id: string) => { await see(`[data-id=${id}].showing`); return at(`[data-id=${id}]`) }
    const tap = async (p: { x: number; y: number }) => page.mouse.click(p.x, p.y)
    await tap(await middle('s1'))
    await says('.deck .count', '2 / 4')
    // The keys do not stay behind in the slide that was clicked.
    await press('ArrowLeft')
    await says('.deck .count', '1 / 4')
    await tap(await middle('s1'))
    await says('.deck .count', '2 / 4')
    const two = await inside('s2')
    await middle('s2')
    await (await two.$('button'))!.click()
    await soon(async () => assert.equal(await two.$eval('button', (b) => b.textContent), 'Pressed'))
    await tap(await middle('s2'))
    // Had the button turned the slide as well, this would be the fourth.
    await says('.deck .count', '3 / 4')
    const three = await inside('s3')
    await tap(await middle('s3'))
    await soon(async () => assert.equal(await three.$eval('p', (p) => p.textContent), '-x'))
    await press('ArrowLeft')
    await says('.deck .count', '2 / 4')
  })

  // ---------- in frames ----------

  use('submits a form in a frame, with its button and with Enter', 'form', [frame('form', 0, `<form id="a"><input name="first"><button>Send</button></form><form id="b"><input name="second"></form><p></p>
<script>for (const f of document.forms) f.addEventListener('submit', (e) => { e.preventDefault(); const p = document.querySelector('p'); p.textContent += f.id + ':' + f.elements[0].value + ' '; keep({ sent: p.textContent.trim() }) })</script>`, [640, 400])], async ({ page, see, click, inside }) => {
    const f = await inside('form')
    await click('[data-id=form] .body')
    await see('[data-id=form].inside')
    const sent = (text: string) => soon(async () => assert.equal(await f.$eval('p', (p) => p.textContent!.trim()), text))
    await (await f.$('[name=first]'))!.click()
    await page.keyboard.type('Ada')
    await (await f.$('button'))!.click()
    await sent('a:Ada')
    await (await f.$('[name=first]'))!.click()
    await page.keyboard.press('Enter')
    await sent('a:Ada a:Ada')
    await (await f.$('[name=second]'))!.click()
    await page.keyboard.type('Bo')
    await page.keyboard.press('Enter')
    await sent('a:Ada a:Ada b:Bo')
    await soon(() => {
      const { set, kept } = JSON.parse(file('form', 'values.json')).form
      assert.deepEqual([set, kept], [{ first: 'Ada', second: 'Bo' }, { sent: 'a:Ada a:Ada b:Bo' }])
    })
  })

  use('changes the words in a frame', 'text', [frame('card', 0, '<h1>Old title</h1><p>Old words</p>', [640, 400])], async ({ page, see, gone, count, click, inside, press }) => {
    await inside('card')
    await click('[data-id=card] .tag')
    await see('.ui.bar button')
    await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.ui.bar button')].find((b) => b.innerText === 'Edit text')!.click())
    const type = async (el: string, text: string) => {
      await soon(async () => assert.equal(await count('[data-frame=card]'), 1)) // the new version has taken over
      const f = await inside('card')
      await f.waitForSelector('html.sk-editing')
      await (await f.$(el))!.click()
      await f.waitForSelector(`${el}[contenteditable]`)
      await f.$eval(el, (e) => getSelection()!.selectAllChildren(e))
      await page.keyboard.type(text)
    }
    const copy = () => page.$eval('[data-frame=card][data-current]', (f) => (f as HTMLIFrameElement).src)
    const was = await copy()
    await type('h1', 'New title')
    await press('Enter')
    await soon(() => assert.equal(file('text', 'card.html'), '<h1>New title</h1><p>Old words</p>'))
    // The old copy says the same words, and goes a moment later. Typing in it then would be lost.
    await soon(async () => assert.notEqual(await copy(), was))
    await soon(async () => assert.equal(await (await inside('card')).$eval('h1', (e) => e.textContent), 'New title'))
    // A click elsewhere saves too.
    await type('p', 'New words')
    await page.mouse.click(300, 750)
    await gone('[data-id=card].inside')
    await soon(() => assert.equal(file('text', 'card.html'), '<h1>New title</h1><p>New words</p>'))
  })

  use('keeps what is typed in a frame while an earlier change to it is saved', 'typing', [frame('card', 0, '<h1>Old title</h1><p>Old words</p>', [640, 400])], async ({ page, see, gone, click, inside }) => {
    let f = await inside('card')
    await click('[data-id=card] .tag')
    await see('.ui.bar button')
    await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.ui.bar button')].find((b) => b.innerText === 'Edit text')!.click())
    await f.waitForSelector('html.sk-editing')
    for (const [el, text] of [['h1', 'New title'], ['p', 'Quite a few new words, typed at an ordinary speed']]) {
      await (await f.$(el))!.click()
      await f.waitForSelector(`${el}[contenteditable]`)
      await f.$eval(el, (e) => getSelection()!.selectAllChildren(e))
      await page.keyboard.type(text, { delay: 25 })
    }
    await soon(() => assert.match(file('typing', 'card.html'), /New title/))
    await page.mouse.click(300, 750)
    await gone('[data-id=card].inside')
    await soon(() => assert.equal(file('typing', 'card.html'), '<h1>New title</h1><p>Quite a few new words, typed at an ordinary speed</p>'))
    await soon(async () => assert.match((await (f = await inside('card')).$eval('p', (e) => e.textContent!)), /ordinary speed/))
    await see('.board.tool-select')
  })

  // ---------- frames that rest ----------

  const ticking = '<p id=n>0</p><p id=t></p><script>requestAnimationFrame(function f() { n.textContent = +n.textContent + 1; t.textContent = performance.now(); requestAnimationFrame(f) })</script>'

  use('draws a small frame less often, a tiny one not at all, and goes on where it stopped', 'pace', [frame('clock', 0, ticking, [600, 400])], async ({ page, inside }) => {
    const f = await inside('clock')
    const read = (id: string) => f.$eval(id, (e) => +e.textContent!)
    const now = () => f.evaluate(() => ['#n', '#t'].map((id) => +document.querySelector(id)!.textContent!))
    // By the frame's own clock, since a busy computer does not wait exactly a second.
    const drawn = async () => {
      const [n, t] = await now()
      await new Promise((r) => setTimeout(r, 1000))
      const [m, u] = await now()
      return m === n ? 0 : ((m - n) * 1000) / (u - t)
    }
    const wide = () => page.$eval('[data-id=clock]', (e) => e.getBoundingClientRect().width)
    const zoomTo = async (px: number) => { while ((await wide()) > px) await page.keyboard.press('-'), await new Promise((r) => setTimeout(r, 60)) }
    await page.mouse.move(5, 500)
    await zoomTo(150)
    await soon(async () => { const n = await drawn(); assert.ok(n > 2 && n < 10, `${n} times a second`) })
    await zoomTo(30)
    await soon(async () => assert.equal(await drawn(), 0))
    const stopped = await read('#t')
    await new Promise((r) => setTimeout(r, 1500))
    await page.keyboard.press('0')
    await soon(async () => assert.ok((await read('#t')) > stopped))
    assert.ok((await read('#t')) - stopped < 1400, 'its clock stood still too')
  })

  // The desktop app takes the picture. Here a stand-in does.
  const camera = () => {
    if (self !== top) return
    const w = window as any
    const now = Date.now
    Date.now = () => now() + (w.later ?? 0)
    w.skitterApp = { onNews: () => () => {}, news: async () => null, dark: () => {}, snap: async () => ((w.shots = (w.shots ?? 0) + 1), new ArrayBuffer(8)) }
    localStorage.setItem('skitter-view:web/away', JSON.stringify({ x: 300, y: 200, k: 0.4 }))
  }
  const rows: Op[] = [...Array(8)].map((_, i) => ({ op: 'add', item: { id: `f${i}`, type: 'html', title: `f${i}`, x: i < 1 ? 0 : 12_000, y: i * 500, w: 600, h: 400 }, html: ticking }))
  use('takes a frame nobody saw for a while out of memory, and back when you return or it changes', 'away', rows, async ({ page, see, gone, inside }) => {
    const page0 = '[data-id=f0] iframe'
    const far = async (x: number) => { await page.mouse.move(900, 600); await page.mouse.wheel({ deltaX: x }) }
    const leave = async () => {
      await far(5000)
      await new Promise((r) => setTimeout(r, 500))
      await page.evaluate(() => void ((window as any).later = ((window as any).later ?? 0) + 40_000))
      await see('[data-id=f0] .stand-in')
      await gone(page0)
    }
    await inside('f0')
    await page.waitForFunction(() => (window as any).shots > 0)
    await leave()
    await far(-5000)
    await inside('f0')
    await gone('[data-id=f0] .stand-in')
    await leave()
    await post('ops', { project: 'web', canvas: 'away', ops: [{ op: 'html', id: 'f0', html: '<p>New</p>' }] })
    await see(page0)
  }, { first: camera })

  // ---------- sent and opened again ----------

  const probe = '<p></p><script>const r = []; try { parent.document.title; r.push("parent") } catch {} try { localStorage.x = 1; r.push("storage") } catch {} fetch("/api/tree").then(() => r.push("network"), () => {}).then(() => document.querySelector("p").textContent = `reached: ${r}`)</script>'
  use('opens a sent file in the browser, walled in, and drops several at once into Skitter', 'gift', [
    { op: 'add', item: { type: 'note', id: 'early', text: 'early', x: 0, y: 600, w: 100, h: 100 } },
    { op: 'add', item: { type: 'section', id: 'part', title: 'Part', x: 0, y: 0, w: 900, h: 500 } }, frame('game', 50, probe, [300, 200]),
  ], async ({ page, see, inside, count }) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-sent-'))
    const [gift, bad, text] = ['gift.html', 'bad.html', 'letter.txt'].map((n) => path.join(dir, n))
    const sent = await fetch(`http://localhost:${main.port}/api/send?project=web&canvas=gift`).then((r) => r.text())
    fs.writeFileSync(gift, sent)
    fs.writeFileSync(bad, '<script type="application/json" id="skitter-pack">{"skitter":1,"sheets":[1]}</script>')
    fs.writeFileSync(text, 'some words')
    await page.goto(`file://${gift}`)
    await soon(async () => assert.equal(await (await inside('game')).$eval('p', (p) => p.textContent), 'reached: '))
    // A section comes with the first thing in it, not before everything else.
    await page.click('.sent-bar ::-p-text(Watch it being made)')
    await page.click('.rewind [aria-label=Pause]')
    await page.$eval('.rewind input', (i) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, '1'); i.dispatchEvent(new Event('input', { bubbles: true })) })
    await soon(async () => assert.equal(await count('.item:not(.later)'), 1))
    await see('[data-id=early]:not(.later)')

    await page.goto(`http://localhost:${main.port}/`)
    const input = (await page.waitForSelector('.home > input[type=file]')) as ElementHandle<HTMLInputElement>
    await input.uploadFile(gift, text, bad, gift)
    await see('.stage')
    const { tree } = await fetch(`http://localhost:${main.port}/api/tree`).then((r) => r.json()) as { tree: { project: string; canvases: { name: string; count: number }[] }[] }
    assert.deepEqual(tree.map((t) => t.project).filter((p) => /^web-/.test(p)), ['web-2', 'web-3'])
    assert.deepEqual(tree.flatMap((t) => t.canvases).filter((c) => /^(letter|bad)/.test(c.name)).map((c) => [c.name, c.count]), [['letter', 1]])
    fs.rmSync(dir, { recursive: true })
  })
  use('opens an Obsidian canvas dropped on a canvas, and says which files are not in it', 'vault', [box('a', 0, 0)], async ({ page, see }) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-vault-'))
    const at = { y: 0, width: 260, height: 80 }
    fs.writeFileSync(path.join(dir, 'Trip.canvas'), JSON.stringify({ nodes: [{ id: '1', type: 'text', text: 'Hello', x: 0, ...at }, { id: '2', type: 'file', file: 'Notes/Packing.md', x: 400, ...at }], edges: [{ id: 'e', fromNode: '1', toNode: '2' }] }))
    await ((await page.waitForSelector('input[type=file]:not([accept])')) as ElementHandle<HTMLInputElement>).uploadFile(path.join(dir, 'Trip.canvas'))
    await see('[data-id=hello]')
    await see('[data-id=packing]')
    await soon(async () => assert.match(await page.$eval('.toast', (e) => e.textContent), /1 file is not in the Obsidian canvas itself: Packing/))
    assert.match(page.url(), /#trip\/trip$/)
    assert.equal(one('vault', 'a').id, 'a') // what was open is as it was
    fs.rmSync(dir, { recursive: true })
  })
  use('lets go of a value when its only arrow is deleted, right after opening', 'unplug', [frame('knob', 0, '<input type=range name=light value=70>', [300, 160]), frame('lamp', 500, '<p>none</p><script>live(({ light = 0 }) => { document.querySelector("p").textContent = "light " + light })</script>', [300, 160]), { op: 'arrow', arrow: { id: 'cord', from: 'knob', to: 'lamp' } }], async ({ page, see, inside }) => {
    const lamp = async (says: string) => soon(async () => assert.equal(await (await inside('lamp')).$eval('p', (p) => p.textContent), says))
    await lamp('light 70')
    await new Promise((r) => setTimeout(r, 600)) // saved
    await page.reload()
    await see('.stage')
    await lamp('light 70')
    await post('agent/edit', { canvas: 'web/unplug', changes: [{ id: 'knob > lamp', delete: true }] })
    await lamp('light 0')
  })
  use('says that a frame is too small, until it is tall enough', 'fit', [frame('list', 0, '<div style="height:400px">long</div>', [300, 200])], async () => {
    const read = async () => ((await fetch(`http://localhost:${main.port}/api/agent/read`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: '{"canvas":"web/fit"}' }).then((r) => r.json())) as { text: string }).text
    await soon(async () => assert.match(await read(), /taller than the 300x200 frame/))
    await post('agent/edit', { canvas: 'web/fit', changes: [{ id: 'list', h: 460 }] })
    await soon(async () => assert.doesNotMatch(await read(), /taller than/))
  })
  use('closes what is new on a phone', 'news', [box('a', 0, 0)], async ({ page, see, gone }) => {
    await post('agent/write', { canvas: 'web/news', items: [{ id: 'b', text: 'New' }] })
    await page.goto('about:blank')
    await page.evaluateOnNewDocument(() => { if (self === top && location.protocol === 'http:') localStorage.setItem('skitter-seen:web/news', '1000') })
    await page.goto(`http://localhost:${main.port}/#web/news`)
    await see('.away')
    await page.click('.away [aria-label=Close]')
    await gone('.away')
  }, { width: 390, height: 780 })

  // ---------- pictures to send ----------

  use('keeps seven tools in sight, and the others under Add by name', 'rail', [box('one', 0, 0)], async ({ page, see, gone, click, count, drag, press }) => {
    await soon(async () => assert.equal(await count('.tools > .tool'), 7))
    await click('[aria-label="Add"]')
    await see('.insert')
    await page.locator('::-p-aria([name="Database"][role="button"])').click()
    await gone('.insert')
    await drag({ x: 700, y: 500 }, { x: 900, y: 620 })
    await soon(() => assert.ok(saved('rail').items.some((i) => i.shape === 'cylinder')))
    await see('[contenteditable]')
    await press('Escape')
    await gone('[contenteditable]')
    // A tool that is not in the rail shows there while it is used.
    await press('e')
    await see('.tools > [aria-label="Eraser"][aria-pressed="true"]')
    await press('v')
    await soon(async () => assert.equal(await count('.tools > .tool'), 7))
  })

  use('moves the canvas with the middle button, and pastes nothing', 'middle', [box('one', 0, 0)], async ({ page, view, press }) => {
    // Words marked anywhere are what Linux pastes with this button.
    await page.evaluate(() => {
      const words = Object.assign(document.createElement('textarea'), { value: 'marked before' })
      words.style.cssText = 'position:fixed;left:300px;top:200px;width:200px;height:60px;z-index:99'
      document.body.append(words)
    })
    await page.mouse.click(330, 212, { count: 3 })
    await page.evaluate(() => document.querySelector('body > textarea')!.remove())
    const was = await view()
    await page.mouse.move(900, 600)
    await page.mouse.down({ button: 'middle' })
    await page.mouse.move(800, 550, { steps: 5 })
    await page.mouse.up({ button: 'middle' })
    await soon(async () => assert.ok(Math.abs((await view()).x - was.x) > 50))
    const paste = () => page.evaluate(() => {
      const data = new DataTransfer()
      data.setData('text/plain', 'from the keyboard')
      document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await paste() // as Linux does it, on every system
    await new Promise((r) => setTimeout(r, 500))
    assert.deepEqual(saved('middle').items.map((i) => i.text), ['one'])
    // Pasting with the keyboard right after works.
    await press('Shift')
    await paste()
    await soon(() => assert.deepEqual(saved('middle').items.map((i) => i.text), ['one', 'from the keyboard']))
  })

  use('renames a canvas by clicking its name', 'old-name', [box('one', 0, 0)], async ({ page, see, gone, says, click, press }) => {
    await post('create', { project: 'web', canvas: 'name-in-use' })
    const open = async (text: string) => {
      await click('.top.left button.name')
      await see('.top.left input.name:focus')
      await page.keyboard.type(text) // over the old name, which is selected
    }
    await open('Nope')
    await press('Escape')
    await gone('.top.left input.name')
    await says('.top.left b', 'Old name')
    // Taken: it says so, and the field stays to be changed.
    await open('Name in use')
    await press('Enter')
    await says('.toast', /already exists/)
    await page.$eval('.top.left input.name', (e) => (e as HTMLInputElement).select())
    await page.keyboard.type('Trip to Oman')
    await press('Enter')
    await says('.top.left b', 'Trip to oman')
    await soon(() => assert.equal(one('trip-to-oman', 'one').text, 'one'))
    assert.match(page.url(), /#web\/trip-to-oman$/)
    // A click elsewhere saves too. The keys typed in it do nothing to the canvas.
    await open('بيت جديد')
    await page.mouse.click(700, 650)
    await says('.top.left b', 'بيت جديد')
    await soon(() => assert.equal(saved('بيت-جديد').items.length, 1))
    // From the menu as well.
    await click('.top.left [aria-label="Canvases and more"]')
    await page.locator('::-p-aria([name="Rename this canvas"])').click()
    await see('.top.left input.name:focus')
    await page.keyboard.type('Last one')
    await press('Enter')
    await says('.top.left b', 'Last one')
  })

  use('opens the chat with the first click, and names a canvas after its heading', 'untitled', [{ op: 'add', item: { id: 'head', type: 'text', text: 'Launch plan', x: 0, y: 0, w: 300, h: 60, size: 52 } }], async ({ page, see, click }) => {
    await soon(async () => assert.equal(await page.$eval('.top.left b', (e) => e.textContent), 'Launch plan'))
    await click('[aria-label="Open chat"]')
    await see('.docked .composer')
  })

  const png = (b: Buffer) => { assert.equal(b.subarray(1, 4).toString(), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)] }
  use('copies what is selected as a picture', 'picture', [box('a', 0, 0), box('b', 400, 0), box('far', 0, 900)], async ({ page, context, click, at, see }) => {
    await context.overridePermissions(`http://localhost:${main.port}`, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write'])
    const line = async (name: string) => {
      const all = await page.$$('.menu button')
      for (const b of all) if ((await b.evaluate((e) => e.textContent))?.startsWith(name)) return b.click()
      assert.fail(`no "${name}" in the menu`)
    }
    const menu = async (name: string) => (await line('Copy as'), await see('.menu .back'), await line(name))
    await click('[data-id="a"]')
    await page.keyboard.down('Shift')
    await click('[data-id="b"]')
    await page.keyboard.up('Shift')
    const p = await at('[data-id="a"]')
    await page.mouse.click(p.x, p.y, { button: 'right' })
    await see('.menu')
    await menu('Copy as picture')
    const size = await soon(() => page.evaluate(async () => {
      const [item] = await navigator.clipboard.read()
      const img = await createImageBitmap(await item.getType('image/png'))
      return [img.width, img.height]
    }), 15_000)
    // Both boxes, some room around them, at twice the size. Not the one further down.
    assert.deepEqual(size, [(580 + 64) * 2, (90 + 64) * 2])
  })
  use('takes a picture of everything, see-through or not, and says when there is nothing', 'whole', [box('a', 0, 0)], async () => {
    const get = (q: string) => fetch(`http://localhost:${main.port}/api/picture?project=web&canvas=whole&${q}`)
    const [solid, clear] = await Promise.all(['', 'clear=1'].map(async (q) => Buffer.from(await (await get(q)).arrayBuffer())))
    assert.deepEqual([png(solid), png(clear)], [[488, 308], [488, 308]])
    // The first point of the picture, read by the browser: canvas color, or nothing.
    const alpha = (b: Buffer) => browser.newPage().then(async (p) => {
      const a = await p.evaluate(async (d) => {
        const img = await createImageBitmap(await (await fetch(d)).blob())
        const c = new OffscreenCanvas(1, 1).getContext('2d')!
        c.drawImage(img, 0, 0)
        return c.getImageData(0, 0, 1, 1).data[3]
      }, `data:image/png;base64,${b.toString('base64')}`)
      await p.close()
      return a
    })
    assert.deepEqual([await alpha(solid), await alpha(clear)], [255, 0])
    const none = await get('ids=nope')
    assert.match(((await none.json()) as { error: string }).error, /nothing here/)
  })

  use('builds a diagram up step by step, in an order you can change', 'steps', [box('a', 0, 0), box('b', 400, 0), box('c', 800, 0), { op: 'arrow', arrow: { id: 'ab', from: 'a', to: 'b' } }, { op: 'arrow', arrow: { id: 'bc', from: 'b', to: 'c' } }], async ({ page, see, gone, says, click, press, count }) => {
    await press('Shift P')
    await see('.board.planning')
    await press('s')
    await see('.board.ordering')
    await soon(async () => assert.equal(await count('.in-steps li.in'), 3))
    assert.deepEqual(one('steps', 'a').beats, [])
    // c joins what comes first.
    await click('[data-piece="c"]')
    await soon(() => assert.deepEqual(one('steps', 'a').beats, [['a', 'c'], ['b']]))
    await press('Escape')
    await see('.board.planning:not(.ordering)')
    await press('Enter')
    await see('.board.presenting')
    await says('.deeper', 'Step 1 of 2')
    const seen = () => page.$$eval('.item.showing', (all) => all.map((e) => (e as HTMLElement).dataset.id).sort().join())
    await soon(async () => assert.equal(await seen(), 'a,c'))
    await press('ArrowRight')
    await soon(async () => assert.equal(await seen(), 'a,b,c'))
    await press('ArrowLeft')
    await soon(async () => assert.equal(await seen(), 'a,c'))
    await press('Escape')
    await gone('.board.presenting')
  })

  // ---------- play ----------

  const app = (body: string) => `<style>body{margin:0;padding:32px;font:24px sans-serif;background:var(--surface);color:var(--fg)}input,button{display:block;font:inherit;margin:16px 0;padding:12px 24px}</style>${body}`
  const tie = (from: string, to: string, label: string): Op => ({ op: 'arrow', arrow: { id: `${from}-${to}`, from, to, label } })
  /** A real click on something in the screen that is up, wherever the screen was scaled to. */
  const tapIn = async (page: Page, sel: string) => {
    const f = await soon(async () => (await page.waitForSelector('.play-screen.on iframe'))!)
    const spot = await soon(async () => {
      const inner = await (await f.contentFrame())!.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: innerWidth } })
      const r = await f.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width } })
      const k = r.w / inner.w
      return { x: r.x + inner.x * k, y: r.y + inner.y * k }
    })
    // It fades in, and takes no click before its page is there.
    await new Promise((r) => setTimeout(r, 300))
    await page.mouse.click(spot.x, spot.y)
  }
  const screens: Op[] = [
    frame('home', 0, app('<h1>Home</h1><input name="who" placeholder="Your name"><button id="in">Log in →</button><button id="buy">Buy</button><p></p><script>document.querySelector("p").textContent = String(Math.random())</script>'), [390, 640]),
    frame('welcome', 600, app('<h1>Welcome <output name="who"></output></h1><button id="out" data-go="Sign out">Leave</button>'), [390, 640]),
    tie('home', 'welcome', 'Log in'), tie('welcome', 'home', 'Sign out'),
  ]
  const playing = async ({ page, see, gone, says, click, press }: Person, canvas: string) => {
    await see('.item[data-id="welcome"]')
    await click('.item[data-id="home"] .tag')
    await click('.ui.bar button[title^="Click through"]')
    await see('.play-screen.on iframe')
    await says('.play header b', 'home')
    const home = await (await page.$('.play-screen.on iframe'))!.contentFrame()
    const loadedAs = await soon(async () => (await home!.$eval('p', (p) => p.textContent)) || assert.fail('not loaded'))
    await tapIn(page, '#buy')
    await says('.play > p', /Nothing leads anywhere from “Buy”/)
    await tapIn(page, 'input')
    await page.keyboard.type('Sam')
    await tapIn(page, '#in')
    await says('.play header b', 'welcome')
    const shown = async () => (await (await page.$('.play-screen.on iframe'))!.contentFrame())!.$eval('output', (o) => o.textContent)
    await soon(async () => assert.equal(await shown(), 'Sam'))
    // Typing in a field must not slide the screen under the pointer.
    assert.deepEqual(await page.$eval('.play-stage', (el) => [el.scrollLeft, el.scrollTop]), [0, 0])
    await page.screenshot({ path: path.join(pictures, `${canvas}.png`) as `${string}.png` })
    await click('.play header button:first-child')
    await says('.play header b', 'home')
    await tapIn(page, '#in')
    await says('.play header b', 'welcome')
    await press('Alt ArrowLeft')
    await says('.play header b', 'home')
    // Going back finds the screen as it was, not loaded again.
    assert.equal(await (await (await page.$('.play-screen.on iframe'))!.contentFrame())!.$eval('p', (p) => p.textContent), loadedAs)
    await tapIn(page, '#in')
    await says('.play header b', 'welcome')
    await tapIn(page, '#out')
    await says('.play header b', 'home')
    await tapIn(page, 'h1')
    await press('Escape')
    await gone('.play')
    await soon(() => assert.equal(JSON.parse(file(canvas, 'values.json')).home.set.who, 'Sam'))
  }
  fs.mkdirSync(pictures, { recursive: true })

  use('plays screens joined by arrows like an app', 'play', screens, (me) => playing(me, 'play'))
  use('plays on a phone', 'play-phone', screens, async (me) => playing(me, 'play-phone'), { width: 390, height: 780, touch: true })

  const word = (id: string, x: number, y: number, text: string) => box(id, x, y, { text, w: 200, h: 70 })
  use('plays boxes drawn in sections, and a click on a box follows its arrow', 'play-boxes', [
    { op: 'add', item: { id: 'first', type: 'section', title: 'First', x: 0, y: 0, w: 400, h: 600 } }, word('next', 100, 400, 'Next'), word('dead', 100, 200, 'Picture'),
    { op: 'add', item: { id: 'second', type: 'section', title: 'Second', x: 600, y: 0, w: 400, h: 600 } }, word('done', 700, 400, 'Done'),
    tie('next', 'second', ''),
  ], async ({ page, see, gone, says, click }) => {
    await see('[data-id=done]')
    await click('.item[data-id="first"] .tag')
    await click('.ui.bar button[title^="Click through"]')
    await click('.play-screen.on [data-shape=dead] .item')
    await says('.play > p', /from “Picture”/)
    await page.screenshot({ path: path.join(pictures, 'play-boxes.png') as `${string}.png` })
    await click('.play-screen.on [data-shape=next] .item')
    await says('.play header b', 'Second')
    await click('.play [aria-label="Stop playing"]')
    await gone('.play')
  })

  // ---------- who is here ----------

  use('lists the agents that were here, and goes to what one changed', 'crew', [box('a', 0, 0), box('far', 6000, 4000)], async ({ page, see, click, view }) => {
    const r = await fetch(`http://localhost:${main.port}/api/agent/edit`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': 'crew-1', 'x-agent-name': 'codex' }, body: JSON.stringify({ canvas: 'web/crew', changes: [{ id: 'far', text: 'Moved on' }] }) })
    assert.ok(r.ok, await r.clone().text())
    await page.reload()
    await click('.crew > button')
    await see('.crew li')
    // Found by name each time: agents of other tests move up and down in this list.
    const mine = () => page.$$eval('.crew li button', (all) => { const b = all.find((b) => b.textContent!.includes('Codex')); return b?.textContent ?? '' })
    await soon(async () => assert.match(await mine(), /Codex.*Web, Crew.*Changed 1 thing/))
    await page.$$eval('.crew li button', (all) => (all.find((b) => b.textContent!.includes('Codex')) as HTMLElement).click())
    await soon(async () => { const v = await view(); assert.ok(Math.abs(v.x - 6090) < 400 && Math.abs(v.y - 4045) < 400, JSON.stringify(v)) })
  })

  // ---------- questions of agents ----------

  const askOn = (canvas: string, ask: object) => fetch(`http://localhost:${main.port}/api/agent/edit`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': 'asker' }, body: JSON.stringify({ canvas: `web/${canvas}`, ask }) }).then(async (r) => assert.ok(r.ok, await r.text()))
  const heard = (canvas: string) => fetch(`http://localhost:${main.port}/api/agent/changes`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': 'asker' }, body: JSON.stringify({ canvas: `web/${canvas}`, wait: 20 }) }).then(async (r) => ((await r.json()) as { text: string }).text)
  use('answers what an agent asks, by a choice and in words', 'asked', [box('db', 0, 0), box('api', 600, 0)], async ({ page, see, gone, says, click }) => {
    await askOn('asked', { on: 'db', text: 'Which one?', picks: ['Postgres', 'SQLite'] })
    await askOn('asked', { on: 'api', text: 'For whom?' })
    await says('.asks.open h4', 'Which one?')
    const answer = heard('asked')
    await click('.asks .picks button:nth-child(2)')
    assert.match(await answer, /answer to ask, "Which one\?": "SQLite"/)
    // The next one opens by itself.
    await says('.asks.open h4', 'For whom?')
    const words = heard('asked')
    await page.type('.asks input', 'Only students')
    await page.keyboard.press('Enter')
    assert.match(await words, /"For whom\?": "Only students"/)
    await gone('.asks')
    await see('[data-id="db"]')
    assert.deepEqual(saved('asked').items.map((i) => i.id), ['db', 'api'])
  })
  use('a phone shows a question above the chat', 'asked-phone', [box('db', 0, 0)], async ({ page, says, gone, click }) => {
    await askOn('asked-phone', { on: 'db', text: 'Which one?', picks: ['Postgres'] })
    await says('.ask-sheet h4', 'Which one?')
    await page.reload()
    await says('.ask-sheet h4', 'Which one?')
    await click('.ask-sheet .picks button')
    await gone('.ask-sheet')
  }, { width: 390, height: 780 })

  // ---------- a part of another canvas ----------

  const link = (id: string, text: string, y: number): Op => ({ op: 'add', item: { id, type: 'text', title: '', text, card: true, x: 0, y, w: 320, h: 120 } })
  use('shows a section of another canvas live, also when both show each other', 'window', [{ op: 'add', item: { id: 'here', type: 'section', title: 'Here', x: 0, y: 0, w: 900, h: 700 } }, box('a', 60, 60), link('to-two', '[[window-2#There]]', 260)], async ({ page, see, says, click, count }) => {
    await post('create', { project: 'web', canvas: 'window-2' })
    const two = (...ops: Op[]) => post('ops', { project: 'web', canvas: 'window-2', ops })
    await two({ op: 'add', item: { id: 'there', type: 'section', title: 'There', x: 0, y: 0, w: 900, h: 700 } }, box('b', 60, 60), { op: 'add', item: { id: 'to-one', type: 'text', title: '', text: '[[window#Here]]', card: true, view: true, x: 60, y: 260, w: 700, h: 300 } })
    await page.reload()
    await click('[data-id="to-two"]')
    await page.locator('button ::-p-text(Show live)').click()
    await soon(() => assert.equal(one('window', 'to-two').view, true))
    await see('[data-id="to-two"] .window .pane .is-shape')
    await says('.window .is-shape .label', 'b')
    // The window in the window is a card, so this ends.
    assert.equal(await count('.window .window'), 0)
    assert.equal(await count('.window .linkcard'), 1)
    assert.equal(await count('[data-id="b"]'), 0)
    await two({ op: 'set', id: 'b', props: { text: 'Changed' } })
    await says('.window .is-shape .label', 'Changed')
    // It takes the height of what it shows.
    await soon(() => assert.ok(one('window', 'to-two').h > 500, String(one('window', 'to-two').h)))
  })

  use('keeps small what is inside a picture of another canvas, at any zoom', 'pictures', [link('there', '[[pictures-2#Part]]', 0), box('holder', 400, 0)], async ({ page, see, click, press }) => {
    await post('create', { project: 'web', canvas: 'pictures-2' })
    const part = (id: string, x: number, w: number): Op => ({ op: 'add', item: { id, type: 'section', title: id, x, y: x, w, h: w } })
    await post('ops', { project: 'web', canvas: 'pictures-2', ops: [part('Part', 0, 900), part('Sub', 100, 400)] })
    const { canvas } = (await post('inside', { project: 'web', canvas: 'pictures', id: 'holder' })) as { canvas: string }
    await post('ops', { project: 'web', canvas, ops: [box('a', 0, 0), box('b', 400, 0), { op: 'arrow', arrow: { id: 'in', from: 'a', to: 'b' } }] })
    await post('ops', { project: 'web', canvas: 'pictures', ops: [{ op: 'set', id: 'there', props: { view: true } }] })
    await page.reload()
    await see('.window .there .tag')
    await see('.inner-pic .hit')
    for (let n = 0; n < 6; n++) await press('-')
    await soon(async () => {
      // The names in a window grow with the canvas around it, like all names of sections.
      const [name, want] = await page.$eval('.window .there .tag', (t) => [new DOMMatrix(getComputedStyle(t).transform).a, Math.min(2.6, 1 / new DOMMatrix(document.querySelector<HTMLElement>('.pan')!.style.transform).a)])
      assert.ok(want > 1.5 && Math.abs(name - want) < 0.15, `${name} for ${want}`)
      // A wide line in a box would take clicks from what is around it.
      assert.equal(await page.$eval('.inner-pic .hit', (p) => getComputedStyle(p).strokeWidth), '16px')
    })
  })

  // ---------- tables ----------

  use('types in a table, makes a chart of it, and sees the chart follow', 'table', [], async ({ page, see, gone, click, press, inside, count }) => {
    await click('[aria-label="Add"]')
    await (await see('.insert ::-p-text(Or paste)'))!.click()
    await see('.tbl.editing textarea')
    for (const word of ['Apples', '12', 'crisp, "sweet"', 'Pears', '7', 'مرحبا 🍐']) await page.keyboard.type(word), await press('Tab')
    const table = () => saved('table').items.find((i) => i.type === 'table')!
    await soon(() => assert.equal(table().text, 'Name,Amount,Notes\nApples,12,"crisp, ""sweet"""\nPears,7,مرحبا 🍐\n,,'))
    await press('Escape')
    await gone('.tbl.editing')
    await (await see('.ui.bar ::-p-text(Chart)'))!.click()
    await soon(() => assert.equal(saved('table').arrows.length, 1))
    const chart = await inside('chart')
    const shows = (text: RegExp) => soon(async () => assert.match((await chart.$$eval('svg text', (all) => all.map((x) => x.textContent))).join(' '), text))
    await shows(/12 Apples 7 Pears/)

    // The chart follows while the number is being typed, before it is saved.
    await click('[data-cell="0,1"]')
    await see('.tbl.editing textarea')
    await page.keyboard.type('44')
    await shows(/44 Apples/)
    assert.match(table().text!, /Apples,12,/)
    await press('Enter')
    await soon(() => assert.match(table().text!, /Apples,44,/))
    await press('ArrowDown')
    await press('ArrowLeft')
    await page.keyboard.type('Plums')
    await press('Tab')
    await page.keyboard.type('30')
    await shows(/44 Apples 7 Pears 30 Plums/)

    // Undo in a cell with nothing typed takes back the last edit, on the canvas's own steps.
    await press('Enter')
    await soon(() => assert.match(table().text!, /Plums,30,\n,,$/))
    await press('Control z')
    await soon(() => assert.match(table().text!, /Plums,30,$/))
    await press('Control z')
    await soon(() => assert.match(table().text!, /Plums,,$/))

    await click('.tbl .add-row')
    await soon(() => assert.equal(table().text!.split('\n').length, 5))
    await click('.tbl [aria-label="Column Amount"]')
    await (await see('.menu ::-p-text(Sort Z to A)'))!.click()
    await soon(() => assert.match(table().text!, /^Name,Amount,Notes\nApples,44,.*\nPears,7,/))
    await click('.tbl [aria-label="Column Amount"]')
    await (await see('.menu ::-p-text(Show the sum)'))!.click()
    await soon(() => assert.deepEqual(table().cols, { Amount: { foot: 'sum' } }))
    await soon(async () => assert.match(await page.$eval('.tbl tfoot', (e) => e.textContent!), /Sum 51/))
    await soon(async () => assert.equal(await count('.tbl tbody tr'), 4))
  })

  use('ticks a box, picks a choice, and fills cells by pasting into one', 'kinds', [{ op: 'add', item: { id: 't', type: 'table', text: 'Task,Done,Who\nA,no,Sam\nB,yes,Alex\nC,no,Sam\nD,no,Alex', x: 0, y: 0, w: 480 } }], async ({ page, see, click, press }) => {
    const text = () => one('kinds', 't').text!
    await click('[data-cell="0,1"] [role=checkbox]')
    await soon(() => assert.match(text(), /A,yes,Sam/))
    await click('[data-cell="1,2"]')
    await (await see('.tbl .choices ::-p-text(Sam)'))!.click()
    await soon(() => assert.match(text(), /B,yes,Sam/))
    await click('[data-cell="3,0"]')
    await page.evaluate(() => {
      const data = new DataTransfer()
      data.setData('text/plain', 'E\tyes\nF\tno\n')
      document.querySelector('.tbl textarea')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await soon(() => assert.equal(text(), 'Task,Done,Who\nA,yes,Sam\nB,yes,Sam\nC,no,Sam\nE,yes,Alex\nF,no,'))
    await press('Escape')
  })

  use('makes a table from pasted cells and from a dropped .csv file', 'cells', [], async ({ page, see, count }) => {
    await see('.hello')
    await page.evaluate(() => {
      const data = new DataTransfer()
      data.setData('text/plain', 'City\tPeople\nAmman\t4000000\n')
      dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await soon(() => assert.equal(saved('cells').items[0]?.text, 'City,People\nAmman,4000000'))
    await page.evaluate(() => {
      const data = new DataTransfer()
      data.items.add(new File(['a,b\n"x,y",2\n'], 'stock list.csv', { type: 'text/csv' }))
      document.querySelector('.stage')!.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true, clientX: 900, clientY: 600 }))
    })
    await soon(() => assert.deepEqual(saved('cells').items.map((i) => [i.type, i.title, i.text]).at(-1), ['table', 'stock list', 'a,b\n"x,y",2']))
    await soon(async () => assert.equal(await count('.tbl'), 2))
  })

  // ---------- getting there ----------

  use('gets home from an address that makes no sense', '', [], async ({ page, see }) => {
    await page.goto('about:blank')
    await page.goto(`http://localhost:${main.port}/#web/%E0%A4%A`)
    await see('.home')
    await page.evaluate(() => void (location.hash = 'web/start'))
    await see('.stage')
    await page.evaluate(() => void (location.hash = '%'))
    await see('.home')
  })

  // ---------- notes ----------

  const OLD = '- an old line\n# not a heading\nmy_file_name **stars**'
  use('writes a note in Markdown, checks a box in it, and old notes stay as they were', 'markdown', [{ op: 'add', item: { type: 'note', id: 'old', text: OLD, x: 600, y: 0, w: 260, h: 140 } }], async ({ page, see, gone, press, pick, at, click, count }) => {
    assert.equal(await page.$eval('[data-id="old"] .note', (el) => (el as HTMLElement).innerText), OLD)
    await pick('n', 'note')
    const p = await at('.stage', 200, 200)
    await page.mouse.click(p.x, p.y)
    await see('.note[contenteditable]')
    await page.keyboard.type('# Shopping')
    await press('Shift Enter')
    await page.keyboard.type('- [ ] milk')
    await press('Enter')
    await page.keyboard.type('bread')
    await press('Enter')
    await press('Tab')
    await page.keyboard.type('brown ')
    await press('Control b')
    await page.keyboard.type('only')
    await press('Escape')
    await gone('[contenteditable]')
    const made = () => saved('markdown').items.find((i) => i.id !== 'old')!
    await soon(() => assert.equal(made().text, '# Shopping\n- [ ] milk\n- [ ] bread\n  - [ ] brown **only**'))
    assert.equal(made().md, true)
    await see('.nt h1')
    assert.equal(await count('.nt .nt-box'), 3)
    await click('.nt li:nth-child(2) .nt-box')
    await soon(() => assert.equal(made().text, '# Shopping\n- [ ] milk\n- [x] bread\n  - [ ] brown **only**'))
    await see('.nt li.nt-done')
    await gone('[contenteditable]')
    assert.equal(one('markdown', 'old').md, undefined)
    assert.equal(one('markdown', 'old').text, OLD)
  })

  use('writes on the page of a note while someone else writes in it too, follows a link, and comes back to the same place', 'page', [
    { op: 'add', item: { type: 'note', id: 'plan', md: true, text: '# Plan\n- [ ] one\nSee [[Next steps]]', x: 0, y: 0, w: 320, h: 140, auto: true } },
  ], async ({ page, see, gone, press, at, click, says, view }) => {
    const was = await view()
    await click('[data-id="plan"] .note', 200, 100)
    await press('Shift Enter')
    await see('.note-read h1')
    await click('.note-read .nt-box')
    await soon(() => assert.match(one('page', 'plan').text!, /- \[x\] one/))
    await press('Enter')
    await see('.note-write')
    await press('Enter')
    await page.keyboard.type('Mine, typed here')
    // Someone else changes the same note before those words are saved.
    await post('ops', { project: 'web', canvas: 'page', ops: [{ op: 'set', id: 'plan', props: { text: one('page', 'plan').text!.replace('# Plan', '# Plan for May') } }] })
    await page.keyboard.type(' and on')
    await soon(() => assert.equal(one('page', 'plan').text, '# Plan for May\n- [x] one\nSee [[Next steps]]\nMine, typed here and on'))
    await says('.note-write', /Plan for May[\s\S]*Mine, typed here and on/)
    await press('Control e')
    // The read view holds the note once, with nothing left over from writing.
    await see('.note-read h1')
    assert.ok(!(await page.$eval('.note-read', (el) => el.textContent)).includes('# Plan'))
    await click('.note-read [data-wl]')
    await see('.note-missing')
    await click('.note-missing .solid')
    await see('.note-write')
    await page.keyboard.type('First step')
    await press('Escape')
    await gone('.note-page')
    await soon(() => assert.ok(saved('page').items.some((i) => i.text === '# Next steps\n\nFirst step' && i.md)))
    assert.deepEqual(await view(), was)
    await at('[data-id="plan"]')
  })

  use("opens today's note with one key, ready to write", 'today-from', [], async ({ page, see, press }) => {
    await see('.hello')
    await press('j')
    await see('.note-write')
    await page.keyboard.type('Call the printer')
    await press('Escape')
    await soon(() => {
      const [note] = saved('daily-notes').items
      assert.match(note.id, /^day-\d{4}-\d{2}-\d{2}$/)
      assert.match(note.text!, /## Today\n- \[ \] Call the printer\n/)
    })
    assert.match(await page.evaluate(() => location.hash), /web\/daily-notes$/)
    // The same key later finds the same note.
    await press('j')
    await see('.note-read .nt-box')
    assert.equal(saved('daily-notes').items.length, 1)
  })

  use('clicks a tag and sees everything that has it', 'tags', [
    { op: 'add', item: { type: 'note', id: 'a', md: true, text: 'First one #garden', x: 0, y: 0, w: 260, h: 110 } },
    { op: 'add', item: { type: 'note', id: 'b', md: true, text: 'Second one #garden/seeds', x: 0, y: 200, w: 260, h: 110 } },
  ], async ({ click, says, count, press, gone }) => {
    await click('[data-id="a"] .hashtag')
    await says('.tagged h2', '#garden')
    await soon(async () => assert.equal(await count('.tagged li'), 2))
    await press('Escape')
    await gone('.tagged')
  })

  use('starts a meeting note from the Add panel, pastes Markdown as a note, and copies it back', 'templates', [], async ({ page, see, press, gone }) => {
    await see('.hello')
    await press('i')
    await (await see('.add-notes button'))!.click()
    await see('.note-write')
    await page.keyboard.type('Ship on Friday')
    await press('Escape')
    await gone('.note-page')
    await soon(() => assert.match(saved('templates').items[0].text!, /## To do\n- \[ \] |## Talked about\n- Ship on Friday/))
    await press('Escape')
    await page.evaluate(() => {
      const data = new DataTransfer()
      data.setData('text/plain', '## Pasted\n- [ ] yes')
      dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }))
    })
    await soon(() => assert.ok(saved('templates').items.some((i) => i.md && i.text === '## Pasted\n- [ ] yes')))
    await see('.nt h2')
  })

  // ---------- pictures, video and PDF ----------

  use('pins a note to a moment of a video, and the note leads back', 'pin', [], async ({ page, see, click, press, gone, count }) => {
    await put('pin', 'clip.webm', clip(), 0, 0, 640, 360)
    await click('[data-id=clip-webm]', 320, 100)
    await see('[data-id=clip-webm].inside video')
    const time = () => page.$eval('video', (v) => v.currentTime)
    await soon(async () => assert.ok(await page.$eval('video', (v) => v.readyState >= 1)))
    await page.$eval('video', (v) => (v.currentTime = 5))
    await click('.ui.bar button[title="A note that leads back to this moment"]')
    await see('.item.is-note [contenteditable]')
    await page.keyboard.type('Look here')
    await press('Escape')
    await gone('.item.is-note [contenteditable]')
    await soon(() => assert.match(saved('pin').items.find((i) => i.type === 'note')?.text ?? '', /^\[\[clip\.webm#0:05\]\]\n+Look here/))
    await press('Escape')
    await page.$eval('video', (v) => (v.currentTime = 0))
    await click('.item.is-note [data-wl]')
    await soon(async () => assert.equal(Math.round(await time()), 5))
    // Selected, the video shows the moments that have a note.
    await click('[data-id=clip-webm]', 320, 100)
    await see('.ui.bar .pin-at')
    assert.equal(await count('.ui.bar .pin-at'), 1)
  })

  use('saves a frame of a video and cuts a part out of a picture, each leading back', 'pieces', [], async ({ page, see, click, press, at, drag, gone }) => {
    await put('pieces', 'clip.webm', clip(), 0, 0, 640, 360)
    await click('[data-id=clip-webm]', 320, 100)
    await soon(async () => assert.ok(await page.$eval('video', (v) => v.readyState >= 2)))
    await page.$eval('video', (v) => (v.currentTime = 3))
    await click('.ui.bar button[title="Save the picture you see as its own thing"]')
    const frame = await soon(() => saved('pieces').items.find((i) => i.type === 'image' && i.text === '[[clip.webm#0:03]]') ?? assert.fail('no frame'))
    assert.deepEqual([frame.w, frame.h], [640, 360])
    await see(`[data-id="${frame.id}"] .came-from [data-wl]`)
    await soon(async () => assert.equal(await page.$eval(`[data-id="${frame.id}"] img`, (i) => (i as HTMLImageElement).naturalWidth), 320))
    await click(`[data-id="${frame.id}"]`)
    await click('.ui.bar button[title="Save a part as its own picture"]')
    const a = await at('.cut-area img', 0, 0)
    const size = await page.$eval('.cut-area img', (i) => [i.clientWidth, i.clientHeight])
    await drag({ x: a.x + 2, y: a.y + 2 }, { x: a.x + size[0] / 2, y: a.y + size[1] / 2 })
    // Keys in here must not reach the canvas behind it.
    await press('Delete')
    await click('.cutter button.solid')
    await gone('.cutter')
    const part = await soon(() => saved('pieces').items.find((i) => i.text === '[[clip 0-03.png]]') ?? assert.fail('no part'))
    assert.ok(Math.abs(part.w / part.h - 16 / 9) < 0.1, `${part.w}x${part.h}`)
    assert.equal(saved('pieces').items.length, 3)
  })

  use('quotes words from a page of a PDF and pins a note to it', 'quote', [box('by', -260, 0)], async ({ page, see, click, press, at, drag, gone, view }) => {
    await put('quote', 'deck.pdf', pdf(['Costs stayed flat', 'Revenue grew']), 0, 0, 600, 780)
    await click('[data-id=deck-pdf]', 300, 400)
    await see('[data-id=deck-pdf].inside .textLayer span')
    const a = await at('.textLayer span', 0)
    const wide = await page.$eval('.textLayer span', (e) => e.getBoundingClientRect().width)
    await drag({ x: a.x + 1, y: a.y }, { x: a.x + wide - 1, y: a.y })
    await see('.ui.bar button[title="A note with these words"]')
    // The toolbar got wider and makes room at once, or the next click lands on another button.
    const end = await page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      return innerWidth - document.querySelector('.ui.bar')!.getBoundingClientRect().right
    })
    assert.ok(end >= 7, `the toolbar ends ${end} from the edge`)
    await click('.ui.bar button[title="A note with these words"]')
    await see('.item.is-note [contenteditable]')
    await press('Escape')
    await gone('.item.is-note [contenteditable]')
    await soon(() => assert.match(saved('quote').items.find((i) => i.type === 'note')?.text ?? '', /^> Costs stayed fla[\s\S]*\[\[deck\.pdf#p1\]\]/))
    await press('Escape')
    // The view moves so the note is in sight.
    await soon(async () => assert.ok((await view()).k < 1))
    await click('[data-id=deck-pdf]', 200, 200)
    await click('.ui.bar button[title="A note that leads back to this page"]')
    await soon(() => assert.equal(saved('quote').items.filter((i) => i.type === 'note').length, 2))
  })

  use('plays both videos also when one of them loads late', 'late', [], async ({ page, see, click, press }) => {
    await put('late', 'first.webm', clip(), 0, 0, 480, 270)
    await put('late', 'second.webm', clip(), 560, 0, 480, 270)
    await see('[data-id=second-webm]')
    await press('Control a')
    // The first video waits until both were told to play.
    const held: (() => void)[] = []
    let open = false
    await page.setCacheEnabled(false)
    await page.setRequestInterception(true)
    page.on('request', (r) => void (!open && r.url().includes('first.webm') ? held.push(() => void r.continue()) : r.continue()))
    await click('.ui.bar button[title="Side by side, moving together"]')
    await page.waitForFunction(() => { const [a, b] = document.querySelectorAll<HTMLVideoElement>('.compare video'); return a?.readyState === 0 && b?.readyState > 0 })
    await click('.compare footer button[aria-label="Play both"]')
    open = true
    held.forEach((go) => go())
    await soon(async () => {
      const at = await page.$$eval('.compare video', (all) => all.map((v) => (v as HTMLVideoElement).currentTime))
      assert.ok(at[0] > 0.5 && Math.abs(at[0] - at[1]) < 0.3, String(at))
    })
  })

  use('looks at two videos together, and says when a picture cannot be loaded', 'together', [
    { op: 'add', item: { id: 'gone', type: 'image', title: 'gone.png', src: 'gone.png', x: 0, y: 420, w: 400, h: 260 } },
  ], async ({ page, see, click, press, says, gone }) => {
    await says('[data-id=gone] .broken span', 'This picture could not be loaded.')
    await put('together', 'clip.webm', clip(), 0, 0, 480, 270)
    await put('together', 'clip.webm', clip(), 560, 0, 480, 270)
    await click('.stage', 200, 120)
    await press('Control a')
    await page.keyboard.down('Shift')
    await click('[data-id=gone]')
    await page.keyboard.up('Shift')
    await click('.ui.bar button[title="Side by side, moving together"]')
    await click('.compare footer button[aria-label="Play both"]')
    await soon(async () => {
      const at = await page.$$eval('.compare video', (all) => all.map((v) => (v as HTMLVideoElement).currentTime))
      assert.ok(at[0] > 0.5 && Math.abs(at[0] - at[1]) < 0.3, String(at))
    })
    await click('.compare footer button[aria-label="Pause both"]')
    await press('Delete')
    await click('.compare header button')
    await gone('.compare')
    assert.equal(saved('together').items.length, 3)
  })

  use('coasts with the arrow keys, jumps to a far place, and closes the map from the keyboard', 'getting-around', [
    { op: 'add', item: { type: 'text', id: 'light', text: 'Light', size: 64, x: 40, y: 40, w: 280, h: 80 } },
    { op: 'add', item: { type: 'section', id: 'reactions', title: 'reactions', x: 40, y: 140, w: 480, h: 280 } },
    box('near', 80, 200),
    { op: 'add', item: { type: 'text', id: 'water', text: 'Water', size: 64, x: 3000, y: 40, w: 320, h: 80 } },
    { op: 'add', item: { type: 'shape', shape: 'round', id: 'lantern', text: 'Lanternwick', x: 3200, y: 200, w: 180, h: 90 } },
  ], async ({ page, press, see, gone, click, says, view }) => {
    const start = await view()
    await press('ArrowRight')
    assert.ok((await view()).x > start.x + 40)
    await press('Control f')
    await see('.places')
    assert.match(await page.$eval('.places', (el) => el.textContent ?? ''), /All projects/)
    await page.keyboard.type('Lanternwick')
    await press('Enter')
    await soon(async () => assert.ok((await view()).x > 2000))
    await press('m')
    await see('.map')
    await soon(async () => assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.map'))))
    await press('Escape')
    await gone('.map')
    await press('Escape')
    await says('.where b', 'Water')
    const x = one('getting-around', 'lantern').x
    const at = await view()
    await click('[data-id="lantern"]')
    await see('.frame')
    await page.keyboard.down('Space')
    await press('ArrowLeft')
    await page.keyboard.up('Space')
    assert.equal(one('getting-around', 'lantern').x, x)
    assert.ok((await view()).x < at.x - 40)
    await page.evaluate(() => void (location.hash = ''))
    await see('.home')
    const find = await page.$eval('.find input', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
    await page.mouse.click(find.x, find.y)
    await page.keyboard.type('Lanternwick')
    await see('.results a')
    await press('ArrowDown')
    await soon(async () => {
      const marks = await page.$$eval('.results a', (all) => all.map((a) => a.getAttribute('aria-current')))
      assert.ok(marks.length >= 2)
      assert.equal(marks.filter(Boolean).length, 1)
      assert.equal(marks[1], 'true')
    })
  })

  use('puts a gallery drawing on this canvas', 'gallery-shelf', [], async ({ see, gone, click, press }) => {
    await click('[aria-label="Add"]')
    await see('.insert')
    await click('[aria-label="Gallery"]')
    await gone('.insert')
    await see('dialog.gallery')
    await see('dialog.gallery button.use')
    await click('dialog.gallery button.use')
    await soon(() => assert.ok(saved('gallery-shelf').items.length >= 3))
    await gone('dialog.gallery')
    await click('[aria-label="Add"]')
    await click('[aria-label="Gallery"]')
    await see('dialog.gallery')
    await press('Escape')
    await gone('dialog.gallery')
  })
})
