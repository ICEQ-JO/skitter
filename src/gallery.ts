// Canvases that ship with the app. A person puts one on the canvas they already have open.
import fs from 'node:fs'
import path from 'node:path'
import { keep } from './files.ts'
import { bounds } from './geometry.ts'
import { idOf } from './names.ts'
import { readPack, safe } from './send.ts'
import { Oops, type Board } from './store.ts'
import type { Arrow, End, Item, Op } from './types.ts'

const DIR = path.join(import.meta.dirname, '..', 'gallery')
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const LINE = ['label', 'line', 'start', 'end', 'color', 'dash', 'weight', 'clean', 'fromSide', 'toSide'] as const

const folder = (id: string) => {
  if (!ID.test(id)) return null
  const dir = path.resolve(DIR, id)
  return dir.startsWith(path.resolve(DIR) + path.sep) ? dir : null
}

/** id and the one line. A folder that is not finished is left out. */
export function entries() {
  if (!fs.existsSync(DIR)) return []
  const out: { id: string; line: string }[] = []
  for (const name of fs.readdirSync(DIR)) {
    const dir = folder(name)
    if (!dir) continue
    try {
      const [canvas, line] = ['canvas.html', 'line.txt'].map((f) => path.join(dir, f))
      if (!fs.statSync(canvas).isFile() || !fs.statSync(line).isFile()) continue
      const text = fs.readFileSync(line, 'utf8').trim().split(/\r?\n/)[0]?.slice(0, 240)
      if (text) out.push({ id: name, line: text })
    } catch { /* a half-written folder is not an entry */ }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

/** The picture, only when it is a real PNG and the id is one of ours. */
export function png(id: string) {
  const dir = folder(id)
  if (!dir) return null
  try {
    const data = fs.readFileSync(path.join(dir, 'picture.png'))
    return data.subarray(1, 4).toString() === 'PNG' ? data : null
  } catch {
    return null
  }
}

const finite = (i: Item) => [i.x, i.y, i.w, i.h].every((n) => Number.isFinite(n))

/** Puts one gallery canvas on this one. Ids that are already taken get a new name first, so an arrow cannot land on the old shape. One undo takes it away. */
export function stamp(board: Board, id: string) {
  const dir = folder(id)
  const file = dir && path.join(dir, 'canvas.html')
  if (!file || !fs.existsSync(file)) throw new Oops('That gallery entry is not here.')
  const p = readPack(fs.readFileSync(file, 'utf8'))
  const files = new Map<string, string>()
  for (const [src, f] of Object.entries(p.files ?? {})) files.set(src, keep(board.store.assets(board.project), path.basename(src), Buffer.from(String(f.data ?? ''), 'base64')))
  const taken = new Set([...board.snap.doc.items.map((i) => i.id), ...board.snap.doc.arrows.map((a) => a.id), 'design'])
  const fresh = (want: string) => {
    const base = idOf(want) || 'item'
    if (!taken.has(base)) return taken.add(base), base
    let n = 2
    while (taken.has(`${base}-${n}`)) n++
    return taken.add(`${base}-${n}`), `${base}-${n}`
  }
  const rows: { item: Item; html?: string }[] = []
  const wires: { from: End; to: End; style: Partial<Arrow> }[] = []
  let top = 0
  for (const sheet of p.sheets) {
    const items = (Array.isArray(sheet.items) ? sheet.items : []).filter((i) => i?.type !== 'mark' && finite(i)).flatMap((i) => safe(i, files) ?? []).filter(finite)
    const box = bounds(items)
    if (!box) continue
    const map = new Map<string, string>()
    const made = items.map((item) => {
      const next = fresh(item.id)
      map.set(item.id, next)
      return { item, next, html: sheet.html?.[item.id] }
    })
    const dx = -box.x
    const dy = top - box.y
    for (const row of made) {
      const item: Item = { ...row.item, id: row.next, x: row.item.x + dx, y: row.item.y + dy }
      if (row.item.beats) item.beats = row.item.beats.map((line) => line.flatMap((old) => map.get(old) ?? []))
      if (row.item.stress) {
        const of = map.get(row.item.stress.of)
        if (of) item.stress = { of, as: row.item.stress.as }
        else delete item.stress
      }
      rows.push({ item, html: row.html })
    }
    for (const a of sheet.arrows ?? []) {
      const end = (e: End | undefined): End | undefined => !e ? undefined : typeof e === 'string' ? map.get(e) : Number.isFinite(e.x) && Number.isFinite(e.y) ? { x: e.x + dx, y: e.y + dy } : undefined
      const [from, to] = [end(a.from), end(a.to)]
      if (!from || !to || from === to) continue
      wires.push({ from, to, style: Object.fromEntries(LINE.filter((k) => a[k] !== undefined).map((k) => [k, a[k]])) })
    }
    top += box.h + 80
  }
  const box = bounds(rows.map((r) => r.item))
  if (!box) throw new Oops('That gallery entry has nothing to put on the canvas.')
  const at = board.place({ w: box.w, h: box.h })
  const [dx, dy] = [at.x - box.x, at.y - box.y]
  for (const row of rows) (row.item.x += dx), (row.item.y += dy)
  for (const w of wires) {
    if (typeof w.from !== 'string') (w.from.x += dx), (w.from.y += dy)
    if (typeof w.to !== 'string') (w.to.x += dx), (w.to.y += dy)
  }
  const ordered = [...rows.filter((r) => r.item.type === 'section').reverse(), ...rows.filter((r) => r.item.type !== 'section')]
  const ops: Op[] = [
    ...ordered.map((r): Op => ({ op: 'add', item: r.item, ...(r.item.type === 'html' && { html: String(r.html ?? '') }) })),
    ...wires.map((w): Op => ({ op: 'arrow', arrow: { ...w.style, from: w.from, to: w.to } })),
  ]
  return board.apply(ops, 'user')
}
