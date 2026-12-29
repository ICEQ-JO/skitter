// Everything from the night of 29 December in one Skitter, to play with: node try-it.mjs
// It has its own folder and its own port, so the real app and its canvases are never touched.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { chart } from './src/table.ts'

const root = import.meta.dirname
const dir = path.join(root, '.try-it')
const port = process.env.SKITTER_PORT ?? '4848'
if (port === '4747') throw new Error('4747 is the real app. Pick another port.')
const url = `http://localhost:${port}/`
const up = () => fetch(url + 'api/health').then((r) => r.ok, () => false)
const show = () => {
  if (process.argv.includes('--quiet')) return
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url + '#try/start']] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url + '#try/start']] : ['xdg-open', [url + '#try/start']]
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
  console.log(`Open ${url}#try/start\nCtrl+C stops it. Delete the folder .try-it to start over.`)
}
if (await up()) { show(); process.exit() }

const fresh = !fs.existsSync(path.join(dir, 'try'))
fs.mkdirSync(dir, { recursive: true })
const app = spawn(process.execPath, [path.join(root, 'src/server.ts')], { env: { ...process.env, SKITTER_PORT: port, SKITTER_DIR: dir }, stdio: ['ignore', 'ignore', 'inherit'] })
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit())
process.on('exit', () => app.kill())
app.on('exit', () => process.exit())
for (let i = 0; i < 100 && !(await up()); i++) await new Promise((r) => setTimeout(r, 100))

const post = async (action, canvas, data) => {
  const r = await fetch(`${url}api/${action}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1' }, body: JSON.stringify({ project: 'try', canvas, ...data }) })
  const j = await r.json()
  if (!r.ok) throw new Error(`${canvas} ${action}: ${j.error}`)
  return j
}
const add = (id, type, x, y, w, h, more) => ({ op: 'add', item: { id, type, title: '', x, y, w, h, ...more } })
const note = (id, x, y, text, more = {}) => add(id, 'note', x, y, 300, 200, { text, md: true, auto: true, ...more })
const box = (id, x, y, text, more = {}) => add(id, 'shape', x, y, 240, 130, { shape: 'round', text, ...more })
const arrow = (from, to) => ({ op: 'arrow', arrow: { from, to } })
const canvas = async (name, ops) => { await post('create', name, {}); await post('ops', name, { ops }) }

if (fresh) {
  await canvas('notes', [
    note('launch', 0, 0, '# Bakery launch\n\nWe open in **March**, if the oven comes in time. #launch\n\n- [x] Find the shop\n- [x] Order the oven\n- [ ] Taste the first loaves\n- [ ] Print the menu\n\nThe numbers are in [[table]]. See also [[Sourdough]] and [[Opening day]].', { w: 380 }),
    note('sourdough', 460, 0, '# Sourdough\n\n> Slow is the recipe.\n\n1. Feed the starter\n2. Mix, then rest 30 minutes\n3. Fold four times\n4. Cold overnight\n\n==Bake hot==, with steam. #recipe #launch', { w: 320 }),
    note('try', 0, 520, '**Try**\n\n- [ ] Click a note once, then press Shift+Enter: it opens as a page\n- [ ] Click the missing link *Opening day* there\n- [ ] Click #launch\n- [ ] Press J for the note of today\n- [ ] Check this box', { w: 380, color: 'yellow' }),
  ])
  const text = 'Month,Loaves,Coffee\nJanuary,120,80\nFebruary,180,130\nMarch,260,170\nApril,310,240'
  const made = chart({ text })
  await canvas('table', [
    add('sales', 'table', 0, 0, 460, 260, { title: 'Sales', text, auto: true }),
    note('try', 0, 420, '**Try**\n\n- [ ] Change a number and watch the chart\n- [ ] Click a column name: sort it, or show a sum\n- [ ] Paste cells from a spreadsheet\n- [ ] Click the table, then **Make a chart**', { w: 380, color: 'yellow' }),
  ])
  await post('ops', 'table', { ops: [{ ...add('chart', 'html', 560, 0, 560, 340, { title: 'Loaves' }), html: made.html }, arrow('sales', 'chart')] })
  const job = (id, x, y, text) => add(id, 'shape', x, y, 300, 130, { shape: 'round', clean: true, font: 'clean', fill: 'none', card: true, job: {}, text })
  await canvas('workers', [
    note('article', 0, 0, 'Why naps help. People who nap for 10 to 20 minutes are more alert afterwards. Longer naps lead into deep sleep, and waking from it feels groggy, which is called sleep inertia. A nap late in the afternoon makes it harder to fall asleep at night. Some people drink a coffee right before a short nap, because caffeine takes a while to act.', { w: 320 }),
    job('ideas', 420, 60, 'Pull out the 4 key ideas'),
    job('slide', 420, 760, 'Make one slide from these ideas'),
    arrow('article', 'ideas'), arrow('ideas', 'slide'),
    note('try', 0, 620, '**Try** (this uses your Claude, Codex or OpenCode)\n\n- [ ] Press Run on the last worker: the first one goes first\n- [ ] Then change the article and look at the workers\n- [ ] In the menu of a worker: 3 ways', { w: 320, color: 'yellow' }),
  ])
  await canvas('shop', [box('cart', 0, 0, 'Cart'), box('payments', 420, 0, 'Payments', { w: 300, h: 200, color: 'blue' }), box('packing', 900, 0, 'Packing'), arrow('cart', 'payments'), arrow('payments', 'packing'),
    note('try', 0, 320, '**Try**\n\n- [ ] Zoom into *Payments* and keep going\n- [ ] Go one deeper, into *Refunds*\n- [ ] Zoom out again until you are back\n- [ ] Right click *Cart*: Open inside', { w: 380, color: 'yellow' })])
  const { canvas: inside } = await post('inside', 'shop', { id: 'payments' })
  await post('ops', inside, { ops: [box('card', 0, 0, 'Card'), box('check', 340, 0, 'Is it paid?', { shape: 'diamond', h: 160 }), box('refunds', 720, 0, 'Refunds', { color: 'orange', w: 280, h: 180 }), arrow('card', 'check'), arrow('check', 'refunds')] })
  const { canvas: deeper } = await post('inside', inside, { id: 'refunds' })
  await post('ops', deeper, { ops: [box('ask', 0, 0, 'Ask why'), box('back', 340, 0, 'Money back', { color: 'green' }), arrow('ask', 'back')] })
  const s = (id, x, y, w, h, text) => add(id, 'shape', x, y, w, h, { shape: 'rect', text })
  await canvas('sketch', [
    s('phone', 0, 0, 320, 560, ''), s('title', 30, 40, 260, 60, 'Sign in'), s('mail', 30, 150, 260, 60, 'Email'), s('pass', 30, 240, 260, 60, 'Password'), s('go', 30, 350, 260, 64, 'Continue'),
    note('wish', 380, 300, 'Say so when the email is not an email', { w: 220 }),
    note('try', 0, 640, '**Try** (this uses your Claude, Codex or OpenCode)\n\n- [ ] Draw a box around the phone to select it, then **Make it real**\n- [ ] Scribble on the screen it made and press it again', { w: 420, color: 'yellow' }),
  ])
  await canvas('start', [
    note('hello', 0, 0, '# Good morning\n\nEverything here is a copy to play with. Your own canvases are safe.\n\n1. [[notes]]: Markdown, pages, today, tags\n2. [[table]]: type a number, the chart moves\n3. [[workers]]: boxes with a job\n4. [[shop]]: zoom into a box, there is a canvas inside\n5. [[sketch]]: a rough drawing becomes a working screen\n\nAlso new everywhere: **a calmer toolbar**. Is a tool missing that you use a lot?\n\nAnd ask an agent for something: you see its cursor work, and can follow it.', { w: 560 }),
  ])
}
show()
