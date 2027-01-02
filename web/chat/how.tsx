// How the next message is answered: right away, side by side, or with a plan first.
import { useState } from 'react'
import { Check, ChevronDown, ListOrdered, MessageSquare, Split } from 'lucide-react'
import { careful, setCareful, useCareful } from '../brain.tsx'
import { Pop } from './pop.tsx'

export type HowTo = 1 | 2 | 3 | 'plan'
const HOW: [HowTo, string, string, typeof Split][] = [
  [1, 'One answer', 'The agent starts right away', MessageSquare],
  [2, '2 ways', 'Two drawings side by side, you keep one', Split],
  [3, '3 ways', 'Three drawings side by side, you keep one', Split],
  ['plan', 'Plan first', 'See the parts as cards, change them, press Go', ListOrdered],
]

export function How({ how, busy, pick }: { how: HowTo; busy: boolean; pick: (h: HowTo) => void }) {
  const asks = useCareful()
  const [, name, , Icon] = HOW.find(([h]) => h === how)!
  return (
    <Pop className={`how ${how === 1 ? '' : 'on'}`} label={`How it answers: ${name}`} title="One answer, 2 or 3 ways, or a plan first" wide button={<><Icon /><span>{name}</span><ChevronDown className="tiny" /></>}>
      {(close) => <>
        {busy && <p>Ways and plans can start when the agent is done.</p>}
        {HOW.map(([h, name, about, I]) => <button type="button" role="menuitemradio" aria-checked={how === h} data-how={h} key={h} disabled={busy && h !== 1} onClick={() => (pick(h), close())}><I /><span>{name}<small>{about}</small></span>{how === h && <Check />}</button>)}
        <button type="button" role="menuitemcheckbox" className="careful" aria-checked={asks} onClick={() => setCareful(!careful())}><span>Ask before changing my things<small>Changes show as suggestions, to keep or reject</small></span><i /></button>
      </>}
    </Pop>
  )
}
