// Measures how much work opening and moving around takes, on a small and some full made-up canvases. Fails when a full one got slow.
// npm run build && npm run speed
// Without a window Chrome draws in software: raster costs more than on a real computer and the graphics card is not measured.
// HEADED=1 npm run speed opens a window and measures it too. Leave the window in front.
// GPU=1 npm run speed uses the graphics card without a window (Linux). Nothing can cover it, but it is not quite what a window does.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import puppeteer from 'puppeteer-core'
import { findChrome } from '../src/shot.ts'

const root = path.join(import.meta.dirname, '..')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skitter-speed-'))
const port = 5400 + Math.floor(Math.random() * 90)
const nap = (ms) => new Promise((r) => setTimeout(r, ms))
const url = `http://localhost:${port}/`

/** Sections of 40 boxes, with arrows between them. Every sixth arrow has words. */
function make(name, n) {
  const [items, arrows, cols] = [[], [], Math.ceil(Math.sqrt(n / 40))]
  for (let k = 0; k < n; k++) {
    const [s, c] = [Math.floor(k / 40), k % 40]
    const [x, y] = [(s % cols) * 2000, Math.floor(s / cols) * 1500]
    if (!c) items.push({ id: `part-${s}`, type: 'section', title: `Part ${s}`, x: x - 40, y: y - 80, w: 1900, h: 1350 })
    items.push({ id: `n${k}`, type: 'shape', shape: ['round', 'rect', 'diamond', 'cylinder', 'ellipse'][k % 5], title: '', text: `Thing ${k}\nwith a short line`, x: x + (c % 8) * 230, y: y + Math.floor(c / 8) * 250, w: 180, h: 90, color: ['ink', 'red', 'blue', 'green'][k % 4], fill: ['none', 'tint', 'hatch', 'dither'][k % 4] })
    if (c % 5) arrows.push({ id: `a${k}`, from: `n${k - 1}`, to: `n${k}`, ...(k % 6 === 0 && { label: 'goes to' }) })
  }
  fs.mkdirSync(path.join(dir, 'speed', name), { recursive: true })
  fs.writeFileSync(path.join(dir, 'speed', name, 'canvas.json'), JSON.stringify({ items, arrows }))
}
make('small', 100)
make('full', 1000)

/** 60 HTML frames. Every third one never stops moving. */
function frames(name, n) {
  const at = path.join(dir, 'speed', name)
  fs.mkdirSync(at, { recursive: true })
  const items = Array.from({ length: n }, (_, k) => ({ id: `f${k}`, type: 'html', title: `Frame ${k}`, x: (k % 10) * 440, y: Math.floor(k / 10) * 340, w: 400, h: 300 }))
  const moving = '<style>i{display:block;width:80px;height:80px;background:var(--accent);animation:turn 1s linear infinite}@keyframes turn{to{transform:rotate(1turn)}}</style><i></i><h1></h1><script>let n=0;const tick=()=>{document.querySelector("h1").textContent=++n;requestAnimationFrame(tick)};tick()</script>'
  const still = '<h1>Numbers</h1><p>A short line about them.</p><sk-chart type="bar">Jan: 4, Feb: 9, Mar: 6</sk-chart>'
  items.forEach((item, k) => fs.writeFileSync(path.join(at, `${item.id}.html`), k % 3 ? still : moving))
  fs.writeFileSync(path.join(at, 'canvas.json'), JSON.stringify({ items, arrows: [] }))
}
frames('frames', 60)

const app = spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, SKITTER_PORT: String(port), SKITTER_DIR: dir }, stdio: 'ignore' })
let browser
const sent = {}

const size = { width: 1600, height: 1000 }
const middle = (all) => all.sort((a, b) => a - b)[1]
/** The middle of three goes for each number, since other programs get in the way. */
const thrice = async (go) => {
  const all = [await go(0), await go(1), await go(2)]
  return Object.fromEntries(Object.keys(all[0]).map((k) => [k, middle(all.map((a) => a[k]))]))
}

/** What one go cost: the page's work for each frame, and all the drawing behind it. */
function read(trace) {
  const events = JSON.parse(Buffer.from(trace).toString()).traceEvents
  const names = new Map(events.filter((e) => e.name === 'thread_name').map((e) => [`${e.pid} ${e.tid}`, e.args.name]))
  const page = events.find((e) => e.name === 'TimeStamp').pid
  const done = events.filter((e) => e.ph === 'X')
  const frames = done.filter((e) => e.pid === page && e.name === 'ProxyMain::BeginMainFrame').map((e) => e.dur / 1000).sort((a, b) => a - b)
  const all = (name, thread) => done.reduce((sum, e) => sum + (e.name === name && (!thread || thread.test(names.get(`${e.pid} ${e.tid}`))) ? e.dur / 1000 : 0), 0)
  return {
    mean: frames.reduce((sum, d) => sum + d, 0) / Math.max(1, frames.length),
    most: frames[Math.floor(frames.length * 0.95)] ?? 0,
    worst: frames.at(-1) ?? 0,
    raster: all('RasterTask'),
    compositor: all('RunTask', /Compositor/),
    gpu: all('RunTask', /GpuMain/),
  }
}

async function measure(canvas, close) {
  const page = await browser.newPage()
  if (!(canvas in sent)) (sent[canvas] = 0), page.on('request', (r) => { if (r.url().endsWith('/api/measure')) sent[canvas]++ })
  await page.setViewport(size)
  const cdp = await page.createCDPSession()
  const wheel = (deltaX, deltaY, modifiers = 0) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 800, y: 450, deltaX, deltaY, modifiers })
  await page.goto(`${url}#speed/${canvas}`)
  await page.waitForSelector('.world > .item')
  if (close) for (let i = 0; i < 8; i++) await wheel(0, -30, 2)
  await nap(2500)
  const go = (step) => thrice(async () => {
    await page.tracing.start({ categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc'] })
    await page.evaluate(() => console.timeStamp())
    for (let i = 0; i < 24; i++) await step(i), await nap(8)
    await nap(100)
    return read(await page.tracing.stop())
  })
  const move = await go((i) => wheel(10, i < 12 ? 10 : -10))
  const zoom = await go((i) => wheel(0, i < 12 ? 8 : -8, 2))
  // Zooming ends with more work, a moment later. The longest the page stood still then, after a zoom that ends elsewhere.
  const { hitch } = await thrice(async (k) => {
    for (let i = 0; i < 12; i++) await wheel(0, k % 2 ? -8 : 8, 2), await nap(8)
    const hitch = await page.evaluate(() => new Promise((done) => {
      let [first, last, worst] = [0, 0, 0]
      const tick = (t) => {
        if (last) worst = Math.max(worst, t - last)
        first ||= t
        last = t
        if (t - first < 600) requestAnimationFrame(tick)
        else done(worst)
      }
      requestAnimationFrame(tick)
    }))
    return { hitch }
  })
  await page.close()
  return { move, zoom, hitch }
}

/** Milliseconds until the canvas can be used: things drawn, frames near the screen loaded, and half a second without a long task. */
const open = (canvas) => thrice(async () => {
  // Nothing kept from before, such as where someone was looking.
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  await page.setViewport(size)
  await page.evaluateOnNewDocument(() => {
    let [drawn, busy] = [0, 0]
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (busy = Math.max(busy, e.startTime + e.duration)))).observe({ type: 'longtask', buffered: true })
    document.addEventListener('load', (e) => e.target.tagName === 'IFRAME' && (busy = performance.now()), true)
    const tick = () => {
      drawn ||= document.querySelector('.world > .item') ? performance.now() : 0
      const at = Math.max(drawn, busy)
      if (drawn && performance.now() - at > 500) window.usable = at
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.goto(`${url}#speed/${canvas}`)
  const ms = await (await page.waitForFunction(() => window.usable)).jsonValue()
  await context.close()
  return { ms }
}).then((r) => r.ms)

try {
  for (let i = 0; !(await fetch(`${url}api/health`).then((r) => r.ok, () => false)); i++) {
    if (i > 100) throw new Error('Skitter did not start')
    await nap(100)
  }
  const awake = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
  browser = await puppeteer.launch({ executablePath: findChrome(), headless: !process.env.HEADED, args: [...awake, ...(process.env.GPU ? ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] : []), ...(process.env.CI ? ['--no-sandbox'] : [])] })
  const small = await measure('small')
  const full = await measure('full')
  const close = await measure('full', true)
  const live = await measure('frames')
  small.open = await open('small')
  full.open = await open('full')
  live.open = await open('frames')
  // Computers differ, so a full canvas is held against the small one on the same computer. Anything under the floor is fine.
  const check = (what, ms, floor, base, most, more = '') => {
    const limit = Math.max(floor, base * most)
    const bad = most && ms > limit
    if (bad) process.exitCode = 1
    console.log(`${bad ? 'SLOW' : 'ok  '} ${what}: ${ms.toFixed(1)} ms${most ? `, at most ${limit.toFixed(1)}` : ''}${more}`)
  }
  const show = (name, r, most, hitch, open) => {
    for (const k of ['move', 'zoom']) {
      const m = r[k]
      const gpu = process.env.HEADED || process.env.GPU ? `, gpu ${m.gpu.toFixed(0)}` : ''
      check(`${name}, ${k}, a frame`, m.mean, 16, small[k].mean, most, ` (95th ${m.most.toFixed(1)}, worst ${m.worst.toFixed(1)}; in all: raster ${m.raster.toFixed(0)}, compositor ${m.compositor.toFixed(0)}${gpu})`)
    }
    check(`${name}, hitch after a zoom`, r.hitch, 250, small.hitch, hitch)
    if (r.open) check(`${name}, opening`, r.open, 3000, small.open, open)
  }
  show('100 shapes', small)
  show('1,000 shapes', full, 5, 12, 8)
  show('1,000 shapes, close up', close, 3, 12)
  show('60 frames', live, 5, 12, 8)
  // Boxes measure their text the first time. One request each would save and send the whole canvas a thousand times.
  if (sent.full > 20) process.exitCode = 1
  console.log(`${sent.full > 20 ? 'SLOW' : 'ok  '} opening 1,000 new shapes: ${sent.full} requests to save their sizes, at most 20`)
} finally {
  await browser?.close()
  app.kill()
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
