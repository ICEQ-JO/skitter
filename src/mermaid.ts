// Mermaid flowcharts in and out. What comes in takes the same road as diagram text. Shared by the page and the server.
import type { Link, Node, Parsed } from './diagram.ts'
import { inside, middle } from './geometry.ts'
import { decode } from './html.ts'
import { cut, idOf } from './names.ts'
import type { Arrow, Item, ShapeKind } from './types.ts'

/** The text without its fence, front matter and comments. Lines stay where they were, for error messages. */
function body(text: string) {
  let s = text.replace(/\r\n?/g, '\n').trim()
  s = s.match(/^```[ \t]*mermaid[^\n]*\n([\s\S]*?)\n[ \t]*```$/i)?.[1].trim() ?? s
  const front = s.match(/^---[ \t]*\n([\s\S]*?)\n[ \t]*---[ \t]*(\n|$)/)
  const title = front?.[1].match(/^title:[ \t]*(.+)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, '$2')
  if (front) s = s.slice(front[0].length)
  return { title, code: s.replace(/^[ \t]*%%.*$/gm, '').trim() }
}

const HEAD = /^(?:flowchart|graph)(?:[ \t]+(TB|TD|BT|RL|LR))?[ \t]*(?:;|\n|$)/
const OTHERS = /^(?:(?:sequenceDiagram|classDiagram(?:-v2)?|stateDiagram(?:-v2)?|erDiagram|gantt|journey|mindmap|timeline|gitGraph|quadrantChart|requirementDiagram|C4[A-Z][a-z]+|(?:sankey|xychart|block|packet|architecture)-beta)[ \t]*(?:\n|$)|pie(?:[ \t]+(?:showData|title\b[^\n]*))?[ \t]*(?:\n|$))/

/** Whether a pasted text is Mermaid, and of a kind that can become shapes. */
export function mermaidKind(text: string): 'flowchart' | 'other' | null {
  const { code } = body(text)
  // A single word, such as "timeline", is only a word.
  if (!/[\n;]/.test(code)) return null
  return HEAD.test(code) ? 'flowchart' : OTHERS.test(code) ? 'other' : null
}

/** A label as plain words. A markdown string is one in backticks. */
function words(raw: string) {
  const md = raw.trim().match(/^`([\s\S]*)`$/)
  let s = md ? md[1].replace(/(\*\*|__|\*|_)(?=\S)([\s\S]*?\S)\1/g, '$2') : raw.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '$1')
  s = s.replace(/<br\s*\/?>|\\n/gi, '\n')
    .replace(/<\/?(?:a|b|i|u|s|p|em|strong|span|div|font|code|small|big|sub|sup|center|img)\b[^<>]*>/gi, '')
    .replace(/\bfa[bsrl]?:fa-[\w-]+/g, '')
    // HTML writes &quot; and &#35;, Mermaid #quot; and #35; too. One pass, so nothing is read twice.
    .replace(/&(#x[\da-f]{1,5}|#\d{1,6}|[a-z]{2,8});|#(\d{1,6}|[a-z]{2,8});/gi, (m, html: string, own: string) => {
      const e = `&${html ?? (/^\d/.test(own) ? `#${own}` : own)};`
      const c = decode(e)
      return c === e ? m : c
    })
  return s.split('\n').map((l) => l.trim()).filter(Boolean).join('\n')
}

// Longer openings first. A slanted box has no shape of ours, so it is a plain one.
const BRACKETS: [string, string[], ShapeKind][] = [
  ['(((', [')))'], 'ellipse'], ['((', ['))'], 'ellipse'], ['([', ['])'], 'round'], ['[[', [']]'], 'rect'], ['[(', [')]'], 'cylinder'],
  ['[/', ['/]', '\\]'], 'rect'], ['[\\', ['\\]', '/]'], 'rect'], ['{{', ['}}'], 'hexagon'], ['[', [']'], 'rect'], ['(', [')'], 'round'], ['{', ['}'], 'diamond'], ['>', [']'], 'rect'],
]
/** What Mermaid has no shape for goes along as a class name. */
const EXTRA = ['triangle', 'cloud', 'person'] as const

const ID = /(?:[\p{L}\p{N}\p{M}_\u200c\u200d]|[-.](?=[\p{L}\p{N}_]))+/uy
const LINK = /(<|(?<=\s)[ox](?=[-=.]))?(--+[->ox]|==+[=>ox]|-\.+-[>ox]?|~~~+)/y
const OPEN = /(<)?(--|==|-\.)(?![->ox=.])/y
const CLOSE: Record<string, RegExp> = { '--': /--+[->ox]/g, '==': /==+[=>ox]/g, '-.': /\.+-[>ox]?/g }

export type Flow = Parsed & { title?: string }

/** A flowchart in the form diagram text is read into. taken: ids already on the canvas, which nothing may take over. */
export function fromMermaid(text: string, taken: Set<string> = new Set()): Flow {
  if (text.length > 50_000) throw new Error('This flowchart is too big to turn into shapes.')
  const { code, title } = body(text)
  const head = code.match(HEAD)
  if (!head) throw new Error('This is not a Mermaid flowchart.')

  type Box = { text?: string; shape?: ShapeKind; card?: boolean; group?: Group }
  type Group = { key: string; title: string }
  const boxes = new Map<string, Box>()
  const links: Link[] = []
  const groups: Group[] = []
  const stack: Group[] = []
  let at = head[0].length
  const fail = (): never => {
    throw new Error(`Could not read line ${code.slice(0, at).split('\n').length} of the flowchart.`)
  }
  const eat = (re: RegExp) => {
    re.lastIndex = at
    const m = re.exec(code)
    if (m) at = re.lastIndex
    return m
  }
  const space = () => eat(/[ \t]*/y)

  /** The words up to one of these. In quotes they may hold anything, and run over several lines. */
  const until = (ends: string[]) => {
    const quoted = eat(/[ \t]*"([^"]*)"[ \t]*/y)
    let found: [number, string] | undefined
    for (const e of ends) {
      const i = quoted ? (code.startsWith(e, at) ? at : -1) : code.indexOf(e, at)
      if (i >= 0 && (!found || i < found[0])) found = [i, e]
    }
    if (!found || (!quoted && code.slice(at, found[0]).includes('\n'))) fail()
    const raw = quoted ? quoted[1] : code.slice(at, found![0])
    at = found![0] + found![1].length
    return words(raw)
  }

  const node = () => {
    space()
    const id = eat(ID)?.[0] ?? fail()
    const b = boxes.get(id) ?? boxes.set(id, {}).get(id)!
    const shape = BRACKETS.find(([open]) => code.startsWith(open, at))
    if (shape) {
      at += shape[0].length
      b.shape = shape[2]
      b.text = until(shape[1])
    }
    const cls = eat(/:::([\w-]+)/y)?.[1]
    if (cls === 'card') b.card = true
    b.shape = EXTRA.find((s) => s === cls) ?? b.shape
    b.group ??= stack.at(-1)
    return id
  }
  const nodes = () => {
    const list = [node()]
    while (space(), eat(/&/y)) list.push(node())
    return list
  }

  const link = (): Omit<Link, 'from' | 'to'> | 'hidden' | null => {
    space()
    let [m, label] = [eat(LINK), '']
    let [start, line] = [m?.[1], m?.[2] ?? '']
    if (!m) {
      if (!(m = eat(OPEN))) return null
      const close = CLOSE[m[2]]
      const quoted = eat(/[ \t]*"([^"]*)"[ \t]*/y)
      close.lastIndex = at
      const end = close.exec(code) ?? fail()
      const raw = code.slice(at, end.index)
      if (raw.includes('\n') || (quoted && raw.trim())) fail()
      label = words(quoted ? quoted[1] : raw)
      at = close.lastIndex
      ;[start, line] = [m[1], m[2] + end[0]]
    }
    if (eat(/[ \t]*\|/y)) label = until(['|'])
    if (line.startsWith('~')) return 'hidden'
    const tip = (c?: string) => (c === 'o' ? ('dot' as const) : ('arrow' as const))
    const last = line.at(-1)!
    return { ...(label && { label }), ...(start && { start: tip(start) }), ...(/[>ox]/.test(last) ? last === 'o' && { end: tip(last) } : { end: 'none' as const }), ...(line.includes('.') && { dash: 'dashed' as const }), ...(line.includes('=') && { weight: 3 as const }) }
  }

  while (at < code.length) {
    if (eat(/[\s;]+/y)) continue
    const key = eat(/(subgraph|end|direction|classDef|class|style|linkStyle|click|accTitle|accDescr)(?=[\s;:{]|$)/y)?.[1]
    if (key === 'subgraph') {
      const rest = eat(/[^\n]*/y)![0].trim().replace(/;$/, '')
      const named = rest.match(/^([^\s["]+)[ \t]*\[(.*)\]$/)
      const name = words((named ? named[2] : rest).trim().replace(/^"([\s\S]*)"$/, '$1'))
      const g = { key: named ? named[1] : rest, title: name.replace(/\n/g, ' ') }
      groups.push(g), stack.push(g)
    } else if (key === 'end') stack.pop() ?? fail()
    else if (key === 'click') eat(/[^\n]*/y)
    else if (key === 'accDescr' && eat(/[ \t]*\{[^}]*\}/y)) continue
    else if (key) eat(key.startsWith('acc') || key === 'direction' ? /[^\n;]*/y : /(?:#\w+;|[^\n;])*/y)
    else {
      let from = nodes()
      for (let l = link(); l; l = link()) {
        const to = nodes()
        for (const a of from) for (const z of to) if (l !== 'hidden' && a !== z) links.push({ from: a, to: z, ...l })
        if (links.length > 1000) throw new Error('This flowchart is too big to turn into shapes.')
        from = to
      }
      space()
      if (at < code.length && !/[;\n]/.test(code[at])) fail()
    }
  }
  if (stack.length) throw new Error('A subgraph in the flowchart has no "end".')

  // An arrow may name a subgraph. That is the section then, not a box.
  const named = new Map(groups.map((g) => [g.key, g]))
  for (const [id, b] of boxes) if (named.has(id) && b.text === undefined && !b.shape) boxes.delete(id)
  if (!boxes.size) throw new Error('This flowchart has no boxes.')
  if (boxes.size > 500) throw new Error('This flowchart is too big to turn into shapes.')

  const used = new Set([...taken, 'design', 'section', ...(title ? [`${idOf(title)}-title`] : [])])
  const fresh = (want: string) => {
    // Short enough that the number at the end is never cut off again.
    const base = idOf(cut(idOf(want.split('\n')[0]) || 'item', 36, 90)) || 'item'
    let id = base
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`
    used.add(id)
    return id
  }
  const ids = new Map<string, string>()
  const list: Node[] = [...boxes].map(([key, b]) => {
    const text = b.text ?? key
    const id = fresh(text || key)
    ids.set(key, id)
    return { id, text, style: { shape: b.shape ?? 'rect', ...(b.card && { card: true }) }, explicit: true }
  })
  // A subgraph that holds only subgraphs has no box of its own, and is left out.
  const made = groups.flatMap((g) => {
    const mine = [...boxes].filter(([, b]) => b.group === g).map(([key]) => ids.get(key)!)
    if (!mine.length) return []
    const id = fresh(g.title || 'section')
    ids.set(g.key, id)
    return [{ id, title: g.title, ids: mine }]
  })
  return { title, nodes: list, groups: made, down: !/^(LR|RL)$/.test(head[1] ?? ''), links: links.flatMap((l) => (ids.has(l.from) && ids.has(l.to) ? [{ ...l, from: ids.get(l.from)!, to: ids.get(l.to)! }] : [])) }
}

/** Words inside quotes, where nothing can end the label early or be read as markup. */
const quote = (s = '') => `"${s.trim().replace(/[#"&<>|`*\\]|\b(fa[bsrl]?):/g, (c, fa) => (fa ? `${fa}#58;` : `#${({ '"': 'quot', '&': 'amp', '<': 'lt', '>': 'gt' } as Record<string, string>)[c] ?? c.charCodeAt(0)};`)).replace(/\r?\n/g, '<br/>') || ' '}"`

const AS: Record<ShapeKind, [string, string]> = { rect: ['[', ']'], round: ['(', ')'], ellipse: ['((', '))'], diamond: ['{', '}'], cylinder: ['[(', ')]'], hexagon: ['{{', '}}'], triangle: ['(', ')'], cloud: ['(', ')'], person: ['(', ')'] }

/** Shapes, the arrows between them and the sections around them, written as a flowchart. */
export function toMermaid(items: Item[], arrows: Arrow[]) {
  const shapes = items.filter((i) => i.type === 'shape')
  const sections = items.filter((i) => i.type === 'section').sort((a, b) => a.w * a.h - b.w * b.h)
  const home = new Map(shapes.map((i) => [i.id, sections.find((s) => inside(s, i))]))
  const drawn = sections.filter((s) => shapes.some((i) => home.get(i.id) === s)).sort((a, b) => a.y - b.y || a.x - b.x)
  const names = new Map([...shapes.map((i, n) => [i.id, `n${n + 1}`] as const), ...drawn.map((s, n) => [s.id, `s${n + 1}`] as const)])
  const box = (i: Item) => {
    const k = i.shape ?? 'round'
    const cls = i.card ? 'card' : EXTRA.find((s) => s === k)
    return `${names.get(i.id)}${AS[k][0]}${quote(i.text)}${AS[k][1]}${cls ? `:::${cls}` : ''}`
  }
  const tied = arrows.flatMap((a) => (typeof a.from === 'string' && typeof a.to === 'string' && names.has(a.from) && names.has(a.to) ? [{ ...a, from: a.from, to: a.to }] : []))
  const all = new Map(items.map((i) => [i.id, middle(i)]))
  const run = tied.reduce((n, a) => n + Math.abs(all.get(a.to)!.x - all.get(a.from)!.x) - Math.abs(all.get(a.to)!.y - all.get(a.from)!.y), 0)
  const lines = tied.map((a) => {
    let [from, to, start, end] = [a.from, a.to, a.start ?? 'none', a.end ?? 'arrow']
    if (end === 'none' && start !== 'none') [from, to, start, end] = [to, from, end, start]
    const left = start !== end ? '' : start === 'arrow' ? '<' : start === 'dot' ? 'o' : ''
    const tip = { arrow: '>', dot: 'o', none: '' }[end]
    const line = a.dash && a.dash !== 'solid' ? `-.-${tip}` : a.weight === 3 ? `==${tip || '='}` : `--${tip || '-'}`
    return `  ${names.get(from)} ${left}${line}${a.label ? `|${quote(a.label)}|` : ''} ${names.get(to)}`
  })
  return [
    '```mermaid',
    `flowchart ${run > 0 ? 'LR' : 'TB'}`,
    ...drawn.flatMap((s) => [`  subgraph ${names.get(s.id)}[${quote(s.title)}]`, ...shapes.filter((i) => home.get(i.id) === s).map((i) => `    ${box(i)}`), '  end']),
    ...shapes.filter((i) => !home.get(i.id)).map((i) => `  ${box(i)}`),
    ...lines,
    '```',
  ].join('\n')
}
