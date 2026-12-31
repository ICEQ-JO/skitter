import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const read = (f: string) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'))

test('the MCP Registry is told the version and names that npm has', () => {
  const pkg = read('package.json')
  const listing = read('server.json')
  assert.equal(listing.version, pkg.version)
  assert.equal(listing.name, pkg.mcpName)
  assert.deepEqual(listing.packages.map((p: { identifier: string; version: string }) => [p.identifier, p.version]), [[pkg.name, pkg.version]])
  assert.ok(listing.description.length <= 100)
})
