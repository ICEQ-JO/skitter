// How an agent gets to a canvas: by its name, by part of it, or by words that are on it.
import fs from 'node:fs'
import path from 'node:path'
import { slug, SLUG, versionOf } from './names.ts'
import { arrowName, Oops, type Board, type Store } from './store.ts'

const MANY = 200 // canvases. Past this, the list is the newest ones
const HITS = 12
const EACH = 3 // for each canvas, so one busy canvas does not fill the answer
/** Words of a question that are on every canvas and say nothing. */
const SMALL = new Set('a an and are at be by did do does for from have how i in is it me my of on or that the this to was what when where which who with write wrote written'.split(' '))

const all = (store: Store) => store.names().flatMap((t) => t.canvases.map((c) => `${t.project}/${c}`))
const changed = (store: Store, name: string) => {
  const [p, c] = name.split('/')
  try { return fs.statSync(path.join(store.folder(p, c), 'canvas.json')).mtimeMs } catch { return 0 }
}

/** Every canvas by the name a tool takes, a line for each project. */
export function list(store: Store) {
  const tree = store.names()
  const count = tree.reduce((n, t) => n + t.canvases.length, 0)
  if (!tree.length) return 'No projects yet. write to "project/canvas" to create one.'
  const keep = count > MANY ? new Set(all(store).map((n) => [n, changed(store, n)] as const).sort((a, b) => b[1] - a[1]).slice(0, MANY / 2).map(([n]) => n)) : undefined
  const lines = tree.flatMap((t) => {
    if (!t.canvases.length) return keep ? [] : [`${t.project}/ (no canvases)`]
    const names = t.canvases.map((c) => `${t.project}/${c}`).filter((n) => !keep || keep.has(n))
    return names.length ? [names.join(', ')] : []
  })
  return [...lines, ...(keep ? [`${count - keep.size} older ones are not shown. list(find: "words") looks in all of them.`] : [])].join('\n')
}

/** Where a word starts in a text, or -1. "day" is not found in "Monday". Scripts written without spaces are found anywhere. */
const where = (low: string, w: string) => (/^[\p{Script=Latin}\p{N}%]+$/u.test(w) ? low.search(new RegExp(`(?<![\\p{L}\\p{N}])${w}`, 'u')) : low.indexOf(w))

/** Words anywhere on any canvas. The places that have all of them, or else the ones that have the most telling ones. */
export function find(store: Store, query: string, home?: Board) {
  const said = [...new Set(query.toLowerCase().split(/[^\p{L}\p{N}\p{M}%]+/u).filter(Boolean))]
  const telling = said.filter((w) => !SMALL.has(w))
  // "backups" finds "backup", and the other way around comes by itself.
  const words = (telling.length ? telling : said).map((w) => (w.length > 3 ? w.replace(/(?<!s)s$/, '') : w))
  if (!words.length) return list(store)
  const places: { canvas: string; id: string; kind: string; text: string; low: string; own: number[] }[] = []
  const names: string[] = []
  for (const b of store.all(home)) {
    // A version the agent is working on stands for its canvas, under the name the agent knows.
    const canvas = `${b.project}/${b.base}`
    const { doc, html } = b.snap
    if (words.some((w) => where(canvas, w) >= 0)) names.push(canvas)
    const add = (id: string, kind: string, text: string) => {
      const low = text.toLowerCase()
      const own = words.flatMap((w, n) => (where(low, w) < 0 ? [] : [n]))
      if (own.length) places.push({ canvas, id, kind, text, low, own })
    }
    for (const i of doc.items) add(i.id, i.shape ?? i.type, `${store.wordsIn(b.project, i, html[i.id])}${i.facts ? ` {${Object.entries(i.facts).map(([k, v]) => `${k}: ${v}`).join(', ')}}` : ''}`.trim())
    for (const a of doc.arrows) if (a.label) add(arrowName(a), 'arrow', a.label)
  }
  if (!places.length) {
    const have = all(store)
    return `Nothing on any canvas has ${words.map((w) => `"${w}"`).join(' or ')}. Try another word for it.${names.length ? `\nCanvases with it in their name: ${names.join(', ')}` : have.length ? `\nCanvases: ${have.slice(0, 40).join(', ')}${have.length > 40 ? ` and ${have.length - 40} more` : ''}` : ''}`
  }
  // A rare word tells more than one that is everywhere.
  const rare = words.map((_, n) => Math.log(1 + places.length / (1 + places.filter((p) => p.own.includes(n)).length)))
  const scored = places.map((p) => {
    // The name of its canvas counts too: "server backup" finds a backup on the canvas servers.
    const has = words.flatMap((w, n) => (p.own.includes(n) || where(p.canvas, w) >= 0 ? [n] : []))
    return { ...p, all: has.length === words.length, score: has.reduce((s, n) => s + rare[n], 0) }
  }).sort((a, b) => b.score - a.score)
  const full = scored.some((p) => p.all)
  const best = full ? scored.filter((p) => p.all) : scored
  const per = new Map<string, number>()
  const shown = best.filter((p) => { const n = per.get(p.canvas) ?? 0; per.set(p.canvas, n + 1); return n < EACH }).slice(0, HITS)
  const snippet = (p: (typeof scored)[number]) => {
    const key = [...p.own].sort((a, b) => rare[b] - rare[a])[0]
    const at = Math.max(0, where(p.low, words[key]) - 40)
    return `${at ? '…' : ''}${p.text.slice(at, at + 120)}${p.text.length > at + 120 ? '…' : ''}`
  }
  const other = names.filter((n) => !shown.some((p) => p.canvas === n))
  return [
    ...(full ? [] : ['No one thing has all of these words. The closest:']),
    ...shown.map((p) => `${p.canvas} ${p.id} (${p.kind}): ${snippet(p)}`),
    ...(best.length > shown.length ? [`${best.length - shown.length} more places. Add a word to narrow it.`] : []),
    ...(other.length ? [`Also named like it: ${other.slice(0, 8).join(', ')}`] : []),
  ].join('\n')
}

/** How many letters are off between two names. */
function off(a: string, b: string) {
  let row = [...Array(b.length + 1).keys()]
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next.push(Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    row = next
  }
  return row[b.length]
}
function close(have: string[], want: string, orAll = true) {
  const [p, c] = want.includes('/') ? want.split('/') : ['', want]
  const far = (name: string) => {
    const [q, d] = name.split('/')
    return (d.includes(c) || c.includes(d) ? 0 : off(c, d) / Math.max(c.length, d.length)) + (p && q !== p ? 0.3 : 0)
  }
  const near = have.map((n) => [n, far(n)] as const).filter(([, f]) => f < 0.5).sort((a, b) => a[1] - b[1]).slice(0, 5).map(([n]) => n)
  return near.length ? `Close names: ${near.join(', ')}.` : !orAll ? '' : have.length ? `Canvases: ${have.slice(0, 20).join(', ')}${have.length > 20 ? ` and ${have.length - 20} more` : ''}.` : 'There are no canvases yet.'
}

/**
 * Which canvas was meant. A name without its project is enough when only one canvas has it.
 * Nothing is guessed beyond that: a wrong guess would write on someone's other canvas.
 */
export function locate(store: Store, given: unknown, write: boolean): { project: string; name: string; short: boolean } {
  // As it stands in a link or the address bar, too.
  const text = String(given ?? '').trim().replace(/^\[\[|\]\]$/g, '').replace(/^.*#/, '').replace(/^\/+|\/+$/g, '')
  const parts = text.split('/')
  const want = parts.map((x) => { const v = versionOf(x); return v ? `${slug(v.base)}~${v.n}` : slug(x) })
  const to = (full: string, short = false) => ({ project: full.split('/')[0], name: full.split('/')[1], short })
  const have = all(store)
  if (!text || parts.length > 2) throw new Oops(`canvas must be "project/canvas"${text ? `, not "${text}"` : ''}. ${close(have, want.slice(0, 2).join('/'))}`)
  if (parts.length === 2) {
    const [p, c] = parts
    if (have.includes(text) || (versionOf(c) && SLUG.test(p))) return to(text)
    // Capitals and spaces aside, it is there.
    if (have.includes(want.join('/'))) return to(want.join('/'))
    const near = close(have, want.join('/'), false)
    if (!write) throw new Oops(`no canvas "${text}". ${near ? `${near} ` : ''}To make it, just draw or write on it.`)
    if (!SLUG.test(p) || !SLUG.test(c)) throw new Oops(`bad canvas "${text}". Use lowercase letters, numbers and dashes${want.every(Boolean) ? `, such as "${want.join('/')}"` : ''}`)
    return to(text)
  }
  const same = have.filter((n) => n.split('/')[1] === want[0])
  if (same.length === 1) return to(same[0], true)
  if (same.length) throw new Oops(`Several canvases are called "${text}": ${same.join(', ')}. Say which one.`)
  const inside = have.filter((n) => n.startsWith(`${want[0]}/`))
  if (inside.length) throw new Oops(`"${text}" is a project. Its canvases: ${inside.slice(0, 20).join(', ')}${write ? `. A new one is "${want[0]}/name"` : ''}.`)
  throw new Oops(write ? `canvas must be "project/canvas". ${close(have, want[0])}` : `no canvas "${text}". ${close(have, want[0])} list(find: "words") looks inside them.`)
}
