// Canvases inside boxes, zoomed into and out of like a person would, in a real browser.
// npm run build && npm run test:web   It makes its own server and folder, and never touches real canvases.
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import puppeteer, { type Browser, type Page } from 'puppeteer-core'
import { findChrome } from '../../src/shot.ts'
import type { Doc, Item, Op } from '../../src/types.ts'

const root = path.join(import.meta.dirname, '../..')
const slow = process.env.CI ? 3 : 1 // the computers there are busy
const pictures = path.join(os.tmpdir(), 'skitter-web-tests') // of what went wrong
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-dive-web-'))
let port = 0
let app: ChildProcess
let browser: Browser

async function soon<T>(check: () => T | Promise<T>, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms * slow; ; await new Promise((r) => setTimeout(r, 25))) {
    try {
      return await check()
    } catch (e) {
      if (Date.now() > end) throw e
    }
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** While one canvas takes over from another, the page cannot be clicked. */
const settled = () => wait(500 * slow)
const post = async (action: string, data: object) => {
  const r = await fetch(`http://localhost:${port}/api/${action}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify(data) })
  assert.ok(r.ok, `${action}: ${await r.clone().text()}`)
  return r.json()
}
const saved = (project: string, canvas: string): Doc => JSON.parse(fs.readFileSync(path.join(dir, project, canvas, 'canvas.json'), 'utf8'))
const box = (id: string, x: number, y: number, text: string, more: Partial<Item> = {}): Op => ({ op: 'add', item: { id, type: 'shape', shape: 'round', text, x, y, w: 260, h: 160, ...more } })

/** A shop with something inside Payments, and something inside what is in there. */
async function shop(project: string) {
  await post('create', { project, canvas: 'shop' })
  await post('ops', { project, canvas: 'shop', ops: [box('pay', 0, 0, 'Payments'), box('cart', 500, 0, 'Cart')] })
  await post('inside', { project, canvas: 'shop', id: 'pay' })
  await post('ops', { project, canvas: 'payments', ops: [box('card', 0, 0, 'Card'), box('refunds', 500, 0, 'Refunds')] })
  await post('inside', { project, canvas: 'payments', id: 'refunds' })
  await post('ops', { project, canvas: 'refunds', ops: [box('ask', 0, 0, 'Ask')] })
}

async function visit(hash: string, { width = 1280, height = 800, motion = false } = {}) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e)))
  page.setDefaultTimeout(8000 * slow)
  await page.setViewport({ width, height })
  await page.emulateFocusedPage(true)
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion ? 'no-preference' : 'reduce' }])
  await page.goto(`http://localhost:${port}/#${hash}`)
  await page.waitForSelector('.item')
  // The box shows what is inside it before anyone zooms towards it.
  await page.waitForSelector('.inner-pic.some')
  return { page, context, errors }
}
const where = (page: Page) => page.evaluate(() => location.hash.slice(1))
const crumbs = (page: Page) => page.$$eval('.crumbs button', (b) => b.map((x) => x.textContent))
const zoom = (page: Page) => page.$eval('.world', (w) => new DOMMatrix(getComputedStyle(w).transform).a)
const middle = async (page: Page, sel: string) => {
  const b = (await (await page.waitForSelector(sel))!.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
/** The same, once it no longer moves. */
const still = async (page: Page, sel: string) => {
  for (let was = await middle(page, sel); ; ) {
    await wait(200)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const is = await middle(page, sel)
    if (Math.hypot(is.x - was.x, is.y - was.y) < 1) return is
    was = is
  }
}
/** One notch of a mouse wheel with Ctrl held: -1 comes closer, 1 goes away. */
async function notch(page: Page, at: { x: number; y: number }, way: -1 | 1) {
  await page.mouse.move(at.x, at.y)
  await page.keyboard.down('Control')
  await page.mouse.wheel({ deltaY: way * 100 })
  await page.keyboard.up('Control')
  await wait(60)
}
/** Zoom until the address is another one. */
async function until(page: Page, at: { x: number; y: number }, way: -1 | 1, hash: string) {
  for (let n = 0; n < 30 && (await where(page)) !== hash; n++) await notch(page, at, way)
  await soon(async () => assert.equal(await where(page), hash))
  // Arriving takes a moment, and zooming right away is left alone.
  await wait(800)
}

before(async () => {
  assert.ok(fs.existsSync(path.join(root, 'dist/index.html')), 'Run npm run build first')
  const executablePath = findChrome()
  assert.ok(executablePath, 'This needs Chrome, Chromium or Edge. Set SKITTER_CHROME to its path')
  const s = net.createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  port = (s.address() as net.AddressInfo).port
  s.close()
  await once(s, 'close')
  // No agent on this computer, as far as this server can see.
  const none = Object.fromEntries(['CLAUDE', 'CODEX', 'OPENCODE'].map((n) => [`SKITTER_${n}`, path.join(dir, 'none')]))
  app = spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, ...none, SKITTER_PORT: String(port), SKITTER_DIR: dir }, stdio: ['ignore', 'ignore', 'inherit'] })
  await soon(async () => assert.ok(await fetch(`http://localhost:${port}/api/health`).then((r) => r.ok, () => false), 'Skitter did not start'), 20_000)
  browser = await puppeteer.launch({ executablePath, args: process.env.CI ? ['--no-sandbox'] : [] })
})
after(async () => {
  await browser?.close()
  if (app && app.exitCode === null) app.kill(), await once(app, 'exit')
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

describe('canvases inside boxes', { concurrency: 3 }, () => {
  const use = (name: string, hash: string, run: (page: Page) => Promise<void>, how: Parameters<typeof visit>[1] = {}) =>
    it(name, { timeout: 60_000 * slow }, async () => {
      await shop(hash.split('/')[0])
      const { page, context, errors } = await visit(hash, how)
      try {
        await run(page)
        assert.deepEqual(errors, [])
      } catch (e) {
        fs.mkdirSync(pictures, { recursive: true })
        const at = path.join(pictures, `dive-${hash.split('/')[0]}.png`)
        await page.screenshot({ path: at as `${string}.png` })
        throw new Error(`${(e as Error).message}\nPicture: ${at}`, { cause: e })
      } finally {
        await context.close()
      }
    })

  for (const motion of [false, true])
    use(`zooming onto a box goes in, and zooming out comes back${motion ? ', with motion' : ''}`, `${motion ? 'moving' : 'still'}/shop`, async (page) => {
      const p = motion ? 'moving' : 'still'
      const pay = await still(page, '[data-id="pay"]')
      await until(page, pay, -1, `${p}/payments`)
      assert.deepEqual(await crumbs(page), ['Shop'])
      // And further, into what is in there.
      await until(page, await still(page, '[data-id="refunds"]'), -1, `${p}/refunds`)
      assert.deepEqual(await crumbs(page), ['Shop', 'Payments'])
      const centre = { x: 640, y: 400 }
      await until(page, centre, 1, `${p}/payments`)
      // Back at the box that was left, not somewhere else.
      const r = await middle(page, '[data-id="refunds"]')
      assert.ok(Math.abs(r.x - 640) < 320 && Math.abs(r.y - 400) < 250, `${r.x},${r.y}`)
      await until(page, centre, 1, `${p}/shop`)
      assert.deepEqual(await crumbs(page), [])
      assert.ok(await page.$('[data-id="pay"]'))
    }, { motion })

  use('nothing on screen moves at the moment one canvas takes over from the other', 'jump/shop', async (page) => {
    // Where a word stands when the old picture is taken, and when the new one is.
    await page.evaluate(() => {
      const card = () => [...document.querySelectorAll<HTMLElement>('.world > .item .label, .world [data-near] .there .label')].filter((e) => e.textContent === 'Card').map((e) => e.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2, r.width])[0]
      const inBox = () => [...document.querySelectorAll<HTMLElement>('.world > [data-id="pay"] .there .label')].filter((e) => e.textContent === 'Card').map((e) => e.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2, r.width])[0]
      const all: number[][][] = ((window as unknown as { swaps: number[][][] }).swaps = [])
      const start = document.startViewTransition.bind(document)
      document.startViewTransition = ((change: () => Promise<void>) => {
        const out = location.hash.endsWith('payments')
        const was = card()
        return start(async () => (await change(), void all.push([was!, (out ? inBox() : card())!])))
      }) as typeof document.startViewTransition
    })
    await until(page, await middle(page, '[data-id="pay"]'), -1, 'jump/payments')
    await until(page, { x: 640, y: 400 }, 1, 'jump/shop')
    const swaps = await page.evaluate(() => (window as unknown as { swaps: number[][][] }).swaps)
    assert.equal(swaps.length, 2)
    for (const [was, is] of swaps) was.forEach((v, n) => assert.ok(Math.abs(v - is[n]) < 3, `${was} became ${is}`))
    // With less motion every change takes 1 ms, so a read in that moment would see the old place.
  }, { motion: true })

  use('goes in all the same when the picture inside comes late, or when zooming towards a corner', 'late/shop', async (page) => {
    const held: (() => void)[] = []
    let slow = true
    await page.setRequestInterception(true)
    page.on('request', (r) => { const go = () => void r.continue(); slow && r.url().includes('/api/inner') ? held.push(go) : go() })
    await page.reload()
    const pay = await still(page, '[data-id="pay"]')
    for (let n = 0; n < 14; n++) await notch(page, pay, -1)
    assert.equal(await where(page), 'late/shop')
    slow = false
    for (const go of held) go()
    await page.waitForSelector('[data-id="pay"] .inner-pic.some')
    await until(page, pay, -1, 'late/payments')
    await until(page, { x: 640, y: 400 }, 1, 'late/shop')
    await page.keyboard.press('0')
    await wait(500)
    const b = (await (await page.waitForSelector('[data-id="pay"]'))!.boundingBox())!
    await until(page, { x: b.x + 14, y: b.y + 14 }, -1, 'late/payments')
  })

  use('does not go in by passing: a plain box, the space beside, moving about, or being close already', 'passing/shop', async (page) => {
    const cart = await middle(page, '[data-id="cart"]')
    for (let n = 0; n < 14; n++) await notch(page, cart, -1)
    await page.keyboard.press('0')
    await wait(500)
    const pay = await middle(page, '[data-id="pay"]')
    // Zooming beside the box, over its edge of the screen.
    for (let n = 0; n < 14; n++) await notch(page, { x: pay.x, y: 120 }, -1)
    await page.keyboard.press('0')
    await wait(500)
    // Selected and zoomed to, it fills the window. That is a flight, not a zoom, and zooming on from there stays too.
    await page.mouse.click(pay.x, (await middle(page, '[data-id="pay"]')).y + 20)
    await page.keyboard.down('Shift')
    await page.keyboard.press('2')
    await page.keyboard.up('Shift')
    await wait(500)
    await page.keyboard.press('Escape')
    for (let n = 0; n < 6; n++) await notch(page, { x: 640, y: 400 }, -1)
    // Moving the canvas while close.
    await page.mouse.wheel({ deltaY: 200 })
    await wait(600)
    assert.equal(await where(page), 'passing/shop')
    // Zooming out here goes nowhere: there is nothing above.
    for (let n = 0; n < 20; n++) await notch(page, { x: 640, y: 400 }, 1)
    assert.equal(await where(page), 'passing/shop')
  })

  use('opens from the menu, leads back by the path and by Back, and a double click still writes', 'menu/shop', async (page) => {
    const cart = await middle(page, '[data-id="cart"]')
    await page.mouse.click(cart.x, cart.y, { count: 2 })
    await page.waitForSelector('[data-id="cart"] [contenteditable]')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await page.mouse.click(cart.x, cart.y, { button: 'right' })
    await page.waitForSelector('.menu button')
    await page.$$eval('.menu button', (all) => all.find((b) => b.textContent!.startsWith('Open inside'))!.click())
    await soon(async () => assert.equal(await where(page), 'menu/cart'))
    await settled()
    assert.equal(saved('menu', 'shop').items.find((i) => i.id === 'cart')!.inner, 'cart')
    await page.waitForSelector('.hello')
    assert.deepEqual(await crumbs(page), ['Shop'])
    await page.click('[aria-label="Back"]')
    await soon(async () => assert.equal(await where(page), 'menu/shop'))
    await settled()
    await page.waitForSelector('[data-id="cart"] .dive-sign')
    await page.keyboard.press('0')
    await wait(600)
    await page.locator('[data-id="pay"] .dive-sign').click()
    await soon(async () => assert.equal(await where(page), 'menu/payments'))
    await settled()
    await page.waitForSelector('.crumbs button')
    await page.click('.crumbs button')
    await soon(async () => assert.equal(await where(page), 'menu/shop'))
    await settled()
    assert.ok(await zoom(page) > 0.5)
  })

  use('a copy of a box leads to the same canvas, and boxes that hold each other do no harm', 'loop/shop', async (page) => {
    const pay = await middle(page, '[data-id="pay"]')
    await page.mouse.click(pay.x, pay.y + 20)
    await page.keyboard.down('Control')
    await page.keyboard.press('d')
    await page.keyboard.up('Control')
    await soon(() => assert.deepEqual(saved('loop', 'shop').items.filter((i) => i.inner === 'payments').length, 2))
    await post('ops', { project: 'loop', canvas: 'payments', ops: [{ op: 'set', id: 'card', props: { inner: 'shop' } }] })
    // The copy lies on top of the first one, and leads to the same place.
    await page.locator('[data-id="pay-2"] .dive-sign').click()
    await soon(async () => assert.equal(await where(page), 'loop/payments'))
    await settled()
    await page.locator('[data-id="card"] .dive-sign').click()
    await soon(async () => assert.equal(await where(page), 'loop/shop'))
    await settled()
    assert.deepEqual(await crumbs(page), ['Shop', 'Payments'])
    await page.locator('[data-id="pay-2"] .dive-sign').click()
    await soon(async () => assert.equal(await where(page), 'loop/payments'))
    await settled()
    assert.equal((await crumbs(page)).length, 3)
  })

  use('says plainly that no agent can make a sketch real', 'none/shop', async (page) => {
    await page.keyboard.down('Control')
    await page.keyboard.press('a')
    await page.keyboard.up('Control')
    await page.locator('.ui.bar button ::-p-text(Make it real)').click()
    await soon(async () => assert.match(await page.$eval('.toast', (e) => e.textContent!), /No agent on this computer can make it/))
    assert.equal(saved('none', 'shop').items.length, 2)
  })
})
