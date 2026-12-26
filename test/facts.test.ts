import assert from 'node:assert/strict'
import test from 'node:test'
import { has, isDay, late } from '../src/facts.ts'
import type { Item } from '../src/types.ts'

test('a day that has gone by is marked until the card is done', () => {
  const now = '2027-02-01'
  assert.ok(late({ due: '2027-01-31', status: 'doing' }, 'due', now))
  assert.ok(!late({ due: '2027-01-31', status: 'Done' }, 'due', now))
  assert.ok(!late({ due: now }, 'due', now)) // today is still in time
  assert.ok(!late({ start: '2026-01-01' }, 'start', now)) // nothing had to be done by then
  assert.ok(!late({ due: 'soon' }, 'due', now))
  assert.ok(isDay('2027-01-31') && !isDay('2027-13-40') && !isDay('2027'))
  assert.ok(has({ facts: { owner: 'Sam' } } as unknown as Item, 'owner', 'sam'))
})
