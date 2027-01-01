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
const agent = (what: string, data: object) => post(`agent/${what}`, { canvas: 'web/cursors', ...data }, { 'x-agent': 'outside', 'x-agent-name': 'claude-code' })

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
