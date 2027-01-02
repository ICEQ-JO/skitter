// How the cursors of agents move, without a page.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { along, inOrder, MOST, motion, pace, reach, still, timeAt, timeFor, trail, walk } from '../web/reach.ts'

const close = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)
const box = (x: number, y: number, w = 100, h = 60) => ({ x, y, w, h })
const tip = (r: { x: number; y: number }) => ({ x: r.x, y: r.y })

test('a move starts and ends at rest, is fastest in the middle, and bows a little', () => {
  const leg = reach(still({ x: 0, y: 0 }), { x: 400, y: 0, at: 500, ms: 500 }, 0, 500)
  const speed = (t: number) => Math.hypot(motion(leg, t).v.x, motion(leg, t).v.y)
  close(speed(0), 0)
  close(speed(500), 0)
  assert.ok(speed(250) > speed(60) && speed(250) > speed(440))
  const [end, half] = [motion(leg, 500).p, motion(leg, 250).p]
  close(end.x, 400), close(end.y, 0)
  assert.ok(half.y < -10 && half.y > -60, `it bows by ${half.y}`)
  // Long after, it is still there.
  close(motion(leg, 9000).p.x, 400)
})

test('a new target on the way changes neither place nor speed at that moment', () => {
  const first = reach(still({ x: 0, y: 0 }), { x: 400, y: 100, at: 400, ms: 400 }, 0, 400)
  for (const t of [40, 150, 333]) {
    const now = motion(first, t)
    const next = motion(reach(now, { x: -300, y: 50, at: t + 350, ms: 350 }, t, 350), t)
    for (const k of ['p', 'v', 'a'] as const) close(next[k].x, now[k].x, 1e-6), close(next[k].y, now[k].y, 1e-6)
  }
})

test('farther takes longer, within bounds', () => {
  assert.ok(timeFor(40) < timeFor(200) && timeFor(200) < timeFor(800))
  assert.ok(timeFor(0) >= 100 && timeFor(1e6) <= 620)
})

test('cards are gone over row by row, a flow from one to the next', () => {
  const grid = [box(260, 130), box(0, 0), box(130, 8), box(0, 130), box(260, 0), box(130, 125)]
  assert.deepEqual(inOrder(grid).map((r) => `${Math.round(r.x / 130)}${Math.round(r.y / 130)}`), ['00', '10', '20', '01', '11', '21'])
  const [title, far, a, b, c] = [box(0, -100), box(900, -60), box(0, 0), box(200, -20), box(400, 10)]
  assert.deepEqual(along([title, far, a, b, c]), [title, a, b, c, far])
})

test('everything is reached soon, however much there is', () => {
  for (const n of [1, 2, 6, 12, 40]) {
    const all = Array.from({ length: n }, (_, i) => box((i % 8) * 130, Math.floor(i / 8) * 90))
    const plan = pace(all, 5000)
    assert.equal(plan.length, n)
    assert.ok(plan.at(-1)!.at <= MOST)
    const stops = walk(plan, tip, 1000)
    assert.deepEqual(tip(stops[0]), tip(plan[0].r))
    assert.deepEqual(tip(stops.at(-1)!), tip(plan.at(-1)!.r))
    for (const [i, s] of stops.entries()) {
      assert.ok(!i || s.at - stops[i - 1].at > 90, 'faster than a hand')
      assert.ok(s.at - s.ms >= (stops[i - 1]?.at ?? 1000) - 0.001, 'it leaves before it is there')
    }
  }
})

test('a section comes with the first thing in it, and is no stop of its own', () => {
  const [section, a, b] = [box(0, 0, 500, 200), box(20, 50), box(200, 50)]
  const plan = pace([section, a, b], 200)
  assert.deepEqual(plan.map((s) => s.r), [a, b])
  assert.equal(timeAt(plan, section), timeAt(plan, a))
  assert.ok(timeAt(plan, b) > timeAt(plan, a))
})

test('a view that follows gets there without a kick or passing it', () => {
  let [x, v, most] = [0, 0, 0]
  const [first] = trail(0, 0, 1000, 16, 700)
  assert.ok(first < 20, `it jumped by ${first}`)
  for (let i = 0; i < 120; i++) ([x, v] = trail(x, v, 1000, 16, 700)), (most = Math.max(most, x))
  close(x, 1000, 1)
  assert.ok(most <= 1000.01)
})
