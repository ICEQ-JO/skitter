// Which agents were here, on which canvas, and what they did last. Kept in memory: it is about now.

export type Mate = {
  id: string
  name: string
  project: string
  canvas: string
  did: 'looked' | 'changed' | 'waits' // waits: it asked to hear what people change
  ids: string[] // what it changed last
  at: number
  now?: boolean // a request of its is open, or its turn in the chat. Never a guess from what it did before
  chat?: boolean
  asks?: string // its question that waits for an answer
}

const DAY = 24 * 3600_000
const MOST = 40
const crew = new Map<string, Mate & { open: number }>()
const KNOWN: Record<string, string> = { 'claude-code': 'Claude Code', 'claude-ai': 'Claude', 'codex-mcp-client': 'Codex', codex: 'Codex', opencode: 'OpenCode', 'cursor-vscode': 'Cursor', cursor: 'Cursor' }
/** The name its program gives. */
export function nameOf(given: unknown) {
  let s = ''
  try { s = decodeURIComponent(String(given ?? '')) } catch {}
  s = s.replace(/[\p{C}]/gu, '').trim().slice(0, 40)
  return (Object.hasOwn(KNOWN, s.toLowerCase()) && KNOWN[s.toLowerCase()]) || s || 'An agent'
}

/** A request came in. Returns what to call when it is answered, with what it changed. */
export function met(id: string, name: string, project: string, canvas: string, what: string) {
  const was = crew.get(id)
  const did = what === 'changes' ? 'waits' : /^(write|edit|diagram)$/.test(what) ? 'changed' : 'looked'
  const m = { id, name, project, canvas, did, ids: [], at: Date.now(), open: (was?.open ?? 0) + 1 } satisfies Mate & { open: number }
  // The newest are last, so the oldest go first.
  crew.delete(id)
  crew.set(id, m)
  for (const [k, c] of crew) if (!c.open && (crew.size > MOST || Date.now() - c.at > DAY)) crew.delete(k)
  return (ids: string[]) => {
    const now = crew.get(id)
    if (!now) return
    now.open--
    now.at = Date.now()
    if (now === m) now.ids = ids.slice(0, 200)
    // Looking again after a change does not hide what it changed. Waiting is over once it is answered.
    if (now === m && did !== 'changed' && was?.did === 'changed' && was.project === project && was.canvas === canvas) (now.did = 'changed'), (now.ids = was.ids)
    else if (now === m && did === 'waits') now.did = 'looked'
  }
}

/** Those that wait for an answer first, then those at work, then the newest. busy: agents of the chat with a turn that runs. */
export function here(busy: Pick<Mate, 'id' | 'name' | 'project' | 'canvas' | 'at'>[], inChat: (m: Mate) => boolean, asks: (m: Mate) => string | undefined, exists: (project: string, canvas: string) => boolean): Mate[] {
  const list = new Map([...crew.values()].map(({ open, ...m }): [string, Mate] => [m.id, { ...m, ...(open > 0 && { now: true }) }]))
  for (const [id, m] of list) if (inChat(m)) list.set(id, { ...m, chat: true, now: undefined })
  for (const b of busy) list.set(b.id, { did: 'looked', ids: [], ...list.get(b.id), ...b, chat: true, now: true })
  return [...list.values()].filter((m) => exists(m.project, m.canvas)).map((m) => ({ ...m, asks: asks(m) })).sort((a, b) => Number(!!b.asks) - Number(!!a.asks) || Number(!!b.now) - Number(!!a.now) || b.at - a.at)
}
