// What a web address says about itself, before anything is fetched. Also runs in the page.

export type LinkKind = 'video' | 'picture' | 'code' | 'post' | 'sound' | 'design' | 'doc' | 'map' | 'canvas' | 'page'
/** thumb: a picture known from the address alone. ask: what is on the page is worth looking up. */
export type LinkCard = { url: string; kind: LinkKind; site: string; name: string; thumb?: string; ask?: boolean; go?: string }
export type Looked = { title?: string; description?: string; image?: string }

const LINK = /https?:\/\/[^\s<>"`|]+/g
/** The full stop after a link, or the bracket around it, is not part of it. */
export function trimmed(raw: string) {
  let s = raw
  for (;;) {
    const end = s.at(-1)!
    if (/[.,;:!?'*\]}]/.test(end) || (end === ')' && s.split(')').length > s.split('(').length)) s = s.slice(0, -1)
    else return s
  }
}
/** Text in pieces: words, and links between them. */
export function pieces(text: string): { text: string; link?: boolean }[] {
  const out: { text: string; link?: boolean }[] = []
  let at = 0
  for (const m of text.matchAll(LINK)) {
    const url = trimmed(m[0])
    if (!URL.canParse(url) || !new URL(url).hostname) continue
    if (m.index > at) out.push({ text: text.slice(at, m.index) })
    out.push({ text: url, link: true })
    at = m.index + url.length
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}
export const linksIn = (text: string) => [...new Set(pieces(text).filter((p) => p.link).map((p) => p.text))]
/** Nothing but one link, as it comes out of an address bar. */
export const lone = (text: string) => {
  const s = text.trim()
  return linksIn(s)[0] === s ? s : undefined
}

const read = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }
const words = (s = '') => read(s).replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').trim()
const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** home: where Skitter itself is, so its own links are known as canvases. */
export function cardOf(url: string, home?: string): LinkCard {
  const u = new URL(url)
  const host = u.hostname.replace(/^(www|m|mobile)\./, '')
  const bits = u.pathname.split('/').filter(Boolean)
  const is = (kind: LinkKind, site: string, name: string, more: Partial<LinkCard> = {}): LinkCard => ({ url, kind, site, name: name || site, ...more })

  if (home && u.origin === home && u.hash.includes('/')) return is('canvas', 'Canvas', words(u.hash.slice(1).split('/')[1]), { go: u.hash })
  if (/^(youtube\.com|youtube-nocookie\.com|youtu\.be|music\.youtube\.com)$/.test(host)) {
    const id = host === 'youtu.be' ? bits[0] : (u.searchParams.get('v') ?? (/^(embed|shorts|live)$/.test(bits[0]) ? bits[1] : undefined))
    if (id && /^[\w-]{6,20}$/.test(id)) return is('video', 'YouTube', 'YouTube video', { thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, ask: true })
    return is('video', 'YouTube', read(bits[0] ?? ''), { ask: true })
  }
  if (/^(vimeo\.com|loom\.com|tiktok\.com|twitch\.tv)$/.test(host)) return is('video', up(host.split('.')[0]), '', { ask: true })
  if (/^(github\.com|gitlab\.com)$/.test(host) && bits[0]) {
    const site = host === 'github.com' ? 'GitHub' : 'GitLab'
    const [who, repo, part, n] = bits
    if (!repo) return is('code', site, who, { ask: true })
    if (/^(issues|pull|discussions)$/.test(part) && /^\d+$/.test(n ?? '')) return is('code', `${site} ${part === 'pull' ? 'pull request' : part.replace(/s$/, '')}`, `${repo} #${n}`, { ask: true })
    if (part === 'blob' && bits.length > 4) return is('code', `${who}/${repo}`, read(bits.at(-1)!))
    return is('code', site, `${who}/${repo}`, { ask: true })
  }
  if (/^(x|twitter)\.com$/.test(host) && bits[0]) return is('post', 'X', bits[1] === 'status' ? `Post by @${bits[0]}` : `@${bits[0]}`)
  if (/(^|\.)linkedin\.com$/.test(host)) return is('post', 'LinkedIn', /^(in|company)$/.test(bits[0]) ? words(bits[1]?.replace(/-[\da-f]{6,}$/i, '')).replace(/(^| )\S/g, (c) => c.toUpperCase()) : 'LinkedIn post')
  if (host === 'instagram.com') return is('post', 'Instagram', /^(p|reel|tv)$/.test(bits[0]) ? 'Instagram post' : bits[0] ? `@${bits[0]}` : '')
  if (/(^|\.)reddit\.com$/.test(host)) return is('post', bits[0] === 'r' && bits[1] ? `r/${bits[1]}` : 'Reddit', up(words(bits[4])))
  if (/^(open\.spotify\.com|soundcloud\.com)$/.test(host)) return is('sound', host === 'soundcloud.com' ? 'SoundCloud' : 'Spotify', host === 'soundcloud.com' ? up(words(bits[1] ?? bits[0])) : '', { ask: true })
  if (host === 'figma.com') return is('design', 'Figma', words(bits[2]))
  if (host === 'docs.google.com') return is('doc', 'Google', { document: 'Google Doc', spreadsheets: 'Google Sheet', presentation: 'Google Slides', forms: 'Google Form' }[bits[0]] ?? 'Google Docs')
  if (host === 'drive.google.com') return is('doc', 'Google', 'Google Drive')
  if (/^(maps\.google\.[a-z.]+|google\.[a-z.]+)$/.test(host) && (bits[0] === 'maps' || host.startsWith('maps.'))) return is('map', 'Google Maps', words(u.searchParams.get('q') ?? (/^(place|search)$/.test(bits[1] ?? '') ? bits[2] : '')))
  const file = read(bits.at(-1) ?? '')
  if (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file)) return is('picture', host, file, { thumb: url })
  if (/\.(mp4|webm|mov)$/i.test(file)) return is('video', host, file)
  if (/\.(mp3|wav|m4a|ogg)$/i.test(file)) return is('sound', host, file)
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|md|txt)$/i.test(file)) return is('doc', host, file)
  return is('page', host, host + (bits.length ? `/${read(bits.join('/'))}` : ''), { ask: true })
}
