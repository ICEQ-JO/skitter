// Today's note: the server finds or makes it, the page goes there.
import { dayOf } from '../src/notes.ts'
import { post } from './api.ts'

export const askToday = (project: string) => post<{ canvas: string; id: string; made: boolean }>('today', { project, day: dayOf(new Date()) })

/** Leaves word for the canvas that is about to open: show this note, and open it as a page. */
export function goNote(project: string, canvas: string, id: string, fresh?: boolean) {
  sessionStorage.setItem('skitter-goto', id)
  sessionStorage.setItem('skitter-page', id)
  if (fresh) sessionStorage.setItem('skitter-page-new', '1')
  location.hash = `${project}/${canvas}`
}
export async function goToday(project: string) {
  const r = await askToday(project)
  if (r) goNote(project, r.canvas, r.id, r.made)
}
