// A canvas from Obsidian, or anything else that writes the open JSON Canvas format (jsoncanvas.org), as a project of its own.
import { recognise } from './links.ts'
import { slug } from './names.ts'
import { fits, safe, settle, type Pack } from './send.ts'
import { Oops, type Store } from './store.ts'
import type { Arrow, Item, Side, Tip } from './types.ts'

type Box = { id?: unknown; type?: unknown; x?: number; y?: number; width?: number; height?: number; color?: unknown; text?: unknown; file?: unknown; url?: unknown; label?: unknown; background?: unknown }
type Edge = { fromNode?: unknown; toNode?: unknown; fromSide?: Side; toSide?: Side; fromEnd?: unknown; toEnd?: unknown; color?: unknown; label?: unknown }

const PRESET: Record<string, string> = { 1: 'red', 2: 'orange', 3: 'yellow', 4: 'green', 5: 'teal', 6: 'violet' }
/** Where each color starts on the wheel, in degrees. */
const WHEEL: [number, string][] = [[0, 'red'], [18, 'orange'], [42, 'yellow'], [70, 'green'], [160, 'teal'], [200, 'blue'], [250, 'violet'], [295, 'pink'], [345, 'red']]
/** Their color as the nearest of ours, which also reads well in the dark. */
export function colorOf(c: unknown): string | undefined {
  if (typeof c !== 'string') return
  if (Object.hasOwn(PRESET, c)) return PRESET[c]
  const hex = c.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1]
  if (!hex) return
  const [r, g, b] = (hex.length === 3 ? [...hex].map((x) => x + x) : hex.match(/../g)!).map((x) => parseInt(x, 16))
  const [top, low] = [Math.max(r, g, b), Math.min(r, g, b)]
  if (top - low < 24) return 'gray'
  const turn = (top === r ? (g - b) / (top - low) + 6 : top === g ? (b - r) / (top - low) + 2 : (r - g) / (top - low) + 4) * 60 % 360
  return WHEEL.findLast(([from]) => turn >= from)![1]
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const nameOf = (file: string) => file.split(/[\\/]/).at(-1)!.replace(/\.(md|canvas)$/i, '')
/** Headings with something under them, lists, quotes, tables, code, links and pictures. */
const RICH = /^#{1,6} .*\n\s*\S|^[ \t]*([-*+>|]|\d{1,9}[.)])\s|```|\]\(/m
const SIZE = 16 // of their words, and so of ours
/** Whether words have room in a box, roughly. Chinese, Japanese and Korean letters are twice as wide. */
const holds = (text: string, w: number, h: number) => text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(((l.length + (l.match(/[\u2e80-\uffef]/g)?.length ?? 0)) * SIZE * 0.52) / Math.max(w - 32, 20))), 0) * SIZE * 1.35 + 20 <= h

/** A few words are a box. What is longer than its card, or has headings and lists, is a page of text that scrolls, as it did there. */
function words(text: string, w: number, h: number): Partial<Item> {
  const head = text.trim().match(/^(#{1,6}) +(.+)$/)
  if (head && head[2].length < 200) return { type: 'shape', shape: 'round', clean: true, text: plain(head[2]), size: [28, 24, 20][head[1].length - 1] ?? SIZE }
  if (!RICH.test(text) && holds(text, w, h)) return { type: 'shape', shape: 'round', clean: true, text: plain(text), size: SIZE }
  const first = plain((text.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 200)).replace(/^[\s#>*+-]+/, '').slice(0, 60).trim()
  return { type: 'file', title: `${first || 'Text'}.md`, text }
}
const plain = (s: string) => (s.length > 4000 ? s : s.replace(/(\*\*|__|==|`)(\S|\S.*?\S)\1/g, '$2')).trim()

/** The file as something Skitter can open, and the files in their vault that it only points at. */
function read(text: string, name: string): { pack: Pack; missing: string[] } {
  let all: { nodes?: Box[]; edges?: Edge[] }
  try {
    // Obsidian leaves a new canvas empty.
    all = JSON.parse(text.trim() || '{}')
  } catch {
    throw new Oops('That Obsidian canvas is damaged. Nothing was opened.')
  }
  const { nodes = [], edges = [] } = all ?? {}
  if (!all || typeof all !== 'object' || !Array.isArray(nodes) || !Array.isArray(edges)) throw new Oops('That is not an Obsidian canvas. Nothing was opened.')
  if (!nodes.length) throw new Oops('There is nothing on that Obsidian canvas.')
  fits([{ items: nodes, arrows: edges }])
  const missing = new Set<string>()
  const ids = new Map<string, string>()
  const used = new Map<string, number>() // how many have a name so far
  const gone = (file: string) => (missing.add(nameOf(file)), nameOf(file))
  const items = nodes.flatMap((n): Item[] => {
    if (!n || typeof n !== 'object' || !str(n.id) || ids.has(str(n.id))) return []
    const [w, h] = [n.width! > 0 ? Number(n.width) : 250, n.height! > 0 ? Number(n.height) : 60]
    const box = (text: string, more: Partial<Item> = {}): Partial<Item> => ({ type: 'shape', shape: 'round', clean: true, size: SIZE, text, ...more })
    const at = { title: '', x: n.x, y: n.y, w, h, color: colorOf(n.color) }
    const link = () => {
      const url = str(n.url).trim()
      let found = null
      try { found = /^https?:/i.test(url) ? recognise(url) : null } catch {} // an address that is not written well
      // An address nobody else can reach stays to be read.
      const item = found && safe({ ...at, ...found, w, h, id: 'x', ...(found.type === 'web' && { meta: w >= 600 ? { page: true } : {} }) } as Item, new Map())
      return item ?? box(url || 'Link')
    }
    let is: Partial<Item>
    if (n.type === 'text') is = words(str(n.text), w, h)
    else if (n.type === 'file' && str(n.file)) is = box(gone(str(n.file)), { dash: 'dashed' })
    else if (n.type === 'link') is = link()
    else if (n.type === 'group') is = { type: 'section', title: str(n.label) }
    else return []
    if (n.type === 'group' && str(n.background)) gone(str(n.background))
    // Their ids are 16 letters and numbers. A name says more to people and agents, and is shorter to read.
    const base = slug((is.title || is.text || '').replace(/\.md$/, '').slice(0, 24)) || String(is.type)
    let [id, k] = [base, used.get(base) ?? 1]
    while (used.has(id)) id = `${base}-${++k}`
    used.set(base, k).set(id, used.get(id) ?? 1)
    ids.set(str(n.id), id)
    return [{ ...at, ...is, id } as Item]
  })
  if (!items.length) throw new Oops('That is not an Obsidian canvas. Nothing was opened.')
  const tip = (v: unknown, or: Tip): Tip => (v === 'arrow' || v === 'none' ? v : or)
  const arrows = edges.flatMap((e, k): Arrow[] => {
    const [from, to] = [ids.get(str(e?.fromNode)), ids.get(str(e?.toNode))]
    return from && to ? [{ id: `arrow-${k + 1}`, from, to, clean: true, label: str(e.label), fromSide: e.fromSide, toSide: e.toSide, start: tip(e.fromEnd, 'none'), end: tip(e.toEnd, 'arrow'), color: colorOf(e.color) }] : []
  })
  const project = name.replace(/\.canvas$/i, '')
  return { pack: { skitter: 1, project: slug(project) || 'from-obsidian', sheets: [{ name: project, items, arrows, html: {}, lives: {}, leads: {} }], files: {} } as unknown as Pack, missing: [...missing] }
}

/** Opens it as a new project. Their file is only read. */
export function openObsidian(store: Store, text: string, name: string) {
  const { pack, missing } = read(text, name)
  return { ...settle(store, pack), missing }
}
