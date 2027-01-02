// The small map in the corner and at the side, used in a real browser.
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
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-map-web-'))
let base = ''
let app: ChildProcess
let browser: Browser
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
const post = async (p: string, data: object, headers: Record<string, string> = {}) => {
  const r = await fetch(`${base}/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', ...headers }, body: JSON.stringify(data) })
  assert.ok(r.ok, `${p}: ${await r.clone().text()}`)
}
const file = path.join(dir, 'web/map/canvas.json')

async function open({ width = 1280, height = 800, touch = false, canvas = 'map', view = { x: 500, y: 300, k: 0.8 } } = {}) {
  const page = await (await browser.createBrowserContext()).newPage()
  page.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e)))
  page.setDefaultTimeout(8000 * slow)
  await page.setViewport({ width, height, hasTouch: touch })
  await page.emulateFocusedPage(true)
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.evaluateOnNewDocument((key, v) => { if (!localStorage.getItem(key)) localStorage.setItem(key, v) }, `skitter-view:web/${canvas}`, JSON.stringify(view))
  await page.goto(`${base}/#web/${canvas}`)
  await page.waitForSelector('.stage .item')
  return page
}
const box = (page: Page, sel: string) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const at = (page: Page) => page.evaluate(() => {
  const [s, m] = [document.querySelector('.stage')!.getBoundingClientRect(), new DOMMatrix(document.querySelector<HTMLElement>('.pan')!.style.transform)]
  return { x: (s.width / 2 - m.e) / m.a, y: (s.height / 2 - m.f) / m.a, k: m.a }
})
/** The middle of something on the map, once the map stands still. */
const on = (page: Page, sel: string) => soon(async () => {
  const was = await box(page, sel)
  await page.evaluate(() => new Promise((r) => setTimeout(r, 200)))
  const r = await box(page, sel)
  assert.deepEqual(r, was)
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
})
const inMap = async (page: Page) => {
  const [m, v] = [await box(page, '.mm-pad'), await box(page, '.mm-view')]
  assert.ok(v.x >= m.x - 0.5 && v.y >= m.y - 0.5 && v.x + v.w <= m.x + m.w + 0.5 && v.y + v.h <= m.y + m.h + 0.5, `the view box ${JSON.stringify(v)} hangs out of ${JSON.stringify(m)}`)
}
const inView = (page: Page, id: string) => soon(async () => {
  const r = await box(page, `.item[data-id="${id}"]`)
  const { width, height } = page.viewport()!
  assert.ok(r.w > width / 5 && r.x > 0 && r.y > 0 && r.x + r.w < width && r.y + r.h < height, JSON.stringify(r))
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
  await post('create', { project: 'web', canvas: 'map' })
  const section = (id: string, title: string, color: string, x: number, y: number) => ({ op: 'add', item: { id, type: 'section', title, color, x, y, w: 1000, h: 700 } })
  const card = (id: string, x: number, y: number) => ({ op: 'add', item: { id, type: 'shape', shape: 'round', text: id, x, y, w: 260, h: 140 } })
  await post('ops', { project: 'web', canvas: 'map', ops: [section('one', 'Ideas', 'blue', 0, 0), section('two', 'Money', 'green', 3000, 0), section('three', 'Launch', 'orange', 3000, 1800), card('a', 100, 100), card('b', 3100, 100), card('c', 3100, 1900)] })
  browser = await puppeteer.launch({ executablePath, args: process.env.CI ? ['--no-sandbox'] : [] })
})
after(async () => {
  await browser?.close()
  if (app && app.exitCode === null) app.kill(), await once(app, 'exit')
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

it('goes to what you click, says its name first, and moves with the box you drag', async () => {
  const page = await open()
  const before = fs.readFileSync(file, 'utf8')
  await soon(async () => assert.deepEqual((await page.$$eval('.mm-name', (all) => all.map((e) => e.textContent))).sort(), ['Ideas', 'Launch', 'Money']))
  await inMap(page)
  const launch = await on(page, '.mm-world .mm-section[data-of="three"]')
  await page.mouse.move(launch.x, launch.y)
  await soon(async () => assert.equal(await page.$eval('.mm-head span', (e) => e.textContent), 'Launch'))
  await page.mouse.click(launch.x, launch.y)
  await inView(page, 'three')
  await inMap(page)
  // Dragged by the box, the view goes along. Past the rim it stops there.
  const from = await on(page, '.mm-view')
  const was = await at(page)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 30, from.y - 20, { steps: 4 })
  assert.ok((await at(page)).x < was.x - 300)
  await page.mouse.move(from.x - 900, from.y - 700, { steps: 4 })
  await inMap(page)
  await page.mouse.up()
  const end = await at(page)
  assert.ok(end.x < was.x - 1500 && end.y < was.y - 800)
  assert.equal(end.k, was.k)
  assert.equal(fs.readFileSync(file, 'utf8'), before)
  await page.browserContext().close()
})

it('zooms the canvas with the wheel and moves it with the keys', async () => {
  const page = await open()
  const m = await on(page, '.mm-view')
  const was = await at(page)
  await page.mouse.move(m.x, m.y)
  await page.mouse.wheel({ deltaY: -240 })
  await soon(async () => assert.ok((await at(page)).k > was.k * 1.2))
  await page.focus('.mm-pad')
  const now = await at(page)
  await page.keyboard.press('ArrowRight')
  await soon(async () => assert.ok((await at(page)).x > now.x + 50))
  await page.keyboard.press('-')
  await soon(async () => assert.ok((await at(page)).k < now.k * 0.9))
  await page.browserContext().close()
})

it('keeps the view box inside wherever the view goes, and steps back when all is in view', async () => {
  const page = await open({ view: { x: -4000, y: -2500, k: 0.5 } })
  await on(page, '.mm-view')
  await inMap(page)
  await page.mouse.move(600, 300)
  await page.keyboard.press('0')
  await soon(async () => assert.equal(await page.$eval('.minimap', (e) => getComputedStyle(e).visibility), 'hidden'))
  await page.browserContext().close()
})

it('can be larger or put away, and stays that way', async () => {
  const page = await open()
  const small = await box(page, '.mm-pad')
  await page.mouse.move(small.x + 20, small.y + 20)
  await page.locator('[aria-label="Larger map"]').click()
  await soon(async () => assert.ok((await box(page, '.mm-pad')).w > small.w * 1.15))
  await page.reload()
  await soon(async () => assert.ok((await box(page, '.mm-pad')).w > small.w * 1.15))
  // A large one leaves the chat bar alone.
  const [m, c] = [await box(page, '.mm-pad'), await box(page, '.bar-chat')]
  assert.ok(m.x >= c.x + c.w)
  await page.mouse.move(m.x + 20, m.y + 20)
  await page.locator('[aria-label="Hide the small map"]').click()
  await page.waitForSelector('.minimap', { hidden: true })
  await page.reload()
  await page.locator('[aria-label="Show the small map"]').click()
  await page.waitForSelector('.minimap .mm-view')
  await page.browserContext().close()
})

it('shows where an agent works and what it changed', async () => {
  const page = await open()
  await page.waitForSelector('.mm-view')
  await post('agent/edit', { canvas: 'web/map', changes: [{ id: 'c', text: 'Done' }] }, { 'x-agent': 'outside', 'x-agent-name': 'claude-code' })
  await page.waitForSelector('.mm-mate[data-mate="Claude"]')
  await page.waitForSelector('.mm-new')
  await page.browserContext().close()
})

it('stands above the list at the side, and points at what the list is on', async () => {
  const page = await open()
  await page.keyboard.press('m')
  await page.waitForSelector('.map .mm-view')
  assert.equal(await page.$('.ui.minimap'), null)
  const row = await page.waitForSelector('::-p-xpath(//aside[contains(@class, "map")]//button[contains(., "Launch")])')
  await row!.hover()
  await page.waitForSelector('.map .mm-point')
  await on(page, '.map .mm-view')
  await inMap(page)
  await page.browserContext().close()
})

it('opens on a phone with the map button, and makes way for what was tapped', async () => {
  const page = await open({ width: 390, height: 780, touch: true })
  assert.equal(await page.$('.minimap'), null)
  await page.locator('[aria-label="Map of this canvas"]').click()
  await page.waitForSelector('.map .mm-view')
  const p = await on(page, '.map .mm-world .mm-section[data-of="three"]')
  await page.touchscreen.tap(p.x, p.y)
  await page.waitForSelector('.map', { hidden: true })
  await soon(async () => { const v = await at(page); assert.ok(v.x > 3000 && v.x < 4000 && v.y > 1800 && v.y < 2500, JSON.stringify(v)) })
  assert.deepEqual(errors, [])
  await page.browserContext().close()
})
