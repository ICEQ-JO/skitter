import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import hand from '@fontsource-variable/shantell-sans/files/shantell-sans-latin-wght-normal.woff2?url'
import { INKS, RANGE, tidy, type Ink, type Tune } from '../src/tune.ts'
import type { Doc, Item } from '../src/types.ts'

let font: Promise<ArrayBuffer | undefined> | undefined
const sent = new WeakMap<Window, string>()

/** Tells a screen how it is tuned, wherever it is open. */
function tell(id: string, tune: Tune | null) {
  for (const f of document.querySelectorAll<HTMLIFrameElement>(`[data-frame="${CSS.escape(id)}"]`)) post(f.contentWindow!, tune)
}
async function post(to: Window, tune: Tune | null) {
  const say = JSON.stringify(tune)
  if (sent.get(to) === say || (!tune && !sent.has(to))) return
  sent.set(to, say)
  // A frame may not fetch fonts, so the hand font goes with the message. Without it the system's own is used.
  const data = tune?.look === 'sketch' ? await (font ??= fetch(hand).then((r) => r.arrayBuffer(), () => undefined)) : undefined
  to.postMessage({ sk: 'tune', tune, font: data }, '*')
}

/** Open frames follow what is saved, also after undo, and a frame that loads again hears it again. */
export function useTune(doc: Doc | undefined) {
  const items = useRef(doc?.items)
  items.current = doc?.items
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.data?.sk !== 'hello') return
      const f = [...document.querySelectorAll<HTMLIFrameElement>('[data-frame]')].find((x) => x.contentWindow === e.source)
      const item = items.current?.find((i) => i.id === f?.dataset.frame)
      if (!f || !item) return
      sent.set(f.contentWindow!, '')
      void post(f.contentWindow!, item.tune ?? null)
    }
    addEventListener('message', on)
    return () => removeEventListener('message', on)
  }, [])
  useEffect(() => {
    for (const i of doc?.items ?? []) if (i.type === 'html') tell(i.id, i.tune ?? null)
  }, [doc])
}

const NAMES: Record<Ink, string> = { bg: 'Background', surface: 'Surface', fg: 'Text', accent: 'Accent' }
/** A color input only takes #rrggbb. */
const hex = (color: string) => {
  const pen = document.createElement('canvas').getContext('2d')!
  pen.fillStyle = color
  return /^#[\da-f]{6}$/.test(String(pen.fillStyle)) ? String(pen.fillStyle) : '#888888'
}

type Props = { item: Item; design: string; onSave: (tune: Tune | null) => Promise<unknown>; onUndo: (again: boolean) => void; onClose: () => void }

/** Sliders for one screen. It changes as you drag, and letting go saves one step that undo takes back. */
export function TunePanel({ item, design, onSave, onUndo, onClose }: Props) {
  const [draft, setDraft] = useState<Tune>()
  const unsaved = useRef<Tune>(undefined)
  const panel = useRef<HTMLDivElement>(null)
  const tune = draft ?? item.tune ?? {}
  const read = (k: string) => design.match(new RegExp(`--${k}:\\s*([^;}]+)`))?.[1].trim() ?? ''

  const change = (more: Tune) => {
    const next = { ...tune, ...more }
    unsaved.current = next
    setDraft(next)
    tell(item.id, tidy(next))
  }
  const now = useRef(item.tune)
  now.current = item.tune
  const last = useRef<string>(undefined) // what was sent last. The screen hears of it a moment later
  const saving = useRef(false)
  const save = useRef(async () => {})
  save.current = async () => {
    if (saving.current) return // the one on its way goes on with what is new
    saving.current = true
    while (unsaved.current) {
      const out = tidy(unsaved.current)
      const say = JSON.stringify(out)
      unsaved.current = undefined
      if (say === JSON.stringify(now.current ?? null) && (last.current ?? say) === say) continue
      last.current = say
      await onSave(out).catch(() => {})
    }
    saving.current = false
    setDraft(undefined)
  }
  // The browser's own change comes when a slider is let go. React's comes on every move.
  useEffect(() => {
    const on = () => void save.current()
    const el = panel.current!
    el.addEventListener('change', on)
    return () => (el.removeEventListener('change', on), void save.current())
  }, [])

  const slider = (k: keyof typeof RANGE, label: string, step: number, usual: number, shown: (n: number) => string) => (
    <label className="knob">
      <span>{label}<output>{tune[k] === undefined ? 'As drawn' : shown(tune[k]!)}</output></span>
      <input type="range" aria-label={label} min={RANGE[k][0]} max={RANGE[k][1]} step={step} value={tune[k] ?? usual} onChange={(e) => change({ [k]: +e.target.value })} />
    </label>
  )
  const keys = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase()
    if (k === 'escape') e.stopPropagation(), onClose()
    // The canvas leaves the keys of a field alone, so undo is passed on from here.
    else if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) e.preventDefault(), onUndo(k === 'y' || e.shiftKey)
  }
  const percent = (n: number) => `${Math.round(n * 100)}%`
  return (
    <div ref={panel} className="ui popover side-panel knobs" role="dialog" aria-label="Knobs" onKeyDown={keys}>
      <header><h2>Knobs</h2><button className="icon" aria-label="Close" onClick={onClose}><X /></button></header>
      <p>Changes only this screen. Its code and the project look stay as they are.</p>
      <div className="looks" role="group" aria-label="Rough to real">
        {([['sketch', 'Sketch'], ['wire', 'Wireframe'], [undefined, 'Finished']] as const).map(([look, name]) => (
          <button key={name} aria-pressed={tune.look === look} onClick={() => (change({ look }), void save.current())}>{name}</button>
        ))}
      </div>
      {slider('space', 'Spacing', 0.05, 1, percent)}
      {slider('radius', 'Corners', 1, Math.min(32, parseInt(read('radius')) || 0), (n) => `${n}px`)}
      {slider('type', 'Text size', 0.05, 1, percent)}
      {tune.look ? <p>Colors show on the finished screen.</p> : (
        <>
          <div className="colors">
            {INKS.map((k) => <label key={k}><input type="color" value={tune.colors?.[k] ?? hex(read(k))} onChange={(e) => change({ colors: { ...tune.colors, [k]: e.target.value } })} />{NAMES[k]}</label>)}
          </div>
          <p>Colors reach what uses the look&rsquo;s colors.</p>
        </>
      )}
      <button className="link" disabled={!tidy(tune)} onClick={() => { unsaved.current = {}; setDraft({}); tell(item.id, null); void save.current() }}>Back to as drawn</button>
    </div>
  )
}
