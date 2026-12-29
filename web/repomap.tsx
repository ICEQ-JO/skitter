import { useEffect, useRef } from 'react'
import { Plug, X } from 'lucide-react'
import { mapAsk, updateAsk } from '../src/repomap.ts'
import { Line } from './connect.tsx'

/** What to paste into an agent that works in a repo. The chat here cannot read code, so it is not offered. */
export function RepoMap({ onConnect, onClose }: { onConnect: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => void ref.current!.showModal(), [])
  return (
    <dialog className="connect repomap" ref={ref} aria-label="Map a repo" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <header><h2>Map a repo</h2><button className="icon" aria-label="Close" onClick={onClose}><X /></button></header>
      <p>Your agent reads your code and draws it: a map you can zoom into, with boxes that lead to the code. The agent in your terminal or editor does this, not the chat here.</p>
      <h3>1. Connect your agent, once</h3>
      <button onClick={onConnect}><Plug />Connect an agent</button>
      <h3>2. Paste this to it, in your repo's folder</h3>
      <Line text={mapAsk()} />
      <h3>Later, when the code has changed</h3>
      <Line text={updateAsk()} />
    </dialog>
  )
}
