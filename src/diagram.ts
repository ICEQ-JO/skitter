// A few words of text become real shapes and arrows, laid out automatically.
import dagre from '@dagrejs/dagre'
import { takeFacts, type Facts } from './facts.ts'
import { wide } from './geometry.ts'
import { idOf } from './names.ts'
import { COLORS, FILLS, SHAPES, type Arrange, type ArrowStyle, type Doc, type Item } from './types.ts'

export type Node = { id: string; text: string; style: Partial<Item>; explicit: boolean; x?: number; y?: number; w?: number; h?: number }
export type Link = { from: string; to: string } & ArrowStyle
export type Parsed = { nodes: Node[]; links: Link[]; groups: { title: string; ids: string[]; color?: string; id?: string }[]; down: boolean }

const has = <T extends string>(l: readonly T[], w: string): w is T => (l as readonly string[]).includes(w)
const LINES = ['curve', 'straight', 'elbow'] as const

/** Trailing "(cylinder, blue)" is style, but only if every word is one we know. */
export function options(s: string, forLink: boolean): { rest: string; style: Record<string, unknown> } {
  const m = s.match(/^(.*?)\s*\(([^()]*)\)\s*$/)
  if (!m) return { rest: s.trim(), style: {} }
  const style: Record<string, unknown> = {}
  for (const w of m[2].toLowerCase().split(/[\s,،、，]+/).filter(Boolean)) {
    if (has(COLORS, w)) style.color = w
    else if (w === 'dashed' || w === 'dotted') style.dash = w
    else if (w === 'thick') style.weight = 3
    else if (w === 'clean') style.clean = true
    else if (forLink && has(LINES, w)) style.line = w
    else if (!forLink && has(SHAPES, w)) style.shape = w
    else if (!forLink && has(FILLS, w)) style.fill = w
    else if (!forLink && w === 'worker') Object.assign(style, { job: {}, card: true, clean: true, font: 'clean' })
    else if (!forLink && w === 'big') style.size = 32
    else if (!forLink && w === 'small') style.size = 16
    else return { rest: s.trim(), style: {} } // ordinary words in brackets
  }
  return { rest: m[1].trim(), style }
}

export function parseDiagram(text: string): Parsed {
  const kind = asKind(text)
  if (kind) return kind
  const nodes = new Map<string, Node>()
  const out: Parsed = { nodes: [], links: [], groups: [], down: false }
  const node = (raw: string) => {
    const id = idOf(raw) || fail(`"${raw}" is not a usable name. A name needs a letter or a number`)
    if (!nodes.has(id)) nodes.set(id, { id, text: raw.trim(), style: {}, explicit: false })
    return id
  }
  let block: string[] | null = null // inside "group Name {"
  const fail = (m: string): never => {
    throw new Error(m)
  }
  text.split(/\r?\n/).forEach((raw, i) => {
    const { line, facts } = takeFacts(raw.trim())
    if (!line || line.startsWith('//') || line.startsWith('#')) return
    const dir = line.match(/^direction:?\s+(right|down)$/i)
    if (dir) return void (out.down = dir[1].toLowerCase() === 'down')
    if (line === '}') return void (block = null)
    const open = line.match(/^group\s+(.+?)\s*[:：]?\s*\{$/i)
    if (open) {
      const { rest, style } = options(open[1], false)
      out.groups.push({ title: rest, ids: (block = []), color: style.color as string })
      return
    }
    // "Name | what it means" is a card.
    const bar = line.indexOf(' | ')
    if (bar > 0) {
      const m = line.slice(0, bar).match(/^([\p{L}\p{N}\p{M}_ -]+)[:：]\s*(.+)$/u)
      const { rest, style } = options(line.slice(bar + 3), false)
      const name = m ? m[2] : line.slice(0, bar)
      let id = node(m ? m[1] : name)
      // The same name in two groups is two cards.
      const first = id
      for (let k = 2; !m && nodes.get(id)!.explicit; k++) nodes.has((id = `${first}-${k}`)) || nodes.set(id, { id, text: name, style: {}, explicit: false })
      nodes.set(id, { id, text: `${name.trim()}\n${rest}`, style: { card: true, ...(facts && { facts }), ...style }, explicit: true })
      block?.push(id)
      return
    }
    const group = line.match(/^group\s+(.+?)[:：]\s*(.+)$/i)
    if (group) {
      const { rest, style } = options(group[1], false)
      return void out.groups.push({ title: rest, ids: group[2].split(/[,،、，]/).map(node), color: style.color as string })
    }
    // "a > b > c: label (dashed)". A colon before the first arrow means it is a node label.
    const arrow = line.search(/\s<?>\s/)
    const colons = line.replace(/：/g, ':') // the full-width one, as typed in Chinese and Japanese
    const colon = colons.indexOf(':')
    if (arrow >= 0 && (colon < 0 || arrow < colon)) {
      const at = colons.indexOf(':', arrow)
      const { rest, style } = options(at < 0 ? line : line.slice(at + 1), true)
      const path = (at < 0 ? rest : line.slice(0, at)).split(/\s(<?>)\s/)
      if (path.some((p) => !p.trim())) fail(`line ${i + 1}: an arrow needs a name on both sides`)
      for (let k = 2; k < path.length; k += 2) out.links.push({ from: node(path[k - 2]), to: node(path[k]), ...(path[k - 1] === '<>' && { start: 'arrow' as const }), ...(at >= 0 && rest && k === path.length - 1 ? { label: rest } : {}), ...style })
      return
    }
    const m = line.match(/^([^:：]+)[:：]\s*(.+)$/)
    const { rest, style } = options(m ? m[2] : line, false)
    const id = node(m ? m[1] : rest)
    nodes.set(id, { id, text: rest || nodes.get(id)!.text, style: { ...(facts && { facts }), ...style }, explicit: true })
    block?.push(id)
  })
  out.nodes = [...nodes.values()]
  return out
}

/** Room for the text, in the hand-drawn font. */
export function sizeFor(text: string, size = 22, shape = 'round', facts?: Facts) {
  const words = text.split('\n').map((l) => wide(l) * size * 0.56)
  const w = Math.min(300, Math.max(...words))
  const lines = words.reduce((a, l) => a + Math.max(1, Math.ceil(l / 270)), 0)
  const roomy = shape === 'diamond' || shape === 'triangle' ? 1.7 : shape === 'ellipse' || shape === 'hexagon' || shape === 'cloud' ? 1.35 : 1
  const head = (shape === 'cylinder' ? 26 : 0) + (facts ? FACTS : 0)
  if (shape === 'person') return { w: Math.max(110, Math.round((w + 20) / 10) * 10), h: 150 }
  return { w: Math.max(130, Math.round(((w + 48) * roomy) / 10) * 10), h: Math.max(70, Math.round(((lines * size * 1.3 + 34) * roomy + head) / 10) * 10) }
}

/** Room for a heading. The page measures the real words later; until then nothing should land on them. */
export function headSize(text: string, size = 52) {
  const lines = text.split('\n').map((l) => wide(l) * 0.52)
  return { w: Math.round(Math.min(26, Math.max(1, ...lines)) * size), h: Math.round(lines.reduce((n, l) => n + Math.max(1, Math.ceil(l / 25)), 0) * size * 1.16) }
}

export const CARD = 270
/** Room for the line of facts under the words. */
export const FACTS = 26
/** The row under a worker's words: Run, and how it stands. */
export const FOOT = 48
export const workerSize = (text: string) => { const { h } = cardSize(text); return { w: 300, h: Math.max(110, h + FOOT) } }
export function cardSize(text: string, facts?: Facts) {
  const [name, ...rest] = text.split('\n')
  const lines = (s: string, px: number) => Math.max(1, Math.ceil((wide(s) * px) / (CARD - 40)))
  return { w: CARD, h: 30 + lines(name, 11.2) * 26 + (rest.length ? lines(rest.join(' '), 8.4) * 21 : 0) + (facts ? FACTS : 0) }
}

/** Sets of things with no arrows: each set is a stack, and the stacks fill a wide board. */
export function layoutBoard(sets: Box[][]) {
  const [gap, padX, padY, between] = [16, 30, 34, 70]
  const stacks = sets.map((s) => ({ s, w: Math.max(...s.map((b) => b.w)) + padX * 2, h: s.reduce((a, b) => a + b.h + gap, -gap) + padY * 2 }))
  const colW = Math.max(...stacks.map((k) => k.w)) + between
  const pack = (n: number) => {
    const tall = Array<number>(n).fill(0)
    const at = stacks.map((k) => {
      const c = tall.indexOf(Math.min(...tall))
      const y = tall[c]
      tall[c] += k.h + between + 20
      return { x: c * colW, y }
    })
    return { at, ratio: (n * colW) / Math.max(...tall) }
  }
  const tries = stacks.map((_, i) => pack(i + 1))
  const best = tries.reduce((a, b) => (Math.abs(Math.log(b.ratio / 1.7)) < Math.abs(Math.log(a.ratio / 1.7)) ? b : a))
  const out = new Map<string, { x: number; y: number }>()
  stacks.forEach((k, i) => {
    let y = best.at[i].y + padY
    for (const b of k.s) out.set(b.id, { x: best.at[i].x + padX, y }), (y += b.h + gap)
  })
  return out
}

type Box = { id: string; w: number; h: number }
type Wire = { from: string; to: string; label?: string }
type Spots = Map<string, { x: number; y: number }>

const extent = (boxes: Box[], at: Spots) => {
  const [x, y] = [Math.min(...boxes.map((b) => at.get(b.id)!.x)), Math.min(...boxes.map((b) => at.get(b.id)!.y))]
  return { x, y, w: Math.max(...boxes.map((b) => at.get(b.id)!.x + b.w)) - x, h: Math.max(...boxes.map((b) => at.get(b.id)!.y + b.h)) - y }
}
const off = (e: { w: number; h: number }) => Math.abs(Math.log(e.w / e.h / 1.7))

/** One flow, unless that makes a strip too long to look at. Then every group is laid out by itself and the groups are packed like a page. */
export function layoutFlow(boxes: Box[], links: Wire[], down: boolean, groups: string[][] = []): Spots {
  const plain = layoutGraph(boxes, links, down, groups)
  const sets = groups.map((ids) => boxes.filter((b) => ids.includes(b.id))).filter((s) => s.length)
  if (boxes.length <= 12 || sets.length < 2 || off(extent(boxes, plain)) < 0.75) return plain
  const grouped = new Set(sets.flat().map((b) => b.id))
  for (const b of boxes) if (!grouped.has(b.id)) sets.push([b])
  const home = new Map(sets.flatMap((s, i) => s.map((b) => [b.id, i] as const)))
  const pad = 30
  const blocks = sets.map((s, i) => {
    const own = links.filter((l) => home.get(l.from) === i && home.get(l.to) === i)
    const [at, e] = [false, true].map((d) => layoutGraph(s, own, d)).map((at) => [at, extent(s, at)] as const).reduce((a, b) => (off(b[1]) < off(a[1]) ? b : a))
    return { id: String(i), s, at, e, w: e.w + pad * 2, h: e.h + pad * 2 }
  })
  const across = links.filter((l) => home.has(l.from) && home.has(l.to) && home.get(l.from) !== home.get(l.to)).map((l) => ({ from: String(home.get(l.from)), to: String(home.get(l.to)) }))
  // Read the groups in the order things flow through them.
  const order = layoutGraph(blocks, across, false)
  const line = [...blocks].sort((a, b) => order.get(a.id)!.x + a.w / 2 - order.get(b.id)!.x - b.w / 2)
  const rows = (width: number) => {
    const at: Spots = new Map()
    let [x, y, tall] = [0, 0, 0]
    for (const b of line) {
      if (x && x + b.w > width) (y += tall + 130), (x = 0), (tall = 0)
      at.set(b.id, { x, y })
      x += b.w + 130
      tall = Math.max(tall, b.h)
    }
    return at
  }
  const reach = (at: Spots) => {
    const mid = (id: string) => ({ x: at.get(id)!.x + blocks[+id].w / 2, y: at.get(id)!.y + blocks[+id].h / 2 })
    const e = extent(blocks, at)
    return across.reduce((n, l) => n + Math.hypot(mid(l.from).x - mid(l.to).x, mid(l.from).y - mid(l.to).y), 0) / Math.max(1, across.length) / Math.hypot(e.w, e.h)
  }
  const tries = [order, layoutGraph(blocks, across, true), ...line.map((_, i) => rows(line.slice(0, i + 1).reduce((n, b) => n + b.w + 130, 0)))]
  const cost = (at: Spots) => off(extent(blocks, at)) + reach(at)
  const best = tries.reduce((a, b) => (cost(b) < cost(a) ? b : a))
  return new Map(blocks.flatMap((k) => k.s.map((b) => [b.id, { x: Math.round(best.get(k.id)!.x + pad + k.at.get(b.id)!.x - k.e.x), y: Math.round(best.get(k.id)!.y + pad + k.at.get(b.id)!.y - k.e.y) }] as const)))
}

export function layoutGraph(boxes: Box[], links: Wire[], down: boolean, groups: string[][] = []) {
  const g = new dagre.graphlib.Graph({ compound: true, multigraph: true })
  g.setGraph({ rankdir: down ? 'TB' : 'LR', nodesep: 50, ranksep: 90, marginx: 0, marginy: 0 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const b of boxes) g.setNode(b.id, { width: b.w, height: b.h })
  groups.forEach((ids, i) => {
    g.setNode(`group:${i}`, {})
    for (const id of ids) if (g.hasNode(id)) g.setParent(id, `group:${i}`)
  })
  links.forEach((l, i) => {
    if (l.from !== l.to && g.hasNode(l.from) && g.hasNode(l.to)) g.setEdge(l.from, l.to, l.label ? { width: wide(l.label) * 10 + 16, height: 26, labelpos: 'c' } : {}, String(i))
  })
  dagre.layout(g)
  return new Map(boxes.map((b) => {
    const p = g.node(b.id)
    return [b.id, { x: Math.round(p.x - b.w / 2), y: Math.round(p.y - b.h / 2) }]
  }))
}

/** New places for some items, keeping the top left corner where it was. */
export function arrange(doc: Doc, ids: string[], as: Arrange, gap = 80): Map<string, { x: number; y: number }> {
  const list = doc.items.filter((i) => ids.includes(i.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  const [x0, y0] = [Math.min(...list.map((i) => i.x)), Math.min(...list.map((i) => i.y))]
  if (as === 'flow-right' || as === 'flow-down') {
    const links = doc.arrows.flatMap((a) => (typeof a.from === 'string' && typeof a.to === 'string' && ids.includes(a.from) && ids.includes(a.to) ? [{ from: a.from, to: a.to, label: a.label }] : []))
    const pos = layoutGraph(list, links, as === 'flow-down')
    const [mx, my] = [Math.min(...[...pos.values()].map((p) => p.x)), Math.min(...[...pos.values()].map((p) => p.y))]
    return new Map([...pos].map(([id, p]) => [id, { x: p.x - mx + x0, y: p.y - my + y0 }]))
  }
  const cols = as === 'row' ? Infinity : as === 'column' ? 1 : Math.ceil(Math.sqrt(list.length))
  const out = new Map<string, { x: number; y: number }>()
  let [x, y, tall] = [x0, y0, 0]
  list.forEach((i, k) => {
    if (k && k % cols === 0) (x = x0), (y += tall + gap), (tall = 0)
    out.set(i.id, { x, y })
    x += i.w + gap
    tall = Math.max(tall, i.h)
  })
  return out
}

// A kind is only the first line, so "sequence of steps: Start" stays an ordinary node.
const KINDS = ['sequence', 'timeline', 'mind', 'er', 'gantt', 'funnel', '2x2']

function fail(m: string): never {
  throw new Error(m)
}

function bodyLines(text: string) {
  return text.split(/\r?\n/).map((l) => l.replace(/\t/g, '  ')).filter((l) => {
    const t = l.trim()
    return t && !t.startsWith('//') && !t.startsWith('#')
  })
}

/** The same name twice is two shapes, so each one can move. */
function namer() {
  const seen = new Map<string, number>()
  return (raw: string) => {
    const base = idOf(raw) || fail(`"${raw}" is not a usable name. A name needs a letter or a number`)
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : `${base}-${n}`
  }
}

function asKind(text: string): Parsed | null {
  const lines = text.split(/\r?\n/)
  const i = lines.findIndex((l) => {
    const t = l.trim()
    return t && !t.startsWith('//') && !t.startsWith('#')
  })
  if (i < 0) return null
  const raw = lines[i].trim()
  if (/[:：]/.test(raw)) return null
  const bits = raw.split(/\s+/)
  const word = bits[0].toLowerCase()
  if (!KINDS.includes(word)) return null
  const tail = bits.slice(1).join(' ')
  const body = lines.slice(i + 1).join('\n')
  if (word === 'timeline') {
    if (tail && tail.toLowerCase() !== 'down') return null
    return timeline(body, tail.toLowerCase() === 'down')
  }
  if (word === 'mind') return mind(body, tail)
  if (tail) return null
  if (word === 'sequence') return sequence(body)
  if (word === 'er') return er(body)
  if (word === 'gantt') return gantt(body)
  if (word === 'funnel') return funnel(body)
  return quad(body)
}

function sequence(text: string): Parsed {
  const lines = bodyLines(text).map((l) => l.trim())
  if (!lines.length) fail('A sequence needs a message, such as "You > App: asks"')
  const name = namer()
  const first = new Map<string, Record<string, unknown>>()
  const rows: { from: string; to: string; fromStyle: Record<string, unknown>; toStyle: Record<string, unknown>; label: string; link: Record<string, unknown> }[] = []
  for (const line of lines) {
    const parts = line.split(/\s>\s/)
    const cut = parts.length === 2 ? parts[1].search(/[:：]/) : -1
    const head = cut < 0 ? line : `${parts[0]} > ${parts[1].slice(0, cut)}`
    if (parts.length !== 2 || /\s<>\s/.test(head)) fail('A sequence line is one arrow, such as "You > App: asks"')
    const right = (cut < 0 ? parts[1] : parts[1].slice(0, cut)).trim()
    const { rest: label, style: link } = options(cut < 0 ? '' : parts[1].slice(cut + 1), true)
    const ends = [options(parts[0].trim(), false), options(right, false)]
    if (ends.some((e) => !e.rest)) fail('A sequence line needs a name on both sides')
    const styleOf = (e: { rest: string; style: Record<string, unknown> }) => {
      if (!first.has(e.rest)) first.set(e.rest, { ...e.style })
      return { ...first.get(e.rest)!, ...e.style }
    }
    rows.push({ from: ends[0].rest, to: ends[1].rest, fromStyle: styleOf(ends[0]), toStyle: styleOf(ends[1]), label, link })
  }
  const order = [...first.keys()]
  const fit = (words: string, style: Record<string, unknown>) => sizeFor(words, (style.size as number) || 22, (style.shape as string) || 'round')
  const colW = Math.max(150, ...rows.flatMap((row) => {
    const self = row.from === row.to
    const ends = self ? [[row.from, row.fromStyle] as const] : [[row.from, row.fromStyle] as const, [row.to, row.toStyle] as const]
    return ends.map(([who, style]) => fit(self && row.label ? `${who}\n${row.label}` : who, style).w)
  }))
  const nodes: Node[] = []
  const links: Link[] = []
  let y = 0
  for (const row of rows) {
    const self = row.from === row.to
    const ends = self ? [[row.from, { ...row.fromStyle, ...row.toStyle }] as const] : [[row.from, row.fromStyle] as const, [row.to, row.toStyle] as const]
    const made = ends.map(([who, style]) => {
      const words = self && row.label ? `${who}\n${row.label}` : who
      const box = fit(words, style)
      const id = name(who)
      const x = order.indexOf(who) * (colW + 64) + (colW - box.w) / 2
      nodes.push({ id, text: words, explicit: true, x, y, w: box.w, h: box.h, style: { shape: 'round', ...(style.color ? { fill: 'tint' } : {}), ...style } })
      return { id, h: box.h }
    })
    const tall = Math.max(...made.map((m) => m.h))
    for (const m of made) nodes.find((n) => n.id === m.id)!.y! += (tall - m.h) / 2
    if (!self) {
      const left = order.indexOf(row.from) < order.indexOf(row.to)
      links.push({ from: made[0].id, to: made[1].id, line: 'straight', fromSide: left ? 'right' : 'left', toSide: left ? 'left' : 'right', ...(row.label && { label: row.label }), ...row.link })
    }
    y += tall + 28
  }
  return { nodes, links, groups: [], down: false }
}

function timeline(text: string, down: boolean): Parsed {
  const lines = bodyLines(text).map((l) => l.trim())
  if (lines.length < 2) fail('A timeline needs two moments, such as "Idea | Write it down"')
  const name = namer()
  const nodes: Node[] = []
  let [x, y] = [0, 0]
  for (const line of lines) {
    const bar = line.indexOf(' | ')
    const { rest, style } = options((bar < 0 ? line : line.slice(bar + 3)).trim(), false)
    const title = (bar < 0 ? rest : line.slice(0, bar)).trim()
    if (!title) fail('A timeline moment needs a name')
    const words = bar < 0 ? title : `${title}\n${rest}`
    const card = bar >= 0
    const box = card ? cardSize(words) : sizeFor(words, (style.size as number) || 22, (style.shape as string) || 'round')
    nodes.push({ id: name(title), text: words, explicit: true, x, y, w: box.w, h: box.h, style: card ? { card: true, fill: 'tint', ...style } : { shape: 'round', ...style } })
    if (down) y += box.h + 36
    else x += box.w + 48
  }
  const links: Link[] = []
  for (let i = 1; i < nodes.length; i++) links.push({ from: nodes[i - 1].id, to: nodes[i].id, line: 'straight' })
  return { nodes, links, groups: [], down }
}

function mind(text: string, tail: string): Parsed {
  type Row = { level: number; text: string; style: Record<string, unknown> }
  const rows: Row[] = []
  if (tail) {
    const { rest, style } = options(tail, false)
    if (!rest) fail('A mind map needs a center')
    rows.push({ level: 0, text: rest, style })
  }
  for (const line of bodyLines(text)) {
    const spaces = line.match(/^ */)?.[0].length ?? 0
    if (spaces % 2) fail('Indent mind map lines by two spaces')
    const { rest, style } = options(line.trim(), false)
    if (!rest) fail('A mind map line needs a name')
    rows.push({ level: spaces / 2 + (tail ? 1 : 0), text: rest, style })
  }
  if (!rows.length || rows[0].level !== 0) fail('A mind map needs a center')
  if (rows.some((r, i) => r.level === 0 && i > 0)) fail('A mind map has one center')
  type Branch = Row & { id: string; children: Branch[]; w: number; h: number; x: number; y: number }
  const name = namer()
  const root: Branch = { ...rows[0], id: name(rows[0].text), children: [], w: 0, h: 0, x: 0, y: 0 }
  const stack = [root]
  for (const row of rows.slice(1)) {
    while (stack.length > 1 && stack.at(-1)!.level >= row.level) stack.pop()
    const parent = stack.at(-1)!
    if (row.level !== parent.level + 1) fail('A mind map line is indented too far')
    const node: Branch = { ...row, id: name(row.text), children: [], w: 0, h: 0, x: 0, y: 0 }
    parent.children.push(node)
    stack.push(node)
  }
  const measure = (n: Branch) => {
    const box = sizeFor(n.text, (n.style.size as number) || (n.level ? 20 : 26), (n.style.shape as string) || (n.level ? 'round' : 'ellipse'))
    n.w = box.w
    n.h = box.h
    n.children.forEach(measure)
  }
  measure(root)
  const gap = 18
  const shift = (n: Branch, dy: number) => {
    n.y += dy
    n.children.forEach((c) => shift(c, dy))
  }
  const bottom = (n: Branch): number => Math.max(n.y + n.h, ...n.children.map(bottom))
  // A parent taller than its children sits at the top of their slot, and they move down with it.
  const place = (n: Branch, top: number): number => {
    if (!n.children.length) return (n.y = top), top + n.h
    let y = top
    for (const c of n.children) y = place(c, y) + gap
    const [first, last] = [n.children[0], n.children.at(-1)!]
    n.y = Math.round((first.y + last.y + last.h) / 2 - n.h / 2)
    if (n.y < top) {
      const dy = top - n.y
      n.children.forEach((c) => shift(c, dy))
      n.y = top
    }
    return bottom(n)
  }
  place(root, 0)
  const cols: number[] = []
  const widen = (n: Branch) => {
    cols[n.level] = Math.max(cols[n.level] ?? 0, n.w)
    n.children.forEach(widen)
  }
  widen(root)
  const setX = (n: Branch) => {
    n.x = cols.slice(0, n.level).reduce((a, w) => a + w + 56, 0) + (cols[n.level] - n.w) / 2
    n.children.forEach(setX)
  }
  setX(root)
  const nodes: Node[] = []
  const links: Link[] = []
  const flat = (n: Branch) => {
    nodes.push({ id: n.id, text: n.text, explicit: true, x: n.x, y: n.y, w: n.w, h: n.h, style: n.level ? { shape: 'round', fill: 'none', ...n.style } : { shape: 'ellipse', fill: 'tint', color: 'blue', ...n.style } })
    for (const c of n.children) links.push({ from: n.id, to: c.id, line: 'elbow' }), flat(c)
  }
  flat(root)
  return { nodes, links, groups: [], down: false }
}

function er(text: string): Parsed {
  const lines = bodyLines(text).map((l) => l.trim())
  if (!lines.length) fail('An er diagram needs a table, such as "Note | title, words"')
  const name = namer()
  const nodes: Node[] = []
  const ids = new Map<string, string>()
  const pending: { from: string; to: string; label: string; style: Record<string, unknown> }[] = []
  for (const line of lines) {
    if (/\s>\s|\s<>\s/.test(line)) {
      const parts = line.split(/\s>\s/)
      if (parts.length !== 2 || line.includes('<>')) fail('An er arrow is "Note > Tag: has"')
      const cut = parts[1].search(/[:：]/)
      const { rest: label, style } = options(cut < 0 ? '' : parts[1].slice(cut + 1), true)
      const [from, to] = [options(parts[0], false).rest, options((cut < 0 ? parts[1] : parts[1].slice(0, cut)).trim(), false).rest]
      if (!from || !to) fail('An er arrow needs a table on both sides')
      pending.push({ from, to, label, style })
      continue
    }
    const bar = line.indexOf(' | ')
    const colon = line.search(/[:：]/)
    if (bar < 0 && colon < 0) fail('A table is "Note | title, words"')
    const title = (bar >= 0 ? line.slice(0, bar) : line.slice(0, colon)).trim()
    const { rest, style } = options((bar >= 0 ? line.slice(bar + 3) : line.slice(colon + 1)).trim(), false)
    const fields = rest.split(/[,،、，]/).map((s) => s.trim()).filter(Boolean)
    const key = idOf(title) || fail(`"${title}" is not a usable name. A name needs a letter or a number`)
    if (ids.has(key)) fail(`"${title}" is already a table`)
    const words = [title, ...fields].join('\n')
    const box = cardSize(words)
    const id = name(title)
    ids.set(key, id)
    nodes.push({ id, text: words, explicit: true, w: box.w, h: box.h, style: { card: true, shape: 'rect', font: 'mono', fill: 'tint', ...style } })
  }
  const links: Link[] = pending.map((p) => {
    const [from, to] = [ids.get(idOf(p.from) || ''), ids.get(idOf(p.to) || '')]
    if (!from) fail(`No table called ${p.from}`)
    if (!to) fail(`No table called ${p.to}`)
    return { from, to, ...(p.label && { label: p.label }), ...p.style }
  })
  return { nodes, links, groups: [], down: false }
}

function gantt(text: string): Parsed {
  const lines = bodyLines(text).map((l) => l.trim())
  if (!lines.length) fail('A gantt chart needs a task')
  const name = namer()
  type Task = { id: string; text: string; deps: string[]; style: Record<string, unknown>; w: number; h: number; x: number; y: number }
  const tasks: Task[] = []
  const known = new Map<string, Task>()
  for (const line of lines) {
    const waited = line.match(/^(.*?)\s+after\s+(.+)$/i)
    const { rest, style } = options((waited ? waited[1] : line).trim(), false)
    const key = idOf(rest) || fail(`"${rest || line}" is not a usable name. A name needs a letter or a number`)
    if (known.has(key)) fail(`"${rest}" is already a task`)
    const box = sizeFor(rest, (style.size as number) || 22, 'rect')
    const task: Task = { id: name(rest), text: rest, deps: waited ? waited[2].split(/[,،、，]/).map((s) => s.trim()).filter(Boolean) : [], style, w: 200, h: Math.max(64, box.h), x: 0, y: 0 }
    tasks.push(task)
    known.set(key, task)
  }
  const startOf = new Map<string, number>()
  const begin = (task: Task, stack: string[]): number => {
    const got = startOf.get(task.id)
    if (got !== undefined) return got
    if (stack.includes(task.id)) fail('These tasks wait for each other')
    let start = 0
    for (const word of task.deps) {
      const dep = known.get(idOf(word) || '')
      if (!dep) fail(`No task called ${word}`)
      start = Math.max(start, begin(dep, [...stack, task.id]) + 1)
    }
    startOf.set(task.id, start)
    return start
  }
  const nodes: Node[] = []
  const links: Link[] = []
  let y = 0
  for (const task of tasks) {
    task.x = begin(task, []) * (200 + 36)
    task.y = y
    y += task.h + 22
    nodes.push({ id: task.id, text: task.text, explicit: true, x: task.x, y: task.y, w: task.w, h: task.h, style: { shape: 'rect', fill: 'tint', color: 'blue', ...task.style } })
    for (const word of task.deps) links.push({ from: known.get(idOf(word) || '')!.id, to: task.id, line: 'elbow', fromSide: 'bottom', toSide: 'left' })
  }
  return { nodes, links, groups: [], down: false }
}

function funnel(text: string): Parsed {
  const lines = bodyLines(text).map((l) => l.trim())
  if (lines.length < 2) fail('A funnel needs two steps')
  const name = namer()
  const step = ['blue', 'teal', 'green', 'yellow', 'orange']
  const nodes: Node[] = []
  const links: Link[] = []
  let y = 0
  lines.forEach((line, i) => {
    const { rest, style } = options(line, false)
    if (!rest) fail('A funnel step needs a name')
    const want = Math.round(380 - ((380 - 150) * i) / (lines.length - 1))
    const w = Math.max(140, want)
    const natural = sizeFor(rest, (style.size as number) || 22, 'rect')
    const h = Math.max(68, 28 + Math.ceil(natural.w / w) * 26)
    const id = name(rest)
    nodes.push({ id, text: rest, explicit: true, x: (380 - w) / 2, y, w, h, style: { shape: 'rect', fill: 'tint', color: step[i % step.length], ...style } })
    if (i) links.push({ from: nodes[i - 1].id, to: id, line: 'straight', fromSide: 'bottom', toSide: 'top' })
    y += h + 16
  })
  return { nodes, links, groups: [], down: true }
}

function quad(text: string): Parsed {
  const lines = bodyLines(text).map((l) => l.trim())
  if (lines.length !== 2 && lines.length !== 3) fail('A 2x2 is two rows, or "Y | X" and then two rows')
  const pair = (line: string) => {
    const bar = line.indexOf(' | ')
    if (bar < 0) fail('A 2x2 row is "Left | Right"')
    const [left, right] = [options(line.slice(0, bar), false), options(line.slice(bar + 3), false)]
    if (!left.rest || !right.rest) fail('A 2x2 row needs a name on both sides')
    return [left, right] as const
  }
  const header = lines.length === 3 ? pair(lines[0]) : null
  const rows = (header ? lines.slice(1) : lines).map(pair)
  const name = namer()
  const gap = 28
  const nodes: Node[] = []
  if (header) {
    const label = `${header[0].rest} | ${header[1].rest}`
    nodes.push({ id: name(label), text: label, explicit: true, x: 0, y: 0, w: CARD * 2 + gap, h: 44, style: { shape: 'rect', fill: 'none', color: 'gray', size: 16 } })
  }
  let y = header ? 60 : 0
  for (const row of rows) {
    const cells = row.map((cell) => ({ ...cell, ...cardSize(cell.rest) }))
    cells.forEach((cell, c) => nodes.push({ id: name(cell.rest), text: cell.rest, explicit: true, x: c * (CARD + gap), y, w: cell.w, h: cell.h, style: { shape: 'round', fill: 'tint', ...cell.style } }))
    y += Math.max(...cells.map((c) => c.h)) + gap
  }
  return { nodes, links: [], groups: [], down: false }
}
