// Agent cursors, seen and used in a real browser, with requests like an agent's own.
// npm run build && npm run test:web   It makes its own server and folder, and never touches real canvases.
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { after, before, it } from 'node:test'
import puppeteer, { type Browser, type Page } from 'puppeteer-core'
import { findChrome } from '../../src/shot.ts'

const root = path.join(import.meta.dirname, '../..')
const slow = process.env.CI ? 3 : 1
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-cursor-web-'))
let base = ''
let app: ChildProcess
let browser: Browser
let page: Page
const errors: string[] = []

async function soon<T>(check: () => T | Promise<T>): Promise<T> {
  for (const end = Date.now() + 8000 * slow; ; await new Promise((r) => setTimeout(r, 25))) {
    try {
      return await check()
    } catch (e) {
      if (Date.now() > end) throw e
    }
  }
}
const post = (p: string, data: object, headers: Record<string, string> = {}) => fetch(`${base}/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', ...headers }, body: JSON.stringify(data) })
const agent = (what: string, data: object, who = 'outside', name = 'claude-code') => post(`agent/${what}`, { canvas: 'web/cursors', ...data }, { 'x-agent': who, 'x-agent-name': name })

/** Where things are on the screen. */
const box = (sel: string) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const count = (sel: string) => page.$$eval(sel, (l) => l.length)
const seen = (sel: string) => soon(async () => assert.ok(await page.$eval(sel, (e) => getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0'), `${sel} is not seen`))
const onScreen = () => soon(async () => {
  const c = await box('.mate svg')
  assert.ok(c.x > 0 && c.x < 1200 && c.y > 0 && c.y < 800, `the cursor is at ${c.x}, ${c.y}`)
})

before(async () => {
  assert.ok(fs.existsSync(path.join(root, 'dist/index.html')), 'Run npm run build first')
  const executablePath = findChrome()
  assert.ok(executablePath, 'This needs Chrome, Chromium or Edge. Set SKITTER_CHROME to its path')
  const s = net.createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  const { port } = s.address() as net.AddressInfo
  s.close()
  await once(s, 'close')
  base = `http://localhost:${port}`
  app = spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, SKITTER_PORT: String(port), SKITTER_DIR: dir }, stdio: ['ignore', 'ignore', 'inherit'] })
  await soon(async () => assert.ok(await fetch(`${base}/api/health`).then((r) => r.ok, () => false), 'Skitter did not start'))
  await post('create', { project: 'web', canvas: 'cursors' })
  browser = await puppeteer.launch({ executablePath, args: process.env.CI ? ['--no-sandbox'] : [] })
  page = await browser.newPage()
  page.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e)))
  await page.setViewport({ width: 1200, height: 800 })
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.goto(`${base}/#web/cursors`)
  await page.waitForSelector('.stage')
})
after(async () => {
  await browser?.close()
  if (app && app.exitCode === null) app.kill(), await once(app, 'exit')
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

it('shows an agent at work, the same size at every zoom', async () => {
  assert.equal(await count('.mate'), 0)
  await agent('diagram', { text: 'login: Login\nhome: Home\nlogin > home' })
  await soon(async () => assert.equal(await page.$eval('.mate-tag', (e) => e.textContent), 'ClaudeDrawing'))
  await agent('read', { ids: ['login'] })
  await soon(async () => {
    const [c, i] = [await box('.mate svg'), await box('.item[data-id="login"]')]
    assert.ok(c.x > i.x && c.x < i.x + i.w + 8 && c.y > i.y && c.y < i.y + i.h + 8, 'the cursor is not on what is read')
  })
  // The view goes to what is new one picture after it is there.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const was = await box('.mate svg')
  const item = await box('.item[data-id="login"]')
  await page.locator('[aria-label="Zoom out"]').click()
  await page.locator('[aria-label="Zoom out"]').click()
  await soon(async () => assert.ok((await box('.item[data-id="login"]')).w < item.w * 0.8))
  const now = await box('.mate svg')
  assert.deepEqual([now.w, now.h], [was.w, was.h])
  assert.deepEqual(errors, [])
})

it('points from the edge to an agent out of sight, and goes there', async () => {
  await page.mouse.move(600, 400)
  await page.mouse.wheel({ deltaX: 3000, deltaY: 1500 })
  await seen('.mate-edge.mate-away')
  await page.locator('.mate-edge').click()
  await onScreen()
  assert.deepEqual(errors, [])
})

it('follows an agent until Esc or a move of the canvas', async () => {
  await page.locator('.mate-tag').click()
  await page.waitForSelector('.following')
  await agent('diagram', { text: 'far: Far away', x: 6000, y: 3000 })
  // It has gone there, and is not still where it was.
  await soon(async () => {
    const [c, i] = [await box('.mate svg'), await box('.item[data-id="far"]')]
    assert.ok(Math.abs(c.x - i.x) < 500 && Math.abs(c.y - i.y) < 400, 'the agent is not at its new box yet')
  })
  await soon(async () => {
    const c = await box('.mate svg')
    assert.ok(Math.abs(c.x - 600) < 320 && Math.abs(c.y - 400) < 240, `not in the middle: ${c.x}, ${c.y}`)
  })
  await page.keyboard.press('Escape')
  await soon(async () => assert.equal(await count('.following'), 0))
  await page.locator('.mate-tag').click()
  await page.waitForSelector('.following')
  await page.mouse.wheel({ deltaY: 100 })
  await soon(async () => assert.equal(await count('.following'), 0))
  assert.deepEqual(errors, [])
})

it('can be turned off, and is not shown while presenting or in a picture', async () => {
  const choose = async (word: string) => {
    await page.keyboard.down('Control')
    await page.keyboard.press('k')
    await page.keyboard.up('Control')
    await page.waitForSelector('dialog input')
    await page.keyboard.type(word)
    await page.keyboard.press('Enter')
    // Out of sight is not yet closed: pressed again in that moment, Ctrl+K does nothing.
    await page.waitForFunction(() => !document.querySelector('dialog'))
  }
  await choose('Hide agent cursors')
  await soon(async () => assert.equal(await count('.mate'), 0))
  await choose('Show agent cursors')
  await soon(async () => assert.equal(await count('.mate'), 1))
  await page.keyboard.down('Shift')
  await page.keyboard.press('P')
  await page.keyboard.up('Shift')
  await page.waitForSelector('.presenting, .planning')
  await soon(async () => assert.equal(await count('.mate'), 0))
  const shot = await browser.newPage()
  await shot.goto(`${base}/?shot=all#web/cursors`)
  await shot.waitForSelector('.item')
  await agent('read', { ids: ['login'] })
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(await shot.$$eval('.mate', (l) => l.length), 0)
  await shot.close()
  assert.deepEqual(errors, [])
})

// ---------- with motion ----------

/** A page that is not asked to keep still. It counts what it draws. */
async function lively(canvas: string) {
  await post('create', { project: 'web', canvas })
  const p = await browser.newPage()
  p.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e)))
  await p.setViewport({ width: 1200, height: 800 })
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]) // the computers that test may ask for less
  await p.evaluateOnNewDocument(() => {
    const w = window as any
    w.asked = 0
    const raf = requestAnimationFrame
    w.raf = raf.bind(window)
    window.requestAnimationFrame = (f) => (w.asked++, raf(f))
  })
  await p.goto(`${base}/#web/${canvas}`)
  await p.waitForSelector('.stage')
  return p
}
const rect = (p: Page, sel: string) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })

it('what an agent makes comes up where its cursor is, and then nothing moves any more', async () => {
  const p = await lively('made')
  await p.bringToFront()
  // Where the cursor is when each box is first seen.
  await p.evaluate(() => {
    const w = window as any
    w.first = {}
    const look = () => {
      const c = document.querySelector('.mate svg')?.getBoundingClientRect()
      for (const e of document.querySelectorAll<HTMLElement>('.item[data-id]')) {
        if (w.first[e.dataset.id!] || getComputedStyle(e).opacity === '0') continue
        const r = e.getBoundingClientRect()
        w.first[e.dataset.id!] = { away: c ? Math.hypot(Math.max(r.x - c.x, 0, c.x - r.right), Math.max(r.y - c.y, 0, c.y - r.bottom)) / r.width : 99, at: performance.now() }
      }
      w.raf(look)
    }
    look()
  })
  await agent('diagram', { canvas: 'web/made', text: 'direction right\na: One\nb: Two\nc: Three\nd: Four\na > b\nb > c\nc > d' })
  const first = await soon(async () => {
    const f = await p.evaluate(() => (window as any).first)
    assert.equal(['a', 'b', 'c', 'd'].filter((id) => f[id]).length, 4)
    return f
  })
  assert.ok(first.a.at <= first.b.at && first.b.at <= first.c.at && first.c.at <= first.d.at, 'not one after the other')
  assert.ok(first.d.at - first.a.at < 1500 * slow, 'the last one waited too long')
  // In widths of a box. They stand more than one apart, and a busy computer skips a few pictures.
  for (const id of ['a', 'b', 'c', 'd']) assert.ok(first[id].away < 1.5 * slow, `${id} came up ${first[id].away} boxes away from the cursor`)
  const rests = () => soon(async () => {
    const before = await p.evaluate(() => (window as any).asked)
    await new Promise((r) => setTimeout(r, 300))
    assert.equal(await p.evaluate(() => (window as any).asked), before, 'something is still being drawn')
  })
  await rests()
  assert.deepEqual(errors, [])

  // Changed again right after: it stays in sight.
  await agent('diagram', { canvas: 'web/made', text: 'e: Five' })
  await soon(async () => assert.ok(await p.$eval('.item[data-id="e"]', (e) => +getComputedStyle(e).opacity === 1)))
  await p.evaluate(() => {
    const w = window as any
    w.lost = false
    const look = () => (getComputedStyle(document.querySelector('.item[data-id="e"]')!).opacity === '0' && (w.lost = true), w.raf(look))
    look()
  })
  await agent('edit', { canvas: 'web/made', changes: [{ id: 'e', color: 'blue' }] })
  await soon(async () => assert.ok(await p.$('.item[data-id="e"].flash:not(.born)')))
  assert.equal(await p.evaluate(() => (window as any).lost), false, 'it went away when it was changed')

  // Moved: the cursor brings it along, and it ends where it belongs.
  await rests() // the view was still on its way to the new box
  const was = await rect(p, '.item[data-id="d"]')
  const { items } = JSON.parse(fs.readFileSync(path.join(dir, 'web/made/canvas.json'), 'utf8'))
  const d = items.find((i: { id: string }) => i.id === 'd')
  await p.evaluate(() => {
    const w = window as any
    w.way = []
    const look = () => {
      const [i, c] = ['.item[data-id="d"]', '.mate svg'].map((s) => document.querySelector(s)!.getBoundingClientRect())
      w.way.push([i.x, i.y, c.x, c.y])
      w.raf(look)
    }
    look()
  })
  await agent('edit', { canvas: 'web/made', changes: [{ id: 'd', x: d.x - 40, y: d.y + 160 }] })
  await soon(async () => assert.equal(await p.$eval('.mate-tag span', (e) => e.textContent), 'Moving'))
  await soon(async () => {
    const [i, c] = [await rect(p, '.item[data-id="d"]'), await rect(p, '.mate svg')]
    assert.ok(i.y > was.y + 40, 'it is not there')
    assert.ok(c.x > i.x && c.x < i.x + i.w && c.y > i.y && c.y < i.y + i.h + 8, 'the cursor is not at it')
    assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.id === 'carry').length), 0)
  })
  const way: number[][] = await p.evaluate(() => (window as any).way)
  const ys = way.map((w) => w[1])
  assert.ok(ys.every((y, n) => !n || y >= ys[n - 1] - 1), 'it went back on its way')
  assert.deepEqual(errors, [])
  await p.close()
})

it('two agents at one thing have names that can both be read', async () => {
  const p = await lively('names')
  await p.bringToFront()
  await agent('diagram', { canvas: 'web/names', text: 'login: Login\nhome: Home' })
  await agent('read', { canvas: 'web/names', ids: ['login'] })
  await agent('read', { canvas: 'web/names', ids: ['login'] }, 'second', 'codex')
  await soon(async () => {
    const at = await p.$$eval('.mate svg', (l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y] }))
    assert.ok(at.length === 2 && Math.hypot(at[0][0] - at[1][0], at[0][1] - at[1][1]) < 5, 'they are not at the same thing yet')
    const [a, b] = await p.$$eval('.mate-tag', (l) => l.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom } }))
    assert.ok(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, 'one name lies over the other')
  })
  assert.deepEqual(errors, [])
  await p.close()
})

it('a frame that is being written says where its last words are', async () => {
  const at = (html: string) => page.evaluate((html, src) => new Promise<{ x: number; y: number }>((done) => {
    const f = document.createElement('iframe')
    Object.assign(f, { src, width: 400, height: 600 })
    f.setAttribute('sandbox', 'allow-scripts')
    const hear = (e: MessageEvent) => {
      if (e.source !== f.contentWindow) return
      if (e.data?.sk === 'draft') f.contentWindow!.postMessage({ draft: html }, '*')
      if (e.data?.sk === 'pen') removeEventListener('message', hear), f.remove(), done({ x: e.data.x, y: e.data.y })
    }
    addEventListener('message', hear)
    document.body.append(f)
  }), html, '/draft/web/cursors')
  const [one, more] = [await at('<h1>Hi</h1>'), await at('<h1>Hi</h1><p>And some more words</p><style>p { color: red }</style>')]
  assert.ok(one.x > 0 && one.y > 0 && more.y > one.y && more.x > one.x, JSON.stringify([one, more]))
})
