import { Fragment, memo, useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { lone, trimmed } from '../src/linkcard.ts'
import { LinkCardView, LinkChip } from './chat/links.tsx'
import { wl } from './wl.tsx'

type Go = (name: string) => (() => void) | undefined

/** Bold, code and links inside a line. Bold names of things on the canvas become links to them. */
function line(s: string, go?: Go): ReactNode[] {
  return s.split(/(\[\[[^[\]\n]+\]\]|\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)<>|]+)/).map((p, i) => {
    if (i % 2 === 0) return p
    if (p.startsWith('[[')) return wl(p, i)
    if (p[0] === '*') {
      const name = p.slice(2, -2)
      const jump = go?.(name)
      return jump ? <button key={i} type="button" className="jump" onClick={jump}>{name}</button> : <b key={i}>{name}</b>
    }
    if (p[0] === '`') return <code key={i}>{p.slice(1, -1)}</code>
    const m = p.match(/^\[(.+)\]\((.+)\)$/)
    const url = m?.[2] ?? trimmed(p)
    if (!URL.canParse(url)) return p
    return <Fragment key={i}><LinkChip url={url} label={m?.[1]} />{!m && p.slice(url.length)}</Fragment>
  })
}
export const cells = (r: string) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function Code({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="code">
      <pre tabIndex={0}>{text}</pre>
      <button type="button" className="icon" title="Copy code" aria-label="Copy code" onClick={async () => (await copyText(text)) && (setCopied(true), setTimeout(() => setCopied(false), 1200))}>{copied ? <Check /> : <Copy />}</button>
    </div>
  )
}

export function tableOf(rows: string[], key: number, inline: (s: string) => ReactNode) {
  const table = rows.filter((s) => !/^[\s|:-]+$/.test(s)).map(cells)
  return table.length ? <div key={key} className="table"><table><thead><tr>{table[0].map((c, k) => <th key={k} dir="auto">{inline(c)}</th>)}</tr></thead><tbody>{table.slice(1).map((t, k) => <tr key={k}>{table[0].map((_, n) => <td key={n} dir="auto">{inline(t[n] ?? '')}</td>)}</tr>)}</tbody></table></div> : null
}

/** A reply that is still being written ends in half of something. Close it, so it does not jump when the rest arrives. */
function whole(s: string) {
  if ((s.match(/^\s*```/gm)?.length ?? 0) % 2) return s
  const at = s.lastIndexOf('\n') + 1
  let last = s.slice(at).replace(/\[([^\]]*)\]\([^)]*$/, '$1')
  if ((last.match(/`/g)?.length ?? 0) % 2) last = last.endsWith('`') ? last.slice(0, -1) : `${last}\``
  if ((last.match(/\*\*/g)?.length ?? 0) % 2) last = last.endsWith('**') ? last.slice(0, -2) : `${last.replace(/\*$/, '')}**`
  return s.slice(0, at) + last
}

/** The Markdown agents write in chat: headings, lists, tables, code. Never HTML, so nothing can run. */
export const Markdown = memo(function Markdown({ children, go, live }: { children: string; go?: Go; live?: boolean }) {
  const rows = (live ? whole(children) : children).replace(/\r/g, '').split('\n')
  const out: ReactNode[] = []
  for (let i = 0; i < rows.length; ) {
    const r = rows[i]
    const key = i // where a block starts stays the same while it grows
    const take = (ok: (s: string) => boolean) => {
      const got: string[] = []
      while (i < rows.length && ok(rows[i])) got.push(rows[i++])
      return got
    }
    const list = (mark: RegExp) => take((s) => mark.test(s)).map((s, k) => <li key={k} dir="auto" className={/^\s{2,}/.test(s) ? 'sub' : undefined}>{line(s.replace(mark, ''), go)}</li>)
    if (!r.trim()) i++
    else if (/^\s*```/.test(r)) {
      i++
      const code = take((s) => !/^\s*```/.test(s))
      i++
      out.push(<Code key={key} text={code.join('\n')} />)
    } else if (/^\s*\|/.test(r)) {
      const t = tableOf(take((s) => /^\s*\|/.test(s)), key, (c) => line(c, go))
      if (t) out.push(t)
    } else if (/^#{1,6}\s/.test(r)) out.push(<h3 key={i++} dir="auto">{line(r.replace(/^#+\s*/, ''), go)}</h3>)
    else if (/^\s*[-*]\s/.test(r)) out.push(<ul key={key}>{list(/^\s*[-*]\s+/)}</ul>)
    else if (/^\s*\d+[.)]\s/.test(r)) out.push(<ol key={key} start={parseInt(r)}>{list(/^\s*\d+[.)]\s+/)}</ol>)
    else if (/^\s*>/.test(r)) out.push(<blockquote key={key} dir="auto">{line(take((s) => /^\s*>/.test(s)).map((s) => s.replace(/^\s*>\s?/, '')).join('\n'), go)}</blockquote>)
    else if (/^\s*(---+|\*\*\*+)\s*$/.test(r)) i++
    else {
      const text = [rows[i++], ...take((s) => !!s.trim() && !/^\s*(```|\||>|#{1,6}\s|[-*]\s|\d+[.)]\s)/.test(s))]
      // While it is still being written, the address may not be whole yet.
      const only = !live && text.length === 1 ? lone(text[0]) : undefined
      out.push(only ? <LinkCardView key={key} url={only} /> : <p key={key} dir="auto">{line(text.join('\n'), go)}</p>)
    }
  }
  return <div className="md">{out}</div>
})

/** The first thing said, as plain words. */
export const gist = (s: string) => s.split('\n').find((l) => l.trim() && !/^\s*(\||#|```|[-*]\s)/.test(l))?.replace(/\*\*|`/g, '').replace(/\[(.+?)\]\(.+?\)/g, '$1').trim() ?? ''
