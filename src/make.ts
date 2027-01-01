// "Make it real" on the server: a picture of the sketch and a ready message, sent through the chat like any other.
import { addPicture, ask, available, type Ask } from './chat.ts'
import { takePicture } from './picture.ts'
import { AGAIN, MAKE, SHAPED, sketchOf } from './real.ts'
import { Oops, type Board } from './store.ts'

export async function makeReal(b: Board, a: Ask & { ids?: string[]; as?: string }, port: number, base: string) {
  const { ids, marks, screen } = sketchOf(b.snap.doc, Array.isArray(a.ids) ? a.ids.map(String) : [])
  if (!ids.length) throw new Oops('Select the sketch first.')
  // Without a browser for the picture the agent can still read the drawing on the canvas.
  const png = available() ? await takePicture(b, ids, { dark: false, clear: false }, base, 1568).catch(() => null) : null
  const shapes = a.as === 'shapes' && !screen
  return ask(b, { ...a, text: shapes ? SHAPED : screen ? AGAIN : MAKE, about: ids, marks, pics: png ? [addPicture(b, 'image/png', png)] : [], real: shapes ? 'shapes' : true }, port)
}
