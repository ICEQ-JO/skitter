// A table is kept as CSV in the text of its item, so people, agents and other programs can all read it. See docs/decisions/0015.
// The first line names the columns. What cannot be read from the cells, such as a chosen kind, is in `cols`, by column name.
import type { Item } from './types.ts'

export const KINDS = ['text', 'number', 'check', 'date', 'choice'] as const
export type Kind = (typeof KINDS)[number]
export type Col = { kind?: Kind; foot?: 'sum' | 'count' }
export type Cols = Record<string, Col>
/** cols is in the order of the columns here, so moving and inserting keep what belongs to each. */
export type Table = { head: string[]; rows: string[][]; cols: Col[] }

// ---------- text ----------

/** CSV, or tab separated text. A quote opens a cell only when it closes right before the next one, so 12" stays as it is. */
export function parse(text: string, sep = ','): string[][] {
  const s = text.replace(/^\uFEFF/, '')
  if (!s) return []
  const rows: string[][] = [[]]
  const quoted = /"((?:[^"]|"")*)"/y
  for (let i = 0; ; ) {
    let cell: string
    quoted.lastIndex = i
    const q = s[i] === '"' ? quoted.exec(s) : null
    if (q && /^(\r|\n|$)/.test(s.slice(quoted.lastIndex, quoted.lastIndex + 1).replace(sep, ''))) (cell = q[1].replace(/""/g, '"')), (i = quoted.lastIndex)
    else {
      let j = i
      while (j < s.length && s[j] !== sep && s[j] !== '\n' && s[j] !== '\r') j++
      cell = s.slice(i, j)
      i = j
    }
    rows.at(-1)!.push(cell)
    if (s[i] === sep) { i++; continue }
    if (s[i] === '\r') i++
    if (s[i] === '\n') i++
    // The last line end of a file is not another row.
    if (i >= s.length) return rows
    rows.push([])
  }
}

/** One cell of one row that is empty is written as "", or it would be no row at all. */
export const csv = (rows: string[][]) => rows.map((r) => (r.length === 1 && !r[0] ? '""' : r.map((c) => (/[",\r\n]|^\s|\s$/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))).join('\n')
export const tsv = (rows: string[][]) => rows.map((r) => r.map((c) => (/[\t\r\n]|^"/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n')
export const markdown = ({ head, rows }: Table) => {
  const line = (r: string[]) => `| ${r.map((c) => c.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')).join(' | ')} |`
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n')
}

// ---------- reading and writing ----------

const keyOf = (name: string, n: number) => name || `#${n + 1}`

/** Every row as wide as the widest, so there is always a cell to type in. */
export function square(grid: string[][], cols: Cols = {}): Table {
  const wide = Math.max(1, ...grid.map((r) => r.length))
  const [head = [], ...rows] = grid.map((r) => [...r, ...Array<string>(wide - r.length).fill('')])
  const named = head.length ? head : Array<string>(wide).fill('')
  return { head: named, rows, cols: named.map((h, n) => ({ ...(Object.hasOwn(cols, keyOf(h, n)) && cols[keyOf(h, n)]) })) }
}
const known = new WeakMap<object, { text: string; cols?: Cols; table: Table }>()
export function read(i: { text?: string; cols?: Cols }): Table {
  const was = known.get(i)
  if (was && was.text === (i.text ?? '') && was.cols === i.cols) return was.table
  const table = square(parse(i.text ?? ''), i.cols)
  known.set(i, { text: i.text ?? '', cols: i.cols, table })
  return table
}
export function keep({ head, rows, cols }: Table): { text: string; cols?: Cols } {
  const some = head.flatMap((h, n): [string, Col][] => (cols[n]?.kind || cols[n]?.foot ? [[keyOf(h, n), cols[n]]] : []))
  return { text: csv([head, ...rows]), cols: some.length ? Object.fromEntries(some) : undefined }
}
export const validCols = (v: unknown) => !!v && typeof v === 'object' && Object.values(v).every((c) => !!c && typeof c === 'object' && [undefined, ...KINDS].includes((c as Col).kind) && [undefined, 'sum', 'count'].includes((c as Col).foot))

// ---------- kinds ----------

/** A number as people write one: 1,200.50, $12, 40%, and Arabic digits. Null for anything else. */
export function num(s: string): number | null {
  const t = s.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/\u066b/g, '.').replace(/\u066c/g, ',').trim().replace(/^([+-]?)\s*[$€£¥]\s*/, '$1').replace(/\s*[%$€£¥]$/, '')
  return /^[+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?([eE][+-]?\d+)?$/.test(t) && /\d/.test(t) ? Number(t.replace(/,/g, '')) : null
}
export const ticked = (s: string) => /^(yes|true|x|1|done|✓|✔|☑)$/i.test(s.trim())
export const isDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** A date a person typed in a date column, as it is kept. What is not clearly a date stays as typed. */
export function asDate(s: string) {
  const t = s.trim()
  const month = (w: string) => MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1
  let m: RegExpMatchArray | null
  const [y, mo, d] = (m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)) ? [m[1], +m[2], +m[3]]
    : (m = t.match(/^(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})$/i)) ? [m[3], month(m[2]), +m[1]]
    : (m = t.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/i)) ? [m[3], month(m[1]), +m[2]] : ['', 0, 0]
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return isDate(iso) ? iso : s
}

/** What a column holds, from what is in it. Zeros in front make it a code, not a number. */
export function guess(values: string[]): Kind {
  const some = values.map((v) => v.trim()).filter(Boolean)
  if (!some.length) return 'text'
  if (some.every((v) => num(v) !== null && !/^[+-]?0\d|\d{16}/.test(v))) return 'number'
  if (some.every(isDate)) return 'date'
  if (some.length > 1 && some.every((v) => /^(yes|no|true|false|✓|✔|☐|☑)$/i.test(v))) return 'check'
  const kinds = new Set(some).size
  return some.length >= 4 && kinds <= 6 && kinds * 2 <= some.length && some.every((v) => v.length <= 24 && !v.includes('\n')) ? 'choice' : 'text'
}
export const kindOf = (t: Table, c: number): Kind => t.cols[c]?.kind ?? guess(t.rows.map((r) => r[c]))

const HUES = ['blue', 'green', 'orange', 'violet', 'teal', 'pink', 'red', 'yellow']
/** The color of a choice comes from its word, so it is the same everywhere and nothing needs saving. */
export const hue = (word: string) => HUES[[...word.trim().toLowerCase()].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % HUES.length]
export const choices = (t: Table, c: number) => [...new Set(t.rows.map((r) => r[c].trim()).filter(Boolean))]

/** The last line under a column, or nothing. */
export function foot(t: Table, c: number) {
  const how = t.cols[c]?.foot
  if (!how) return ''
  const kind = kindOf(t, c)
  if (how === 'count') return `${t.rows.filter((r) => (kind === 'check' ? ticked(r[c]) : r[c].trim())).length} ${kind === 'check' ? 'ticked' : 'filled'}`
  const sum = t.rows.reduce((n, r) => n + (num(r[c]) ?? 0), 0)
  return `Sum ${(+sum.toFixed(6)).toLocaleString('en', { maximumFractionDigits: 6 })}`
}

// ---------- changes ----------

const blank = (n: number) => Array<string>(n).fill('')
const moved = <T>(list: T[], from: number, to: number) => list.toSpliced(from, 1).toSpliced(to, 0, list[from])
export const setCell = (t: Table, r: number, c: number, v: string): Table => (r < 0 ? { ...t, head: t.head.with(c, v) } : { ...t, rows: t.rows.with(r, t.rows[r].with(c, v)) })
export const addRow = (t: Table, at = t.rows.length): Table => ({ ...t, rows: t.rows.toSpliced(at, 0, blank(t.head.length)) })
export const delRow = (t: Table, r: number): Table => ({ ...t, rows: t.rows.toSpliced(r, 1) })
export const moveRow = (t: Table, from: number, to: number): Table => ({ ...t, rows: moved(t.rows, from, to) })
export const addCol = (t: Table, at = t.head.length): Table => ({ head: t.head.toSpliced(at, 0, ''), rows: t.rows.map((r) => r.toSpliced(at, 0, '')), cols: t.cols.toSpliced(at, 0, {}) })
export const delCol = (t: Table, c: number): Table => ({ head: t.head.toSpliced(c, 1), rows: t.rows.map((r) => r.toSpliced(c, 1)), cols: t.cols.toSpliced(c, 1) })
export const moveCol = (t: Table, from: number, to: number): Table => ({ head: moved(t.head, from, to), rows: t.rows.map((r) => moved(r, from, to)), cols: moved(t.cols, from, to) })
export const setCol = (t: Table, c: number, col: Partial<Col>): Table => ({ ...t, cols: t.cols.with(c, { ...t.cols[c], ...col }) })

/** The rows themselves are put in order, so everyone who reads them sees the same. Empty cells go last, both ways. */
export function sort(t: Table, c: number, down = false): Table {
  const kind = kindOf(t, c)
  const key = (s: string): number | string => (kind === 'number' ? (num(s) ?? s) : kind === 'check' ? +ticked(s) : s)
  const rows = t.rows.toSorted((a, b) => {
    const [x, y] = [a[c].trim(), b[c].trim()]
    if (!x || !y) return x ? -1 : y ? 1 : 0
    const [p, q] = [key(x), key(y)]
    return (typeof p === 'number' && typeof q === 'number' ? p - q : String(p).localeCompare(String(q), undefined, { numeric: true, sensitivity: 'base' })) * (down ? -1 : 1)
  })
  return { ...t, rows }
}

/** Pasted cells land from here, and the table grows to hold them. */
export function fill(t: Table, r: number, c: number, grid: string[][]): Table {
  const wide = Math.max(t.head.length, c + Math.max(...grid.map((g) => g.length)))
  let next = t
  while (next.head.length < wide) next = addCol(next)
  while (next.rows.length < r + grid.length) next = addRow(next)
  grid.forEach((g, i) => g.forEach((v, j) => (next = setCell(next, r + i, c + j, v))))
  return next
}

// ---------- from outside ----------

/** Text from a spreadsheet or a web page: tabs between cells, on every line. Indented code is not that. */
export function pasted(text: string): string[][] | null {
  if (!text.includes('\t')) return null
  const grid = parse(text, '\t')
  const full = grid.filter((r) => r.some((c) => c.trim()))
  return full.length && full[0].filter((c) => c.trim()).length > 1 && full.every((r) => r.length > 1) && full.filter((r) => !r[0]).length * 2 <= full.length ? full : null
}
export const BIG = { rows: 500, chars: 60_000 }
/** A .csv or .tsv file as rows, or null when it is better kept as a file: too big, or not text. */
export function fromFile(name: string, text: string): string[][] | null {
  if (!/\.(csv|tsv)$/i.test(name) || text.length > BIG.chars || text.includes('\uFFFD') || text.includes('\0')) return null
  const first = text.slice(0, text.search(/\r?\n|$/))
  // Where a comma marks decimals, spreadsheets write semicolons.
  const grid = parse(text, /\.tsv$/i.test(name) || first.includes('\t') ? '\t' : !first.includes(',') && first.includes(';') ? ';' : ',')
  return grid.length && grid.length <= BIG.rows + 1 ? grid : null
}

/** A table as an item, ready to add. */
export function tableItem(grid: string[][], at: { x: number; y: number }): Partial<Item> & { type: 'table' } {
  const t = square(grid)
  const { w, h } = sizeOf(t)
  return { type: 'table', ...keep(t), auto: true, w, h, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) }
}
export const NEW = [['Name', 'Amount', 'Notes'], ...Array.from({ length: 3 }, () => ['', '', ''])]
export const sizeOf = (t: Table) => ({ w: Math.min(1200, Math.max(360, t.head.length * 160)), h: 37 * (t.rows.length + 1) + 2 })
/** Column widths, as parts of the whole: long words get more room, up to a point. */
export function widths(t: Table) {
  const long = t.head.map((h, c) => Math.min(32, Math.max(8, h.length + 2, foot(t, c).length + 1, ...t.rows.map((r) => r[c].length))))
  const all = long.reduce((a, b) => a + b, 0)
  return long.map((n) => (n / all) * 100)
}

// ---------- what goes along arrows ----------

export type Sends = { got: Record<string, unknown>; rows: number; of: number }
const sent = new WeakMap<Table, Sends>()
/** `rows`, one object each by column name, and every column as a list under its name. Cut to what fits, and it says so. */
export function sends(i: { text?: string; cols?: Cols }, most: number, plain: RegExp): Sends {
  const t = read(i)
  const was = sent.get(t)
  if (was) return was
  const names = t.head.map((h, n) => h.trim() || `Column ${n + 1}`)
  const kinds = t.head.map((_, c) => kindOf(t, c))
  const full = t.rows.filter((r) => r.some((c) => c.trim()))
  const typed = full.map((r) => r.map((v, c) => (kinds[c] === 'number' ? (v.trim() ? (num(v) ?? v) : null) : kinds[c] === 'check' ? ticked(v) : v)))
  const make = (n: number) => {
    const part = typed.slice(0, n)
    const lists = names.flatMap((name, c): [string, unknown][] => (plain.test(name) && name !== 'rows' ? [[name, part.map((r) => r[c])]] : []))
    return { ...Object.fromEntries(lists), rows: part.map((r) => Object.fromEntries(names.map((name, c) => [name, r[c]]))) }
  }
  let [low, high] = [0, typed.length]
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (JSON.stringify(make(mid)).length <= most) low = mid
    else high = mid - 1
  }
  const out = { got: make(low), rows: low, of: typed.length }
  sent.set(t, out)
  return out
}

// ---------- in words ----------

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s)
/** One short line for agents: what it has, not what is in it. */
export function outline(i: { text?: string; cols?: Cols }) {
  const t = read(i)
  const some = t.head.slice(0, 8).map((h, n) => cut(h || `Column ${n + 1}`, 20))
  return `columns: ${some.join(', ')}${t.head.length > 8 ? ` +${t.head.length - 8}` : ''}; ${t.rows.length} rows`
}
/** What a person changed, short enough to tell an agent. */
export function changed(was: { text?: string; cols?: Cols }, now: { text?: string; cols?: Cols }) {
  const [a, b] = [read(was), read(now)]
  if (a.head.length !== b.head.length || a.rows.length !== b.rows.length) return `table is now ${b.head.length} columns, ${b.rows.length} rows`
  const cells = [b.head, ...b.rows].flatMap((r, y) => r.flatMap((v, x) => (v === (y ? a.rows[y - 1][x] : a.head[x]) ? [] : [y ? `row ${y} ${JSON.stringify(cut(b.head[x], 20))} is now ${JSON.stringify(cut(v, 40))}` : `column ${x + 1} is now ${JSON.stringify(cut(v, 40))}`])))
  return !cells.length ? 'table settings' : cells.length > 3 ? `table: ${cells.length} cells changed` : `table: ${cells.join(', ')}`
}
/** The words in the cells, for search. */
export const words = (i: { text?: string }) => parse(i.text ?? '').map((r) => r.filter(Boolean).join(' · ')).join(' · ')
/** Change the words in every cell, and write it again, so a comma that comes in does not split a cell. */
export const mapCells = (text: string, f: (cell: string) => string) => csv(parse(text).map((r) => r.map(f)))

// ---------- a chart ----------

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
/** A frame that draws this table, or why there is none. It reads what arrives, so it follows as people type. */
export function chart(i: { text?: string; cols?: Cols }) {
  const t = read(i)
  const kinds = t.head.map((_, c) => kindOf(t, c))
  const value = kinds.indexOf('number')
  if (value < 0) return null
  const label = kinds.findIndex((k, c) => c !== value && k !== 'number' && k !== 'check')
  const name = (c: number) => t.head[c]?.trim() || (c < 0 ? '' : `Column ${c + 1}`)
  return {
    title: label < 0 ? name(value) : `${name(value)} by ${name(label)}`,
    html: `<style>body{margin:0;height:100vh;box-sizing:border-box;display:grid;align-content:center;padding:24px}</style>\n<sk-chart type="bar"${label < 0 ? '' : ` label="${attr(name(label))}"`} value="${attr(name(value))}"></sk-chart>`,
  }
}
