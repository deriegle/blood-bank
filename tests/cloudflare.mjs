import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:8787'
async function get(path, status = 200) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(30000) })
  assert.equal(response.status, status, path)
  return response
}

const meta = await (await get('/api/discovery')).json()
assert.ok(meta.package_count > 0)
const page = await (await get('/api/v1/search?q=http&includeThirdParty=false&per_page=2')).json()
assert.equal(page.snapshot_id, meta.snapshot_id)
assert.ok(page.items.length > 0 && page.items.length <= 2)
assert.ok(page.items.every(item => item.official))
assert.match((await get('/SKILL.md')).headers.get('content-type'), /text\/markdown/)
for (const path of ['/data/catalog.json', '/data/census.json', '/package.lock', '/server.blood']) {
  await get(path, 404)
}
console.log('Local Worker routed the snapshot and skill, and private files stayed inaccessible.')
