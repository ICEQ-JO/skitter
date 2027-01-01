// What the three fake agents have in common: the words they act on, and the conversations they keep.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const TICK = Number(process.env.SKITTER_FAKE_MS ?? 30)
export const DIR = process.env.SKITTER_FAKE_DIR || path.join(os.tmpdir(), 'skitter-fake')
fs.mkdirSync(DIR, { recursive: true })
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const uuid = randomUUID
/** Tests read this to see how each program was started, and that none is left. */
export const note = (brain, more) => fs.appendFileSync(path.join(DIR, 'procs.jsonl'), JSON.stringify({ brain, pid: process.pid, argv: process.argv.slice(2), ...more }) + '\n')

const file = (brain, id) => path.join(DIR, `${brain}-${String(id).replace(/[^\w-]/g, '')}.json`)
export const load = (brain, id) => { try { return JSON.parse(fs.readFileSync(file(brain, id), 'utf8')) } catch { return null } }
export const keep = (brain, s) => fs.writeFileSync(file(brain, s.id), JSON.stringify(s))

/** What the person wrote, without what Skitter puts in front. */
export const words = (t) => String(t).split('</context>').at(-1).trim()

/**
 * One reply. t: { text, turns (earlier ones), say(chunk), tool(name, input, run), read() -> steering texts not yet read,
 * stopped() -> boolean, mcp: env for Skitter, pics: number }
 */
export async function play(t) {
  const q = words(t.text)
  let reply = ''
  const say = async (s) => {
    for (const w of s.match(/\S+\s*/g) ?? []) {
      if (t.stopped()) return
      reply += w
      t.say(w)
      await sleep(TICK)
    }
  }
  await sleep(TICK)
  if (/\bcrash\b/.test(q)) {
    await say('Working on')
    process.stderr.write('fake: crashed on purpose\n')
    await sleep(TICK)
    process.exit(3)
  }
  if (/\bfail\b/.test(q)) {
    if (/\bslow\b/.test(q)) await say('one two three four five six')
    throw new Error('fake: the model said no')
  }
  const canvas = t.text.match(/^Canvas: (.+)$/m)?.[1] ?? 'fake/canvas'
  const diagram = (input) => t.tool('diagram', input, async () => {
    const r = await fetch(`http://127.0.0.1:${t.mcp.SKITTER_PORT}/api/agent/diagram`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': t.mcp.SKITTER_AGENT ?? 'fake' }, body: JSON.stringify(input) })
    const j = await r.json()
    return j.text ?? j.error
  })
  if (q.startsWith('edit ')) {
    const input = { canvas, changes: JSON.parse(q.slice(5)) }
    await t.tool('edit', input, async () => {
      const r = await fetch(`http://127.0.0.1:${t.mcp.SKITTER_PORT}/api/agent/edit`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': t.mcp.SKITTER_AGENT ?? 'fake' }, body: JSON.stringify(input) })
      const j = await r.json()
      return j.text ?? j.error
    })
    await say('Changed.')
    return reply
  }
  // A plan is drawn as cards. Go makes a box for each card, slowly enough to be stopped.
  if (/wants to see a plan/.test(t.text) && /\bparts\b/.test(q)) {
    await diagram({ canvas, title: 'The plan', text: q.split('parts')[1].trim().split(/\s+/).map((w) => `${w} | About ${w}`).join('\n') })
    await say('Here is a plan.')
    return reply
  }
  if (/The user pressed Go/.test(t.text)) {
    for (const [, id, name] of t.text.matchAll(/^\d+\. (\S+): ([^|\n]+)/gm)) {
      if (t.stopped()) return reply
      await diagram({ canvas, near: id, text: `made ${name.trim()} (rect)` })
      await sleep(TICK * 4)
    }
    if (!t.stopped()) await say('All made.')
    return reply
  }
  // Make it real: a screen beside the sketch, or the same screen changed.
  if (/^Make (this|the screen) real/.test(q)) {
    const agent = async (action, input) => (await (await fetch(`http://127.0.0.1:${t.mcp.SKITTER_PORT}/api/agent/${action}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-skitter': '1', 'x-agent': t.mcp.SKITTER_AGENT ?? 'fake' }, body: JSON.stringify(input) })).json())
    const about = t.text.match(/^Selected by the user: (.+)$/m)?.[1].split(', ') ?? []
    if (/clean drawing/.test(q)) {
      if (!/start the text with the line "freehand"/.test(t.text)) return void (await say('Nobody told me how to draw.'))
      await diagram({ canvas, title: 'Clean', near: about.at(-1), text: 'freehand\nline 40,40 40,300 400,300\ncurve 40,300 150,220 210,240 380,60 (red)\narrow 200,200 120,90\nrect 250,120 120x60 Go (blue)\ntext 60,40 Cost (big)' })
    } else if (/again/.test(q)) {
      const input = { canvas, changes: [{ id: about.find((id) => id.startsWith('screen')), find: 'Made', replace: 'Made again' }] }
      await t.tool('edit', input, async () => (await agent('edit', input)).text)
    } else {
      const input = { canvas, items: [{ id: 'screen', title: 'Screen', size: [390, 600], near: about.at(-1), html: '<h1>Made</h1>' }] }
      await t.tool('write', input, async () => (await agent('write', input)).text)
    }
    await say(`Made it from ${t.pics ?? 0} picture.`)
    return reply
  }
  const draw = q.match(/\bdraw\s+([\p{L}\p{N}_-]+)/u)?.[1]
  if (draw) {
    await diagram({ canvas, text: `${draw}: ${draw}` })
    await say(`Drew ${draw}.`)
  } else if (/\btools\b/.test(q)) {
    const read = []
    for (let i = 0; i < 3 && !t.stopped(); i++) {
      await sleep(TICK * 4)
      await t.tool('list', {}, async () => 'No projects yet.')
      await sleep(TICK * 2)
      read.push(...t.read())
    }
    await say(read.length ? `Changed course: ${read.map(words).join(' ')}` : 'Done with tools.')
  } else if (/\bslow\b/.test(q)) await say(Array.from({ length: Number(process.env.SKITTER_FAKE_WORDS ?? 60) }, (_, i) => `word${i + 1}`).join(' '))
  else if (/\brecall\b/.test(q)) await say(`You said: ${t.turns.map((x) => words(x.user)).join(' | ') || 'nothing'}`)
  else await say(`ok: ${q}${t.pics ? ` (${t.pics} pictures)` : ''}`)
  return reply
}
