// Small facts on cards, such as status: todo. Cards can stand in columns by one of them, and a column knows what it stands for:
// a card dropped into it takes the fact, and a card whose fact changes goes to the right one.
import { bounds, hits, inside, type Rect } from './geometry.ts'
import type { Doc, Item } from './types.ts'

export type Facts = Record<string, string>
export const MOST = 12
const KEY = /^\p{L}[\p{L}\p{N}\p{M} _-]{0,30}$/u
const same = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase()
export const factful = (i: Item) => i.type === 'shape' || i.type === 'note'

export const goodFacts = (f: unknown): f is Record<string, string | null> => !!f && typeof f === 'object' && !Array.isArray(f) && Object.entries(f).every(([k, v]) => KEY.test(k) && (v === null || (typeof v === 'string' && v.length <= 80)))

/** "Fix login | Broken since May {status: todo, owner: Sam} (blue)": takes the facts out. Other words in braces stay words. */
export function takeFacts(line: string): { line: string; facts?: Facts } {
  const m = line.match(/^(.*?)\s*\{([^{}]*)\}\s*(\([^()]*\))?\s*$/)
  if (!m) return { line }
  const facts: Facts = {}
  for (const part of m[2].split(/[,،、，]\s*(?=\p{L}[\p{L}\p{N}\p{M} _-]*[:：])/u)) {
    const p = part.trim().match(/^([^:：]+)[:：]\s*(.+)$/)
    if (!p || !KEY.test(p[1].trim()) || p[2].length > 80) return { line }
    facts[p[1].trim().toLowerCase()] = p[2].trim()
  }
  return Object.keys(facts).length <= MOST ? { line: `${m[1]} ${m[3] ?? ''}`.trim(), facts } : { line }
}
export const sayFacts = (f: Facts) => `{${Object.entries(f).map(([k, v]) => `${k}: ${v}`).join(', ')}}`

/** null takes a fact away. */
export function merge(i: Item, f: Record<string, string | null>) {
  const next = { ...i.facts }
  for (const [raw, v] of Object.entries(f)) {
    const k = raw.trim().toLowerCase()
    if (v?.trim()) next[k] = v.trim()
    else delete next[k]
  }
  if (Object.keys(next).length) i.facts = next
  else delete i.facts
}

/** A day, as 2027-01-31. */
export const isDay = (v: string) => /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v))
const OVER = ['done', 'closed', 'yes']
/** A day by which something should be done that has gone by, on a card that is not done. today: as 2027-01-31, where the person is. */
export const late = (f: Facts, k: string, today: string) => /^(due|deadline|until|by)\b/.test(k) && isDay(f[k]) && f[k] < today && !Object.values(f).some((v) => OVER.includes(v.toLowerCase()))
/** Whether a card has this value. '': it has none. */
export const has = (i: Item, k: string, v: string) => same(i.facts?.[k], v)

const STEPS = ['idea', 'backlog', 'todo', 'to do', 'open', 'next', 'doing', 'in progress', 'review', 'in review', 'waiting', 'blocked', 'done', 'closed']
/** Steps of work in their usual order, then numbers and dates, then as they were met. */
const order = (values: string[]) => {
  const step = (v: string) => STEPS.indexOf(v.toLowerCase())
  if (values.some((v) => step(v) >= 0)) return values.toSorted((a, b) => (step(a) < 0 ? 99 : step(a)) - (step(b) < 0 ? 99 : step(b)))
  return values.every((v) => /^\d/.test(v)) ? values.toSorted((a, b) => a.localeCompare(b, undefined, { numeric: true })) : values
}
/** Every fact on these cards, and how many have each value. */
export function counts(items: Item[]) {
  const out = new Map<string, Map<string, number>>()
  for (const i of items) for (const [k, v] of Object.entries(i.facts ?? {})) {
    const all = out.get(k) ?? out.set(k, new Map()).get(k)!
    const as = [...all.keys()].find((x) => same(x, v)) ?? v
    all.set(as, (all.get(as) ?? 0) + 1)
  }
  return new Map([...out].map(([k, all]) => [k, new Map(order([...all.keys()]).map((v) => [v, all.get(v)!]))]))
}
export const tellCounts = (items: Item[]) => [...counts(items)].map(([k, all]) => `${k} (${[...all].slice(0, 8).map(([v, n]) => `${v} ${n}`).join(', ')}${all.size > 8 ? ` and ${all.size - 8} more` : ''})`).join(', ')

/** The cards meant by these ids: themselves, and what is in a section. */
export const cardsIn = (doc: Doc, ids: string[]) => {
  const boxes = doc.items.filter((i) => i.type === 'section' && ids.includes(i.id))
  return doc.items.filter((i) => factful(i) && (ids.includes(i.id) || boxes.some((s) => inside(s, i))))
}

// ---------- color ----------

const KNOWN: Record<string, string> = { idea: 'gray', backlog: 'gray', todo: 'gray', 'to do': 'gray', open: 'gray', next: 'blue', doing: 'yellow', 'in progress': 'yellow', review: 'violet', 'in review': 'violet', waiting: 'orange', blocked: 'red', done: 'green', closed: 'green', low: 'gray', medium: 'yellow', high: 'red', urgent: 'red', yes: 'green', no: 'red' }
const PALETTE = ['blue', 'orange', 'green', 'violet', 'pink', 'teal', 'yellow', 'red']
/** The color others with this value have, or one nobody has yet. */
function colorFor(doc: Doc, by: string, v: string | undefined) {
  if (!v) return 'gray'
  const peers = doc.items.filter((i) => i.paint === by && i.facts?.[by] && i.color)
  const used = peers.map((i) => i.color)
  return peers.find((i) => same(i.facts![by], v))?.color ?? KNOWN[v.toLowerCase()] ?? PALETTE.find((c) => !used.includes(c)) ?? PALETTE[used.length % PALETTE.length]
}
function tint(doc: Doc, i: Item) {
  const by = i.paint!
  const color = colorFor({ ...doc, items: doc.items.filter((o) => o !== i) }, by, i.facts?.[by])
  i.color = color
  if (i.type === 'shape' && (!i.fill || i.fill === 'none')) i.fill = 'tint'
}
export function paint(doc: Doc, ids: string[], by: string) {
  const list = cardsIn(doc, ids)
  for (const i of list) delete i.paint
  const values = [...(counts(list).get(by)?.keys() ?? [])]
  const first = (i: Item) => values.findIndex((v) => same(v, i.facts?.[by]))
  for (const i of list.toSorted((a, b) => first(a) - first(b))) (i.paint = by), tint(doc, i)
  return list
}

// ---------- columns ----------

const [GAP, PAD, TOP, BETWEEN] = [16, 24, 28, 44]
const mid = (i: Rect) => ({ x: i.x + i.w / 2, y: i.y + i.h / 2, w: 0, h: 0 })
const columnOf = (cols: Item[], i: Item) => cols.find((c) => inside(c, mid(i)))

/** Puts cards in their columns. Long columns become two or more side by side, so the whole stays about as wide as a screen. */
function lay(cols: Item[], cards: Map<Item, Item[]>, at: { x: number; y: number }) {
  const all = [...cards.values()].flat()
  const slot = Math.max(200, ...all.map((c) => c.w))
  const most = Math.max(1, ...cols.map((c) => cards.get(c)!.length))
  const tall = all.length ? all.reduce((n, c) => n + c.h + GAP, 0) / all.length : 100
  const beside = (n: number, rows: number) => Math.max(1, Math.ceil(n / rows))
  const off = (rows: number) => Math.abs(Math.log(cols.reduce((w, c) => w + beside(cards.get(c)!.length, rows) * (slot + GAP) + PAD * 2 + BETWEEN, 0) / (rows * tall + TOP * 2) / 1.7))
  let rows = most
  if (most > 8) for (let r = 8; r <= most; r++) if (off(r) < off(rows)) rows = r
  let x = at.x
  let low = 0
  for (const c of cols) {
    const list = cards.get(c)!
    const n = beside(list.length, rows)
    for (let k = 0; k < n; k++) {
      let y = at.y + TOP
      for (const card of list.slice(k * rows, (k + 1) * rows)) (card.x = Math.round(x + PAD + k * (slot + GAP))), (card.y = Math.round(y)), (y += card.h + GAP)
      low = Math.max(low, y - GAP + TOP)
    }
    Object.assign(c, { x: Math.round(x), y: Math.round(at.y), w: Math.round(n * (slot + GAP) - GAP + PAD * 2) })
    x += c.w + BETWEEN
  }
  for (const c of cols) c.h = Math.round(Math.max(low, at.y + 160) - at.y)
}
/** From the top, and across when a column is several wide. */
const inOrder = (c: Item, cards: Item[]) => {
  const slot = Math.max(200, ...cards.map((i) => i.w)) + GAP
  const n = (i: Item) => Math.round((i.x - c.x - PAD) / slot)
  return cards.toSorted((a, b) => n(a) - n(b) || a.y - b.y)
}

type Tools = { name(want: string): string; spot(size: { w: number; h: number }, doc: Doc): { x: number; y: number } }
/** Stands cards in columns by one fact. A section they leave is remembered as a fact, and goes when nothing is left in it. */
export function group(doc: Doc, ids: string[], by: string, t: Tools) {
  const list = cardsIn(doc, ids)
  const sections = doc.items.filter((i) => i.type === 'section')
  const left = new Set<Item>()
  for (const i of list) {
    const home = sections.filter((s) => inside(s, i)).sort((a, b) => a.w * a.h - b.w * b.h)[0]
    if (!home) continue
    left.add(home)
    if (!home.column && home.title.trim() && !i.facts?.section) merge(i, { section: home.title.trim().slice(0, 80) })
  }
  const values = [...(counts(list).get(by)?.keys() ?? [])]
  if (!values.length) return null
  // An empty column of the board this comes from still means something.
  for (const c of left) if (c.column && same(c.column.by, by)) for (const o of sections) if (o.column?.board === c.column.board) left.add(o), o.column.is && !values.some((v) => same(v, o.column!.is)) && values.push(o.column.is)
  const mine = new Set<Item>(list)
  const gone = [...left].filter((s) => !doc.items.some((i) => i !== s && !mine.has(i) && !left.has(i) && i.type !== 'mark' && inside(s, i)))
  const from = bounds([...gone, ...list])!
  const board = t.name(`by-${by}`)
  const some = list.some((i) => !i.facts?.[by])
  const cols = [...order(values), ...(some ? [''] : [])].map((is): Item => ({ id: t.name(is || `no-${by}`), type: 'section', title: is || `No ${by}`, x: 0, y: 0, w: 1, h: 1, column: { board, by, is } }))
  const sorted = list.toSorted((a, b) => a.y - b.y || a.x - b.x)
  const cards = new Map(cols.map((c) => [c, sorted.filter((i) => same(i.facts?.[by], c.column!.is))]))
  lay(cols, cards, from)
  const rest = doc.items.filter((i) => !mine.has(i) && !gone.includes(i))
  const size = bounds(cols)!
  if (rest.some((o) => o.type !== 'mark' && hits(o, size, 20))) lay(cols, cards, t.spot(size, { ...doc, items: rest }))
  doc.items = [...cols, ...doc.items.filter((i) => !gone.includes(i))]
  doc.arrows = doc.arrows.filter((a) => !gone.some((g) => g.id === a.from || g.id === a.to))
  return { cols, cards, gone: gone.map((g) => g.id) }
}

export const inColumn = (doc: Doc, i: Item) => factful(i) && !!columnOf(doc.items.filter((s) => s.type === 'section' && s.column), i)

/** After any change: cards and columns agree again. Returns what got other facts. */
export function settle(before: Doc, doc: Doc, name: Tools['name']): Item[] {
  const old = new Map(before.items.map((i) => [i.id, i]))
  const now = doc.items.filter((i) => i.type === 'section' && i.column)
  const told = new Set<Item>()
  const facts = (i: Item, k: string) => i.facts?.[k] ?? ''
  for (const i of doc.items) if (i.paint) {
    const was = old.get(i.id)
    if (was && facts(was, i.paint) !== facts(i, i.paint)) tint(doc, i)
  }
  if (!now.length) return []
  // A copied column starts a board of its own.
  const copies = new Map<string, string>()
  const known = new Set(before.items.flatMap((i) => (i.column ? [i.column.board] : [])))
  for (const c of now) if (!old.has(c.id) && known.has(c.column!.board) && now.some((o) => old.has(o.id) && o.column!.board === c.column!.board && same(o.column!.is, c.column!.is))) {
    const b = c.column!.board
    c.column = { ...c.column!, board: copies.get(b) ?? copies.set(b, name(b)).get(b)! }
  }
  for (const board of new Set(now.map((c) => c.column!.board))) {
    const cols = now.filter((c) => c.column!.board === board).toSorted((a, b) => a.x - b.x)
    const was = before.items.filter((c) => c.column?.board === board)
    if (!was.length) continue
    const by = cols[0].column!.by
    // One that only grew is still where it was, however tall it is now.
    const home = (c: Item[], i: Item) => { const o = old.get(i.id); return columnOf(c, o && o.x === i.x && o.y === i.y ? o : i) }
    const members = (list: Item[], c: Item[]) => list.filter((i) => factful(i) && home(c, i))
    const then = members(before.items, was)
    let stir = false
    for (const c of cols) {
      const o = old.get(c.id)
      if (!o?.column || o.title === c.title || !c.title.trim()) continue
      // A new name for a column is a new value for its cards.
      const is = c.title.trim().slice(0, 80)
      for (const i of then) { const me = doc.items.find((x) => x.id === i.id); if (me && same(facts(me, by), o.column.is)) merge(me, { [by]: is }), told.add(me) }
      c.column = { ...c.column!, is }
    }
    const cards = members(doc.items, cols)
    const low = Math.max(...was.map((c) => c.y + c.h))
    for (const i of cards) {
      const o = old.get(i.id)
      const c = home(cols, i)!
      const moved = !o || o.x !== i.x || o.y !== i.y
      if (o && (o.w !== i.w || o.h !== i.h)) stir = true
      if (o && facts(o, by) !== facts(i, by)) stir = true
      else if (moved && !same(facts(i, by), c.column!.is)) merge(i, { [by]: c.column!.is || null }), told.add(i), (stir = true)
      if (moved && o) stir = true
    }
    // A deleted column leaves its cards where they stood, and that alone moves nothing.
    const left = then.flatMap((i) => doc.items.find((x) => x.id === i.id) ?? []).filter((i) => !cards.includes(i) && !cols.some((c) => c.id === columnOf(was, old.get(i.id)!)!.id))
    if (then.length !== cards.filter((i) => then.some((t) => t.id === i.id)).length + left.length) stir = true
    if (cols.some((c) => { const o = old.get(c.id); return o && (o.x !== c.x || o.y !== c.y) }) && cols.length > 1) stir = true
    if (!stir) continue
    for (const i of cards) if (!cols.some((c) => same(c.column!.is, facts(i, by)))) {
      const is = facts(i, by)
      const c: Item = { id: name(is || `no-${by}`), type: 'section', title: is || `No ${by}`, x: Infinity, y: 0, w: 1, h: 1, column: { board, by, is } }
      cols.push(c)
      doc.items.unshift(c)
    }
    const placed = new Map(cols.map((c) => {
      const list = cards.filter((i) => same(facts(i, by), c.column!.is))
      const [stay, come] = [list.filter((i) => home([c], i)), list.filter((i) => !home([c], i))]
      return [c, [...inOrder(c, stay), ...come]]
    }))
    const real = cols.filter((c) => Number.isFinite(c.x))
    lay(cols, placed, { x: Math.min(...real.map((c) => c.x)), y: Math.min(...real.map((c) => c.y)) })
    // A taller board moves what stands under it, once it would cover that.
    const b = bounds(cols)!
    const mine = new Set([...cols, ...cards])
    const grown = b.y + b.h - low
    if (grown > 0 && doc.items.some((i) => !mine.has(i) && i.type !== 'mark' && i.y >= low && hits(i, b, 20))) for (const i of doc.items) if (!mine.has(i) && i.y >= low) i.y += grown
    // What a deleted column left behind would be taken for a card of the one that closes up over it.
    const still = was.filter((c) => cols.some((o) => o.id === c.id))
    let x = b.x
    for (const i of doc.items) if (!mine.has(i) && i.type !== 'mark' && i.type !== 'section' && hits(i, b) && !still.some((c) => hits(c, i))) (i.x = Math.round(x)), (i.y = Math.round(b.y + b.h + BETWEEN)), (x += i.w + GAP)
  }
  for (const i of told) if (i.paint) tint(doc, i)
  return [...told]
}
