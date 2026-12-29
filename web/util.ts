import { PACK, packed } from './sent.ts'

const asked = new URLSearchParams(location.search)
export const SHOT = asked.get('shot')
/** A picture for people: only what was picked, in exactly this place. */
const place = SHOT && asked.get('at')?.split(',').map(Number)
export const PICTURE = place && place.length === 4 && place.every(Number.isFinite) ? { ids: SHOT === 'all' ? [] : SHOT!.split(','), at: { x: place[0], y: place[1], w: place[2], h: place[3] }, clear: asked.has('clear') } : null
/** The address of an uploaded file. */
export const fileUrl = (w: { project: string }, src: string) => (/^https?:/.test(src) ? src : PACK ? packed(src) : `/files/${w.project}/${encodeURIComponent(src)}`)
// Georgian is left alone: its capitals are a second alphabet that many fonts do not have.
export const pretty = (s: string) => s.replace(/-/g, ' ').replace(/^(?!\p{Script=Georgian})./u, (c) => c.toUpperCase()).replace(/(?<![\p{L}\p{N}_])(ai|api|dns|ui|ux|css|html|mcp|sql|http)(?![\p{L}\p{M}\p{N}_])/giu, (w) => w.toUpperCase())
/** A canvas nobody named yet goes by its first heading. The folder keeps its name, so links and agents still find it. */
export const called = (name: string, title?: string) => (/^untitled(-\d+)?$/.test(name) && title?.trim() ? title.trim() : pretty(name))
export type Say = (text: string, action?: { name: string; run: () => void }) => void
export const isDark = () => (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
export const flipTheme = () => {
  localStorage.setItem('skitter-theme', (document.documentElement.dataset.theme = isDark() ? 'light' : 'dark'))
}
export const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000)
  const f = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  return m < 1 ? 'Just now' : m < 60 ? f.format(-m, 'minute') : m < 720 || !days ? f.format(-Math.round(m / 60), 'hour') : days < 30 ? f.format(-days, 'day') : new Date(t).toLocaleDateString()
}
document.documentElement.dataset.theme = (PICTURE && asked.get('theme')) || (localStorage.getItem('skitter-theme') ?? '')

/** Whether going back would stay inside Skitter. */
let moves = 0
export const moved = () => void moves++
export const cameFrom = () => moves > 0

export const MAC = /Mac|iPhone|iPad/.test(navigator.userAgent)
export const keys = (s: string) => (MAC ? s.replace('Ctrl ', '⌘') : s)
