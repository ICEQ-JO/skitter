import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Send, Waypoints, ArrowUpRight, ArrowLeft, ArrowRight, ChevronDown, Circle, Code, Diamond, Ellipsis, Eraser, Eye, Frame, Group, Hand, House, Keyboard, LayoutGrid, MapPin, MessageSquare, Minus, MousePointer2, Palette as PaletteIcon, Pencil, Play, Plus, Redo2, Slash, SquareRoundCorner, StickyNote, ChartColumn, Trash2, Type, Undo2, Ungroup, X, BookOpen, RotateCw, ExternalLink, Tag, AppWindow, Maximize2, Wand2, LayoutPanelTop, CirclePlay, SlidersHorizontal } from 'lucide-react'
import { flushSync } from 'react-dom'
import { areas, endsOf, nameOf, spotOf } from '../src/areas.ts'
import { beatsOf, pieces, withInner } from '../src/beats.ts'
import { builds, cast, choices, deck as stopsOf, holds as shows, inStop, seenAt, walk, type At, type Show, type Stop as Shown } from '../src/deck.ts'
import { cardsIn, counts, factful, has } from '../src/facts.ts'
import { inside as holds, route, SIDES, sidePoint, spread, type P } from '../src/geometry.ts'
import { linkName, linksIn, lone, type Ref } from '../src/wiki.ts'
import { mermaidKind, toMermaid } from '../src/mermaid.ts'
import { goSpot, RESTED } from './docs.tsx'
import { MediaTools } from './media.tsx'
import { sizeOf } from './pictures.tsx'
import { asMarkdown, dayOf, plainLooking, TEMPLATES, toggleTask, type Template } from '../src/notes.ts'
import { NotePage } from './note-page.tsx'
import { TagPanel } from './tags.tsx'
import { askToday, goNote } from './today.ts'
import { copyText } from './md.tsx'
import { kind as kindOf, PeekCard, setLeads } from './wl.tsx'
import { arriving, carried, targets } from '../src/live.ts'
import { chart, fromFile, markdown, NEW, pasted, read as readTable, tableItem, tsv } from '../src/table.ts'
import { aim as aimCell } from './table.tsx'
import { useLive } from './live.ts'
import { keepWords } from './unsaved.tsx'
import type { Arrow, End, Item, Op, ShapeKind, Side, State } from '../src/types.ts'
import type { Info } from './App.tsx'
import { brainNow } from './brain.tsx'
import { measure, openSent, ops as sendOps, post, upload, type Where } from './api.ts'
import { crossfade, bounds, Camera, type Rect } from './camera.ts'
import { ChatPanel } from './chat.tsx'
import { cropped } from '../src/crop.ts'
import { planNames, PlanTags } from './chat/plan.tsx'
import { choosing, WayTags } from './chat/ways.tsx'
import { FactsPanel, OnlyPill, type Only } from './facts.tsx'
import { Crew, goToMate } from './crew.tsx'
import { Cursors, cursorsShown, following, place as placeCursors, setCursorsShown } from './cursors.tsx'
import { Asks } from './asks.tsx'
import { workerActions, Workers } from './workers.tsx'
import { asBefore, SuggestTags, useOlder } from './suggested.tsx'
import { goVersion, useVersion, Versions } from './versions.tsx'
import { baseOf } from '../src/names.ts'
import { brush, brushes, KNOWS, only } from './brush.ts'
import { Cull } from './cull.ts'
import { Pace } from './pace.ts'
import { Away, Beginning, begins, Chapters, chapters, madeOrder, Rewind, SendDialog, SentBar, useAway } from './book.tsx'
import { PACK } from './sent.ts'
import { Connect } from './connect.tsx'
import { Dunes } from './dither.tsx'
import { CanvasName, NewName } from './home.tsx'
import { isArea, MarkCard, markNo, Marks, type Draft } from './marks.tsx'
import { LinkMap, LinksPanel } from './linked.tsx'
import { mapSize, Minimap, setMapSize } from './minimap.tsx'
import { DRAWN, ItemView, plays, Sketch, sleeps, APP, isPage, opens, webview } from './items.tsx'
import { Update } from './update.tsx'
import { useUpdates } from './updates.ts'
import { CodePanel, NotesPanel, Help, flat, InsertMenu, linger, lookOf, LookPanel, Menu, nest, Palette, SHAPE_ICONS, StyleBar, type Action, type Look } from './panels.tsx'
import { drags, hit, RATIO, usePointer, type Drag, type Tool } from './pointer.ts'
import { addPicture } from './chat/pics.ts'
import { draftKey, draftOf, written } from './chat/store.ts'
import { Answers, AskHere, askedNow, beside, floor, keepSide, waitsHere } from './ask-here.tsx'
import { HERE } from './chat/composer.tsx'
import { Player } from './play.tsx'
import { TunePanel, useTune } from './tune.tsx'
import { playable } from '../src/play.ts'
import { Gallery } from './gallery.tsx'
import { headed, Pieces, Planner, Presenting, Route, Steps, type Veil } from './present.tsx'
import { MapPanel, placeAt, Signs, type Saved } from './places.tsx'
import { ArrowLabel, ArrowView, inkPath } from './shapes.tsx'
import { Edges, Navigator, step as stepHunt, type Hunt, type Stop } from './nav.tsx'
import { setWheelDoes, wheelDoes, wheelTo, type Rolled } from './wheel.ts'
import { Crumbs, useDive } from './dive.tsx'
import { canHold } from '../src/dive.ts'
import { screened, sketchy } from '../src/real.ts'
import { called, cameFrom, flipTheme, isDark, keys, PICTURE, pretty, SHOT, type Say } from './util.ts'
import { wall } from '../src/stress.ts'

type Pick = { id: string; el: string; text: string }
type Clip = { where: Where; items: Item[]; arrows: Arrow[]; html: Record<string, string>; text: string }
type Pop = 'insert' | 'notes' | 'look' | 'canvas' | 'knobs' | { code: string } | null

const NAMES: Partial<Record<string, string>> = { rect: 'box', round: 'box', diamond: 'decision', cylinder: 'database', ink: 'drawing' }
const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
const HANDLES = ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w']
const EDITS = new Set(['html', 'shape', 'note', 'text', 'section', 'table'])
const goKey = 'skitter-goto'

let clip: Clip | null = null


/** How wide something must be on screen, in pixels, before a click puts it to use. */
const USABLE = 200
/** The smallest zoom at which the words on a card can still be read. */
const READABLE = 0.6
const HINTED = new Set(['youtube', 'embed', 'x', 'linkedin', 'pdf', 'docx'])
/** The chat's saved width, kept inside what a window can actually give it. */
const dockWidth = (n: number) => Math.round(Math.max(320, Math.min(innerWidth * 0.6, Number.isFinite(n) && n > 0 ? n : 400)))

export function Board({ where, info, open, refresh, say }: { where: Where; info: Info; open: (w: Where) => void; refresh: () => void; say: Say }) {
  const cam = useMemo(() => new Camera(), [])
  const stage = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const zoomText = useRef<HTMLButtonElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [tool, setTool] = useState<Tool>('select')
  const [kind, setKind] = useState<ShapeKind>('round')
  const [sel, setSel] = useState<string[]>([])
  const [inside, setInside] = useState<{ id: string; mode: 'use' | 'edit' } | null>(null)
  const [pick, setPick] = useState<Pick | null>(null)
  const [askOn, setAskOn] = useState(false) // writing to the agent at the selection
  const [page, setPage] = useState<{ id: string; fresh?: boolean } | null>(null) // the note that is open as a page
  const [typingIn, setTypingIn] = useState('') // the frame whose words are being typed
  const [hover, setHover] = useState<string | null>(null)
  const [follow, setFollow] = useState(true)
  const [pop, setPop] = useState<Pop>(null)
  const [menu, setMenu] = useState<{ at: P; actions: Action[] } | null>(null)
  const [part, setPart] = useState<string | null>(null) // which style popover is open
  const [dialog, setDialog] = useState<'help' | 'commands' | 'connect' | 'linkmap' | 'send' | 'gallery' | null>(null)
  const [chatOn, setChatOn] = useState(() => innerWidth > 900 && localStorage.getItem('skitter-dock') === '1') // the chat sits beside the canvas
  const [dockW, setDockW] = useState(() => dockWidth(+(localStorage.getItem('skitter-dock-w') ?? 400)))
  const setDock = (on: boolean) => (setChatOn(on), localStorage.setItem('skitter-dock', on ? '1' : '0'))
  const openChat = () => (setDock(true), void setTimeout(() => document.getElementById('ask')?.focus({ preventScroll: true }), 30))
  const closeChat = () => (setDock(false), stage.current?.focus({ preventScroll: true }))
  const shutPop = () => linger(document.querySelector<HTMLElement>('.side-panel, .popover.insert, .name-pop'), () => setPop(null))
  useEffect(() => {
    const fit = () => setDockW((w) => {
      const n = dockWidth(w)
      if (n === w) return w
      localStorage.setItem('skitter-dock-w', String(n))
      return n
    })
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  const [mapOn, setMapOn] = useState(false)
  const [linksOn, setLinksOn] = useState(false) // the panel that says what links here
  const [seeking, setSeeking] = useState(false) // the address bar is open
  const [hunt, setHunt] = useState<Hunt | null>(null)
  const [lost, setLost] = useState(false) // nothing in view
  const [here, setHere] = useState<{ area?: string; section?: string; name?: string }>({})
  const spot = `${where.project}/${where.canvas}`
  const home = baseOf(where.canvas) // the canvas this is a version of, or itself
  const [saved, setSaved] = useState<Saved[]>(() => JSON.parse(localStorage.getItem(`skitter-saved:${spot}`) ?? '[]'))
  const [chat, setChat] = useState<string | null>(null)
  const [at, setAt] = useState<At | null>(null) // the slide being shown
  const [playing, setPlaying] = useState('') // the screen a demo starts on
  const step = at?.n ?? null
  const [stops, setStops] = useState(false) // the list of slides
  const [plan, setPlan] = useState<string | null>(null) // choosing what to present. Holds the stop to start from
  const [sorting, setSorting] = useState<{ id: string; n: number } | null>(null) // planning: the stop whose steps are being put in order
  const stir = useRef(() => {})
  const rolled = useRef((_: Rolled) => {})
  const [veil, setVeil] = useState<Veil>(null) // a dark screen, or the end of the talk
  const [lent, setLent] = useState(false) // a page on the slide has the keys
  const [typed, setTyped] = useState('') // the number of a slide, before Enter
  const [screen, setScreen] = useState({ w: innerWidth, h: innerHeight })
  const [grounds, setGrounds] = useState<Record<string, string>>({}) // the color behind each frame's own page
  const [busy, setBusy] = useState('')
  const [, redraw] = useState(0)
  const [made, setMade] = useState<number | null>(null) // how many things are there, while watching it being made
  const [kept, setKept] = useState(() => localStorage.getItem(`skitter-kept:${where.project}/${where.canvas}`) === '1') // no question about the first file
  const [draft, setDraft] = useState<Draft | null>(null) // the mark being written
  const [aim, setAim] = useState<(Rect & { id: string; el?: string; quote?: string }) | null>(null) // what a mark would land on
  const touched = useRef(0)
  const hand = usePointer(cam, stage, touched)
  const { move, setMove, moveArrow, setMoveArrow, guides, box, setBox, stroke, wire, rubbed, space } = hand
  const { state, latest, gone, silent, flash, born, come, drafts, ticked } = useUpdates(where, cam, {
    free: () => {
      const l = live.current
      return !following() && l.follow && !l.inside && l.step === null && !l.planning && Date.now() - touched.current > 2500 && !waitsHere(where)
    },
    fit: (ids) => fit(ids),
    lives: (lives, from) => wires.current.adopt(lives, from),
    arrived: (all) => {
      setMove({})
      setMoveArrow({})
      setSel((s) => (s.every((id) => all.has(id)) ? s : s.filter((id) => all.has(id))))
    },
  })
  const doc = useMemo(() => (PICTURE && state ? cropped(state.doc, PICTURE.ids) : state?.doc), [state?.doc])
  const planning = plan !== null
  const live = useRef({ sel, inside, follow, step, at, tool, planning })
  live.current = { sel, inside, follow, step, at, tool, planning }

  const save = useCallback((list: Op[], quiet?: (why: string) => void) => sendOps(where, list, quiet).then((r) => {
    // A rename takes its links along. Something new with a name in use leaves them where they were.
    if (r?.links) say(list.some((o) => o.op === 'set') ? `Renamed. ${r.links === 1 ? '1 link follows' : `${r.links} links follow`} the new name.` : `Something else has this name too. ${r.links === 1 ? '1 link still leads' : `${r.links} links still lead`} to the first one.`)
    return r
  }), [where, say])
  const run = useCallback((...list: Op[]) => save(list), [save])
  const rects = (ids?: string[]) => bounds((latest.current?.doc.items ?? []).filter((i) => i.type !== 'mark' && (!ids || ids.includes(i.id))))
  const fit = useCallback((ids?: string[]) => {
    const r = rects(ids)
    if (r) cam.fly(r, 56, 1.25)
  }, [cam])
  const room = innerWidth - (chatOn && innerWidth > 760 ? dockW : 0) // the canvas is narrower beside an open chat
  const small = room <= 760
  const glow = hunt?.ids ?? []
  cam.inset = step !== null || SHOT ? { l: 0, t: 0, r: 0, b: 0 } : planning ? { l: 0, t: 136, r: 0, b: small ? 268 : 232 } : { l: small ? 0 : (mapOn ? 290 : 0) + 72, t: (small ? 116 : 68) + ((latest.current?.versions.length ?? 0) > 1 ? 46 : 0), r: linksOn && !small ? 330 : 0, b: small ? 124 : chatOn ? 60 : 84 }
  // The chat takes width from the right. Shift the view with it, so nothing on screen jumps.
  const dockInset = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = stage.current
    if (!el || PICTURE) return
    const inset = chatOn && step === null && !planning && made === null && !SHOT && innerWidth > 760 ? dockW : 0
    const prev = dockInset.current
    dockInset.current = inset
    if (prev === null || !cam.k || Math.abs(inset - prev) < 0.5) return
    cam.x -= (inset - prev) / (2 * cam.k)
    cam.measure()
    cam.apply()
  }, [chatOn, dockW, step, planning, made, cam, !!state])

  useEffect(() => {
    const leave = () => settled.current()
    addEventListener('pagehide', leave)
    return () => removeEventListener('pagehide', leave)
  }, [])
  // Coming in while the agent works here, or right after asking from home, joins that conversation.
  const joined = useRef(false)
  useEffect(() => {
    if (!state || joined.current) return
    joined.current = true
    const id = sessionStorage.getItem('skitter-chat')
    sessionStorage.removeItem('skitter-chat')
    const c = state.chats.find((x) => x.id === id) ?? state.chats.find((x) => x.busy)
    if (c) setChat(c.id)
  }, [state])
  // Several answers are done: show them all, so they can be compared.
  const waited = useRef(new Set<string>())
  useEffect(() => {
    for (const m of state?.chats.flatMap((c) => c.msgs.filter((m) => m.ways && !m.kept)) ?? []) {
      if (m.ways!.some((w) => w.busy)) waited.current.add(m.id)
      else if (waited.current.delete(m.id) && !live.current.inside && live.current.step === null) fit(m.ways!.flatMap((w) => w.ids))
    }
  }, [state?.chats])
  // Opening the map slides the canvas over, so nothing you were looking at ends up behind it.
  const slid = useRef(false)
  useEffect(() => {
    if (slid.current === mapOn || small) return
    slid.current = mapOn
    cam.to({ x: cam.x + ((mapOn ? -1 : 1) * 152) / cam.k, y: cam.y, k: cam.k })
  }, [mapOn])

  // ---------- values along the arrows ----------

  const wires = useRef<ReturnType<typeof useLive>>(null!)
  wires.current = useLive(where, doc, (id, text) => {
    seen.current.set(id, { ...seen.current.get(id), wire: text })
    report(id)
  })
  const { lives, holes, moving: flowing } = wires.current
  useTune(doc)


  // ---------- messages from frames ----------

  const seen = useRef(new Map<string, { error?: string; fit?: string; wire?: string; sent?: string }>())
  const report = (id: string) => {
    const s = seen.current.get(id)!
    const text = [s.error, s.fit, s.wire].filter(Boolean).join('; ')
    if (text === (s.sent ?? '')) return
    s.sent = text
    post('problem', { ...where, id, text }, true)
  }
  // Whose frame may change its own words: the one being typed in, and for a moment after, while the last of them arrive.
  const writing = useRef({ id: '', until: 0 })
  if (inside?.mode === 'edit' && doc?.items.some((i) => i.id === inside.id && i.type === 'html')) writing.current = { id: inside.id, until: Infinity }
  else if (writing.current.until === Infinity) writing.current.until = Date.now() + 1000
  useEffect(() => {
    const on = (e: MessageEvent) => {
      // X posts say how tall they are.
      if (e.origin === 'https://platform.twitter.com') {
        const call = e.data?.['twttr.embed']
        const f = [...document.querySelectorAll<HTMLIFrameElement>('[data-embed]')].find((x) => x.contentWindow === e.source)
        if (call?.method === 'twttr.private.resize' && f) measure(where, { id: f.dataset.embed!, h: call.params?.[0]?.height })
        return
      }
      if (!e.data?.sk) return
      const f = [...document.querySelectorAll<HTMLIFrameElement>('[data-frame]')].find((x) => x.contentWindow === e.source)
      const id = f?.dataset.frame
      const item = latest.current?.doc.items.find((i) => i.id === id)
      if (!f || !id || !item) return
      const d = e.data
      // These two also count from a frame whose next version is loading already. That one waits until the words are in.
      if (d.sk === 'typing') return setTypingIn(d.on === true && live.current.inside?.id === id && live.current.inside.mode === 'edit' ? id : '')
      if (!f.dataset.current && d.sk !== 'text') return
      // A frame's script can send any of these by itself, so each counts only when the person is really there.
      // It can call click() and take the focus, but it cannot make a real click or key press.
      const mode = live.current.inside?.id === id ? live.current.inside.mode : null
      const shown = !!f.closest('.showing') // on the slide being presented
      const real = navigator.userActivation?.isActive ?? true
      const clicked = (mode === 'use' || shown) && document.activeElement === f && real
      if (d.sk === 'hello' || d.sk === 'used' || d.sk === 'loud') pace.hear(id, d)
      if (d.sk === 'size') {
        if (item.auto && Math.abs(d.h - item.h) > 3) measure(where, { id, h: d.h })
        const s = seen.current.get(id) ?? {}
        s.fit = d.wide > 6 ? `content is ${d.wide}px wider than the frame` : d.over > 6 && (!item.auto || Math.abs(d.h - item.h) <= 3) ? `content is ${d.over}px taller than the ${item.w}x${item.h} frame, so the bottom is cut off` : undefined
        seen.current.set(id, s)
        if (!item.stress) report(id)
        if (/^(rgba?|oklch|oklab|color|lab|lch)\([\w\d., /%-]+\)$/.test(d.bg)) setGrounds((g) => (g[id] === d.bg ? g : { ...g, [id]: d.bg }))
      } else if (d.sk === 'error' && !item.stress) {
        seen.current.set(id, { ...seen.current.get(id), error: `script error: ${d.message}` })
        report(id)
      } else if (d.sk === 'live' || d.sk === 'hello' || d.sk === 'spots') {
        // Editing text reloads the frame; switch the fresh copy back to edit mode.
        if (d.sk === 'hello' && mode === 'edit') tell(id, true)
        // A copy on a stress wall saves no values of its own.
        if (!item.stress) wires.current.hear(id, d, e.source)
      }
      else if (d.sk === 'text') {
        if (writing.current.id === id && Date.now() < writing.current.until && [d.find, d.replace].every((s) => typeof s === 'string' && s.length <= 20_000)) run({ op: 'replace', id, find: d.find, replace: d.replace, nth: d.nth })
      } else if (d.sk === 'at') asked.current.get(d.n)?.(d)
      else if (d.sk === 'pick') mode === 'edit' && setPick(d.el ? { id, el: String(d.el).slice(0, 80), text: String(d.text ?? '').slice(0, 80) } : null)
      else if (d.sk === 'link' && typeof d.to === 'string') clicked && void links.current(d.to.slice(0, 200), undefined, true)
      else if (d.sk === 'open' && /^https?:/.test(d.url)) clicked && say(`Open ${new URL(d.url).hostname}?`, { name: 'Open', run: () => openWeb(d.url) })
      else if (d.sk === 'escape') live.current.step !== null ? shown && talk.current.escape() : (mode || document.activeElement === f) && leave()
      // A swipe turns the slide, and the browser does not count one as a click or a key.
      else if (d.sk === 'key') shown && (real || (navigator.maxTouchPoints > 0 && /^Arrow(Left|Right)$/.test(d.key))) && talk.current.stepKey(String(d.key))
      else if (d.sk === 'roll' && mode) {
        // Ctrl and the wheel, or a pinch, over a frame in use zooms the canvas, not the whole page.
        const [r, n] = [f.getBoundingClientRect(), (v: unknown) => (Number.isFinite(v) ? (v as number) : 0)]
        const k = r.width / (f.offsetWidth || 1)
        rolled.current({ deltaX: 0, deltaY: n(d.y), deltaMode: n(d.mode), wheelDeltaX: 0, wheelDeltaY: n(d.w), timeStamp: performance.now(), clientX: r.left + n(d.px) * k, clientY: r.top + n(d.py) * k, ctrlKey: true, metaKey: false, shiftKey: false })
      }
      else if (d.sk === 'stir') stir.current()
    }
    addEventListener('message', on)
    return () => removeEventListener('message', on)
  })
  // A new version of a frame starts with a clean record.
  const versions = useRef<Record<string, string>>({})
  useEffect(() => {
    for (const [id, v] of Object.entries(state?.v ?? {})) {
      if (versions.current[id] && versions.current[id] !== v && seen.current.has(id)) {
        if (seen.current.get(id)!.sent) post('problem', { ...where, id, text: '' }, true)
        seen.current.delete(id)
      }
      versions.current[id] = v
    }
  }, [state?.v, where])

  // Ask a frame which element is at a point.
  const asked = useRef(new Map<number, (d: { el?: string; text?: string; x: number; y: number; w: number; h: number }) => void>())
  const askN = useRef(0)
  const aiming = useRef(0)
  /** What is under a point: an element in a frame, an item, an arrow, or nothing. */
  const aimAt = async (p: P, line?: string): Promise<(Rect & { id: string; el?: string; quote?: string }) | null> => {
    const i = itemAt(p)
    if (!i || i.type === 'section') return line ? { id: line, x: p.x, y: p.y, w: 0, h: 0 } : i ? { id: i.id, x: i.x, y: i.y, w: i.w, h: i.h } : null
    const whole = { id: i.id, x: i.x, y: i.y, w: i.w, h: i.h }
    const f = i.type === 'html' ? document.querySelector<HTMLIFrameElement>(`[data-frame="${i.id}"][data-current]`) : null
    if (!f) return whole
    const n = ++askN.current
    const d = await new Promise<{ el?: string; text?: string; x: number; y: number; w: number; h: number } | null>((yes) => {
      asked.current.set(n, yes)
      f.contentWindow?.postMessage({ sk: 'at', n, x: p.x - i.x, y: p.y - i.y }, '*')
      setTimeout(() => yes(null), 200)
    })
    asked.current.delete(n)
    if (typeof d?.el !== 'string' || ![d.x, d.y, d.w, d.h].every(Number.isFinite)) return whole
    // Never outline past the frame's own edge.
    const [x, y] = [Math.max(0, d.x), Math.max(0, d.y)]
    return { id: i.id, el: d.el.slice(0, 80), quote: String(d.text ?? '').slice(0, 80) || undefined, x: i.x + x, y: i.y + y, w: Math.max(4, Math.min(i.w, d.x + d.w) - x), h: Math.max(4, Math.min(i.h, d.y + d.h) - y) }
  }

  const tell = useCallback((id: string, on: boolean) => {
    for (const f of document.querySelectorAll<HTMLIFrameElement>(`[data-frame="${id}"]`)) f.contentWindow?.postMessage({ sk: 'edit', on }, '*')
  }, [])
  const leave = useCallback(() => {
    const i = live.current.inside
    // Taking the focus away saves whatever was being typed.
    stage.current?.focus({ preventScroll: true })
    if (i?.mode === 'edit') tell(i.id, false)
    setInside(null)
    setPick(null)
  }, [tell])
  // The last few pages stay loaded, so going back to one keeps your place. Players stay once started.
  const [awake, setAwake] = useState<string[]>([])
  const wake = useCallback((id: string) => setAwake((list) => {
    const next = [...list.filter((x) => x !== id), id]
    const pages = next.filter((x) => { const i = latest.current?.doc.items.find((o) => o.id === x); return i && !plays(i) })
    return next.filter((x) => !pages.slice(0, -3).includes(x))
  }), [])
  const enter = useCallback((item: Item, mode: 'use' | 'edit') => {
    if (mode === 'edit' && item.stress?.of) mode = 'use'
    if (mode === 'use') wake(item.id)
    setSel([item.id])
    setInside({ id: item.id, mode })
    setTypingIn('')
    if (item.type === 'html' && mode === 'edit') tell(item.id, true)
  }, [tell])
  /** A page that was clicked has the keys. Take them back. Our own frames pass them on by themselves. */
  const release = (of?: (i: Item) => boolean) => {
    const el = document.activeElement as HTMLElement | null
    const i = /^(IFRAME|WEBVIEW)$/.test(el?.tagName ?? '') && find(el!.closest<HTMLElement>('[data-id]')?.dataset.id ?? '')
    if (i && i.type !== 'html' && (!of || of(i))) el!.blur(), window.focus(), setLent(false)
    else setLent(!!i && i.type !== 'html')
  }
  useEffect(() => {
    // Escape pressed inside an outside page, passed on by the desktop app.
    const on = () => (live.current.step !== null ? release() : live.current.inside?.mode === 'use' && leave())
    addEventListener('skitter:leave', on)
    return () => removeEventListener('skitter:leave', on)
  }, [leave])
  const openNote = (id: string, fresh?: boolean) => (leave(), setSel([id]), setPop(null), setMenu(null), setPage({ id, fresh }))
  // Coming from another canvas, or asked for from home.
  useEffect(() => {
    const id = state && sessionStorage.getItem('skitter-page')
    if (!id) return
    const fresh = !!sessionStorage.getItem('skitter-page-new')
    sessionStorage.removeItem('skitter-page')
    sessionStorage.removeItem('skitter-page-new')
    openNote(id, fresh)
  }, [!state])
  /** A new note with the outline of its kind, open and ready to fill in. */
  const addTemplate = async (t: Template) => {
    setPop(null)
    const r = await run({ op: 'add', item: { ...only(brush('note'), 'note'), type: 'note', id: t, md: true, text: TEMPLATES[t].text, auto: true, w: 360, h: 260, ...middle({ w: 360, h: 420 }) } })
    if (r) openNote(r.ids[0], true)
  }
  const openToday = async () => {
    const r = await askToday(where.project)
    if (!r) return
    if (r.canvas !== where.canvas) return goNote(where.project, r.canvas, r.id, r.made)
    openNote(r.id, r.made)
    // Once it is here, the canvas behind the page goes to it, so closing lands on it.
    setTimeout(() => { const i = find(r.id); if (i) cam.fly(i, 120, 1) }, 80)
  }
  const openItem = (i: Item) => i.type !== 'ink' && enter(i, EDITS.has(i.type) && i.type !== 'html' ? 'edit' : 'use')
  // Something in use lets go as soon as the selection moves elsewhere.
  useEffect(() => {
    if (inside?.mode === 'use' && (sel.length !== 1 || sel[0] !== inside.id)) setInside(null)
  }, [sel, inside])

  // ---------- canvases inside boxes ----------

  const dive = useDive(cam, world, { where, name: called(home, state ? areas(state.doc.items.filter((i) => i.type !== 'mark'))[0]?.name : undefined), state, all: (doc?.items ?? []).filter((i) => i.type !== 'mark'), free: step === null && !planning && !PACK && !SHOT && made === null && !inside, itemAt: (p) => itemAt(p), refresh })
  cam.onZoom = dive.zoomed

  // ---------- camera ----------

  const map = useRef(() => {})
  const signs = useRef(() => {})
  // Where you have been, so there is always a way back.
  const trail = useRef<{ list: Stop[]; at: number }>({ list: [], at: -1 })
  const edges = useRef(() => {})
  const cull = useMemo(() => new Cull(cam), [cam])
  const pace = useMemo(() => new Pace(cam, () => redraw((x) => x + 1)), [cam])
  useEffect(() => (SHOT ? undefined : pace.start()), [pace])
  const resting = useRef(0)
  const settled = useRef(() => {})
  const placeNow = useRef(() => {})
  const placeTick = useRef(0)
  const barAt = useRef<Rect | null>(null)
  const barSize = useRef<number[] | null>(null)
  const barBox = useRef<Rect | null>(null)
  const near = useRef(() => {}) // places the answers beside what they are about
  const placeBar = useCallback((measure = true) => {
    const [el, r] = [bar.current, barAt.current]
    if (!el || !r || !stage.current) return near.current()
    if (measure || !barSize.current) barSize.current = [el.offsetWidth, el.offsetHeight, stage.current.clientWidth, stage.current.clientHeight]
    const [w, h, W, H] = barSize.current
    const a = cam.toScreen(r.x + r.w / 2, r.y)
    const end = cam.toScreen(0, r.y + r.h).y
    const [right, top, bottom] = [W - cam.inset.r - 8, cam.inset.t, floor(cam, H)]
    let y = a.y - h - 32
    // Over what else is there it hides words, so it goes to the side where it covers less.
    const left = Math.max(cam.inset.l + 8, Math.min(a.x - w / 2, right - w))
    const covers = (top: number) => (latest.current?.doc.items ?? []).reduce((sum, i) => {
      if (i.type === 'section' || i.type === 'mark' || i.type === 'ink' || (i.x < r.x + r.w && i.x + i.w > r.x && i.y < r.y + r.h && i.y + i.h > r.y)) return sum
      const p = cam.toScreen(i.x, i.y)
      return sum + Math.max(0, Math.min(p.x + i.w * cam.k, left + w) - Math.max(p.x, left)) * Math.max(0, Math.min(p.y + i.h * cam.k, top + h) - Math.max(p.y, top))
    }, 0)
    const low = end + 26
    const field = el.classList.contains('ask-here')
    let above = y >= top && !(low < bottom - h - 8 && covers(low) < covers(y))
    if (field) above = keepSide(el, above, h, a.y - 32 - top, bottom - 8 - low, measure)
    if (!above) y = low
    y = Math.max(top, Math.min(y, bottom - h - 8))
    // Open away from the selection, so its new look stays in sight.
    el.dataset.open = above ? (y > 330 ? 'up' : 'down') : bottom - y > 380 ? 'down' : 'up'
    const box = { x: left, y, w, h }
    barBox.current = field ? beside(cam, box, r) : box
    el.style.transform = `translate(${Math.round(barBox.current.x)}px, ${Math.round(barBox.current.y)}px)`
    near.current()
  }, [cam])
  /** Its buttons can change without the canvas being drawn again. It moves at once, not under the next click. */
  const barRef = useCallback((el: HTMLDivElement) => {
    bar.current = el
    const ro = new ResizeObserver(() => placeBar())
    ro.observe(el)
    const eye = () => placeBar()
    visualViewport?.addEventListener('resize', eye)
    return () => (ro.disconnect(), visualViewport?.removeEventListener('resize', eye), void (bar.current = barBox.current = null))
  }, [placeBar])
  const ready = !!state
  useLayoutEffect(() => {
    if (!ready) return
    cam.stage = stage.current
    cam.world = world.current
    cam.measure()
    cam.onChange = () => {
      // Changes the words in place. New words in their stead would lay out the whole canvas again.
      const pct = zoomText.current?.firstChild as Text | undefined
      if (pct) pct.data = `${Math.round(cam.k * 100)}%`
      placeBar(false)
      map.current()
      signs.current()
      edges.current()
      const t = performance.now()
      if (t - placeTick.current > 160) placeTick.current = t, placeNow.current()
      placeCursors()
      cull.check()
      dive.changed()
      if (!SHOT) pace.check()
      clearTimeout(resting.current)
      resting.current = window.setTimeout(() => settled.current(), 450)
    }
    cam.apply()
    const r = rects(SHOT && SHOT !== 'all' ? SHOT.split(',') : undefined)
    const last = SHOT ? null : localStorage.getItem(`skitter-view:${spot}`)
    const goal = sessionStorage.getItem(goKey)
    const moment = sessionStorage.getItem('skitter-at')
    sessionStorage.removeItem(goKey)
    sessionStorage.removeItem('skitter-at')
    if (PICTURE) cam.fly(PICTURE.at, 0, 8, true)
    else if (goal && moment) wake(goal), goSpot(goal, moment)
    if (goal && !SHOT && find(goal)) {
      const area = parts.find((a) => a.id === goal)
      cam.k = 0.4
      cam.fly(area ? spotOf(area) : find(goal)!, area ? 48 : 160, 1, true)
      if (!area) setSel([goal])
    }
    else if (last && r) cam.to(JSON.parse(last), true)
    else if (r) {
      cam.fly(r, SHOT ? 24 : 56, SHOT ? 2 : 1, true)
      // All of it on a phone is too small to read. Begin where the canvas begins instead.
      if (!SHOT && !PACK && small && cam.k < READABLE) {
        const v = cam.view()
        const [w, h] = [((v.w * cam.k) - 32) / READABLE, ((v.h * cam.k) - 32) / READABLE]
        cam.fly({ x: r.x, y: r.y, w: Math.min(r.w, w), h: Math.min(r.h, h) }, 16, 1, true)
      }
    }
    else (cam.x = 0), (cam.y = 0), (cam.k = 1), cam.apply()
    dive.arrive()
    const el = stage.current!
    const ro = new ResizeObserver(() => (cam.measure(), PICTURE ? cam.fly(PICTURE.at, 0, 8, true) : cam.apply(), redraw((x) => x + 1)))
    ro.observe(el)
    const turn = (rolled.current = wheelTo(cam, () => {
      if (localStorage.getItem('skitter-wheel-told')) return
      localStorage.setItem('skitter-wheel-told', '1')
      say('The wheel zooms. Hold the right button and drag to move.')
    }))
    const wheel = (e: WheelEvent) => {
      const t = e.target as Element
      if (t.closest('.popover, .plan, .map, .mark-card, .menu, dialog')) return
      // A document in use keeps the wheel only while it has something to scroll. Pinching always zooms the canvas.
      const own = t.closest('.inside .pdf, .inside .plain')
      if (own && own.scrollHeight > own.clientHeight && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      // A slide stays put. Pinch to look closer; the next key brings it back.
      if (live.current.step !== null && !e.ctrlKey && !e.metaKey) return
      touched.current = Date.now()
      turn(e)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => (ro.disconnect(), el.removeEventListener('wheel', wheel), clearTimeout(resting.current), cam.stop())
  }, [cam, ready, placeBar])

  // ---------- finding things ----------


  const all = useMemo(() => (doc?.items ?? []).filter((i) => i.type !== 'mark'), [doc?.items])
  useLayoutEffect(() => {
    if (SHOT || !doc) return
    cull.set(all, doc.arrows, inside ? [...sel, inside.id] : sel)
  }, [cull, all, doc?.arrows, sel, inside, ready])
  useEffect(() => cull.stop, [cull])
  const news = useAway(where, state?.log, all)
  const order = useMemo(() => (doc ? madeOrder(doc, state?.log) : []), [made === null, all.length])
  const later = useMemo(() => (made === null ? null : new Set(order.slice(made))), [made, order])
  const spine = { project: where.project, canvas: home } // a version is the same chapter
  const book = chapters(info.tree, spine)
  const frames = useMemo(() => all.filter((i) => i.type === 'html'), [all])
  const tiedTo = useMemo(() => new Set((doc?.arrows ?? []).flatMap((a) => [a.from, a.to]).filter((e) => typeof e === 'string')), [doc?.arrows])
  const marks = useMemo(() => (doc?.items ?? []).filter((i) => i.type === 'mark' && !i.asks), [doc?.items])
  const asks = useMemo(() => (doc?.items ?? []).filter((i) => i.type === 'mark' && i.asks), [doc?.items])
  const find = (id: string) => latest.current?.doc.items.find((i) => i.id === id)
  const itemAt = (p: P, pad = 0) => all.findLast((i) => i.type !== 'section' && i.type !== 'ink' && hit(i, p, pad / cam.k)) ?? all.findLast((i) => i.type === 'section' && hit(i, p))
  const withGroup = (ids: string[]) => {
    const groups = new Set(all.filter((i) => ids.includes(i.id) && i.group).map((i) => i.group))
    return groups.size ? [...new Set([...ids, ...all.filter((i) => i.group && groups.has(i.group)).map((i) => i.id)])] : ids
  }
  /** A name an agent can read, not taken yet. */
  const nameFor = (want: string, taken: Set<string>) => {
    let id = want
    for (let n = 2; taken.has(id) || id === 'design'; n++) id = `${want}-${n}`
    taken.add(id)
    return id
  }
  const taken = () => new Set([...(latest.current?.doc.items ?? []), ...(latest.current?.doc.arrows ?? [])].map((i) => i.id))

  // ---------- making things ----------

  const shapeItem = (r: Rect, look: Look = brush('shape'), k = kind): Item => ({ ...only(look, 'shape'), type: 'shape', shape: k, title: '', text: '', id: nameFor(NAMES[k] ?? k, taken()), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) })
  // ---------- places ----------

  const parts = useMemo(() => areas(all), [all])
  const shownName = called(home, parts[0]?.name)
  useEffect(() => void (document.title = `${shownName} · Skitter`), [shownName])
  const visit = (r: Rect) => cam.fly(r, r.w > 900 ? 40 : 120, 1.1)
  /** To a thing the chat names. An arrow has no place of its own, so it is picked, with both its ends in view. */
  const goTo = (id: string) => {
    const r = parts.find((x) => x.id === id) ?? find(id)
    if (r) return visit(r)
    const a = latest.current?.doc.arrows.find((a) => a.id === id)
    const ends = a && bounds([a.from, a.to].flatMap((e) => (typeof e === 'string' ? find(e) ?? [] : { ...e, w: 0, h: 0 })))
    if (a && ends) setSel([id]), visit(ends)
  }
  /** On a phone the map lies over the canvas, so it makes way for what was picked. */
  const visitFromMap = (r: Rect) => (small && setMapOn(false), visit(r))
  const overview = (aside?: { w: number; h: number }, hint?: Rect | null) => (
    <Minimap items={all} arrows={doc?.arrows ?? []} parts={parts} cam={cam} refresh={map} project={where.project} grounds={grounds} sel={sel} hits={glow} changed={[...flash, ...born]} here={here.name} aside={aside} hint={hint} onGo={visitFromMap} onUse={() => void (touched.current = Date.now())} />
  )
  const jump = (n: number) => {
    const t = trail.current
    // Past the ends of this canvas, back and forward carry on to the canvas you came from.
    if (!t.list[t.at + n]) return void ((n > 0 || cameFrom()) && history.go(n))
    t.at += n
    cam.to(t.list[t.at])
    redraw((x) => x + 1)
  }
  placeNow.current = () => {
    if (planning || step !== null) return
    const p = placeAt(parts, cam.view())
    const now = { area: p.area?.id ?? undefined, section: p.section?.id, name: p.section?.title || p.area?.name }
    setHere((h) => (h.area === now.area && h.section === now.section && h.name === now.name ? h : now))
  }
  settled.current = () => {
    dispatchEvent(new Event(RESTED))
    if (planning) return redraw((x) => x + 1)
    if (step !== null || SHOT || dive.busy()) return
    const p = placeAt(parts, cam.view())
    setLost(!!all.length && !all.some((i) => { const w = cam.view(); return i.x < w.x + w.w && i.x + i.w > w.x && i.y < w.y + w.h && i.y + i.h > w.y }))
    const now = { area: p.area?.id ?? undefined, section: p.section?.id, name: p.section?.title || p.area?.name }
    setHere((h) => (h.area === now.area && h.section === now.section && h.name === now.name ? h : now))
    const v: Stop = { x: cam.x, y: cam.y, k: cam.k, name: now.name ?? (all.length ? 'Whole canvas' : undefined) }
    if (all.length) localStorage.setItem(`skitter-view:${spot}`, JSON.stringify(v))
    const t = trail.current
    const was = t.list[t.at]
    const wide = innerWidth / Math.max(v.k, was?.k ?? v.k)
    if (was && Math.hypot(v.x - was.x, v.y - was.y) < wide * 0.45 && Math.abs(Math.log(v.k / was.k)) < 0.5) return
    t.list = [...t.list.slice(0, t.at + 1), v].slice(-50)
    t.at = t.list.length - 1
    redraw((x) => x + 1)
  }
  const keep = (list: Saved[]) => (setSaved(list), localStorage.setItem(`skitter-saved:${spot}`, JSON.stringify(list)))
  const saveView = () => {
    const p = placeAt(parts, cam.view())
    keep([...saved, { x: cam.x, y: cam.y, k: cam.k, name: p.section?.title || p.area?.name || `View ${saved.length + 1}` }])
    say('View saved. Find it in the bar at the top.')
  }
  /** The next or last part of the canvas, in reading order. */
  const turn = (d: number) => {
    const list = parts.flatMap((a) => [...(a.name ? [{ id: a.id, r: spotOf(a) }] : []), ...a.sections.map((s) => ({ id: s.id, r: s }))])
    if (!list.length) return
    const n = list.findIndex((a) => a.id === (here.section || here.area))
    visit(list[n < 0 ? (d > 0 ? 0 : list.length - 1) : (n + d + list.length) % list.length].r)
  }
  /** Everything tied to this: arrows, [[links]] it makes and [[links]] made to it. */
  const tiesOf = (id: string, arrows = false) => {
    const out: { key: string; name: string; label?: string; run: () => void }[] = []
    const put = (key: string, name: string, run: () => void, label?: string) => out.some((t) => t.key === key) || out.push({ key, name, run, label })
    const go = (i: Item) => () => (setSel([i.id]), visit(i))
    for (const a of doc?.arrows ?? []) {
      const other = a.from === id ? a.to : a.to === id ? a.from : null
      const i = typeof other === 'string' ? find(other) : undefined
      if (i) put(i.id, `${a.from === id ? '→' : '←'} ${linkName(i).slice(0, 34)}`, go(i), a.label)
    }
    if (arrows) return out
    const me = find(id)
    for (const target of me ? linksIn(me) : []) {
      const to = leadsTo[target]
      const here = to?.id && to.project === where.project && to.canvas === where.canvas
      put(here ? to.id! : target, `→ ${(to?.id ? to.name : target).slice(0, 34)}`, () => void follow_(target, id), to === null ? 'not made yet' : here || !to ? 'link' : pretty(to.canvas))
    }
    for (const r of back[id] ?? []) {
      const here = r.project === where.project && r.canvas === where.canvas
      put(here ? r.id! : `${r.project}/${r.canvas}/${r.id}`, `← ${r.name.slice(0, 34)}`, () => openRef(r), here ? 'link' : pretty(r.canvas))
    }
    return out
  }
  /** Things on this canvas that link to this one or are linked from it, with no arrow between. */
  const kinOf = (id: string) => {
    const me = find(id)
    const mine = (r?: Ref | null) => (r?.id && r.id !== id && r.project === where.project && r.canvas === where.canvas ? [r.id] : [])
    const near = new Set([...(back[id] ?? []).flatMap(mine), ...(me ? Object.entries(leadsTo).flatMap(([t, r]) => (linksIn(me).includes(t) ? mine(r) : [])) : [])])
    for (const a of doc?.arrows ?? []) if (a.from === id || a.to === id) near.delete(String(a.from === id ? a.to : a.from))
    return [...near].filter(find).slice(0, 40)
  }
  const linkMenu = (id: string, at: P) => {
    const list = tiesOf(id)
    if (list.length === 1) return list[0].run()
    if (list.length) setMenu({ at, actions: list.map((t) => ({ name: t.name, keys: t.label?.slice(0, 18), run: t.run })) })
  }
  /** Bold names in a reply lead to the thing they name. */
  const goName = (name: string) => {
    const n = name.trim().toLowerCase().replace(/[.:]$/, '')
    const bare = (s: string) => s.toLowerCase().replace(/^\d+[.)]\s*/, '')
    const a = parts.find((x) => x.name.toLowerCase() === n)
    const starts = (s: string) => n.length > 3 && s.toLowerCase().startsWith(n) && !/[\p{L}\p{N}]/u.test(s[n.length] ?? '')
    const i = a ?? all.find((x) => x.type === 'section' && (x.title.toLowerCase() === n || bare(x.title) === n)) ?? all.find((x) => (x.title || x.text?.split('\n')[0] || '').toLowerCase() === n) ?? parts.find((x) => starts(x.name)) ?? all.find((x) => x.type === 'section' && (starts(x.title) || starts(bare(x.title))))
    return i && (() => visit(i))
  }
  const within = (q: string): Promise<string[]> => fetch(`/api/search?${new URLSearchParams({ q, project: where.project, canvas: where.canvas })}`).then((x) => x.json()).then((r) => r.found.map((f: { id: string }) => f.id), () => [])
  const elsewhere = async (q: string): Promise<Action[]> => {
    const r: { found: { project: string; canvas: string; id: string; text: string; area?: string }[] } = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then((x) => x.json(), () => ({ found: [] }))
    return r.found.filter((f) => f.project !== where.project || f.canvas !== where.canvas).slice(0, 30).map((f) => ({ name: f.text, group: `${pretty(f.canvas)}${f.area ? `, ${f.area}` : ''}`, run: () => openRef({ ...f, name: f.text }) }))
  }

  // ---------- [[links]] ----------

  /** Go to what a link names, here or on another canvas, and to the page or moment it asks for. */
  const openRef = (r: Ref) => {
    if (r.project === where.project && r.canvas === where.canvas) {
      const part = parts.find((a) => a.id === r.id)
      const i = r.id ? (part ? spotOf(part) : find(r.id)) : undefined
      if (!i) return fit()
      if (find(r.id!)) setSel([r.id!])
      visit(i)
      if (r.at) wake(r.id!), goSpot(r.id!, r.at)
      return
    }
    if (r.id) sessionStorage.setItem(goKey, r.id)
    if (r.at) sessionStorage.setItem('skitter-at', r.at)
    location.hash = `${r.project}/${r.canvas}`
  }
  /** `from` is the thing the link is written in, so what does not exist yet is made beside it. With `ask`, only after a yes. */
  const follow_ = async (target: string, from?: string, ask?: boolean) => {
    leave()
    const resolve = (to: string) => fetch(`/api/resolve?${new URLSearchParams({ project: where.project, canvas: where.canvas, to })}`).then((x) => x.json(), () => null).then((r): Ref | null => r?.to ?? null)
    const to = await resolve(target)
    if (to) return openRef(to)
    if (ask) return say(`Nothing is called “${target.slice(0, 40)}” yet.`, { name: 'Make it', run: () => void follow_(target, from) })
    // canvas#Name is made on that canvas. Anything else here.
    const cut = target.lastIndexOf('#')
    const there = cut > 0 ? await resolve(target.slice(0, cut)) : null
    const [on, name] = there && !there.id ? [{ project: there.project, canvas: there.canvas }, target.slice(cut + 1).trim()] : [where, target]
    const away = on !== where && (on.project !== where.project || on.canvas !== where.canvas)
    const r = await sendOps(on, [{ op: 'add', item: { ...only(brush('note'), 'note'), type: 'note', id: 'note', text: name, md: true, auto: true, w: 260, h: 110 }, near: away ? undefined : from }])
    if (!r) return
    if (away) return openRef({ ...on, id: r.ids[0], name })
    say(`Made “${name}”`, { name: 'Undo', run: () => void post('undo', { ...where, rev: r.rev }) })
    setSel(r.ids.slice(0, 1))
    // Wait for it to arrive, then bring it into view if it is outside.
    setTimeout(() => { const i = find(r.ids[0]); const v = cam.view(); if (i && (i.x < v.x || i.y < v.y || i.x + i.w > v.x + v.w || i.y + i.h > v.y + v.h)) visit(i) }, 80)
  }
  const links = useRef(follow_)
  links.current = follow_
  /** A click on something a note shows: a link, or a box to check. */
  const act = (el: HTMLElement, id?: string) => {
    const { wl, href, task, tag } = el.dataset
    if (tag) return void showTag(tag)
    if (el.dataset.open !== undefined) return void (id && openNote(id))
    if (wl) return void follow_(wl, id)
    if (href) return openWeb(href)
    const i = find(id ?? '')
    if (i && task !== undefined) void run({ op: 'set', id: i.id, props: { text: toggleTask(i.text ?? '', +task) } })
  }
  /** A link on a note's page. A note opens as a page too, anything else is gone to on the canvas. */
  const openFromPage = (r: Ref) => {
    const here = r.project === where.project && r.canvas === where.canvas
    const note = r.id && (here ? find(r.id)?.type === 'note' : r.type === 'note')
    if (note && here) return void openNote(r.id!)
    if (note) return goNote(r.project, r.canvas, r.id!)
    setPage(null)
    openRef(r)
  }
  const followFromPage = async (target: string) => {
    const r = await fetch(`/api/resolve?${new URLSearchParams({ project: where.project, canvas: where.canvas, to: target })}`).then((x) => x.json(), () => null)
    if (r?.to) return openFromPage(r.to), null
    const make = async () => {
      const made = await sendOps(where, [{ op: 'add', item: { ...only(brush('note'), 'note'), type: 'note', id: 'note', md: true, text: `# ${target}\n\n`, auto: true, w: 320, h: 140 }, near: page?.id }])
      if (made) openNote(made.ids[0])
    }
    return { missing: () => void make() }
  }
  const [tag, setTag] = useState<string | null>(null) // whose things are listed at the side
  const showTag = (t: string) => (setLinksOn(false), setPop(null), setTag(t))
  const openWeb = (url: string) => void window.open(url, '_blank', 'noopener,noreferrer')
  useEffect(() => {
    // Links in something in use get their own clicks. The canvas handles the rest.
    const on = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLElement>('[data-wl], [data-href]')
      if (!a || a.closest('[contenteditable]')) return
      a.dataset.wl ? void links.current(a.dataset.wl, a.closest<HTMLElement>('[data-id]')?.dataset.id) : openWeb(a.dataset.href!)
    }
    document.addEventListener('click', on)
    return () => document.removeEventListener('click', on)
  }, [])
  // Who links here, from any canvas.
  const [back, setBack] = useState<Record<string, Ref[]>>({})
  const [picks, setPicks] = useState<Only>(null) // the cards that stand out
  const [leadsTo, setLeadsTo] = useState<Record<string, Ref | null>>({}) // where each link here goes
  useEffect(() => {
    if (state && !SHOT) fetch(`/api/links?${new URLSearchParams(where)}`).then((x) => x.json()).then((r) => (setBack(r.back ?? {}), setLeadsTo(r.out ?? {}), setLeads(r.out ?? {})), () => {})
  }, [state?.rev, where])

  // ---------- marks: say what should change, right where it is ----------

  const markOn = (a: Awaited<ReturnType<typeof aimAt>>) => ({ on: a?.id, el: a?.el, quote: a?.quote })
  const markAt = (w0: P, line?: string): Drag => {
    let r: Rect | null = null
    return {
      move: (p) => setBox({ ...(r = { x: Math.min(w0.x, p.x), y: Math.min(w0.y, p.y), w: Math.abs(p.x - w0.x), h: Math.abs(p.y - w0.y) }), tool: 'mark' }),
      up: async (_, m) => {
        setBox(null)
        setAim(null)
        const area = r && r.w > 8 && r.h > 8 ? r : null
        const mid = area ? { x: area.x + area.w / 2, y: area.y + area.h / 2 } : w0
        const under = await aimAt(mid, area ? undefined : line)
        const host = under && find(under.id)
        // An area is about one thing only when it lies inside that thing.
        const on = area && !(host && host.type !== 'section' && holds(host, area)) ? null : under
        // A pin on words or a shape sits at its corner, so it never hides what it is about.
        const corner = !area && on && (on.el || (host && /^(shape|note|text)$/.test(host.type)))
        const spot = { x: corner ? on.x + on.w : w0.x, y: corner ? on.y : w0.y }
        while (marks.some((m) => !isArea(m) && Math.abs(m.x - spot.x) * cam.k < 24 && Math.abs(m.y - spot.y) * cam.k < 24)) spot.x += 34 / cam.k
        setDraft({ ...(area ?? { ...spot, w: 4, h: 4 }), ...markOn(on), text: '' })
        if (!m.shiftKey) setTool('select')
      },
    }
  }
  const moveMark = (m: Item, w0: P): Drag => ({
    move: (p) => setMove({ [m.id]: { x: Math.round(m.x + p.x - w0.x), y: Math.round(m.y + p.y - w0.y) } }),
    up: async (p, _, moved) => {
      if (!moved) return
      const to = { x: Math.round(m.x + p.x - w0.x), y: Math.round(m.y + p.y - w0.y) }
      const a = await aimAt(isArea(m) ? { x: to.x + m.w / 2, y: to.y + m.h / 2 } : to)
      await run({ op: 'set', id: m.id, props: { ...to, on: a?.id ?? none, el: a?.el ?? none, quote: a?.quote ?? none } })
      setMove({})
    },
  })
  /** A link to a section of this project can show the section itself. */
  const looksInto = (i: Item) => { const to = leadsTo[lone(i.text) ?? '']; return to?.type === 'section' && to.project === where.project }
  const nextMark = () => `mark-${Math.max(0, ...marks.map((m) => +markNo(m.id))) + 1}`
  const saveMark = async (text: string) => {
    const d = draft!
    setDraft(null)
    if (d.id) return (await run({ op: 'set', id: d.id, props: { text } })) ? d.id : null
    const id = nextMark()
    const { text: _, ...at } = d
    return (await run({ op: 'add', item: { ...at, type: 'mark', id, title: '', text, x: Math.round(d.x), y: Math.round(d.y), w: Math.round(d.w), h: Math.round(d.h) } })) ? id : null
  }
  const sendMark = async (text: string) => {
    const id = await saveMark(text)
    const free = !state?.chats.some((c) => c.id === chat && c.busy)
    const r = id && (await post<{ chat: string }>('chat', { ...where, chat: free ? (chat ?? undefined) : undefined, text: '', marks: [id], ...brainNow(free ? state?.chats.find((c) => c.id === chat) : undefined) }))
    if (r) setChat(r.chat)
  }

  /** Keeps new things in sight, with what they came from. */
  const showWith = (ids: string[], from: string) => setTimeout(() => {
    const v = cam.view()
    const all = ids.map(find).every((i) => i && i.x >= v.x && i.y >= v.y && i.x + i.w <= v.x + v.w && i.y + i.h <= v.y + v.h)
    if (!all) fit([from, ...ids])
  }, 80)
  /** A note beside something, ready to be typed in. */
  const pinNote = async (text: string, near: string) => {
    leave()
    const id = nameFor('note', taken())
    const r = await run({ op: 'add', item: { ...only(brush('note'), 'note'), type: 'note', id, text, md: true, auto: true, w: 260, h: 110 }, near })
    if (!r) return
    setSel([id])
    setInside({ id, mode: 'edit' })
    showWith([id], near)
  }
  const add = async (item: Item, ...more: Op[]) => {
    const r = await run({ op: 'add', item }, ...more)
    if (!r) return
    setSel([item.id])
    if (EDITS.has(item.type)) setInside({ id: item.id, mode: 'edit' })
  }
  /** A connected box, one step further in a direction. */
  const next = (from: Item, side: Side) => {
    const like = from.type === 'shape' ? from : undefined
    const k = !like || like.shape === 'diamond' ? 'round' : like.shape!
    const [w, h] = like && like.shape !== 'diamond' ? [like.w, like.h] : [180, 90]
    const [gap, flat] = [100, side === 'left' || side === 'right']
    const c = sidePoint(from, side, gap + (flat ? w : h) / 2)
    const r = { x: c.x - w / 2, y: c.y - h / 2, w, h }
    // Fan out to either side when the place is taken.
    for (let n = 1; all.some((i) => i.type !== 'section' && i.type !== 'ink' && i.x < r.x + w + 16 && i.x + i.w + 16 > r.x && i.y < r.y + h + 16 && i.y + i.h + 16 > r.y) && n < 40; n++) {
      const d = Math.ceil(n / 2) * (n % 2 ? 1 : -1) * ((flat ? h : w) + 40)
      if (flat) r.y = c.y - h / 2 + d
      else r.x = c.x - w / 2 + d
    }
    const item = shapeItem(r, like ?? brush('shape'), k)
    if (like?.job) item.job = {}, item.card = true
    const v = cam.view()
    if (r.x < v.x || r.y < v.y || r.x + w > v.x + v.w || r.y + h > v.y + v.h) cam.fly({ x: Math.min(r.x, from.x), y: Math.min(r.y, from.y), w: Math.max(r.x + w, from.x + from.w) - Math.min(r.x, from.x), h: Math.max(r.y + h, from.y + from.h) - Math.min(r.y, from.y) }, 120, cam.k)
    return add(item, { op: 'arrow', arrow: { ...only(brush('arrow'), 'arrow'), from: from.id, to: item.id } })
  }
  /** A worker beside what it works from, or where you are looking. */
  const addWorker = (from: Item[] = [], at?: P) => {
    const box = bounds(from)
    const size = { w: 300, h: 130 }
    const p = at ?? (box ? { x: box.x + box.w + 100, y: box.y + box.h / 2 - size.h / 2 } : middle(size))
    const id = nameFor('worker', taken())
    const item = { type: 'shape' as const, shape: 'round' as const, clean: true, font: 'clean' as const, fill: 'none' as const, card: true, job: {}, id, title: '', text: '', x: Math.round(p.x), y: Math.round(p.y), ...size }
    setPop(null)
    const v = cam.view()
    const both = bounds([item, ...from.slice(0, 1)])!
    if (item.x < v.x || item.y < v.y || item.x + size.w > v.x + v.w || item.y + size.h > v.y + v.h) cam.fly(both, 120, cam.k)
    return add(item, ...from.slice(0, 12).map((i): Op => ({ op: 'arrow', arrow: { from: i.id, to: id } })))
  }
  const seeThread = (id: string) => (setChat(id), setDock(true))
  const middle = (size = { w: 600, h: 400 }) => {
    const v = cam.view()
    return { x: Math.round(v.x + v.w / 2 - size.w / 2), y: Math.round(v.y + v.h / 2 - size.h / 2) }
  }
  const addLink = async (url: string, p = middle({ w: 420, h: 330 })) => {
    setPop(null)
    setBusy('Adding the link…')
    const r = await post<{ ids: string[] }>('link', { ...where, url, at: p })
    setBusy('')
    if (!r) return
    setSel(r.ids)
    const i = await new Promise<Item | undefined>((f) => setTimeout(() => f(find(r.ids[0])), 60))
    const v = cam.view()
    if (i && (i.x < v.x || i.y < v.y || i.x + i.w > v.x + v.w || i.y + i.h > v.y + v.h)) fit(r.ids)
  }
  /** Cells from anywhere, as a table. */
  const addTable = async (grid: string[][], at: P, title = '') => {
    const id = nameFor(title ? title.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').slice(0, 30) : 'table', taken())
    if (await run({ op: 'add', item: { ...tableItem(grid, at), id, title }, free: true })) setSel([id])
    return id
  }
  const newTable = () => {
    setPop(null)
    const t = tableItem(NEW, { x: middle({ w: 0, h: 0 }).x, y: middle({ w: 0, h: 0 }).y })
    void add({ title: '', ...t, id: nameFor('table', taken()) } as Item)
  }
  /** A frame beside the table that draws it, with an arrow between, so it follows as people type. */
  const makeChart = async (i: Item) => {
    const made = chart(i)
    if (!made) return say('Add a column of numbers first, then make the chart.')
    leave()
    const id = nameFor('chart', taken())
    const size = { w: 560, h: 360 }
    if (!(await run({ op: 'add', item: { type: 'html', id, title: made.title, x: i.x + i.w + 120, y: i.y, ...size, auto: false }, html: made.html, free: true }, { op: 'arrow', arrow: { from: i.id, to: id } }))) return
    setSel([id])
    setTimeout(() => fit([i.id, id]), 80)
  }
  const copyTable = (i: Item, as: 'text' | 'markdown') => {
    const t = readTable(i)
    navigator.clipboard.writeText(as === 'text' ? tsv([t.head, ...t.rows]) : markdown(t)).then(() => say('Copied.'), () => say('Could not copy it.'))
  }
  const addFiles = async (files: File[], p = middle()) => {
    setPop(null)
    const ids: string[] = []
    const { sent, rest } = await openSent(files)
    for (const f of rest) {
      // A small list of cells becomes a table to work in. A big one stays a file.
      const grid = /\.(csv|tsv)$/i.test(f.name) && f.size <= 240_000 ? fromFile(f.name, await f.text()) : null
      if (grid) {
        const t = tableItem(grid, p)
        ids.push(await addTable(grid, p, f.name.replace(/\.\w+$/, '')))
        p = { x: p.x + t.w! + 60, y: p.y }
        continue
      }
      setBusy(`Adding ${f.name}…`)
      const size = await sizeOf(f)
      ids.push(...(await upload(where, f, p, size)))
      p = { x: p.x + (size?.w ?? 760) + 60, y: p.y }
    }
    setBusy('')
    if (sent) return refresh(), void (location.hash = `${sent.project}/${sent.canvas}`), []
    if (!ids.length) return ids
    setSel(ids)
    setTimeout(() => fit(ids), 80)
    return ids
  }
  const addFrame = async (w: number, h: number, title: string) => {
    setPop(null)
    const html = `<style>\n  main { height: 100vh; display: grid; place-content: center; padding: 6%; }\n  h1 { font-size: ${Math.round(Math.min(w, h) / 9)}px; }\n</style>\n<main>\n  <h1>${title}</h1>\n</main>`
    const r = await run({ op: 'add', item: { type: 'html', title, w, h, ...middle({ w, h }) }, html, free: true })
    if (r) setSel(r.ids), setTimeout(() => fit(r.ids), 60)
  }

  // ---------- copy and paste ----------

  const gather = (ids: string[]): Clip => {
    const items = all.filter((i) => ids.includes(i.id))
    const has = (e: End) => typeof e !== 'string' || ids.includes(e)
    return { where, items, arrows: doc!.arrows.filter((a) => has(a.from) && has(a.to) && (ids.includes(a.id) || (typeof a.from === 'string' && typeof a.to === 'string'))), html: {}, text: items.map((i) => (i.type === 'table' ? tsv([readTable(i).head, ...readTable(i).rows]) : i.text || i.src || i.title)).filter(Boolean).join('\n').trim() }
  }
  const sources = async (c: Clip) => {
    await Promise.all(c.items.filter((i) => i.type === 'html' && c.html[i.id] === undefined).map(async (i) => (c.html[i.id] = (await post<{ html: string }>('source', { ...c.where, id: i.id }, true))?.html ?? '')))
    return c
  }
  const insert = async (c: Clip, shift: P) => {
    await sources(c)
    const used = taken()
    const ids = new Map<string, string>()
    const groups = new Map<string, string>()
    const list: Op[] = []
    for (const i of c.items) {
      const place = { x: i.x + shift.x, y: i.y + shift.y }
      if (i.src && !/^https?:/.test(i.src) && c.where.project !== where.project) {
        // The file lives in another project, so it has to come along.
        const blob = await fetch(`/files/${c.where.project}/${encodeURIComponent(i.src)}`).then((r) => r.blob())
        const [id] = await upload(where, new File([blob], i.src), place, { w: i.w, h: i.h })
        if (id) ids.set(i.id, id), used.add(id)
        continue
      }
      const id = nameFor(i.id.replace(/-\d+$/, ''), used)
      ids.set(i.id, id)
      if (i.group && !groups.has(i.group)) groups.set(i.group, `g${Date.now().toString(36)}${groups.size}`)
      list.push({ op: 'add', item: { ...i, ...place, id, inner: c.where.project === where.project ? i.inner : undefined, group: i.group && groups.get(i.group) }, html: c.html[i.id] })
    }
    // A copy on a stress wall follows its original to its new name, and nothing on another canvas.
    for (const o of list) if (o.op === 'add' && o.item.stress) o.item.stress = { ...o.item.stress, of: ids.get(o.item.stress.of) ?? (c.where.project === where.project && c.where.canvas === where.canvas ? o.item.stress.of : '') }
    // The order of its steps goes along, by the new ids.
    for (const o of list) if (o.op === 'add' && o.item.beats) o.item.beats = o.item.beats.map((l) => l.flatMap((x) => ids.get(x) ?? []))
    const end = (e: End): End => (typeof e === 'string' ? ids.get(e)! : { x: e.x + shift.x, y: e.y + shift.y })
    const lines: string[] = []
    for (const { id: _, ...a } of c.arrows) lines.push(nameFor('arrow', used)), list.push({ op: 'arrow', arrow: { ...a, id: lines.at(-1), from: end(a.from), to: end(a.to) } })
    if (list.length && !(await run(...list))) return
    setSel([...ids.values(), ...(ids.size ? [] : lines)])
  }
  const duplicate = (ids = sel) => {
    const c = gather(ids)
    const b = bounds(c.items)
    return insert(c, b && c.items.some((i) => !DRAWN.has(i.type)) ? { x: b.w + 60, y: 0 } : { x: 32, y: 32 })
  }
  const pasteClip = (at?: P) => {
    if (!clip) return
    const b = bounds(clip.items)
    if (!b) return void insert(clip, { x: 32, y: 32 })
    const v = cam.view()
    const near = clip.where.project === where.project && clip.where.canvas === where.canvas && b.x < v.x + v.w && b.x + b.w > v.x && b.y < v.y + v.h && b.y + b.h > v.y
    const to = at ?? (near ? null : middle(b))
    const shift = to ? { x: Math.round(to.x - b.x), y: Math.round(to.y - b.y) } : { x: 32, y: 32 }
    insert(clip, shift)
    clip = { ...clip, where, items: clip.items.map((i) => ({ ...i, x: i.x + shift.x, y: i.y + shift.y })) }
  }
  const copy = (cut = false) => {
    if (!sel.length) return
    clip = gather(sel)
    const ids = sel
    sources(clip).then(() => { if (cut) run({ op: 'del', ids }) })
  }
  const clipRef = useRef((_: ClipboardEvent) => {})
  clipRef.current = (e) => {
    if (page || (e.target as Element).closest?.('input, textarea, [contenteditable]') || step !== null || planning || PACK || made !== null || dialog) return
    if (e.type !== 'paste') {
      if (!sel.length || getSelection()?.toString()) return
      copy(e.type === 'cut')
      e.preventDefault()
      e.clipboardData?.setData('text/plain', clip!.text || ' ')
      return e.clipboardData?.setData('application/x-skitter', '1')
    }
    const files = [...(e.clipboardData?.files ?? [])]
    if (files.length) return e.preventDefault(), void addFiles(files)
    const text = e.clipboardData?.getData('text/plain').trim()
    if (clip && (e.clipboardData?.types.includes('application/x-skitter') || (text && text === clip.text.trim()))) return e.preventDefault(), pasteClip()
    if (!text) return
    e.preventDefault()
    const mermaid = mermaidKind(text)
    const cells = pasted(e.clipboardData!.getData('text/plain'))
    if (cells) void addTable(cells, middle({ w: 0, h: 0 }))
    else if (/^https?:\/\/\S+$/i.test(text) || /^<iframe[^>]+src=/i.test(text)) addLink(text)
    else if (mermaid) void pasteMermaid(text, mermaid)
    else pasteNote(text)
  }
  const pasteNote = (text: string, md = true) => run({ op: 'add', item: { ...only(brush('note'), 'note'), type: 'note', text, ...(md && { md }), auto: true, w: text.length > 12000 ? 1200 : text.length > 4000 ? 800 : text.length > 300 ? 480 : 260, ...middle({ w: 260, h: 180 }) } })
  /** A flowchart comes in as shapes and arrows. What cannot is kept as a note, with a word about why. */
  const pasteMermaid = async (text: string, kind: 'flowchart' | 'other') => {
    const keep = (why: string) => (pasteNote(text, false), say(`${why} Kept as a note.`))
    if (kind === 'other') return keep('Only flowcharts can be turned into shapes.')
    const r = await post<{ ids: string[]; box: Rect }>('mermaid', { ...where, text, at: middle({ w: 0, h: 0 }) }, keep)
    if (!r) return
    setSel(r.ids)
    const v = cam.view()
    if (r.box.w > v.w || r.box.h > v.h) cam.fly(r.box, 56, 1)
  }
  const copyMermaid = () => {
    const text = toMermaid(all.filter((i) => sel.includes(i.id) || (i.type === 'shape' && all.some((s) => s.type === 'section' && sel.includes(s.id) && holds(s, i)))), doc!.arrows)
    navigator.clipboard.writeText(text).then(() => say('Copied as Mermaid.'), () => say('Could not copy it.'))
  }
  /** A picture of what is selected, or of everything. clear: with nothing behind it. */
  const asPicture = async (how: 'copy' | 'save', clear = false) => {
    const ids = sel.join()
    const q = new URLSearchParams({ project: where.project, canvas: where.canvas, ids, ...(isDark() && { dark: '1' }), ...(clear && { clear: '1' }) })
    say('Taking the picture')
    const png = fetch(`/api/picture?${q}`).then(async (r) => (r.ok ? r.blob() : Promise.reject(new Error((await r.json()).error))))
    // Safari only lets a page copy right after a click, so it gets the promise and not the picture.
    const done = how === 'copy' ? Promise.all([png, navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])])
      : png.then((blob) => {
          const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${one ? nameOf(one).replace(/[^\p{L}\p{N}\p{M} _-]+/gu, '').trim().slice(0, 60) || home : home}.png` })
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
        })
    await done.then(
      () => say(how === 'copy' ? 'Copied. Paste it in a message or document.' : 'Saved as a picture.', clear ? undefined : { name: 'See-through instead', run: () => void asPicture(how, true) }),
      async (e) => say(await png.then(() => (how === 'copy' ? 'This browser does not let Skitter copy pictures. Save it instead.' : 'Could not save it.'), () => String(e.message))),
    )
  }
  useEffect(() => {
    const on = (e: ClipboardEvent) => clipRef.current(e)
    for (const t of ['copy', 'cut', 'paste'] as const) addEventListener(t, on)
    return () => (['copy', 'cut', 'paste'] as const).forEach((t) => removeEventListener(t, on))
  }, [])
  // On Linux the middle button also pastes the words marked last, in any program. Here it moves the canvas.
  useEffect(() => {
    let until = 0
    const press = (e: MouseEvent) => {
      if (e.button !== 1 || !stage.current?.contains(e.target as Node) || (e.target as Element).closest('.ui, input, textarea, [contenteditable]')) return
      e.preventDefault() // no scrolling by itself on Windows either
      until = e.type === 'mousedown' ? Infinity : performance.now() + 400
    }
    const key = () => void (until = 0)
    const paste = (e: ClipboardEvent) => { if (performance.now() < until) (until = 0), e.preventDefault(), e.stopImmediatePropagation() }
    const lost = () => void (until &&= performance.now() + 400) // let go outside the window
    for (const t of ['mousedown', 'mouseup', 'auxclick'] as const) addEventListener(t, press, true)
    addEventListener('mouseup', lost, true), addEventListener('keydown', key, true), addEventListener('paste', paste, true)
    return () => {
      for (const t of ['mousedown', 'mouseup', 'auxclick'] as const) removeEventListener(t, press, true)
      removeEventListener('mouseup', lost, true), removeEventListener('keydown', key, true), removeEventListener('paste', paste, true)
    }
  }, [])

  // ---------- changing things ----------

  const remove = async (ids = sel) => {
    if (!ids.length) return
    // Links from things that go too are not worth a word.
    const lost = ids.flatMap((id) => (back[id] ?? []).filter((r) => !(r.project === where.project && r.canvas === where.canvas && ids.includes(r.id!)))).length
    const r = await run({ op: 'del', ids })
    if (r && lost) say(`Deleted. ${lost === 1 ? '1 link leads' : `${lost} links lead`} nowhere now.`, { name: 'Undo', run: () => void post('undo', { ...where, rev: r.rev }) })
  }
  /** What was drawn for these screens goes, and the screens stay. */
  const unsketch = async (screens: string[]) => {
    const ids = all.filter((i) => i.sketch && screens.includes(i.sketch)).map((i) => i.id)
    const r = ids.length ? await run({ op: 'del', ids }) : null
    if (r) say('Sketch removed.', { name: 'Undo', run: () => void post('undo', { ...where, rev: r.rev }) })
  }
  const group = () => run(...sel.filter(find).map((id): Op => ({ op: 'set', id, props: { group: `g${Date.now().toString(36)}` } })))
  const ungroup = () => run(...all.filter((i) => sel.includes(i.id) && i.group).map((i): Op => ({ op: 'set', id: i.id, props: { group: null as unknown as undefined } })))
  const linked = () => doc!.arrows.some((a) => sel.includes(a.from as string) && sel.includes(a.to as string))
  const tidy = () => {
    const list = all.filter((i) => sel.includes(i.id)).toSorted((a, b) => a.y - b.y || a.x - b.x)
    const b = bounds(list)!
    run({ op: 'arrange', ids: list.map((i) => i.id), as: linked() ? (b.w >= b.h ? 'flow-right' : 'flow-down') : 'grid' })
  }
  const picked = () => all.filter((i) => sel.includes(i.id))
  const align = (f: (i: Item, b: Rect) => Partial<Item>) => {
    const list = picked()
    const b = bounds(list)!
    run(...list.map((i): Op => ({ op: 'set', id: i.id, props: f(i, b) })))
  }
  const even = (axis: 'x' | 'y') => {
    const list = picked()
    if (list.length < 3) return
    const at = spread(list, axis)
    run(...list.map((i, n): Op => ({ op: 'set', id: i.id, props: { [axis]: at[n] } })))
  }
  const setLook = (p: Look) => {
    const kinds = sel.length ? chosenKinds : new Set([toolKind ?? 'shape'])
    for (const k of kinds) if (KNOWS[k]) brushes[k] = { ...brushes[k], ...only(p, k) }
    localStorage.setItem('skitter-brush', JSON.stringify(brushes))
    if (p.shape && !sel.length) setKind(p.shape)
    const list: Op[] = []
    for (const i of all) if (sel.includes(i.id) && KNOWS[i.type] && Object.keys(only(p, i.type)).length) list.push({ op: 'set', id: i.id, props: only(p, i.type) })
    for (const a of doc!.arrows) if (sel.includes(a.id) && Object.keys(only(p, 'arrow')).length) list.push({ op: 'set-arrow', id: a.id, props: only(p, 'arrow') })
    if (list.length) run(...list)
    redraw((n) => n + 1)
  }

  // ---------- pointer ----------

  /** Holding the right button, or the side button of a pen, moves the canvas. Without moving it opens the menu, on release on every system. */
  const right = useRef(false)
  const rightDown = (e: React.PointerEvent, target: Element) => {
    right.current = false
    if (target.closest('.ui, .inside, [contenteditable], .tbl.editing') || step !== null) return
    right.current = true
    cam.stop()
    setPop(null), setMenu(null)
    touched.current = Date.now()
    stage.current?.classList.add('panning')
    const over = () => {
      removeEventListener('pointerup', over, true), removeEventListener('pointercancel', over, true)
      if (!space.current) stage.current?.classList.remove('panning')
      // Windows asks for its menu just after this.
      setTimeout(() => (right.current = false), 60)
    }
    addEventListener('pointerup', over, true), addEventListener('pointercancel', over, true)
    const { pan } = drags(cam, hand, { doc, all, tool, kind, find, itemAt, withGroup, fresh: (want) => nameFor(want, taken()), shapeItem, add, run, setSel, setTool })
    hand.follow(e, pan(), () => openMenu(document.elementFromPoint(e.clientX, e.clientY) ?? target, { x: e.clientX, y: e.clientY }))
  }
  const down = (e: React.PointerEvent) => {
    const target = e.target as Element
    // Something in use takes its own clicks. Its name still drags it.
    const name = target.closest('.tag:not([contenteditable])')
    if (e.button === 2) return rightDown(e, target)
    // The pen is down, so this is the hand that holds it.
    if (e.pointerType === 'touch' && hand.pen.current.down) return
    if (target.closest('.ui, [data-dive], [contenteditable], .tbl.editing') || (target.closest('.inside') && !(name && inside?.mode === 'use')) || step !== null) return
    cam.stop()
    if (inside) leave()
    setDraft(null)
    const mark = marks.find((m) => m.id === target.closest<HTMLElement>('[data-mark]')?.dataset.mark)
    setPop(null)
    setPart(null)
    touched.current = Date.now()
    const start = { x: e.clientX, y: e.clientY }
    const w0 = cam.toWorld(start.x, start.y)
    const id = target.closest<HTMLElement>('[data-id]')?.dataset.id
    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset.handle
    const dot = target.closest<HTMLElement>('[data-dot]')?.dataset
    const tip = target.closest<HTMLElement>('[data-tip-of]')?.dataset
    const { pan, zoom, drawBox, drawInk, erase, drawWire, resize, slide, marquee } = drags(cam, hand, { doc, all, tool, kind, find, itemAt, withGroup, fresh: (want) => nameFor(want, taken()), shapeItem, add, run, setSel, setTool })
    let click = () => {}
    let g: Drag
    const finger = e.pointerType === 'touch'
    if (planning) {
      const stop = target.closest<HTMLElement>('[data-stop]')?.dataset.stop
      g = pan()
      const piece = target.closest<HTMLElement>('[data-piece]')?.dataset.piece
      click = () => piece ? bring(piece) : stop && (deck.some((s) => s.id === stop) ? setPlan(stop) : include(stop, true))
    } else if (PACK || made !== null) {
      // A sent canvas is to look at and play with, not to change.
      g = pan()
      const item = id ? find(id) : undefined
      const link = document.elementsFromPoint(start.x, start.y).find((x) => x.matches('[data-wl], [data-href]') && x.closest('[data-id]')?.getAttribute('data-id') === id) as HTMLElement | undefined
      click = () => {
        if (link) link.dataset.wl ? void follow_(link.dataset.wl) : openWeb(link.dataset.href!)
        else if (item && made === null && !DRAWN.has(item.type)) item.w * cam.k >= USABLE ? enter(item, 'use') : cam.fly(item, 84, 3)
      }
    } else if (space.current && (e.ctrlKey || e.metaKey)) g = zoom(start)
    else if (tool === 'hand' || space.current || e.button === 1) g = pan()
    // The other end of a pen rubs out.
    else if (e.button === 5) g = erase(w0)
    // Next to a pen, fingers only move the canvas.
    else if (finger && hand.pen.current.seen && tool !== 'select') g = pan()
    else if (mark) {
      g = moveMark(mark, w0)
      click = () => setDraft({ ...mark, text: mark.text ?? '' })
    } else if (tool === 'mark') g = markAt(w0, id && !find(id) ? id : undefined)
    else if (dot) {
      const from = find(dot.of!)!
      const side = dot.dot as Side
      const line = brush('arrow').line
      g = drawWire({ from: from.id, to: w0, fromSide: side, line }, 'to')
      click = () => void next(from, side)
    } else if (tip) {
      const a = doc!.arrows.find((x) => x.id === tip.tipOf)!
      g = drawWire({ ...a }, tip.end as 'from' | 'to', a.id)
    } else if (handle) g = resize(handle, w0, all.filter((i) => sel.includes(i.id)))
    else if (tool === 'pen') g = drawInk(w0, e)
    else if (tool === 'eraser') g = erase(w0)
    else if (tool === 'arrow' || tool === 'line') {
      const from = e.altKey ? undefined : itemAt(w0, 10)
      g = drawWire({ from: from?.id ?? { x: Math.round(w0.x), y: Math.round(w0.y) }, to: w0, line: tool === 'line' ? 'straight' : brush('arrow').line, end: tool === 'line' ? 'none' : brush('arrow').end }, 'to')
    } else if (tool === 'text') g = { up: (p) => (setTool('select'), void addText(p)) }
    else if (tool !== 'select') g = drawBox(w0)
    else if (id) {
      const family = withGroup([id])
      const has = sel.includes(id)
      const now = e.shiftKey ? (has ? sel.filter((s) => !family.includes(s)) : [...sel, ...family]) : has ? sel : family
      // A finger moves the canvas. It moves a thing only when that is selected already.
      if (finger && !has) (g = pan()), (click = () => setSel(now))
      else setSel(now), (g = slide(w0, now))
      // One click on a page, video or document puts it to use, once it is big enough on screen to work with.
      const item = find(id)
      const link = !e.shiftKey && document.elementsFromPoint(start.x, start.y).find((x) => x.matches('[data-wl], [data-href], [data-task], [data-tag], [data-open]') && x.closest('[data-id]')?.getAttribute('data-id') === id) as HTMLElement | undefined
      const use = !name && !e.shiftKey && family.length === 1 && item && !DRAWN.has(item.type) && item.type !== 'image'
      const alone = has && sel.length === 1
      // Too small to work with: the first click selects it, the next goes closer.
      if (!e.shiftKey && (has || (use && (!finger || item.w * cam.k >= USABLE)))) click = () => (use && item.w * cam.k >= USABLE ? enter(item, 'use') : use && alone ? (cam.fly(item, 84, 3), enter(item, 'use')) : setSel(family))
      // A card is picked first, like a page. The next click goes where it leads.
      const cardTo = item?.card && item.type !== 'shape' ? lone(item.text) : undefined
      if (cardTo && alone && !e.shiftKey) click = () => void follow_(cardTo, id)
      // A table is typed in from the first click. Dragging it still moves it.
      if (item?.type === 'table' && !e.shiftKey && !name && family.length === 1) click = () => (aimCell(start.x, start.y), enter(item, 'edit'))
      if (link) click = () => act(link, id)
    } else {
      g = finger ? pan() : marquee(w0, e.shiftKey ? sel : [])
      if (!e.shiftKey) setSel([])
    }

    hand.follow(e, g, click)
  }
  const addText = (p: P) => {
    const look = only(brush('text'), 'text')
    const size = look.size ?? 32
    return add({ ...look, size, type: 'text', id: nameFor('text', taken()), title: '', text: '', x: Math.round(p.x), y: Math.round(p.y - size * 0.6), w: 40, h: Math.round(size * 1.2) })
  }

  const double = (e: React.MouseEvent) => {
    // The pointer was captured by the stage, so look up what is really there.
    const t = document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element)
    if (t.closest('.ui, .inside, .pin, [data-dot], [data-dive], [data-task], [data-tag], [data-open], [contenteditable], .tbl.editing') || step !== null || planning || PACK || made !== null || tool !== 'select') return
    const id = t.closest<HTMLElement>('[data-id]')?.dataset.id
    if (!id) return void addText(cam.toWorld(e.clientX, e.clientY))
    const item = find(id)
    if (item?.card && item.type !== 'shape' && lone(item.text)) return // its second click followed the link
    if (item) openItem(item)
    else setSel([id]), setInside({ id, mode: 'edit' })
  }

  // ---------- presenting ----------

  const whole = useMemo(() => stopsOf(all, doc?.arrows ?? [], screen), [all, doc?.arrows, screen])
  const [show, setShow] = useState<Show>({ what: 'talk' })
  const dropped = (id: string) => find(id)?.skip === true
  const deck = useMemo(() => cast(whole, show, dropped), [whole, show])
  const stopAt = (a: At | null) => seenAt(deck, a)
  const building = sorting && planning ? deck.find((s) => s.id === sorting.id && s.first) : undefined
  // Where the talk is heading. Keys can come faster than the page draws.
  const goal = useRef<At | null>(null)
  const land = (s: Shown, now: boolean) => {
    cam.measure()
    cam.inset = { l: 0, t: headed(s) ? 64 : 0, r: 0, b: 0 }
    cam.fly(s.r, Math.min(s.pad, innerWidth * 0.05), s.max, now)
  }
  const go = (n: number, m = -1) => {
    if (!deck.length) return
    n = Math.max(0, Math.min(deck.length - 1, n))
    const was = goal.current
    const next = { id: deck[n].id, n, m, on: was?.n === n && (m === was.m + 1 || (m === was.m && was.on)) }
    // From the overview it flies in, so people see which part of the canvas this is.
    const near = goal.current?.n === n || (!goal.current && planning)
    goal.current = next
    const s = stopAt(next)!
    const show = () => (setInside(null), setSel([]), setVeil(null), setPlan(null), setSorting(null), setAt(next))
    // Closer looks travel, so people see where they are. Another stop takes over from this one at once, with no empty canvas in between.
    if (near) {
      const still = JSON.stringify(stopAt(was)?.r) === JSON.stringify(s.r) && !!s.beat
      return show(), void (still || requestAnimationFrame(() => goal.current === next && land(s, false)))
    }
    crossfade(() => {
      if (goal.current !== next) return
      flushSync(show)
      land(s, true)
    })
  }
  const quit = async () => {
    const last = stopAt(live.current.at)
    goal.current = null
    setInside(null)
    setAt(null)
    setStops(false)
    setVeil(null)
    setShow({ what: 'talk' })
    sessionStorage.removeItem('skitter-book')
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
    // Back to work where you stopped, not at the far overview.
    requestAnimationFrame(() => (cam.measure(), last ? cam.fly(last.r, 72, 1.25) : fit()))
  }
  const stepKey = (key: string) => {
    const a = goal.current
    if (!a) return
    if (/^\d$/.test(key)) return setTyped((t) => (t + key).slice(-3))
    setTyped('')
    if (/^[b.]$/i.test(key)) return setVeil((v) => (v ? null : 'black'))
    if (key.toLowerCase() === 'g') return setStops((on) => !on)
    if (key === 'Enter' && typed) return go(+typed - 1)
    if (key === 'Enter' && stops) return setStops(false)
    const to = walk(deck, a, key)
    // The first key after a dark screen brings the slide back.
    if (veil && (veil === 'black' || to !== 'end')) return setVeil(null)
    // In a book the next chapter follows.
    if (to === 'end' && book.next && sessionStorage.getItem('skitter-book')) return void (location.hash = `${where.project}/${book.next}`)
    if (to === 'end') setVeil('end'), setStops(false)
    else if (to) go(...to)
  }
  /** The canvas itself becomes the plan: what is in the talk, and the way through it. The second press starts. */
  const [fitted, setFitted] = useState(0)
  const before = useRef<{ x: number; y: number; k: number } | null>(null)
  const offer = useRef(choices([], [], () => false))
  const present = () => {
    if (!whole.length) return
    leave()
    if (PACK) return void begin(0)
    setPop(null), setDraft(null), setSeeking(false), setLinksOn(false), setTool('select')
    offer.current = choices(whole, sel, dropped, localStorage.getItem(`skitter-present:${spot}`))
    before.current = { x: cam.x, y: cam.y, k: cam.k }
    setShow(offer.current.now)
    const first = cast(whole, offer.current.now, dropped).find((s) => shows(s, sel))
    setPlan(first && offer.current.now.what !== 'pick' && sel.length === 1 ? first.id : '')
  }
  const cancel = () => (setPlan(null), setSorting(null), setShow({ what: 'talk' }), requestAnimationFrame(() => before.current && cam.to(before.current)))
  const from = Math.max(0, deck.findIndex((s) => s.id === plan))
  const begin = async (n = from) => {
    if (!deck.length) return
    if (show.what !== 'pick') localStorage.setItem(`skitter-present:${spot}`, show.what)
    // What was selected may be a part that is looked at up close.
    const m = sel.length === 1 && deck[n].id === plan && !deck[n].ids.includes(sel[0]) ? deck[n].more.findIndex((d) => d.ids.includes(sel[0])) : -1
    await document.documentElement.requestFullscreen?.().catch(() => {})
    setScreen({ w: innerWidth, h: innerHeight })
    requestAnimationFrame(() => goRef.current(n, m))
  }
  const goRef = useRef(go)
  goRef.current = go
  const beginRef = useRef(begin)
  beginRef.current = begin
  useEffect(() => {
    if (!ready || !sessionStorage.getItem('skitter-book')) return
    const t = setTimeout(() => void beginRef.current(0), 250)
    return () => clearTimeout(t)
  }, [ready])
  useEffect(() => {
    if (!planning) return
    const all = () => { const r = building ? building.r : bounds((deck.length ? deck : whole).map((s) => s.r)); if (r) cam.measure(), cam.fly(r, small ? 20 : 44, 1) }
    const id = requestAnimationFrame(all)
    addEventListener('resize', all)
    return () => (cancelAnimationFrame(id), removeEventListener('resize', all))
  }, [planning, show.what, fitted, !!building])
  // A stop that was put in should be seen.
  useEffect(() => {
    if (planning && !sorting && !deck.every((s) => holds(cam.view(), s.r))) setFitted((n) => n + 1)
  }, [deck.length])
  const none = null as unknown as undefined
  /** In or out of the talk. What was only picked for now stays only for now. */
  const include = (id: string, on: boolean) => {
    const s = whole.find((x) => x.id === id)!
    if (show.what !== 'pick') return void run({ op: 'set', id, props: { skip: !on || (show.what === 'talk' ? false : none) } })
    setShow({ what: 'pick', ids: on ? [...show.ids!, id] : show.ids!.filter((x) => !shows(s, [x])) })
  }
  /** Before another stop, or to the end. */
  const reorder = (id: string, before?: string) => {
    const ids = whole.map((s) => s.id).filter((x) => x !== id)
    const last = deck.findLast((s) => s.id !== id)
    ids.splice(before ? ids.indexOf(before) : last ? ids.indexOf(last.id) + 1 : 0, 0, id)
    if (ids.some((x, n) => x !== whole[n].id)) run(...ids.map((id, n): Op => ({ op: 'set', id, props: { turn: n + 1 } })))
  }
  // ---------- step by step ----------
  const parted = useMemo(() => (building ? inStop(building, all) : []), [building, all])
  const beats = useMemo(() => (building ? beatsOf(parted, doc?.arrows ?? [], find(building.id)?.beats) : []), [parted, building, doc?.arrows])
  const now = Math.min(sorting?.n ?? 0, beats.length - 1)
  const setBeats = (list: string[][] | undefined, id = building!.id) => run({ op: 'set', id, props: { beats: list ?? none } })
  /** Turns it on, and shows the order to look at and change. */
  const openSteps = (id: string) => {
    if (!deck.find((s) => s.id === id)?.first) setBeats([], id)
    setPlan(id), setSorting({ id, n: 0 })
  }
  const closeSteps = () => (setSorting(null), setFitted((n) => n + 1))
  const arrangeBeats = (list: string[][], then: string) => {
    const solid = new Set(pieces(parted).map((i) => i.id))
    const next = list.map((ids) => ids.filter((id) => solid.has(id))).filter((ids) => ids.length)
    // One step would be no steps.
    if (next.length < 2) return
    setBeats(next)
    setSorting({ id: building!.id, n: Math.max(0, beatsOf(parted, doc!.arrows, next).findIndex((ids) => ids.includes(then))) })
  }
  /** Into the chosen step, or out of it into one of its own. A section brings what is in it. */
  const bring = (id: string) => {
    const ids = withInner(parted, id)
    const out = beats[now].includes(id)
    const left = beats.map((l) => l.filter((x) => !ids.includes(x)))
    arrangeBeats(out ? left.toSpliced(now + 1, 0, ids) : left.map((l, n) => (n === now ? [...l, ...ids] : l)), id)
  }
  const moveBeat = (from: number, to: number) => arrangeBeats(to > from ? beats.toSpliced(to, 0, beats[from]).toSpliced(from, 1) : beats.toSpliced(from, 1).toSpliced(to, 0, beats[from]), lead(from))
  const lead = (n: number) => pieces(parted).find((i) => i.type !== 'section' && beats[n].includes(i.id))?.id ?? beats[n][0]
  const joinBeat = (n: number) => n > 0 && arrangeBeats(beats.map((l, k) => (k === n - 1 ? [...l, ...beats[n]] : l)).toSpliced(n, 1), lead(n - 1))
  const stepsKey = (e: KeyboardEvent) => {
    const el = (e.target as Element).closest?.('button')
    if (e.key === 'Enter' && !el?.matches('.icon, footer button')) return e.preventDefault(), closeSteps()
    const n = ({ ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: beats.length - 1 } as Record<string, number>)[e.key]
    if (n !== undefined) {
      e.preventDefault()
      if (!beats[n]) return
      return e.shiftKey && Math.abs(n - now) === 1 ? moveBeat(now, n > now ? n + 1 : n) : setSorting({ id: building!.id, n })
    }
    if (/^(Delete|Backspace)$/.test(e.key)) e.preventDefault(), joinBeat(now)
  }
  const planKey = (e: KeyboardEvent) => {
    if (building) return stepsKey(e)
    const el = (e.target as Element).closest?.('button')
    if (e.key.toLowerCase() === 's' && deck[from] && builds(deck[from], all)) return e.preventDefault(), openSteps(deck[from].id)
    if (e.key === 'Enter' && !el?.matches('.icon, .link')) return e.preventDefault(), void begin()
    if (e.shiftKey && e.code === 'KeyP') return e.preventDefault(), void begin()
    const n = ({ ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: deck.length - 1 } as Record<string, number>)[e.key]
    if (n !== undefined) {
      e.preventDefault()
      if (!deck[n]) return
      if (e.shiftKey && Math.abs(n - from) === 1) return setPlan(deck[from].id), reorder(deck[from].id, deck[n > from ? n + 1 : n]?.id)
      return setPlan(deck[n].id)
    }
    if (/^(Delete|Backspace)$/.test(e.key) && deck[from]) e.preventDefault(), setPlan(deck[from + 1]?.id ?? ''), include(deck[from].id, false)
  }
  const talk = useRef({ stepKey, escape: () => {}, refit: () => {}, full: () => {} })
  talk.current = {
    stepKey,
    escape: () => (stops ? setStops(false) : veil === 'black' ? setVeil(null) : void quit()),
    refit: () => (setScreen({ w: innerWidth, h: innerHeight }), requestAnimationFrame(() => { const s = stopAt(live.current.at); if (s) land(s, true) })),
    // Esc closes the list first. The browser has left full screen by then, but the talk goes on.
    full: () => !document.fullscreenElement && (stops ? setStops(false) : void quit()),
  }
  // A click on a slide leaves the keys in its frame. The next slide takes them back.
  useEffect(() => {
    const f = document.activeElement
    if (f instanceof HTMLIFrameElement && !f.closest('.showing, .inside')) f.blur(), stage.current?.focus({ preventScroll: true })
  }, [at])
  useEffect(() => {
    if (step === null) return
    const [refit, full] = [() => talk.current.refit(), () => talk.current.full()]
    addEventListener('resize', refit)
    document.addEventListener('fullscreenchange', full)
    // Without the keys a clicker does nothing. Players, posts and documents give them back at once, a page when the pointer leaves it, so you can type in it.
    const taken = () => void setTimeout(() => release((i) => plays(i) || /^(x|linkedin|docx)$/.test(i.type)))
    const left = (e: PointerEvent) => document.activeElement !== document.body && document.activeElement !== e.target && release()
    addEventListener('blur', taken)
    addEventListener('pointermove', left)
    // The screen does not go to sleep in the middle of a talk.
    let lock: { release: () => void } | undefined
    const wake = () => void navigator.wakeLock?.request('screen').then((l) => (lock = l), () => {})
    const back = () => document.hidden || wake()
    wake()
    document.addEventListener('visibilitychange', back)
    return () => (lock?.release(), removeEventListener('blur', taken), removeEventListener('pointermove', left), removeEventListener('resize', refit), document.removeEventListener('fullscreenchange', full), document.removeEventListener('visibilitychange', back))
  }, [step === null])
  // An agent may add, move or remove slides during the talk. Stay on the one being shown.
  const framed = JSON.stringify(stopAt(at)?.r)
  const was = useRef(framed)
  useEffect(() => {
    if (!at) return
    const n = deck.findIndex((s) => s.id === at.id)
    if (!deck.length) void quit()
    else if (n !== at.n || at.m >= deck[n].more.length) go(n < 0 ? at.n : n, n < 0 ? -1 : Math.min(at.m, deck[n].more.length - 1))
    else if (was.current !== framed) go(at.n, at.m)
  }, [deck])
  was.current = framed
  const placed = all.filter((i) => i.turn !== undefined)
  const pictures = useMemo(() => ({ project: where.project, canvas: where.canvas, doc: { items: all, arrows: doc?.arrows ?? [] }, bg: state?.design.match(/--bg:\s*([^;]+);/)?.[1] ?? '' }), [where, all, doc?.arrows, state?.design])

  // ---------- every action, for keys, menus and search ----------

  const one = sel.length === 1 ? find(sel[0]) : undefined
  /** About what is selected it is asked right there. Without that, in the chat. */
  const ask = () => (sel.length && !typing ? (setPart(null), setPop(null), setAskOn(true)) : openChat())
  const askedHere = (r: { chat: string; said: string } | null, ids: string[], typed = false) => {
    if (!r) return
    setChat(r.chat)
    setAskOn(false)
    askedNow(where, { ...r, ids, typed, queued: state?.chats.find((c) => c.id === r.chat)?.busy }, state?.chats ?? [])
    stage.current?.focus({ preventScroll: true })
  }
  // A picture picked in the Look panel goes on in the chat.
  const fromPicture = (files: File[]) => (setPop(null), files.forEach((f) => void addPicture(where, draftKey(where, chat), f)), openChat())
  const choose = (t: Tool, k?: ShapeKind) => {
    if (inside) leave()
    if (k) setKind(k)
    setTool(t)
    setDraft(null)
    setAim(null)
    setPop(null)
    setPart(null)
    if (t !== 'select' && t !== 'hand') setSel([])
  }
  /** Have the agent rebuild one big frame as separate pieces. */
  const split = async (i: Item) => {
    const r = await post<{ chat: string; said: string }>('chat', { ...where, text: 'Split this into separate pieces I can move and connect: cards in groups, one idea each. Keep all of the content. Put them beside the original and leave the original in place.', about: [i.id], ...brainNow() })
    askedHere(r, [i.id])
  }
  const sketched = !PACK && sketchy(all, sel)
  /** A picture of the sketch and a ready message go to the agent. The chat has both, to go on talking. */
  const makeReal = async (as: 'screen' | 'shapes' = 'screen') => {
    if (!info.chat) return say('No agent on this computer can make it. Install Claude Code, Codex or OpenCode and sign in.', { name: 'Connect', run: () => setDialog('connect') })
    const now = state?.chats.find((c) => c.id === chat)
    setAskOn(false)
    setBusy('Taking a picture of your sketch…')
    const r = await post<{ chat: string; said: string }>('real', { ...where, ids: sel, as, chat: now?.busy ? undefined : (chat ?? undefined), ...brainNow(now?.busy ? undefined : now) })
    setBusy('')
    askedHere(r, sel)
  }
  const reals: Action[] = [{ name: 'A working screen', run: () => void makeReal() }, { name: 'A drawing you can edit', run: () => void makeReal('shapes') }]
  // A screen made before is changed, so there is nothing to choose.
  const again = sketched && screened(all, sel)
  /** The screen beside itself in every shape it has to live through. Asked again, it goes to the wall that is there. */
  const stressWall = async (of: Item) => {
    const there = all.filter((i) => i.stress?.of === of.id)
    if (there.length) return setSel(there.map((i) => i.id)), void fit(there.map((i) => i.id))
    const r = await run(...wall(doc!, of))
    if (r) setSel([]), setTimeout(() => fit(r.ids), 80)
  }
  const undo = () => post('undo', where)
  const redo = () => post('redo', where)
  /** The cards meant by what is selected: themselves, or what is in a selected section. */
  const cards = doc ? cardsIn(doc, sel) : []
  const facts = [...counts(cards.length > 1 ? cards : all.filter(factful)).keys()]
  const byFact: Action[] = [...facts.flatMap((by): Action[] => {
    const ids = (cards.length > 1 ? cards : all.filter((i) => factful(i) && i.facts)).map((i) => i.id)
    return ids.length > 1 ? [{ name: `Put cards in columns by ${by}`, run: () => run({ op: 'group', ids, by }) }, { name: `Color cards by ${by}`, run: () => run({ op: 'paint', ids, by }) }] : []
  }), ...[...counts(all.filter(factful))].flatMap(([k, vs]) => (vs.size > 1 && vs.size <= 12 ? [...vs.keys()].map((v): Action => ({ name: `Show only ${k}: ${v}`, run: () => setPicks({ k, v }) })) : []))]
  const play = one && doc && playable(doc, one.id) ? () => (leave(), setPop(null), setPlaying(one.id)) : null
  const selection: Action[] = [
    ...(play ? [{ name: 'Play', run: play }] : []),
    ...(one?.type === 'note' && !PACK ? [{ name: 'Open as a page', keys: 'Shift Enter', run: () => openNote(one.id) }] : []),
    ...(sketched ? [again ? { name: 'Make it real', run: () => void makeReal() } : nest('Make it real', reals)] : []),
    ...(one && all.some((i) => i.sketch === one.id) ? [{ name: 'Remove the sketch', run: () => void unsketch([one.id]) }] : []),
    ...(one && canHold(one) && !PACK ? [{ name: 'Open inside', run: () => void dive.open(one) }] : []),
    ...(one?.type === 'html' && !one.stress?.of && !PACK ? [{ name: 'Stress wall', run: () => void stressWall(one) }, { name: 'Knobs', run: () => setPop('knobs') }] : []),
    { name: 'Edit text', keys: one?.type === 'html' ? undefined : 'Enter', off: !one || !EDITS.has(one.type) || !!one.stress?.of, run: () => one && enter(one, 'edit') },
    { name: 'Ask the agent about this', keys: '/', run: ask },
    ...(one?.job ? [nest('Worker', workerActions(state!, lives, where, one, seeThread))] : []),
    { name: 'Give it to a worker', keys: 'W', off: !picked().length, run: () => void addWorker(picked()) },
    { name: 'Leave a mark for the agent', keys: 'C', off: !one, run: () => one && setDraft({ x: one.x + one.w, y: one.y, w: 4, h: 4, on: one.id, text: '' }) },
    { name: 'What links to this', keys: 'B', off: !one, run: () => setLinksOn(true) },
    ...(one?.type === 'table' ? [{ name: 'Make a chart', run: () => void makeChart(one) }] : []),
    { name: 'Cut', keys: keys('Ctrl X'), line: true, run: () => copy(true) },
    { name: 'Copy', keys: keys('Ctrl C'), run: () => copy() },
    { name: 'Duplicate', keys: keys('Ctrl D'), run: () => duplicate() },
    nest('Copy as', [
    { name: 'Copy as [[link]]', off: !one, run: () => one && void fetch(`/api/address?${new URLSearchParams({ project: where.project, canvas: where.canvas, id: one.id })}`).then((r) => r.json()).then((r) => r.link && navigator.clipboard.writeText(r.link)).then(() => say('Copied. Paste it in any note or box.'), () => say('Could not copy the link.')) },
    ...(one?.type === 'note' ? [{ name: 'Copy as Markdown', run: () => void copyText(asMarkdown(one)).then((ok) => say(ok ? 'Copied as Markdown.' : 'Could not copy it.')) }] : []),
    ...(all.some((i) => sel.includes(i.id) && (i.type === 'shape' || i.type === 'section')) ? [{ name: 'Copy as Mermaid', run: copyMermaid }] : []),
    ...(one?.type === 'table' ? [{ name: 'Copy as table text', run: () => copyTable(one, 'text') }, { name: 'Copy as Markdown', run: () => copyTable(one, 'markdown') }] : []),
    { name: 'Copy as picture', run: () => void asPicture('copy') },
    { name: 'Save as picture', run: () => void asPicture('save') },
    ]),
    nest('Arrange', [
    { name: 'Bring to front', keys: ']', run: () => run({ op: 'order', ids: sel, to: 'front' }) },
    { name: 'Send to back', keys: '[', run: () => run({ op: 'order', ids: sel, to: 'back' }) },
    ...(sel.length > 1 ? [
      { name: 'Tidy up', line: true, run: tidy },
      { name: 'Align left', run: () => align((_, b) => ({ x: b.x })) },
      { name: 'Align center', run: () => align((i, b) => ({ x: Math.round(b.x + (b.w - i.w) / 2) })) },
      { name: 'Align right', run: () => align((i, b) => ({ x: Math.round(b.x + b.w - i.w) })) },
      { name: 'Align top', run: () => align((_, b) => ({ y: b.y })) },
      { name: 'Align middle', run: () => align((i, b) => ({ y: Math.round(b.y + (b.h - i.h) / 2) })) },
      { name: 'Align bottom', run: () => align((i, b) => ({ y: Math.round(b.y + b.h - i.h) })) },
      { name: 'Space evenly across', off: picked().length < 3, run: () => even('x') },
      { name: 'Space evenly down', off: picked().length < 3, run: () => even('y') },
    ] : []),
    ]),
    ...(sel.length > 1 ? [{ name: 'Group', keys: keys('Ctrl G'), run: group }] : []),
    ...(all.some((i) => i.group && sel.includes(i.id)) ? [{ name: 'Ungroup', keys: keys('Ctrl Shift G'), run: ungroup }] : []),
    { name: 'Delete', keys: 'Del', line: true, run: () => remove() },
  ]
  const does = wheelDoes()
  const wheels: Action[] = ([['auto', 'Mouse wheel zooms, touchpad moves'], ['zoom', 'Scrolling always zooms'], ['move', 'Scrolling always moves']] as const).map(([to, name], n) => ({ name, line: !n, keys: does === to ? '✓' : undefined, run: () => (setWheelDoes(to), redraw((x) => x + 1)) }))
  const cursorAction: Action = { name: cursorsShown() ? 'Hide agent cursors' : 'Show agent cursors', run: () => (setCursorsShown(!cursorsShown()), redraw((x) => x + 1)) }
  const views: Action[] = [
    ...(PACK ? [] : [{ name: 'Today’s note', keys: 'J', run: () => void openToday() }]),
    { name: 'Show everything', keys: 'Shift 1', run: () => fit() },
    { name: 'Go back to where you were', keys: 'Alt ←', off: trail.current.at < 1 && !cameFrom(), run: () => jump(-1) },
    { name: 'Find or go to a place', keys: keys('Ctrl F'), run: () => setSeeking(true) },
    { name: 'Next part', keys: 'PgDn', off: parts.length < 2, run: () => turn(1) },
    { name: 'Previous part', keys: 'PgUp', off: parts.length < 2, run: () => turn(-1) },
    { name: 'Map at the side', keys: 'M', run: () => setMapOn(!mapOn) },
    { name: mapSize() === 'off' ? 'Show the small map' : 'Hide the small map', run: () => setMapSize(mapSize() === 'off' ? 'small' : 'off') },
    { name: 'Links to this canvas', keys: 'B', run: () => setLinksOn(true) },
    { name: 'Link map: how canvases connect', keys: 'Shift B', run: () => setDialog('linkmap') },
    { name: 'Save this view', run: saveView },
    ...wheels,
    { name: 'Zoom to selection', keys: 'Shift 2', off: !sel.length, run: () => fit(sel) },
    { name: 'Actual size', keys: 'Shift 0', run: () => cam.zoom(1 / cam.k) },
    { name: 'Present', keys: 'Shift P', off: !whole.length, run: present },
    { name: 'Share', off: !all.length, run: () => setDialog('send') },
    ...(sel.length || PACK ? [] : [{ name: 'Copy the canvas as a picture', off: !all.length, run: () => void asPicture('copy') }, { name: 'Save the canvas as a picture', off: !all.length, run: () => void asPicture('save') }]),
    { name: 'Watch it being made', off: all.length < 2, run: () => watch() },
  ]
  const tools: [Tool, string, string, ReactNode, ShapeKind?][] = [
    ['select', 'Select', 'V', <MousePointer2 />], ['hand', 'Pan', 'H', <Hand />],
    ['shape', 'Rounded box', 'R', <SquareRoundCorner />, 'round'], ['shape', 'Decision', 'D', <Diamond />, 'diamond'], ['shape', 'Ellipse', 'O', <Circle />, 'ellipse'],
    ['arrow', 'Arrow', 'A', <ArrowUpRight />], ['line', 'Line', 'L', <Slash />], ['pen', 'Pen', 'P', <Pencil />],
    ['text', 'Text', 'T', <Type />], ['note', 'Note', 'N', <StickyNote />], ['section', 'Section', 'S', <Frame />], ['eraser', 'Eraser', 'E', <Eraser />],
    ['mark', 'Mark something for the agent', 'C', <MapPin />],
  ]
  // Six of them are always in sight. The others are under Add, and the one in use stands beside it.
  const rail: [string, Tool][] = [['Select', 'select'], ['Box', 'shape'], ['Arrow', 'arrow'], ['Pen', 'pen'], ['Text', 'text'], ['Note', 'note']]
  const rest = tools.filter(([t]) => !rail.some(([, r]) => r === t))
  const inUse = rest.find(([t]) => t === tool)
  const watch = () => (leave(), setSel([]), setPop(null), setMade(0), fit())
  const [naming, setNaming] = useState(false)
  const rename = async (to: string) => {
    if (to === home) return true
    if (!(await post('rename', { project: where.project, canvas: home, to }))) return false
    const way = history.state // the way in stays
    location.hash = `${where.project}/${to}${where.canvas.slice(home.length)}`, history.replaceState(way, ''), refresh()
    return true
  }
  const boardMenu = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    const others = info.tree.find((t) => t.project === where.project)?.canvases ?? []
    setMenu({ at: { x: r.left, y: r.bottom + 6 }, actions: [
      ...others.filter((c) => c.name !== home).slice(0, 12).map((c): Action => ({ name: called(c.name, c.parts[0]?.name), run: () => (location.hash = `${where.project}/${c.name}`) })),
      { name: 'New canvas', line: others.length > 1, run: () => setPop('canvas') },
      { name: 'Rename this canvas', run: () => setNaming(true) },
      { name: 'Go back to the original', off: !state?.before, run: () => void (state?.before && useVersion(where, state.before.canvas, say, cam, true)) },
      { name: 'Link map', keys: 'Shift B', line: true, run: () => setDialog('linkmap') },
      { name: 'Watch it being made', off: all.length < 2, run: watch },
      nest('Agents', [
        { name: 'Connect an agent', run: () => setDialog('connect') },
        { name: 'What agents remember', run: () => setPop('notes') },
        { name: follow ? 'Stop following the agent' : 'Follow the agent as it works', run: () => setFollow(!follow) },
      ], true),
      nest('Settings', [{ name: 'Light or dark', run: flipTheme }, cursorAction, ...wheels]),
      { name: 'Keyboard shortcuts', keys: '?', run: () => setDialog('help') },
    ] })
  }
  const context = (e: React.MouseEvent) => {
    if (right.current || openMenu(e.target as Element, { x: e.clientX, y: e.clientY })) e.preventDefault()
  }
  const openMenu = (t: Element, at: P) => {
    if (t.closest('.ui, .inside, [contenteditable], .tbl.editing') || step !== null || planning || PACK || made !== null) return false
    const p = cam.toWorld(at.x, at.y)
    const id = t.closest<HTMLElement>('[data-id]')?.dataset.id
    if (id && !sel.includes(id)) return setSel(withGroup([id])), setTimeout(() => menuRef.current(at), 0), true
    if (id) return menuRef.current(at), true
    setMenu({ at, actions: [
      { name: 'Paste', keys: keys('Ctrl V'), off: !clip, run: () => pasteClip(p) },
      { name: 'Add text here', run: () => addText(p) },
      { name: 'Add note here', run: () => add({ ...only(brush('note'), 'note'), type: 'note', id: nameFor('note', taken()), title: '', text: '', auto: true, x: Math.round(p.x), y: Math.round(p.y), w: 220, h: 140 }) },
      { name: 'Add worker here', run: () => void addWorker([], p) },
      { name: 'Select all', keys: keys('Ctrl A'), line: true, off: !all.length, run: () => setSel([...all, ...doc!.arrows].map((i) => i.id)) },
      ...['Show everything', 'Present', 'Share'].flatMap((n) => views.find((v) => v.name === n) ?? []),
      nest('Get around', views.filter((v) => /^(Go back|Find|Next|Previous|Map|Links|Link map|Save this|Actual)/.test(v.name)), true),
      nest('More', views.filter((v) => /^(Make the|Copy the|Save the|Watch)/.test(v.name))),
    ] })
    return true
  }
  const menuRef = useRef((_: P) => {})
  menuRef.current = (at) => setMenu({ at, actions: selection })

  const jumpRef = useRef((_: number) => {})
  jumpRef.current = jump
  const keyRef = useRef((_: KeyboardEvent) => {})
  keyRef.current = (e) => {
    const typing = (e.target as Element).closest?.('input, textarea, select, [contenteditable]')
    if (dialog || menu || page || playing) return
    if (e.key === 'Tab' && inside?.mode === 'edit' && find(inside.id)?.type === 'shape') {
      // Keep typing: Tab makes the next box and links it.
      e.preventDefault()
      const from = find(inside.id)!
      leave()
      return void next(from, e.shiftKey ? 'bottom' : 'right')
    }
    if (e.key === 'Escape') {
      if (step !== null) talk.current.escape()
      else if (made !== null) setMade(null)
      else if (planning) building ? closeSteps() : cancel()
      else if (askOn) setAskOn(false)
      else if (inside) leave()
      else if (draft) setDraft(null)
      else if (part) linger(document.querySelector<HTMLElement>('.part-pop'), () => setPart(null))
      else if (pop) shutPop()
      else if (tool !== 'select') setTool('select'), setAim(null)
      else if (tag) setTag(null)
      else if (linksOn) setLinksOn(false)
      else if (seeking) setSeeking(false)
      else if (hunt) setHunt(null)
      else if (sel.length) setSel([])
      else if (chatOn && step === null && !planning && made === null && !SHOT) closeChat()
      else setMapOn(false)
      return
    }
    const mod = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    const stop = () => e.preventDefault()
    if (planning) return mod ? void (/^[zy]$/.test(k) && (stop(), k === 'y' || e.shiftKey ? redo() : undo())) : planKey(e)
    if ((PACK || made !== null) && mod) return
    if (mod && k === 'k' && step === null) return stop(), setDialog('commands')
    if (mod && k === 'f' && step === null) return stop(), seeking ? document.querySelector<HTMLElement>('.address input')?.focus() : setSeeking(true)
    if (e.key === 'F3' && hunt?.ids.length && step === null) return stop(), stepHunt(hunt, e.shiftKey ? -1 : 1, all, setHunt, visit)
    if (typing || !doc) return
    if (step !== null) {
      if (mod || e.altKey || (/^( |Enter)$/.test(e.key) && (e.target as Element).closest?.('button'))) return
      return stop(), stepKey(e.key)
    }
    if (PACK || made !== null) {
      if (e.shiftKey && e.code === 'KeyP') return stop(), present()
      const go: Record<string, () => void> = { 0: () => fit(), '+': () => cam.zoom(1.25), '=': () => cam.zoom(1.25), '-': () => cam.zoom(0.8) }
      if (go[k] && !mod) stop(), go[k]()
      return
    }
    if (e.altKey && !mod && k === 'h') return stop(), void (location.hash = '')
    // A panel that has the keyboard keeps it. Arrows there must not slide the canvas.
    if ((e.target as Element).closest?.('.map, .side-panel, .menu, .places, dialog')) return
    // Buttons keep their own keys.
    if ((e.target as Element).closest?.('button') && (e.key === ' ' || e.key === 'Enter' || e.key === 'Tab')) return
    if (e.key === ' ') return stop(), (space.current = true), void stage.current?.classList.add('panning')
    if (mod) {
      const side = ({ arrowup: 'top', arrowright: 'right', arrowdown: 'bottom', arrowleft: 'left' } as const)[k]
      if (side && one && one.type !== 'ink') return stop(), void next(one, side)
      const map: Record<string, () => unknown> = { z: e.shiftKey ? redo : undo, y: redo, d: () => sel.length && duplicate(), a: () => setSel([...all, ...doc.arrows].map((i) => i.id)), g: e.shiftKey ? ungroup : () => sel.length > 1 && group(), '=': () => cam.zoom(1.25), '-': () => cam.zoom(0.8), 0: () => cam.zoom(1 / cam.k) }
      if (map[k]) stop(), map[k]()
      return
    }
    if (e.altKey) return void (/^arrow(left|right)$/.test(k) && (stop(), jump(k === 'arrowleft' ? -1 : 1)))
    if (e.shiftKey && /^(Digit[012]|KeyP)$/.test(e.code)) return stop(), void ({ Digit1: () => fit(), Digit2: () => sel.length && fit(sel), Digit0: () => cam.zoom(1 / cam.k), KeyP: present } as Record<string, () => void>)[e.code]()
    if ((k === 'delete' || k === 'backspace') && sel.length) return stop(), void remove()
    if (k.startsWith('arrow')) {
      stop()
      const big = e.shiftKey
      const [dx, dy] = [k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0, k === 'arrowup' ? -1 : k === 'arrowdown' ? 1 : 0]
      if (!sel.length || space.current) return cam.shove(-dx * (big ? 360 : 80), -dy * (big ? 360 : 80))
      const d = big ? 50 : 10
      const list = all.filter((i) => sel.includes(i.id))
      return void (list.length && run(...list.map((i): Op => ({ op: 'set', id: i.id, props: { x: i.x + dx * d, y: i.y + dy * d } }))))
    }
    if (k === 'enter' && e.shiftKey && one?.type === 'note') return stop(), openNote(one.id)
    if (k === 'enter' && sel.length === 1) return stop(), one ? openItem(one) : setInside({ id: sel[0], mode: 'edit' })
    if (/^page(up|down)$/.test(k)) return stop(), turn(k === 'pagedown' ? 1 : -1)
    if (k === 'f') {
      stop()
      if (one) { const r = cam.toScreen(one.x + one.w, one.y); return linkMenu(one.id, { x: Math.min(innerWidth - 260, r.x + 8), y: Math.max(80, r.y) }) }
      // On an arrow, go to the end you are not at.
      const l = lines[0]
      const ends = l && [l.from, l.to].flatMap((e) => (typeof e === 'string' && find(e) ? [find(e)!] : []))
      if (ends?.length) { const v = cam.view(); const off = (i: Item) => Math.hypot(i.x + i.w / 2 - v.x - v.w / 2, i.y + i.h / 2 - v.y - v.h / 2); visit(ends.toSorted((a, b) => off(b) - off(a))[0]) }
      return
    }
    if (k === 'w') return stop(), void addWorker(sel.length ? picked() : [])
    if (k === 'j') return stop(), void openToday()
    if (k === 'b') return stop(), e.shiftKey ? setDialog('linkmap') : setLinksOn(!linksOn)
    const t = tools.find((x) => x[2].toLowerCase() === k)
    if (t) return stop(), choose(t[0], t[4])
    if (/^[1-9]$/.test(k) && parts[+k - 1]?.name) return stop(), visit(spotOf(parts[+k - 1]))
    const map: Record<string, () => void> = { 0: () => fit(), m: () => setMapOn(!mapOn), '/': () => (sel.length ? ask() : chatOn && step === null && !planning && made === null && !SHOT ? closeChat() : openChat()), '?': () => setDialog('help'), '+': () => cam.zoom(1.25), '=': () => cam.zoom(1.25), '-': () => cam.zoom(0.8), ']': () => sel.length && run({ op: 'order', ids: sel, to: 'front' }), '[': () => sel.length && run({ op: 'order', ids: sel, to: 'back' }), i: () => setPop('insert') }
    if (map[k]) stop(), map[k]()
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyRef.current(e)
    const up = (e?: Event) => {
      if (!e || !(e instanceof KeyboardEvent) || e.key === ' ') (space.current = false), stage.current?.classList.remove('panning')
    }
    // The side buttons of a mouse go back and forward here, not away from the canvas.
    const side = (e: MouseEvent) => { if (e.button === 3 || e.button === 4) e.preventDefault(), e.type === 'mouseup' && jumpRef.current(e.button === 3 ? -1 : 1) }
    addEventListener('mousedown', side)
    addEventListener('mouseup', side)
    addEventListener('keydown', on)
    addEventListener('keyup', up)
    addEventListener('blur', up)
    return () => (removeEventListener('mousedown', side), removeEventListener('mouseup', side), removeEventListener('keydown', on), removeEventListener('keyup', up), removeEventListener('blur', up))
  }, [])

  // A table asks for its own menus here.
  useEffect(() => {
    const on = (e: Event) => setMenu((e as CustomEvent<{ at: P; actions: Action[] }>).detail)
    addEventListener('skitter:menu', on)
    return () => removeEventListener('skitter:menu', on)
  }, [])

  const done = useCallback((id: string, field: 'text' | 'title' | 'label', text: string | null, was: string) => {
    setInside((i) => (i?.id === id ? null : i))
    const doc = latest.current?.doc
    const item = doc?.items.find((i) => i.id === id)
    const arrow = doc?.arrows.find((a) => a.id === id)
    // Something new that was left empty goes away again. Their own words, if they typed none, change nothing.
    if (text === null) return void (field === 'text' && !was && item && !item.text && item.type !== 'shape' && save([{ op: 'del', ids: [id] }]))
    if (!text && field === 'title') return
    if (!text && field === 'text' && item && item.type !== 'shape') return void save([{ op: 'del', ids: [id] }])
    const now = field === 'label' ? arrow && (arrow.label ?? '') : item && (item[field] ?? '')
    if (now === text) return
    // A link on its own becomes a card, unless it was one already and was turned back into words.
    const card = field === 'text' && (item?.type === 'text' || item?.type === 'note') && !!lone(text) !== !!lone(item.text) ? { card: (lone(text) ? true : null) as true } : {}
    // Typing in a note from before turns it into Markdown only when nothing already there would look different.
    const md = field === 'text' && item?.type === 'note' && item.md === undefined && plainLooking(was) ? { md: true } : {}
    const op: Op = field === 'label' ? { op: 'set-arrow', id, props: { label: text } } : { op: 'set', id, props: { [field]: text, ...card, ...md } }
    // A note someone else wrote in meanwhile keeps what both of them wrote.
    if (field === 'text' && item?.type === 'note' && text && now !== undefined && now !== was && !('card' in card))
      return void post('note-save', { ...where, id, text, was }, (why) => keepWords(where, op, text, why)).then((r) => r && say('This changed while you typed. Both are kept.'))
    // If it cannot be saved, the words stay on screen.
    void save([op], (why) => (text ? keepWords(where, op, text, now === undefined ? 'It was deleted while you typed.' : why) : say(why))).then((r) => {
      if (r && now !== undefined && now !== was) say('This changed while you typed. Yours was kept.', { name: 'Undo', run: () => void post('undo', { ...where, rev: r.rev }) })
    })
  }, [save, where, say])

  // ---------- drawing it all ----------

  const typing = inside?.mode === 'edit' // using something leaves the handles and toolbar in reach
  const chosen = all.filter((i) => sel.includes(i.id)).map((i) => ({ ...i, ...move[i.id] }))
  const lines = (doc?.arrows ?? []).filter((a) => sel.includes(a.id))
  const older = useOlder() && !!state?.was
  const past = older ? asBefore(state!) : null // while Before is held
  const items = past ? past.items.filter((i) => i.type !== 'mark') : all.map((i) => (move[i.id] ? { ...i, ...move[i.id] } : i))
  const sketches = Object.values(drafts)
  const byId = new Map([...sketches.flatMap((d) => d.items), ...items].map((i) => [i.id, i]))
  const get = (id: string) => byId.get(id)
  const around = bounds(chosen)
  const mids = (list: Arrow[]) => bounds(list.flatMap((a) => { const m = route(a, get)?.mid; return m ? [{ ...m, w: 0, h: 0 }] : [] }))
  barAt.current = around ?? mids(lines)
  useLayoutEffect(() => placeBar())
  const asking = askOn && !!sel.length && !typing
  useEffect(() => { if (askOn && !asking) setAskOn(false) }, [askOn, asking])
  const about = chosen.length ? chosen.map((i) => ({ id: i.id, title: linkName(i) === i.id ? kindOf(i.type) : linkName(i).slice(0, 40), image: i.type === 'image' })) : lines.map((a) => ({ id: a.id, title: endsOf(a, all), arrow: true }))

  const broken = info.tree.find((t) => t.project === where.project)?.canvases.find((c) => c.name === home)?.broken
  if (gone && !state && broken)
    return <main className="nothing"><h1>This canvas needs repair</h1><p>{broken}</p><a className="solid" href="#">All projects</a></main>
  useEffect(() => {
    if (SHOT || !state) return
    pace.set({ items: frames, inside: inside?.id, hover, shown: step === null ? null : new Set(stopAt(at)?.ids), tied: tiedTo, v: state.v })
  }, [pace, frames, inside, hover, at, deck, tiedTo, state?.v])

  if (gone && !state)
    return <main className="nothing"><h1>{home === where.canvas ? `No canvas called “${pretty(home)}”` : 'This version is gone'}</h1><p>{home === where.canvas ? 'It may have been renamed or moved to the trash.' : <a href={`#${where.project}/${home}`}>Open {pretty(home)}</a>}</p><a className="solid" href="#">All projects</a></main>
  if (!state || !doc) return <main className="nothing" />

  const toolKind = ({ shape: 'shape', arrow: 'arrow', line: 'arrow', pen: 'ink', text: 'text', note: 'note', section: 'section' } as Partial<Record<Tool, string>>)[tool]
  const chosenKinds = new Set([...chosen.map((i) => i.type as string), ...lines.map(() => 'arrow')].filter((k) => KNOWS[k]))
  const kinds = sel.length ? chosenKinds : new Set(toolKind ? [toolKind] : [])
  const shown = stopAt(at)
  const showing = shown ? new Set(shown.ids) : null
  const beat = shown?.beat
  const timed = beat ? deck[at!.n].lines! : null
  const nowIn = building ? new Map(beats.flatMap((ids, n) => ids.map((id) => [id, n] as const))) : null
  /** Before the last one, what was said stands back a little, but not what the new arrows come from. */
  const role = (id: string) => (!beat ? '' : beat.fresh.has(id) ? 'fresh' : beat.n < beat.of - 1 && !beat.from.has(id) ? 'told' : '')
  const onStage = (p: P) => !!shown && p.x > shown.r.x - shown.pad && p.x < shown.r.x + shown.r.w + shown.pad && p.y > shown.r.y - shown.pad && p.y < shown.r.y + shown.r.h + shown.pad
  // The edges of the screen take the slide's own color.
  const ground = shown && !shown.pad ? (grounds[shown.id] ?? (/^(video|youtube)$/.test(find(shown.id)?.type ?? '') ? '#000' : undefined)) : undefined
  // The next and the last one load before they are asked for.
  const soon = new Set(step === null ? [] : [deck[step - 1], deck[step], deck[step + 1]].flatMap((s) => (s ? [...s.ids, ...s.more.flatMap((x) => x.ids)] : [])))
  const working = state.chats.some((c) => c.busy)
  const moving = !!Object.keys(move).length || !!Object.keys(moveArrow).length
  // Every stop has its own number and name in the plan, so only the topics are written on the canvas.
  const topics = parts.filter((a) => !a.slide).map((a) => ({ ...a, sections: [] }))
  const quiet = step !== null || planning || !!SHOT || made !== null
  const bare = quiet || !!PACK // nothing to change it with
  const unnamed = new Set([...choosing(state), ...planNames(state)])
  const cased = building ? new Set(building.ids) : planning ? new Set(deck.flatMap((s) => [...s.ids, ...s.more.flatMap((m) => m.ids)])) : null
  /** Marks ride along while what they are pinned to is dragged. */
  const ride = (m: Item): Partial<Item> => {
    if (move[m.id]) return move[m.id]
    const [was, now] = [m.on && move[m.on] ? find(m.on) : undefined, m.on ? get(m.on) : undefined]
    return was && now ? { x: now.x + (m.x - was.x) * (now.w / was.w), y: now.y + (m.y - was.y) * (now.h / was.h) } : {}
  }
  const dotted = wire ? (typeof wire.to === 'string' ? wire.to : null) : moving || box || stroke ? null : tool === 'arrow' || tool === 'line' ? hover : tool === 'select' && !typing ? (one?.id ?? hover) : null
  const tiny = (i?: Item) => !i || Math.max(i.w, i.h) * cam.k < 44
  const dots = dotted && !bare && !tiny(get(dotted)) ? get(dotted) : undefined
  const over = hover && tool === 'select' && !quiet && !moving && !box && !wire && !stroke && inside?.id !== hover ? get(hover) : undefined
  const hint = !over || over.group || !(HINTED.has(over.type) || isPage(over) || (over.type === 'file' && over.text)) ? '' : over.w * cam.k >= USABLE ? (plays(over) ? 'Click to play' : 'Click to use') : sel.length === 1 && sel[0] === over.id && !tiny(over) ? 'Click again to zoom in' : ''
  const drawn = !!one && DRAWN.has(one.type)

  const realButton = sketched && <button aria-haspopup={again || !info.chat ? undefined : 'menu'} onClick={(e) => { if (again || !info.chat) return void makeReal(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ at: { x: r.left, y: r.bottom + 6 }, actions: reals }) }} title={info.chat ? 'An agent makes this sketch into a working screen or a clean drawing' : 'No agent on this computer'}><Wand2 />Make it real{!again && info.chat && <ChevronDown />}</button>
  const dropAbout = (id?: string) => (leave(), setSel(id ? sel.filter((s) => s !== id) : []))
  const unsent = written(draftOf(draftKey(where, HERE)))

  const drawArrow = (a: Arrow): [ReactNode, ReactNode] => {
    if (later && [a.from, a.to].some((e) => typeof e === 'string' && later.has(e))) return [null, null]
    const n = timed?.get(a.id)
    if (nowIn && ![a.from, a.to].every((e) => typeof e !== 'string' || (nowIn.get(e) ?? Infinity) <= now)) return [null, null]
    if (wire?.id === a.id || (timed ? n === undefined : showing && ![a.from, a.to].every((e) => (typeof e === 'string' ? showing.has(e) : onStage(e))))) return [null, null]
    const live = moveArrow[a.id] ? { ...a, ...moveArrow[a.id] } : a
    const r = route(live, get)
    if (!r) return [null, null]
    const carries = carried(live, lives)
    const all = { a: live, r, editing: inside?.id === a.id, fade: rubbed.includes(a.id), born: born.includes(a.id) && come[a.id] ? come[a.id].at : -1, carries, ...(beat && { beat: n! > beat.n ? 'ahead' : role(a.id), at: Math.round(beat.at.get(a.id) ?? 0) }) }
    return [
      <ArrowView key={a.id} {...all} on={sel.includes(a.id) && !quiet} flash={flash.includes(a.id) && come[a.id]?.color} flowing={flowing.includes(a.from as string)} />,
      <ArrowLabel key={a.id} {...all} onLabel={(label, was) => done(a.id, 'label', label, was)} />,
    ]
  }
  const tied = (a: Arrow) => typeof a.from === 'string' && typeof a.to === 'string'
  const arrows = past?.arrows ?? doc.arrows
  const [under, above] = [arrows.filter(tied).map(drawArrow), arrows.filter((a) => !tied(a)).map(drawArrow)]
  const stands = !quiet && picks ? new Set(all.filter((i) => has(i, picks.k, picks.v)).map((i) => i.id)) : null
  const wired = wire && route({ ...wire, ...(wire.id && { ...doc.arrows.find((a) => a.id === wire.id), ...wire }) }, get)
  const view = (i: Item) => (
    <ItemView key={i.id} item={i} where={where} v={state.v[i.id] ?? ''} held={typingIn === i.id && inside?.id === i.id} onDone={done} n={beat ? Math.round(beat.at.get(i.id) ?? 0) : (come[i.id]?.at ?? 0)}
      got={i.type !== 'html' && i.text?.includes('{') ? JSON.stringify(arriving(doc, lives, i.id)) : undefined} holes={tool === 'select' && !moving && !wire && !box ? holes[i.id] : undefined} wired={(i.type === 'table' && targets(doc, i.id).length > 0) || soon.has(i.id) || !!lives[i.id] || (i.type === 'html' && !!Object.keys(arriving(doc, lives, i.id)).length)}
      cls={`${sel.includes(i.id) && !bare ? 'on' : ''} ${flash.includes(i.id) && come[i.id] ? `flash by-${come[i.id].color}` : ''} ${born.includes(i.id) && come[i.id] && !SHOT ? 'born' : ''} ${showing?.has(i.id) ? `showing ${role(i.id)}` : ''} ${nowIn && (nowIn.get(i.id) ?? 0) > now ? 'ahead' : ''} ${cased && !cased.has(i.id) ? 'spare' : ''} ${later?.has(i.id) ? 'later' : ''} ${i.inner && i.type === 'section' && items.some((o) => o !== i && holds(i, o)) ? 'full' : ''} ${wire?.to === i.id || wire?.from === i.id ? 'target' : ''} ${rubbed.includes(i.id) ? 'rubbed' : ''} ${glow.length ? (glow.includes(i.id) ? 'glow' : 'dim') : stands && i.facts && !stands.has(i.id) ? 'unlike' : ''}`}
      inside={(inside?.id === i.id || !!showing?.has(i.id)) && !DRAWN.has(i.type)} editing={inside?.id === i.id && inside.mode === 'edit'} away={pace.away[i.id]} awake={awake.includes(i.id) ? 2 : step !== null && (sleeps(i) || (showing?.has(i.id) && opens(i))) ? 1 : 0} />
  )

  return (
    <main style={{ '--dock': `${dockW}px` } as React.CSSProperties} className={`board tool-${tool} ${chatOn && !quiet ? 'docked' : ''} ${mapOn && !quiet ? 'mapped' : ''} ${step !== null ? 'presenting' : ''} ${beat && at!.on ? 'onward' : ''} ${building ? 'ordering' : ''} ${made !== null ? 'rewinding' : ''} ${PACK ? 'sent' : ''} ${planning ? 'planning' : ''} ${shown && !shown.pad ? 'filled' : ''} ${shown && !shown.named ? 'signed' : ''}`}>
      <div
        className="stage" ref={stage} tabIndex={-1} style={{ backgroundColor: ground }} onPointerDown={down}
        onClick={(e) => step !== null && !(e.target as Element).closest('.ui, .item.inside, .curtain, a, button') && stepKey('ArrowRight')} onDoubleClick={double} onContextMenu={context}
        onPointerMove={(e) => {
          if (e.buttons) return
          const t = e.target as Element
          if (tool === 'mark') {
            const n = ++aiming.current
            const line = t.closest<HTMLElement>('.arrow')?.dataset.id
            if (t.closest('.ui, .pin')) return setAim(null)
            return void aimAt(cam.toWorld(e.clientX, e.clientY), line).then((a) => n === aiming.current && live.current.tool === 'mark' && setAim((b) => (JSON.stringify(a) === JSON.stringify(b) ? b : a)))
          }
          const id = t.closest<HTMLElement>('[data-dot]')?.dataset.of ?? t.closest<HTMLElement>('.item')?.dataset.id ?? null
          const h = id && find(id)?.type !== 'ink' ? id : null
          if (h !== hover) setHover(h)
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (PACK || made !== null) return
          const p = cam.toWorld(e.clientX, e.clientY)
          const at = { x: Math.round(p.x), y: Math.round(p.y) }
          const files = [...e.dataTransfer.files]
          const url = e.dataTransfer.getData('text/uri-list').split('\n')[0]
          if (files.length) addFiles(files, at)
          else if (url) addLink(url, at)
        }}
      >
        {(!quiet || (planning && !building)) && <Signs list={planning ? topics : unnamed.size ? parts.filter((a) => ![a.id, ...a.sections.map((i) => i.id), ...a.rest.map((i) => i.id)].some((id) => unnamed.has(id))) : parts} cam={cam} refresh={signs} onGo={planning ? (r) => setPlan(deck.find((s) => holds(r, s.r))?.id ?? plan) : visit} />}
        {!quiet && !small && <Edges parts={parts} cam={cam} chapters={book.list.length > 1} refresh={edges} onGo={visit} />}
        <div className="pan">
        <div className="world" ref={world}>
          {items.filter((i) => i.type === 'section').map(view)}
          <svg className="lines">{under.map((x) => x[0])}</svg>
          <div className="labels">{under.map((x) => x[1])}</div>
          {items.filter((i) => i.type !== 'section').map(view)}
          {!SHOT && step === null && sketches.map((d) => (
            <div key={d.chat} className="sketches">
              {d.items.filter((i) => i.type === 'section').map(view)}
              <svg className="lines">{d.arrows.map((a) => { const r = route(a, get); return r && <ArrowView key={a.id} a={a} r={r} /> })}</svg>
              <div className="labels">{d.arrows.map((a) => { const r = route(a, get); return r && <ArrowLabel key={a.id} a={a} r={r} /> })}</div>
              {d.items.filter((i) => i.type !== 'section').map((i) => (i.type === 'html' ? <Sketch key={i.id} item={i} html={d.html[i.id] ?? ''} code={!!d.code?.includes(i.id)} by={d.chat} where={where} /> : !items.some((o) => o.id === i.id) && view(i)))}
            </div>
          ))}
          <svg className="lines">
            {above.map((x) => x[0])}
            {wired && <ArrowView a={{ ...only(brush('arrow'), 'arrow'), ...(wire!.id && doc.arrows.find((a) => a.id === wire!.id)), ...wire!, id: 'draft' }} r={wired} />}
            {stroke && <path className="live-ink" style={{ '--c': `var(--c-${brush('ink').color ?? 'ink'})` } as React.CSSProperties} d={livePath(stroke, brush('ink').weight)} />}
          </svg>
          <div className="labels">{above.map((x) => x[1])}</div>
          {/* What the selected thing is linked with on this canvas. An arrow says it already where there is one. */}
          {one && !moving && !quiet && step === null && <svg className="lines kin">{kinOf(one.id).map((id) => { const r = route({ from: one.id, to: id, line: 'curve' }, get); return r && <path key={id} d={r.d} /> })}</svg>}

          <div className="over">
            {!bare && <Asks asks={asks.map((m) => ({ ...m, ...ride(m) }))} where={where} small={small} find={(id) => { const i = find(id); return i && { ...i, ...ride(i) } }} />}
            {step === null && !planning && <Marks marks={marks.map((m) => ({ ...m, ...ride(m) }))} open={draft?.id} doing={working && !SHOT} done={ticked} onOpen={(m) => setDraft({ ...m, text: m.text ?? '' })} />}
            {building && <Pieces items={parted} beats={beats} now={now} />}
            {planning && !building && <Route deck={deck} spare={whole.filter((s) => !deck.includes(s))} first={from} k={cam.k} />}
            {!bare && (<>
              {aim && tool === 'mark' && !box && <div className="aim" style={{ left: aim.x, top: aim.y, width: aim.w, height: aim.h }}>{aim.el && <span>{aim.quote || aim.el}</span>}</div>}
              {draft && <MarkCard key={draft.id ?? `${draft.x},${draft.y}`} draft={draft} cam={cam} n={markNo(draft.id ?? nextMark())} chat={info.chat} onSave={saveMark} onSend={sendMark} onRemove={() => (setDraft(null), run({ op: 'del', ids: [draft.id!] }))} onClose={() => setDraft(null)} />}
              {guides.map((g, n) => <i key={n} className="guide" style={{ left: g.x, top: g.y, width: g.w || undefined, height: g.h || undefined }} data-v={g.w === 0 || undefined} />)}
              {box && <div className={`marquee ${box.tool ?? ''} ${box.tool === 'shape' ? (box.kind ?? kind) : ''}`} style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
              {around && !typing && tool === 'select' && !wire && (
                <div className={`frame ${chosen.length > 1 ? 'many' : ''}`} style={{ left: around.x, top: around.y, width: around.w, height: around.h }}>
                  {!moving && HANDLES.filter((h) => h.length === 2 || (chosen.length === 1 && !RATIO.has(chosen[0].type))).map((h) => <i key={h} data-handle={h} className={h.length === 2 ? 'corner' : 'side'} />)}
                </div>
              )}
              {!SHOT && !older && step === null && <SuggestTags state={state} where={where} k={cam.k} quiet={tool !== 'select' || moving} moved={(i) => ({ ...i, ...move[i.id] })} />}
              {!SHOT && !older && <Workers state={state} lives={lives} where={where} moved={(i) => ({ ...i, ...move[i.id] })} onMenu={(at, w) => setMenu({ at, actions: workerActions(state, lives, where, w, seeThread) })} onOpen={seeThread} />}
              {tool === 'select' && !moving && <WayTags state={state} onKeep={(chat, way) => void post('chat-keep', { ...where, chat, way })} />}
              <PlanTags state={state} where={where} quiet={tool !== 'select' || moving} onAdd={async (last, plan) => {
                const r = await save([{ op: 'add', item: { type: 'shape', shape: last.shape, card: true, dash: 'dashed', fill: last.fill, ...(last.clean && { clean: true, font: last.font }), plan, text: 'New part', w: last.w, h: last.h }, near: last.id }])
                if (r?.ids?.[0]) setSel([r.ids[0]]), setInside({ id: r.ids[0], mode: 'edit' })
              }} />
              {hint && <span className="use-hint" style={{ left: over!.x + over!.w / 2, top: over!.y + over!.h }}>{hint}</span>}
              {dots && SIDES.map((s) => { const p = sidePoint(dots, s); return <i key={s} className={`dot at-${s} ${sel.includes(dots.id) ? 'strong' : ''} ${wire?.toSide === s ? 'on' : ''}`} data-dot={s} data-of={dots.id} style={{ left: p.x, top: p.y }} title={wire ? undefined : 'Click for a linked box, or drag to connect'} /> })}
              {lines.length === 1 && !wire && !typing && tool === 'select' && !moving && (() => {
                const r = route(lines[0], get)
                return r && (['from', 'to'] as const).map((e) => { const p = e === 'from' ? r.a : r.b; return <i key={e} className="tip-handle" data-tip-of={lines[0].id} data-end={e} style={{ left: p.x, top: p.y }} /> })
              })()}
            </>)}
          </div>
        </div>
        </div>

        {!bare && cursorsShown() && <Cursors camera={cam} />}

        {!all.length && !sketches.some((d) => d.items.length) && !SHOT && step === null && !box && !wire && !stroke && tool === 'select' && <Welcome />}

        {!quiet && PACK && <SentBar onPresent={present} onAll={() => fit()} onMade={watch} />}
        {!quiet && <Chapters where={spine} at={book} />}
        {stands && <OnlyPill only={picks!} n={stands.size} onClose={() => setPicks(null)} />}
        {made !== null && <Rewind total={order.length} at={made} setAt={setMade} onClose={() => setMade(null)} />}
        {!bare && news.open && <Away news={news} items={all} onShow={(ids) => (news.close(), setSel(ids), fit(ids))} />}
        {!bare && !kept && info.chat && !state.chats.length && !news.open && begins(all) && <Beginning where={where} items={all} onAsked={(c) => (setChat(c), setKept(true))} onClose={() => (localStorage.setItem(`skitter-kept:${spot}`, '1'), setKept(true))} />}
        {!bare && (
          <>
            {!sel.length && toolKind && !box && !wire && !stroke && !pop && (
              <div className="ui bar for-tool" data-open="down" role="toolbar" aria-label="Style">
                <StyleBar kinds={kinds} open={part} setOpen={setPart} set={setLook} look={{ ...(tool === 'text' ? { size: 32 } : {}), ...brush(toolKind), ...(tool === 'shape' ? { shape: kind } : {}), ...(tool === 'line' ? { line: 'straight', end: 'none' } : {}) }} />
              </div>
            )}
            <Answers where={where} chats={state.chats} cam={cam} near={near} bar={barBox} chosen={barAt} reading={chatOn ? chat : null}
              at={(ids) => bounds(ids.flatMap((id) => get(id) ?? [])) ?? mids(doc.arrows.filter((a) => ids.includes(a.id)))}
              onOpen={(id) => (setChat(id), openChat())} onAgain={(ids) => (setSel(ids), setAskOn(true))} onGo={(id) => { const i = find(id); if (i) visit(i) }} />
            {asking && !moving && !wire && !box && (
              <AskHere where={where} chat={state.chats.find((c) => c.id === chat)} ready={info.chat} cam={cam} at={barAt} box={barRef} about={about} pick={pick} marks={[]} more={realButton} onDrop={dropAbout} onClearPick={() => setPick(null)} onFiles={(files) => addFiles(files)}
                onSent={(r, typed) => askedHere(r, about.map((i) => i.id), typed)} onClose={() => (setAskOn(false), stage.current?.focus({ preventScroll: true }))} onChat={() => (setAskOn(false), openChat())} onConnect={() => setDialog('connect')} />
            )}
            {!!sel.length && !asking && !moving && !wire && !box && (
              <div className="ui bar" ref={barRef} role="toolbar" aria-label="Selection">
                {typing && one && !drawn ? (
                  <><span>Click any text to change it</span><button onClick={leave}>Done</button></>
                ) : (
                  <>
                    <button onClick={ask} title="Ask the agent about this (/)"><MessageSquare />Ask{unsent && <i className="unsent" title="You wrote something and did not send it" />}</button>{realButton}<hr />
                    {!!kinds.size && <><StyleBar kinds={kinds} look={lookOf(chosen.filter((i) => KNOWS[i.type]), lines)} set={setLook} open={part} setOpen={setPart} /><hr /></>}
                    {play && <button title="Click through the screens its arrows lead to" onClick={play}><CirclePlay />Play</button>}
                    {one?.type === 'table' && <button title="A chart beside it that follows the table" onClick={() => void makeChart(one)}><ChartColumn />Chart</button>}
                    {one?.type === 'note' && <button onClick={() => openNote(one.id)}><Maximize2 />Open</button>}
                    <MediaTools chosen={chosen} all={all} where={where} say={say} run={run} note={pinNote} taken={(ids, from) => (setSel(ids), showWith(ids, from))} />
                    {one?.type === 'html' && !one.stress?.of && <>{!PACK && <button title="This screen as a phone, in the dark, empty, right to left and more" onClick={() => void stressWall(one)}><LayoutPanelTop />Stress wall</button>}{!PACK && <button aria-pressed={pop === 'knobs'} title="Spacing, corners, colors and text size by hand, or as a sketch" onClick={() => (pop === 'knobs' ? shutPop() : setPop('knobs'))}><SlidersHorizontal />Knobs</button>}<button onClick={() => enter(one, 'edit')}><Pencil />Edit text</button><button className="icon" title="Code" aria-label="Code" onClick={() => setPop({ code: one.id })}><Code /></button>{info.chat && <button title="Turn this into separate pieces" onClick={() => split(one)}><Ungroup />Split up</button>}</>}
                    {one && inside?.mode === 'use' && APP && isPage(one) && <><button className="icon" title="Back" aria-label="Back" onClick={() => webview(one.id)?.goBack()}><ArrowLeft /></button><button className="icon" title="Reload" aria-label="Reload" onClick={() => webview(one.id)?.reload()}><RotateCw /></button></>}
                    {one && isPage(one) && <button className="icon" title="Open in your browser" aria-label="Open in your browser" onClick={() => openWeb(webview(one.id)?.getURL() || one.src!)}><ExternalLink /></button>}
                    {(one?.type === 'text' || one?.type === 'note') && lone(one.text) && <><button onClick={() => void follow_(lone(one.text)!, one.id)}><ArrowRight />Open</button><button onClick={() => run({ op: 'set', id: one.id, props: { card: (one.card ? null : true) as true, view: none } })}><Eye />{one.card ? 'Words' : 'Card'}</button>{looksInto(one) && <button aria-pressed={!!one.view} title="Shows the section itself, and keeps up with it" onClick={() => run({ op: 'set', id: one.id, props: one.view ? { view: none, w: 320 } : { card: true, view: true, w: Math.max(one.w, 800), auto: true } })}><AppWindow />{one.view ? 'Live' : 'Show live'}</button>}</>}
                    {one?.type === 'web' && one.meta && <button onClick={() => { const page = !isPage(one); if (page) wake(one.id); else leave(); run({ op: 'set', id: one.id, props: { meta: { ...one.meta, live: false, page }, ...(page ? { w: 1200, h: 760 } : { w: 420, h: 330 }) } }) }}><Eye />{isPage(one) ? 'Card' : opens({ ...one, meta: { ...one.meta, page: true } }) ? 'Live page' : 'Whole page'}</button>}
                    {one?.type === 'web' && <button onClick={async () => { setBusy('Reading the page…'); const r = await post<{ ids: string[] }>('reader', { ...where, id: one.id }); setBusy(''); if (r) setSel(r.ids) }}><BookOpen />Reader</button>}
                    {!one && lines.length === 1 && sel.length === 1 && <button onClick={() => setInside({ id: sel[0], mode: 'edit' })}><Type />Label</button>}
                    {!!cards.length && !typing && (
                      <div className="part">
                        <button aria-expanded={part === 'facts'} onClick={() => setPart(part === 'facts' ? null : 'facts')}><Tag />Facts</button>
                        {part === 'facts' && <div className="popover part-pop p-facts"><FactsPanel key={sel.join()} picked={cards} all={all} run={run} only={picks} setOnly={setPicks} /></div>}
                      </div>
                    )}
                    {chosen.length > 1 && <><button onClick={tidy}><LayoutGrid />Tidy up</button><button className="icon" title="Group" aria-label="Group" onClick={group}><Group /></button></>}
                    {one && !!tiesOf(one.id).length && <button data-tip="Links" data-key="B" aria-label="Links" aria-pressed={linksOn} onClick={() => setLinksOn(!linksOn)}><Waypoints />{tiesOf(one.id).length}</button>}
                    <button className="icon" title="Delete" aria-label="Delete" onClick={() => remove()}><Trash2 /></button>
                    <button className="icon" title="More" aria-label="More" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ at: { x: r.left, y: r.bottom + 6 }, actions: selection }) }}><Ellipsis /></button>
                  </>
                )}
              </div>
            )}

            <div className="ui top left">
              <a className="icon" href="#" title="All projects" aria-label="All projects"><House /></a>
              <Crumbs path={dive.path} onGo={(n) => dive.back(n)} />
              <button className="of" onClick={boardMenu} aria-haspopup="menu"><span>{pretty(where.project)}</span></button>
              <CanvasName name={shownName} naming={naming} setNaming={setNaming} onName={rename} />
              <button className="icon" onClick={boardMenu} aria-haspopup="menu" title="Canvases and more" aria-label="Canvases and more"><ChevronDown /></button>
            </div>
            <Navigator parts={parts} items={all} here={here} trail={trail.current.list} at={trail.current.at} canBack={trail.current.at > 0 || cameFrom()} canForward={trail.current.at < trail.current.list.length - 1} onBack={() => jump(-1)} onForward={() => jump(1)} onStop={(n) => jump(n - trail.current.at)}
              saved={saved} onView={(v) => cam.to(v)} onSave={saveView} open={seeking} setOpen={setSeeking} hunt={hunt} setHunt={setHunt} onGo={visit} onAll={() => fit()} mapOn={mapOn} setMap={setMapOn} elsewhere={elsewhere} inside={within} cam={cam} keyName={keys}
              canvases={(info.tree.find((t) => t.project === where.project)?.canvases ?? []).filter((c) => c.name !== home).slice(0, 8).map((c) => ({ name: c.name, title: called(c.name, c.parts[0]?.name) }))} onCanvas={(name) => (location.hash = `${where.project}/${name}`)} onHome={() => (location.hash = '')} />
            {state.versions.length > 1 && !toolKind && <Versions where={where} state={state} cam={cam} say={say} />}
            {lost && !sketches.length && <button className="ui lost" onClick={() => (setLost(false), trail.current.at > 0 ? jump(-1) : fit())}><ArrowLeft />Nothing here. Back to your work</button>}
            {mapOn && <MapPanel list={parts} items={all} saved={saved} at={{ area: here.area ?? undefined, section: here.section }} onGo={visitFromMap} onView={(v) => cam.to(v)} onSave={saveView} onForget={(n) => keep(saved.filter((_, i) => i !== n))} onClose={() => setMapOn(false)} picture={overview} />}
            {pop === 'canvas' && <div className="ui popover name-pop"><NewName label="Canvas name" onCancel={shutPop} onName={(n) => open({ project: where.project, canvas: n })} /></div>}
            <div className="ui top right">
              <Update short />
              <Crew onGo={(m) => { const ids = (m.asks ? [find(m.asks)?.on ?? ''] : m.ids).filter((id) => find(id)); if (m.project === where.project && m.canvas === where.canvas) return ids.length ? (setSel(ids), fit(ids)) : fit(); goToMate(m) }} />
              <button aria-pressed={pop === 'look'} onClick={() => (pop === 'look' ? shutPop() : setPop('look'))}><PaletteIcon /><span>Look</span></button>
              <button onClick={present} disabled={!whole.length}><Play /><span>Present</span></button>
              <button onClick={() => setDialog('send')} disabled={!all.length}><Send /><span>Share</span></button>
            </div>

            <div className="ui tools" role="toolbar" aria-label="Tools">
              {rail.map(([word, t]) => {
                const [, label, key, icon] = tools.find((x) => x[0] === t)!
                const is = t === 'shape' ? SHAPE_ICONS.find((x) => x[0] === kind)! : null
                return <button key={t} className="tool" data-tip={is?.[1] ?? label} data-key={is && kind !== 'round' ? '' : key} aria-label={label} aria-pressed={tool === t} onClick={() => choose(t, is?.[0])}>{is?.[2] ?? icon}<small>{word}</small></button>
              })}
              {inUse && <button className="tool" aria-label={inUse[1]} aria-pressed onClick={() => choose('select')}>{inUse[3]}<small>{inUse[1].split(' ')[0]}</small></button>}
              <button className="tool add" data-tip="More to add" data-key="I" aria-label="Add" aria-expanded={pop === 'insert'} onClick={() => (pop === 'insert' ? shutPop() : setPop('insert'))}><Plus /><small>Add</small></button>
              {pop === 'insert' && <InsertMenu onLink={addLink} onFiles={() => fileInput.current!.click()} onFrame={addFrame} onToday={() => (setPop(null), void openToday())} onTemplate={(t) => void addTemplate(t)} onGallery={() => (setPop(null), setDialog('gallery'))} onShape={(k) => choose('shape', k)} onWorker={() => void addWorker(sel.length ? picked() : [])} onTable={newTable} tools={rest.map(([t, name, keys, icon, k]) => ({ name, keys, icon, on: tool === t, run: () => choose(t, k) }))} />}
            </div>

            <div className="ui zoom">
              <button className="icon" data-tip="Undo" data-key={keys('Ctrl Z')} aria-label="Undo" disabled={!state.canUndo} onClick={undo}><Undo2 /></button>
              <button className="icon" data-tip="Redo" data-key={keys('Ctrl Shift Z')} aria-label="Redo" disabled={!state.canRedo} onClick={redo}><Redo2 /></button>
              <button className="icon gap" data-tip="Zoom out" data-key="-" aria-label="Zoom out" onClick={() => cam.zoom(0.8)}><Minus /></button>
              <button ref={zoomText} className="pct" data-tip="Show everything" data-key="Shift 1" onClick={() => fit()}>{`${Math.round(cam.k * 100)}%`}</button>
              <button className="icon" data-tip="Zoom in" data-key="+" aria-label="Zoom in" onClick={() => cam.zoom(1.25)}><Plus /></button>
            </div>
            <button className="ui help-button icon" data-tip="Shortcuts" data-key="?" aria-label="Keyboard shortcuts" onClick={() => setDialog('help')}><Keyboard /></button>

            {!small && !mapOn && overview()}

            {tag && !linksOn && !(pop === 'notes' || pop === 'look' || pop === 'knobs' || (pop && typeof pop === 'object')) && <TagPanel where={where} tag={tag} rev={state.rev} onGo={openRef} onClose={() => setTag(null)} />}
            {linksOn && !(pop === 'notes' || pop === 'look' || pop === 'knobs' || (pop && typeof pop === 'object')) && <LinksPanel where={where} id={one?.id} rev={state.rev} arrows={one ? tiesOf(one.id, true) : []} onGo={openRef} onFollow={(t, from) => void follow_(t, from ?? one?.id)} onAll={() => setSel([])} onMap={() => setDialog('linkmap')} onClose={() => setLinksOn(false)} />}
            {pop === 'notes' && <NotesPanel project={where.project} notes={state.notes} onSave={async (text) => !!(await post('notes', { ...where, text }))} onClose={shutPop} />}
            {pop === 'knobs' && one?.type === 'html' && !one.stress?.of && <TunePanel key={one.id} item={one} design={state.design} onSave={(tune) => run({ op: 'set', id: one.id, props: { tune: tune ?? (null as never) } })} onUndo={(again) => void (again ? redo() : undo())} onClose={shutPop} />}
            {pop === 'look' && <LookPanel key={state.design} css={state.design} presets={info.presets} onPictures={info.chat ? fromPicture : undefined} onSave={(css) => run({ op: 'design', css })} onClose={shutPop} />}
            {pop && typeof pop === 'object' && <CodePanel key={pop.code} id={pop.code} where={where} onSave={(html) => run({ op: 'html', id: pop.code, html })} onClose={shutPop} />}
          </>
        )}
        {building && (
          <Steps stop={building} items={parted} beats={beats} now={now} own={!!find(building.id)?.beats?.length} from={pictures} onNow={(n) => setSorting({ id: building.id, n })} onMove={moveBeat} onJoin={joinBeat} onOff={() => (setBeats(undefined), closeSteps())} onReset={() => setBeats([])} onTry={() => void begin(deck.indexOf(building))} onClose={closeSteps} />
        )}
        {planning && !building && (
          <Planner whole={whole} deck={deck} options={offer.current.options} show={show} first={from} from={pictures} moved={!!placed.length} count={(o) => cast(whole, o, dropped).length} onShow={(o) => (setPlan(''), setShow(o))} onFirst={setPlan} onStart={(n) => void begin(n)} onKeep={include} can={(s) => builds(s, all)} onSteps={openSteps} onOrder={reorder} onReset={() => run(...placed.map((i): Op => ({ op: 'set', id: i.id, props: { turn: none } })))} onClose={cancel} />
        )}
        {step !== null && (
          <Presenting deck={deck} at={at!} from={pictures} typed={typed} lent={lent} veil={veil} onKey={stepKey} onGo={go} onStop={() => void quit()} list={stops} setList={setStops} stir={stir} />
        )}
        {(busy || gone || silent) && !SHOT && <div className="toast" role="status">{gone ? 'This canvas was renamed or moved to the trash. Changes here are not saved.' : silent ? 'Lost the connection to Skitter. Is it still running?' : busy}</div>}
      </div>
      <input ref={fileInput} type="file" multiple hidden onChange={(e) => (addFiles([...e.target.files!]), (e.target.value = ''))} />
      {!bare && (
        <ChatPanel where={where} state={state} say={say} onVersion={(canvas, id) => goVersion(where, canvas, cam, id)} onSee={(ids) => fit(ids)} onUnsketch={unsketch} chats={state.chats} ready={info.chat} docked={chatOn} setDocked={setDock} width={dockW} setWidth={(w) => { const n = dockWidth(w); setDockW(n); localStorage.setItem('skitter-dock-w', String(n)) }} goName={goName} onConnect={() => setDialog('connect')} marks={marks.map((m) => m.id)} blank={!all.length && !sketches.some((d) => d.items.length)} about={about} pick={pick} open={chat} setOpen={setChat} onFiles={(files) => addFiles(files)}
          onDrop={dropAbout} onClearPick={() => setPick(null)} onGo={goTo} />
      )}
      {!SHOT && <PeekCard where={where} off={!!inside || moving || step !== null} />}
      {playing && doc && <Player start={playing} doc={doc} where={where} v={state.v} lives={lives} onClose={() => setPlaying('')} />}
      {menu && <Menu {...menu} onClose={() => setMenu(null)} />}
      {dialog === 'connect' && <Connect mcp={info.mcp} env={info.mcpEnv} dir={info.dir} brains={info.brains} onClose={() => setDialog(null)} />}
      {dialog === 'send' && <SendDialog project={where.project} canvas={where.canvas} book={info.tree.find((t) => t.project === where.project)?.canvases.filter((c) => c.count).length ?? 1} onClose={() => setDialog(null)} />}
      {dialog === 'gallery' && <Gallery where={where} onClose={() => setDialog(null)} onUsed={(ids) => (setDialog(null), setSel(ids), fit(ids))} />}
      {dialog === 'linkmap' && <LinkMap where={where} onGo={openRef} onClose={() => setDialog(null)} />}
      {page && <NotePage key={page.id} where={where} {...page} item={find(page.id)} rev={state.rev} say={say} onClose={() => (setPage(null), stage.current?.focus({ preventScroll: true }))} onGo={openFromPage} onFollow={followFromPage} onTag={(tag) => (setPage(null), showTag(tag))} />}
      {dialog === 'help' && <Help onClose={() => setDialog(null)} />}
      {dialog === 'commands' && (
        <Palette onClose={() => setDialog(null)} more={elsewhere} actions={[
          ...(sel.length ? flat(selection).map((a) => ({ ...a, group: 'Selection' })) : []),
          ...byFact.map((a) => ({ ...a, group: 'Cards' })),
          ...tools.map(([t, name, k, , sh]) => ({ name, keys: k, group: 'Draw', run: () => choose(t, sh) })),
          ...SHAPE_ICONS.filter(([k]) => !['round', 'diamond', 'ellipse'].includes(k)).map(([k, name]) => ({ name, group: 'Draw', run: () => choose('shape', k) })),
          { name: 'Table', group: 'Draw', run: newTable },
          { name: 'Insert a link or file', keys: 'I', group: 'Draw', run: () => setPop('insert') },
          { name: 'Gallery', group: 'Draw', run: () => setDialog('gallery') },
          ...Object.entries(TEMPLATES).map(([t, v]) => ({ name: `New ${v.name.toLowerCase()} note`, group: 'Notes', run: () => void addTemplate(t as Template) })),
          ...views.map((a) => ({ ...a, group: 'View' })),
          { name: 'Undo', keys: keys('Ctrl Z'), group: 'Edit', off: !state.canUndo, run: undo }, { name: 'Redo', keys: keys('Ctrl Shift Z'), group: 'Edit', off: !state.canRedo, run: redo },
          { name: 'Change the project look', group: 'View', run: () => setPop('look') }, { name: 'Light or dark', group: 'View', run: flipTheme }, { ...cursorAction, group: 'View' }, { name: pace.on ? 'Let every frame run at full speed' : 'Save power on small frames', group: 'View', run: () => pace.toggle() },
          { name: 'Ask the agent', keys: '/', group: 'Chat', run: ask }, { name: 'Connect another agent (MCP)', group: 'Chat', run: () => setDialog('connect') },
          ...parts.filter((a) => a.name).flatMap((a) => [{ name: a.name, group: 'Places', run: () => visit(a) }, ...a.sections.map((s) => ({ name: s.title || 'Section', group: `Places, ${a.name}`, run: () => visit(s) }))]),
          { name: 'New canvas', group: pretty(where.project), run: () => setPop('canvas') }, { name: 'All projects', group: 'Go to', run: () => (location.hash = '') },
          ...all.filter((i) => i.text || i.title).map((i) => ({ name: (i.text || i.title).slice(0, 70), group: `${NAMES[i.shape ?? ''] ?? i.type} on this canvas`, run: () => (setSel([i.id]), cam.fly(i, 160, 1.1)) })),
          ...info.tree.flatMap((t) => t.canvases.map((c) => ({ name: called(c.name, c.parts[0]?.name), group: pretty(t.project), off: t.project === where.project && c.name === home, run: () => (location.hash = `${t.project}/${c.name}`) }))),
        ]} />
      )}
    </main>
  )
}

function livePath(pts: number[], weight?: 1 | 2 | 3) {
  let [x, y, X, Y] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let k = 0; k < pts.length; k += 3) (x = Math.min(x, pts[k])), (y = Math.min(y, pts[k + 1])), (X = Math.max(X, pts[k])), (Y = Math.max(Y, pts[k + 1]))
  return inkPath(pts.map((v, i) => (i % 3 === 0 ? v - x : i % 3 === 1 ? v - y : v)), Math.max(1, X - x), Math.max(1, Y - y), weight, { x, y })
}

/** Shown on an empty canvas, pointing at the things to try first. */
function Welcome() {
  return (
    <div className="hello">
      <Dunes className="at-board" />
      <div className="draw-hint"><svg viewBox="0 0 60 70" aria-hidden><path d="M12 66C40 60 46 36 34 8M22 20L34 7L45 22" /></svg><span>Pick a shape and drag</span></div>
      <h1>Draw it, drop it in, or ask for it</h1>
      <p>Double-click anywhere to type. Paste a link, a picture or a file. It all goes on the canvas.</p>
    </div>
  )
}
