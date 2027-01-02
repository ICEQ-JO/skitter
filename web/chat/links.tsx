// Links in the chat: what they lead to instead of their address.
import { useEffect, useState } from 'react'
import { Clapperboard, FileText, Globe, Image, LayoutDashboard, MapPin, MessageSquareText, Music, PenTool, Play, X } from 'lucide-react'
import { cardOf, type Looked, type LinkKind } from '../../src/linkcard.ts'
import { post } from '../api.ts'

const ICONS: Record<LinkKind, typeof Globe> = { video: Clapperboard, picture: Image, code: Globe, post: MessageSquareText, sound: Music, design: PenTool, doc: FileText, map: MapPin, canvas: LayoutDashboard, page: Globe }
const GIT = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="8" r="2.5" /><path d="M6 8.5v7M18 10.5c0 4-6 3-10.5 5.5" /></svg>
const Icon = ({ kind }: { kind: LinkKind }) => { const I = ICONS[kind]; return kind === 'code' ? GIT : <I aria-hidden /> }

const known = new Map<string, Looked>()
const asking = new Map<string, Promise<unknown>>()
/** ask: look up what is there. Only for links a person wrote: an agent must not make this computer visit an address just by naming it. */
function useLook(url: string, ask: boolean) {
  const [, seen] = useState(0)
  useEffect(() => {
    if (!ask || known.has(url)) return
    let here = true
    if (!asking.has(url)) asking.set(url, post<Looked>('look', { url }, true).then((l) => (l && known.set(url, l), asking.delete(url))))
    void asking.get(url)!.then(() => here && seen((n) => n + 1))
    return () => void (here = false)
  }, [url, ask])
  return known.get(url)
}
function useCard(url: string, mine: boolean) {
  const c = cardOf(url, location.origin)
  // A YouTube title comes from YouTube alone, whoever wrote the link.
  const l = useLook(url, !!c.ask && (mine || !!c.thumb))
  const code = c.kind === 'code' && !/#\d+$/.test(c.name)
  const name = code ? c.name : ((c.kind === 'code' ? l?.title?.split(' · ')[0] : l?.title) ?? c.name)
  const about = code ? l?.description?.replace(/ - [\w.-]+\/[\w.-]+$/, '').replace(/^Contribute to .*/, '') : undefined
  return { ...c, name, short: c.kind === 'code' ? c.name : name, more: about || (c.kind === 'page' ? l?.description : undefined), pic: c.thumb ?? (c.kind === 'code' ? undefined : l?.image) }
}
const to = (c: { url: string; go?: string }) => (c.go ? { href: c.go } : { href: c.url, target: '_blank', rel: 'noreferrer' })

/** A link inside a sentence. */
export function LinkChip({ url, label, mine = false }: { url: string; label?: string; mine?: boolean }) {
  const c = useCard(url, mine)
  return <a className="link-chip" {...to(c)} title={url}><Icon kind={c.kind} /><span>{label ?? c.short}</span></a>
}

/** A link on its own: its picture, its name, and where it is. */
export function LinkCardView({ url, mine = false, onRemove }: { url: string; mine?: boolean; onRemove?: () => void }) {
  const c = useCard(url, mine)
  const [bad, setBad] = useState('')
  const pic = c.pic && c.pic !== bad ? c.pic : undefined
  return (
    <div className="link-card">
      <a {...to(c)} title={url} dir="auto">
        <span className={`face ${pic ? '' : 'bare'}`}>{pic ? <img src={pic} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" onError={() => setBad(pic)} /> : <Icon kind={c.kind} />}{pic && c.kind === 'video' && <i><Play fill="currentColor" aria-hidden /></i>}</span>
        <span className="what"><b>{c.name}</b>{c.more && <span>{c.more}</span>}<small>{c.site}</small></span>
      </a>
      {onRemove && <button type="button" className="icon" aria-label={`Remove link to ${c.name}`} title="Remove link" onClick={onRemove}><X /></button>}
    </div>
  )
}
