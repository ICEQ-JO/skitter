// A note's Markdown as React elements, so nothing in it can run. Every line stays where it was typed:
// one break is one break, and an empty line is as high as a line of words.
import { memo, type ReactNode } from 'react'
import { ITEM, isTag, QUOTE, TAG } from '../src/notes.ts'
import { Code, tableOf } from './md.tsx'
import './note.css'
import { wl } from './wl.tsx'

const PARTS = new RegExp('(' + [
  /\\[\\`*_{}[\]()#+\-.!=~|<>]/u, /`[^`\n]+`/u, /\[\[[^[\]\n]+\]\]/u, /\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)/u, /https?:\/\/[^\s<>"')\]|]*[^\s<>"')\].,;:!?|*_=~]/u,
  /\*\*(?=\S)(?:[^*\n]|\*(?!\*))*?[^\s*]\*?\*\*(?!\*)/u, /(?<![\p{L}\p{N}_])__(?=\S)[^\n]*?\S__(?![\p{L}\p{N}_])/u, /~~(?=\S)[^\n]*?\S~~/u, /==(?=[^\s=])[^\n]*?[^\s=]==/u,
  /(?<![\p{L}\p{N}*\\])\*(?=[^\s*])(?:[^*\n]*[^\s*])?\*(?![\p{L}\p{N}*])/u, /(?<![\p{L}\p{N}_\\])_(?=[^\s_])(?:[^\n]*?[^\s_])?_(?![\p{L}\p{N}_])/u,
  TAG.source.replace('([', '(?:['),
].map((r) => (typeof r === 'string' ? r : r.source)).join('|') + ')', 'u')

/** Bold, italic, marks, links and tags inside a line. */
function inline(s: string): ReactNode[] {
  return s.split(PARTS).map((p, i) => {
    if (i % 2 === 0) return p
    if (p[0] === '\\') return p.slice(1)
    if (p[0] === '`') return <code key={i}>{p.slice(1, -1)}</code>
    if (p.startsWith('[[')) return wl(p, i)
    if (p[0] === '#') return isTag(p) ? <span key={i} className="hashtag" role="link" data-tag={p.slice(1).replace(/[/-]+$/, '')}>{p}</span> : p
    const link = p.match(/^\[(.+)\]\((.+)\)$/)
    if (link || p.startsWith('http')) return <span key={i} className="wl" role="link" data-href={link?.[2] ?? p}>{link?.[1] ?? p.replace(/^https?:\/\/(www\.)?/, '')}</span>
    const [Tag, n] = p.startsWith('**') || p.startsWith('__') ? (['b', 2] as const) : p.startsWith('~~') ? (['s', 2] as const) : p.startsWith('==') ? (['mark', 2] as const) : (['em', 1] as const)
    return <Tag key={i}>{inline(p.slice(n, -n))}</Tag>
  })
}

const STARTS = /^\s*(```|\||>|#{1,6}\s|(---+|\*\*\*+|___+)\s*$)/
const item = (s: string) => ITEM.exec(s)
const RTL = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u

/** rows from line `first` of the note. tasks counts the boxes, in the order toggleTask knows them. */
function blocks(rows: string[], first: number, tasks: { n: number }): ReactNode[] {
  const out: ReactNode[] = []
  for (let i = 0; i < rows.length; ) {
    const r = rows[i]
    const [key, at] = [i, first + i]
    const take = (ok: (s: string) => boolean) => {
      const got: string[] = []
      while (i < rows.length && ok(rows[i])) got.push(rows[i++])
      return got
    }
    const head = r.match(/^\s*(#{1,6})\s+(.*)$/)
    if (!r.trim()) out.push(<div key={key} className="blank" data-line={at} />), i++
    else if (/^\s*```/.test(r)) {
      i++
      const code = take((s) => !/^\s*```/.test(s))
      i++
      out.push(<div key={key} data-line={at}><Code text={code.join('\n')} /></div>)
    } else if (/^\s*\|/.test(r)) out.push(tableOf(take((s) => /^\s*\|/.test(s)), key, inline))
    else if (head) {
      const H = `h${Math.min(head[1].length, 4)}` as 'h1'
      out.push(<H key={key} dir="auto" data-line={at}>{inline(head[2])}</H>)
      i++
    } else if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(r)) out.push(<hr key={key} data-line={at} />), i++
    else if (/^\s*>/.test(r)) {
      const inside = take((s) => /^\s*>/.test(s)).map((s) => s.replace(QUOTE, ''))
      // Its lines say their own direction, so the line beside them is told here.
      out.push(<blockquote key={key} dir={RTL.test(inside.join(' ')) ? 'rtl' : undefined}>{blocks(inside, at, tasks)}</blockquote>)
    }
    else if (item(r)) {
      // How deep a line is follows from the lines above it, so two spaces or four both work.
      const deep: number[] = []
      const list: ReactNode[] = []
      while (i < rows.length && item(rows[i])) {
        const [all, space, marker, box, done] = item(rows[i])!
        const line = first + i
        const text = [rows[i++].slice(all.length), ...take((s) => /^\s+\S/.test(s) && !item(s) && !STARTS.test(s)).map((s) => s.trim())].join('\n')
        while (deep.length && deep.at(-1)! >= space.length) deep.pop()
        deep.push(space.length)
        const n = box ? tasks.n++ : 0
        const ticked = !!done && done !== ' '
        list.push(
          <li key={line} dir="auto" data-line={line} className={box ? (ticked ? 'nt-task nt-done' : 'nt-task') : /\d/.test(marker) ? 'nt-num' : 'nt-dot'} style={{ '--d': Math.min(deep.length - 1, 6) } as React.CSSProperties}>
            {box ? <button type="button" className="nt-box" role="checkbox" aria-checked={ticked} aria-label={text || 'Task'} data-task={n} tabIndex={-1} /> : <i aria-hidden>{/\d/.test(marker) ? marker : '•'}</i>}
            <span>{inline(text)}</span>
          </li>,
        )
      }
      out.push(<ul key={key}>{list}</ul>)
    } else {
      const text = [rows[i++], ...take((s) => !!s.trim() && !STARTS.test(s) && !item(s))]
      out.push(<p key={key} dir="auto" data-line={at}>{inline(text.join('\n'))}</p>)
    }
  }
  return out
}

export const NoteText = memo(function NoteText({ children }: { children: string }) {
  return <div className="nt">{blocks(children.replace(/\r/g, '').split('\n'), 0, { n: 0 })}</div>
})
