// A mouse wheel jumps in steps. A touchpad already moves smoothly, and the system lets it glide.
import type { Camera } from './camera.ts'

const KEY = 'skitter-wheel'
/** auto: a mouse wheel zooms and a touchpad moves. The other two are for a device that is taken for the wrong one. */
export type Wheel = 'auto' | 'zoom' | 'move'
export const wheelDoes = (): Wheel => (['zoom', 'move'] as const).find((w) => w === localStorage.getItem(KEY)) ?? 'auto'
export const setWheelDoes = (to: Wheel) => localStorage.setItem(KEY, to)

type Turn = Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'timeStamp'> & { wheelDeltaX?: number; wheelDeltaY?: number; ctrlKey?: boolean }

/** Whole notches of a wheel, or 0. Zooming the page in the browser makes them smaller: dpr puts that right. */
function notches(e: Turn, dpr: number) {
  if (e.deltaMode === 1) return Math.max(1, Math.round(Math.abs(e.deltaY || e.deltaX) / 3))
  // Chrome sends a pinch as Ctrl and a wheel, and says a whole notch for every small bit of it.
  if (e.ctrlKey && Math.abs(e.deltaY) < 30) return 0
  const [x, y] = [Math.abs(e.wheelDeltaX ?? 0), Math.abs(e.wheelDeltaY ?? 0)]
  const w = x || y
  if (!w || (x && y)) return 0
  // A touchpad on a Mac says three for every pixel. A wheel there can say 120 for only a few.
  if (Math.abs(w / Math.abs(e.deltaX || e.deltaY) - 3) < 0.01) return 0
  const n = [w, w * dpr].map((v) => v / 120).find((v) => v > 0.99 && Math.abs(v - Math.round(v)) < 0.02)
  return n ? Math.round(n) : 0
}

/** Tells a mouse wheel from a touchpad: how many notches it turned, or 0 for a touchpad. */
export function teller() {
  let [last, mouse] = [-Infinity, false]
  return (e: Turn, dpr = 1) => {
    const n = notches(e, dpr)
    // One swipe is one device. A fast swipe can pass through a whole notch by chance.
    if (e.timeStamp - last > 180) mouse = !!n
    else if (!n) mouse = false
    last = e.timeStamp
    return mouse ? n : 0
  }
}

const clamp = (n: number, most: number) => Math.max(-most, Math.min(most, n))
export type Rolled = Turn & Pick<WheelEvent, 'clientX' | 'clientY' | 'ctrlKey' | 'metaKey' | 'shiftKey'>

/** first: a mouse wheel zoomed by itself. */
export function wheelTo(cam: Camera, first = () => {}) {
  const tell = teller()
  return (e: Rolled) => {
    const px = e.deltaMode === 1 ? 36 : 1
    const [x, y] = [e.deltaX * px, e.deltaY * px]
    const n = tell(e, devicePixelRatio)
    const held = e.ctrlKey || e.metaKey
    const does = wheelDoes()
    const zoom = held || (!e.shiftKey && !!y && (does === 'zoom' || (does === 'auto' && !!n)))
    // One notch is a sixth closer. Pinching follows the fingers.
    if (zoom && n) {
      if (!held) first()
      return cam.glide({ z: -Math.sign(y) * Math.min(n, 3) * 0.16, px: e.clientX, py: e.clientY }, 60)
    }
    if (zoom) return cam.zoomAt(e.clientX, e.clientY, Math.exp(-clamp(y, 25) * (held ? 0.01 : 0.004)))
    const by = e.shiftKey && !x ? { x: -y, y: 0 } : { x: -x, y: -y }
    if (n) cam.glide(by, 80)
    else cam.pan(by.x, by.y)
  }
}
