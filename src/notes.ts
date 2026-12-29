// What a note's Markdown means, apart from how it is drawn: tasks, tags, typing keys, templates and merging.
// The words on disk are always the plain Markdown a person typed. Shared by the app and the server.

/** A line that starts a list item: its space, its marker, and the box of a task. */
export const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+\[([ xX])\])?(\s+|$)/
export const QUOTE = /^(\s*>\s?)+/

/** Notes from before this are drawn as plain words. A note turns into Markdown by itself only when that changes nothing. */
export const plainLooking = (s: string) =>
  !/^\s*(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s|>|\||```|(---+|\*\*\*+|___+)\s*$)|\*\*|__|==|~~|`|\\[\\`*_{}[\]()#+\-.!=~|>]|\]\(|(^|[^\p{L}\p{N}])([*_])(?=\S)[^\n]*?\S\4(?![\p{L}\p{N}])/mu.test(s) && !tagsIn(s).length

/** The numbers of the lines that are tasks, outside code. */
function tasks(lines: string[]) {
  let code = false
  return lines.flatMap((l, n) => {
    const s = l.replace(QUOTE, '')
    return /^\s*```/.test(s) ? ((code = !code), []) : !code && ITEM.exec(s)?.[3] ? [n] : []
  })
}
/** Check or clear the nth box, and leave every other letter as it was. */
export function toggleTask(text: string, nth: number) {
  const lines = text.split('\n')
  const n = tasks(lines)[nth]
  if (n === undefined) return text
  lines[n] = lines[n].replace(/\[([ xX])\]/, (_, x) => (x === ' ' ? '[x]' : '[ ]'))
  return lines.join('\n')
}

// ---------- tags ----------

/** A tag has a letter in it and stands on its own, so canvas#item, C# and headings are not tags. */
export const TAG = /(?<![^\s(>])#([\p{L}\p{M}\p{N}_/-]*\p{L}[\p{L}\p{M}\p{N}_/-]*)/u
/** #fff and #2a9d8f are colors, not tags. */
export const isColor = (word: string) => /^([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(word) && (/\d/.test(word) || /^(.)\1+$/i.test(word))
export const isTag = (word: string) => !isColor(word.replace(/^#/, ''))
/** Every tag written in some words, without the #. Code, links and addresses keep their # to themselves. */
export function tagsIn(text: string): string[] {
  const words = text.replace(/```[\s\S]*?(```|$)|`[^`\n]*`|\[\[[^[\]\n]*\]\]|\]\([^)\n]*\)|https?:\/\/\S+/g, ' ')
  return [...new Set([...words.matchAll(new RegExp(TAG.source, 'gu'))].map((m) => m[1].replace(/[/-]+$/, '')).filter(isTag))]
}
/** #work also finds #work/meetings. Big and small letters are the same. */
export const hasTag = (text: string, tag: string) => tagsIn(text).some((t) => `${t}/`.toLowerCase().startsWith(`${tag.toLowerCase()}/`))

// ---------- names and pages ----------

/** The first line, when it is a big heading. It is the title of the note. */
export const titleIn = (text: string) => text.match(/^\s*#\s+([^\n]+)/)?.[1].trim()
/** The note as Markdown to take somewhere else, with its title when the words do not say it. */
export const asMarkdown = (i: { title?: string; text?: string }) => (i.title && !/^\s*#\s/.test(i.text ?? '') ? `# ${i.title}\n\n${i.text ?? ''}` : (i.text ?? ''))

// ---------- typing ----------

/** A change to make in a field: put `insert` where from..to is, then select start..end. */
export type Edit = { from: number; to: number; insert: string; start: number; end: number }
const lineStart = (s: string, at: number) => s.lastIndexOf('\n', at - 1) + 1
const lineEnd = (s: string, at: number) => (s.indexOf('\n', at) < 0 ? s.length : s.indexOf('\n', at))

/** Enter goes on with a list, a box or a quote. On an empty one it ends it. null: let the field do what it does. */
function enter(s: string, a: number, b: number): Edit | null {
  const from = lineStart(s, a)
  const line = s.slice(from, lineEnd(s, a))
  const quote = line.match(QUOTE)?.[0] ?? ''
  const m = ITEM.exec(line.slice(quote.length))
  const head = quote + (m?.[0] ?? '')
  if (!head || a - from < head.length || (s.slice(0, from).match(/^\s*```/gm)?.length ?? 0) % 2) return null
  if (a === b && !line.slice(head.length).trim()) return { from, to: from + line.length, insert: '', start: from, end: from }
  const marker = m && /\d/.test(m[2]) ? `${parseInt(m[2]) + 1}${m[2].slice(-1)}` : m?.[2]
  const next = `\n${quote}${m ? `${m[1]}${marker}${m[3] ? ' [ ]' : ''} ` : ''}`
  return { from: a, to: b, insert: next, start: a + next.length, end: a + next.length }
}

/** Tab moves lines in, Shift Tab moves them out. In plain words it puts two spaces. */
function indent(s: string, a: number, b: number, out: boolean): Edit | null {
  const from = lineStart(s, a)
  const to = lineEnd(s, b > a && s[b - 1] === '\n' ? b - 1 : b)
  const lines = s.slice(from, to).split('\n')
  if (!out && a === b && !ITEM.test(lines[0])) return { from: a, to: b, insert: '  ', start: a + 2, end: a + 2 }
  const next = lines.map((l) => (out ? l.replace(/^( {1,2}|\t)/, '') : `  ${l}`))
  const insert = next.join('\n')
  if (insert === s.slice(from, to)) return { from: a, to: a, insert: '', start: a, end: b }
  const first = next[0].length - lines[0].length
  const start = Math.max(from, a + first)
  return { from, to, insert, start, end: a === b ? start : Math.max(start, b + insert.length - (to - from)) }
}

/** Ctrl+B and Ctrl+I put marks around what is selected, or take them away again. */
function wrap(s: string, a: number, b: number, mark: string): Edit {
  while (b > a && /\s/.test(s[b - 1])) b--
  while (a < b && /\s/.test(s[a])) a++
  const n = mark.length
  // One star is italic, so two of them are not it.
  const has = (before: string, after: string) => before.endsWith(mark) && after.startsWith(mark) && (n > 1 || !(before.endsWith('**') && !before.endsWith('***')))
  if (has(s.slice(0, a), s.slice(b))) return { from: a - n, to: b + n, insert: s.slice(a, b), start: a - n, end: b - n }
  return { from: a, to: b, insert: `${mark}${s.slice(a, b)}${mark}`, start: a + n, end: b + n }
}

export type Key = 'Enter' | 'Tab' | 'ShiftTab' | 'Bold' | 'Italic'
export const editKey = (s: string, a: number, b: number, key: Key) =>
  key === 'Enter' ? enter(s, a, b) : key === 'Bold' ? wrap(s, a, b, '**') : key === 'Italic' ? wrap(s, a, b, '*') : indent(s, a, b, key === 'ShiftTab')

// ---------- two people in one note ----------

type Hunk = { from: number; to: number; with: string[] } // base lines from..to became `with`
/** What changed from `base` to `next`, by the longest run of parts they share. */
function hunks(base: string[], next: string[]): Hunk[] {
  let start = 0
  while (start < base.length && start < next.length && base[start] === next[start]) start++
  let end = 0
  while (end < base.length - start && end < next.length - start && base[base.length - 1 - end] === next[next.length - 1 - end]) end++
  const [a, b] = [base.slice(start, base.length - end), next.slice(start, next.length - end)]
  if (!a.length && !b.length) return []
  // Very large rewrites are taken as one change, so a huge note never stalls the page.
  if (a.length * b.length > 4_000_000) return [{ from: start, to: start + a.length, with: b }]
  const run = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) run[i][j] = a[i] === b[j] ? run[i + 1][j + 1] + 1 : Math.max(run[i + 1][j], run[i][j + 1])
  const out: Hunk[] = []
  let open: Hunk | null = null
  for (let i = 0, j = 0; i < a.length || j < b.length; ) {
    if (i < a.length && j < b.length && a[i] === b[j]) (open = null), i++, j++
    else {
      if (!open) out.push((open = { from: start + i, to: start + i, with: [] }))
      if (j < b.length && (i === a.length || run[i][j + 1] >= run[i + 1][j])) open.with.push(b[j++])
      else open.to = start + ++i
    }
  }
  return out
}

/** Both sets of changes on one base. Where they touch the same parts, `clash` says what stands there. */
function three(base: string[], mine: string[], theirs: string[], clash: (o: string[], a: string[], b: string[]) => string[] | null): string[] | null {
  const [a, b] = [hunks(base, mine), hunks(base, theirs)]
  const out: string[] = []
  let at = 0
  for (let i = 0, j = 0; i < a.length || j < b.length; ) {
    // The one that starts first, and words put in before words changed at the same place.
    const first = !b[j] || (a[i] && (a[i].from - b[j].from || a[i].to - b[j].to) <= 0) ? a[i] : b[j]
    let [from, to, i2, j2] = [first.from, first.to, i, j]
    // Changes to the same parts are settled together. Ones that only lie side by side both happen.
    const meets = (h?: Hunk) => !!h && (h === first || h.from < to || (h.from === from && from === to && h.from === h.to))
    for (let more = true; more; ) {
      more = false
      for (; meets(a[i2]); i2++) (to = Math.max(to, a[i2].to)), (more = true)
      for (; meets(b[j2]); j2++) (to = Math.max(to, b[j2].to)), (more = true)
    }
    const side = (list: Hunk[]) => {
      const got: string[] = []
      let k = from
      for (const h of list) got.push(...base.slice(k, h.from), ...h.with), (k = h.to)
      return [...got, ...base.slice(k, to)]
    }
    const [o, mineNow, theirsNow] = [base.slice(from, to), side(a.slice(i, i2)), side(b.slice(j, j2))]
    const same = (x: string[], y: string[]) => x.length === y.length && x.every((l, n) => l === y[n])
    const got = same(o, mineNow) ? theirsNow : same(o, theirsNow) || same(mineNow, theirsNow) ? mineNow : clash(o, mineNow, theirsNow)
    if (!got) return null
    out.push(...base.slice(at, from), ...got)
    ;[at, i, j] = [to, i2, j2]
  }
  return [...out, ...base.slice(at)]
}

const words = (s: string) => s.match(/\s+|[\p{L}\p{M}\p{N}_]+|[\s\S]/gu) ?? []
/**
 * Puts together what two made of the same words. Changes apart from each other both happen, also inside one line.
 * Where they cannot both happen, both lines are kept, mine first: nothing anyone wrote is thrown away.
 */
export function merge(base: string, mine: string, theirs: string): string {
  if (mine === base || mine === theirs) return theirs
  if (theirs === base) return mine
  const lines = (s: string) => (s ? s.split('\n') : [])
  return three(lines(base), lines(mine), lines(theirs), (o, a, b) => {
    // Line by line when nobody added or took out lines.
    if (o.length > 1 && a.length === o.length && b.length === o.length) return o.map((l, n) => merge(l, a[n], b[n]))
    if (o.length === 1 && a.length === 1 && b.length === 1) {
      const one = three(words(o[0]), words(a[0]), words(b[0]), () => null)
      if (one) return [one.join('')]
    }
    return [...a, ...b]
  })!.join('\n')
}

// ---------- templates ----------

export const TEMPLATES = {
  meeting: { name: 'Meeting', about: 'a meeting', text: '# Meeting\n\nWho was there:\n\n## Talked about\n- \n\n## Decided\n- \n\n## To do\n- [ ] ' },
  daily: { name: 'Daily', about: 'a day', text: '## Today\n- [ ] \n\n## Notes\n\n## Tomorrow\n- ' },
  idea: { name: 'Idea', about: 'an idea', text: '# Idea\n\n## What it is\n\n## Why it matters\n\n## First step\n- [ ] \n\n#idea' },
  reading: { name: 'Reading', about: 'something you read', text: '# Title of what you read\n\nBy:\n\n## In one line\n\n## Worth keeping\n> \n\n## What I think\n\n#reading' },
} as const
export type Template = keyof typeof TEMPLATES

// ---------- today ----------

/** 2026-12-29 where the person is, not in London. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const DAY = /^\d{4}-\d{2}-\d{2}$/
export const dayHeading = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`)).replace(',', '')
export const dayText = (day: string) => `# ${dayHeading(day)}\n\n${TEMPLATES.daily.text}`
