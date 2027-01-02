// The way between the bar and the panel. It is one box: it slides over, and the panel comes in behind it.
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { calm } from '../camera.ts'

const EASE = 'cubic-bezier(0.22, 1, 0.3, 1)'
const MS = 340
const phone = () => innerWidth <= 760

export function useTravel(box: RefObject<HTMLElement | null>, docked: boolean) {
  const was = useRef({ docked, from: null as DOMRect | null, all: null as DOMRect | null })
  // The page still shows the old place while the new one is being worked out.
  if (was.current.docked !== docked) was.current = { docked, from: box.current?.querySelector('.composer')?.getBoundingClientRect() ?? null, all: box.current?.getBoundingClientRect() ?? null }
  useLayoutEffect(() => {
    const { from, all } = was.current
    was.current.from = null
    const el = box.current
    const ask = el?.querySelector<HTMLElement>('.composer')
    if (!el || !ask || !from || !all || calm()) return
    const how = { duration: MS, easing: EASE }
    if (phone()) {
      if (docked) return void el.animate([{ translate: `0 ${innerHeight - from.top - 60}px` }, { translate: '0 0' }], how)
      return ghost(all, { translate: '0 100%' }, how)
    }
    // The bar carries its surface along. Into the panel only the box moves, onto a surface that comes in from the side.
    const mover = docked ? ask : el
    const to = mover.getBoundingClientRect()
    const by = docked ? from.left - to.left : from.left + from.width / 2 - to.left - to.width / 2
    mover.animate([{ transform: `translate(${by}px, ${from.bottom - to.bottom}px)`, width: `${from.width}px` }, { transform: 'none', width: `${to.width}px` }], how)
    if (!docked) return ghost(all, { translate: '100% 0' }, how)
    el.querySelector('.sheet')?.animate([{ translate: '100% 0' }, { translate: '0 0' }], how)
    for (const part of el.querySelectorAll('header, .flow, .threads, .waiting')) part.animate([{ opacity: 0, translate: '28px 0' }, { opacity: 0, translate: '18px 0', offset: 0.25 }, { opacity: 1, translate: '0 0' }], how)
  }, [docked])

  /** On a phone the sheet follows a finger on its top edge, and goes when it is thrown down. */
  return (close: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!phone() || e.pointerType === 'mouse') return
      const el = box.current!
      const head = e.currentTarget
      const [y0, t0] = [e.clientY, e.timeStamp]
      let by = 0
      const move = (m: PointerEvent) => {
        by = Math.max(0, m.clientY - y0)
        if (by > 6 && !head.hasPointerCapture(m.pointerId)) head.setPointerCapture(m.pointerId)
        el.style.translate = `0 ${by}px`
      }
      const up = (m: PointerEvent) => {
        for (const n of ['pointermove', 'pointerup', 'pointercancel'] as const) head.removeEventListener(n, n === 'pointermove' ? move : up)
        el.style.translate = ''
        const fast = by / Math.max(1, m.timeStamp - t0) > 0.5
        if (m.type === 'pointerup' && (by > 140 || (fast && by > 30))) return close()
        if (by && !calm()) el.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], { duration: 220, easing: EASE })
      }
      head.addEventListener('pointermove', move)
      head.addEventListener('pointerup', up)
      head.addEventListener('pointercancel', up)
    },
  })
}

/** What is left behind is only a surface. The words in it are gone already. */
function ghost(r: DOMRect, to: Keyframe, how: KeyframeAnimationOptions) {
  const g = document.createElement('i')
  g.className = 'dock-ghost'
  Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
  document.querySelector('.board')?.append(g)
  g.animate([{ translate: '0 0' }, to], { ...how, duration: 260 }).finished.finally(() => g.remove())
}
