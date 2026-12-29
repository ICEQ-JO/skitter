// Knobs: a screen tuned by hand. Kept on the item, applied inside its sandbox by src/frame.js. The screen's code and the project look stay as they are.
export const LOOKS = ['sketch', 'wire'] as const
export const INKS = ['bg', 'surface', 'fg', 'accent'] as const
export type Ink = (typeof INKS)[number]
/** space and type: times as large as drawn. radius: corners in pixels. look: not set is the finished screen. */
export type Tune = { space?: number; type?: number; radius?: number; colors?: Partial<Record<Ink, string>>; look?: (typeof LOOKS)[number] }

export const RANGE = { space: [0.5, 2], type: [0.7, 1.6], radius: [0, 32] } as const

export function isTune(v: unknown): v is Tune {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.entries(v).every(([k, x]) => {
    if (k === 'look') return (LOOKS as readonly unknown[]).includes(x)
    if (k === 'colors') return !!x && typeof x === 'object' && Object.entries(x).every(([n, c]) => (INKS as readonly string[]).includes(n) && /^#[\da-f]{6}$/i.test(String(c)))
    if (!Object.hasOwn(RANGE, k)) return false
    const [min, max] = RANGE[k as keyof typeof RANGE]
    return typeof x === 'number' && x >= min && x <= max
  })
}

/** Without what says nothing. null: nothing is left, so the screen is as drawn. */
export function tidy(t: Tune): Tune | null {
  const out: Tune = { ...t }
  if (out.space === 1) delete out.space
  if (out.type === 1) delete out.type
  if (out.colors && !Object.keys(out.colors).length) delete out.colors
  for (const k of Object.keys(out) as (keyof Tune)[]) if (out[k] === undefined) delete out[k]
  return Object.keys(out).length ? out : null
}
