import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { appendFileSync } from 'node:fs'

const base = process.env.BANK_URL || 'http://127.0.0.1:8787'
async function get(path, status = 200, headers = {}) {
  const response = await fetch(base + path, { headers, signal: AbortSignal.timeout(30000) })
  assert.equal(response.status, status, path)
  return response
}

// Editorial changes don't affect the catalog snapshot. Compare the rendered
// fragment with the tested container, excluding injected scripts in the shell.
const projects = await (await get('/projects', 200, { 'HX-Request': 'true' })).text()
assert.match(projects, /\bproject-card\b/)
const digest = createHash('sha256').update(projects).digest('hex')
if (process.env.EXPECT_LIVE_PROJECTS === 'true') {
  if ('EXPECTED_PROJECTS_DIGEST' in process.env) {
    assert.equal(digest, process.env.EXPECTED_PROJECTS_DIGEST, 'Stale Projects page')
  }
} else if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `projects_digest=${digest}\n`)
}

const home = await (await get('/')).text()
assert.match(home, /<title>Blood Bank/)
const poster = /<link rel="preload" href="\/spin\/rotor\.webp"/
assert.match(home, poster)
assert.doesNotMatch(await (await get('/search')).text(), poster)
assert.match((await get('/spin/rotor.webp')).headers.get('content-type'), /^image\/webp/)
if (process.env.EXPECT_LIVE_PROJECTS === 'true') {
  const config = await (await get('/api/v1/projects/config')).json()
  assert.ok(config.mode === 'live' && config.siteKey?.startsWith('0x'))
}
const detail = await get('/package/redis?version=v0.0.24')
assert.match(detail.headers.get('content-type'), /^text\/html/)
assert.match(await detail.text(), /Install redis v0\.0\.24/)
await get('/package/not-a-real-package-id', 404)
await get('/package/redis?version=missing', 404)
await get('/search?page=0', 400)
await get('/home.part', 404)
await get('/api/v1/authors', 404)
await get('/api/v1/activity', 404)
await get('/authors?sort=az')
await get('/api/v1/release-history', 404)
await get('/activity', 404)
await get('/api/v1/versions/redis.json')
const meta = await (await get('/api/discovery')).json()
assert.ok(meta.package_count > 0)
if (process.env.EXPECT_LIVE_PROJECTS === 'true' && 'EXPECTED_SNAPSHOT' in process.env) {
  assert.match(process.env.EXPECTED_SNAPSHOT, /^[0-9a-f]{64}$/)
  assert.equal(meta.snapshot_id, process.env.EXPECTED_SNAPSHOT)
}
const page = await (await get('/api/v1/search?q=http&includeThirdParty=false&per_page=2')).json()
assert.equal(page.snapshot_id, meta.snapshot_id)
assert.ok(page.items.length > 0 && page.items.length <= 2)
assert.ok(page.items.every(item => item.official))
assert.match((await get('/SKILL.md')).headers.get('content-type'), /text\/markdown/)
for (const path of ['/data/catalog.json', '/data/census.json', '/package.lock', '/server.blood']) {
  await get(path, 404)
}
console.log('Verified homepage, API, skill and private file restrictions at', base)

if (!process.env.EXPECT_LIVE_PROJECTS) {
  process.env.BANK_URL = base
  await import('./evidence.mjs')
}
