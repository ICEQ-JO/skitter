// A drawing with its own places: lines, curves, shapes and words, each where the agent puts it. For what boxes and arrows cannot say, such as a chart drawn by hand.
import { options, sizeFor, headSize } from './diagram.ts'
import { bounds, type P, type Rect } from './geometry.ts'
import { idOf } from './names.ts'
import { SHAPES, type Arrow, type Item, type Op } from './types.ts'

/** What an agent is told, only when it is asked for a drawing. */
export const FREEHAND = `The user wants native shapes, not a frame: do not use write with html. Make one diagram call with a title and near.
If the sketch is boxes joined by arrows, use an ordinary diagram. Otherwise start the text with the line "freehand", then one piece a line, x,y from the top left:
  line 40,40 40,400 560,400   (straight, through any number of points)
  curve 40,400 180,310 260,330 480,60   (smooth)
  arrow 220,290 150,90 (red)   (the last point gets the head; more points make it bend)
  rect 300,80 160x70 Sign in (blue tint)   (or ${SHAPES.filter((s) => s !== 'rect').join(', ')})
  text 120,40 MVP (red 48)   (the number is the height of the letters)
Style: colors, thick, fills, and dashed for shapes and for lines of two points. Make words as big as they are in the sketch. Redraw what was meant, not the shaky hand: axes are exactly level and upright and meet in a corner, lines meet what they touch, things that belong together line up. One stroke stays one piece, also where something crosses it. A curve keeps its turns.`

const MOST = 400 // pieces
const EVEN = 0.6 // pressure. At 0.5 the page makes it up from how far apart the points are
const PART = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?=\s|$)/

/** Points close enough together for a pen line. A smooth one goes through every point without loops. */
function trace(at: P[], smooth: boolean) {
  const out: P[] = [at[0]]
  for (let i = 0; i < at.length - 1; i++) {
    const [a, b] = [at[i], at[i + 1]]
    const [p, q] = [at[i - 1] ?? a, at[i + 2] ?? b]
    const n = Math.min(200, Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12)))
    const on = (t: number, k: 'x' | 'y') => {
      if (!smooth) return a[k] + (b[k] - a[k]) * t
      const [m, e] = [(b[k] - p[k]) / 2, (q[k] - a[k]) / 2]
      return (2 * t ** 3 - 3 * t ** 2 + 1) * a[k] + (t ** 3 - 2 * t ** 2 + t) * m + (3 * t ** 2 - 2 * t ** 3) * b[k] + (t ** 3 - t ** 2) * e
    }
    for (let s = 1; s <= n; s++) out.push({ x: on(s / n, 'x'), y: on(s / n, 'y') })
    if (!smooth && i < at.length - 2) out.push(b, b, b, b, b) // the pen rests in a corner, or the page would round it
  }
  return out
}
/** The two strokes of a head, drawn without lifting the pen. */
function head(path: P[]) {
  const end = path.at(-1)!
  const from = path.findLast((p) => Math.hypot(p.x - end.x, p.y - end.y) > 14) ?? path[0]
  const turn = Math.atan2(end.y - from.y, end.x - from.x)
  const barb = (a: number) => ({ x: end.x - Math.cos(turn + a) * 20, y: end.y - Math.sin(turn + a) * 20 })
  return trace([end, barb(0.5), end, barb(-0.5)], false)
}

/** Style words as in a diagram. A number among them is the size of the letters. */
function styled(line: string) {
  const m = line.match(/^(.*)\(([^()]*?)\b(\d{2,3})\b([^()]*)\)$/)
  const got = m && options(`${m[1]}(${m[2]}${m[4]})`, false)
  // Ordinary words in brackets stay what they are.
  if (!got || got.rest.endsWith(')')) return options(line, false)
  return { rest: got.rest, style: { ...got.style, size: Math.min(300, +m[3]) } }
}

type Piece = { item: Partial<Item> & Pick<Item, 'type'> & Rect } | { arrow: Omit<Arrow, 'id' | 'from' | 'to'> & { from: P; to: P } }

export const isFreehand = (text: string) => /^\s*freehand\s*(\r?\n|$)/i.test(text)

/** Says which line it cannot read. */
export function freehand(text: string): { pieces: Piece[]; box: Rect } {
  const pieces: Piece[] = []
  const lines = text.trim().split(/\r?\n/)
  lines.forEach((raw, n) => {
    const line = raw.trim()
    if (!n || !line || line.startsWith('//') || line.startsWith('#')) return
    const bad = (why: string): never => { throw new Error(`line ${n + 1}, "${line.slice(0, 60)}": ${why}`) }
    const { rest, style } = styled(line)
    const word = rest.match(/^\S+/)?.[0].toLowerCase() ?? ''
    let left = rest.slice(word.length).trim()
    const at: P[] = []
    for (let m = left.match(PART); m; m = left.match(PART)) at.push({ x: +m[1], y: +m[2] }), (left = left.slice(m[0].length).trim())
    if (at.some((p) => Math.abs(p.x) > 20_000 || Math.abs(p.y) > 20_000)) bad('that is too far away')
    if (pieces.length >= MOST) bad(`a drawing has up to ${MOST} pieces`)
    if (style.job) bad('a worker is made with an ordinary diagram')
    const { color, weight, dash } = style as Partial<Item>
    const look: Pick<Item, 'color' | 'weight'> = { ...(color && { color }), weight: weight ? 3 : 2 }
    if (word === 'line' || word === 'curve' || word === 'arrow') {
      if (left || at.length < 2) bad('give two or more points, like 40,40 200,80')
      if (at.length > 200) bad('up to 200 points')
      // Two points make a real line, with ends to pull on.
      if (at.length === 2) return void pieces.push({ arrow: { from: at[0], to: at[1], line: 'straight', end: word === 'arrow' ? 'arrow' : 'none', ...look, ...(dash && { dash }) } })
      const path = trace(at, word !== 'line')
      const all = word === 'arrow' ? [...path, ...head(path)] : path
      const b = bounds(all.map((p) => ({ ...p, w: 0, h: 0 })))!
      const r = (v: number) => Math.round(v * 10) / 10
      pieces.push({ item: { type: 'ink', x: b.x, y: b.y, w: Math.max(4, Math.round(b.w)), h: Math.max(4, Math.round(b.h)), ...look, weight: weight ? 2 : 1, // a pen is wider than a line
        pts: all.flatMap((p) => [r(p.x - b.x), r(p.y - b.y), EVEN]) } })
    } else if (word === 'text') {
      if (at.length !== 1 || !left) bad('give a place and words, like text 40,40 Cost')
      const size = (style.size as number) ?? 22
      pieces.push({ item: { type: 'text', ...at[0], ...headSize(left, size), text: left, size, font: 'hand', auto: true, ...(color && { color }) } })
    } else if ((SHAPES as readonly string[]).includes(word)) {
      const m = left.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)(?=\s|$)/i)
      const words = (m ? left.slice(m[0].length) : left).trim()
      if (at.length !== 1) bad('give one place and a size, like rect 40,40 160x70 Name')
      const size = m ? { w: Math.max(4, +m[1]), h: Math.max(4, +m[2]) } : sizeFor(words, style.size as number, word)
      pieces.push({ item: { type: 'shape', fill: color && words ? 'tint' : 'none', ...style, ...look, shape: word as Item['shape'], ...at[0], ...size, text: words } })
    } else bad('start with line, curve, arrow, text or a shape')
  })
  if (!pieces.length) throw new Error('The drawing is empty. Under "freehand", give one piece a line, like "line 40,40 200,40"')
  return { pieces, box: bounds(pieces.flatMap((p): Rect[] => ('item' in p ? [p.item] : [{ ...p.arrow.from, w: 0, h: 0 }, { ...p.arrow.to, w: 0, h: 0 }])))! }
}

const PAD = 40
/** In a section of its own, so it moves as one and comes apart when you want it to. */
export function freehandOps(text: string, title: string | undefined, taken: Set<string>, place: (size: { w: number; h: number }) => P): Op[] {
  const { pieces, box } = freehand(text)
  const size = { w: Math.round(box.w) + PAD * 2, h: Math.round(box.h) + PAD * 2 }
  const at = place(size)
  const [dx, dy] = [at.x + PAD - box.x, at.y + PAD - box.y]
  const name = (want: string) => {
    const base = idOf(want) || 'drawing'
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    taken.add(id)
    return id
  }
  const move = (p: P) => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) })
  const called = title?.trim() || 'Drawing'
  return [
    { op: 'add', item: { type: 'section', id: name(called), title: called, ...at, ...size } },
    ...pieces.map((p): Op => ('item' in p ? { op: 'add', item: { ...p.item, ...move(p.item), id: name(p.item.text?.slice(0, 40) || (p.item.type === 'ink' ? 'drawing' : p.item.shape!)) } } : { op: 'arrow', arrow: { ...p.arrow, from: move(p.arrow.from), to: move(p.arrow.to) } })),
  ]
}
