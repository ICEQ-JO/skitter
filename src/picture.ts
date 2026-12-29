// A part of a canvas as a picture to send: only what was picked, sharp, with nothing of Skitter's own around it.
import { cropped, room, sharp } from './crop.ts'
import { shoot } from './shot.ts'
import { Oops, type Board } from './store.ts'

export async function takePicture(b: Board, ids: string[], o: { dark: boolean; clear: boolean }, base: string, long = Infinity) {
  const r = room(cropped(b.snap.doc, ids))
  if (!r) throw new Oops('There is nothing here to take a picture of.')
  const k = Math.min(sharp(r), long / Math.max(r.w, r.h))
  const [w, h] = [Math.max(1, Math.round(r.w * k)), Math.max(1, Math.round(r.h * k))]
  const q = new URLSearchParams({ shot: ids.join(',') || 'all', at: [r.x, r.y, r.w, r.h].join(','), theme: o.dark ? 'dark' : 'light', ...(o.clear && { clear: '1' }) })
  return Buffer.from((await shoot(`${base}/?${q}#${b.name}`, w, h, Math.max(w, h), { clear: o.clear })).data, 'base64')
}
