import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const base = process.env.BANK_URL || 'http://127.0.0.1:4173'
const get = async path => {
  const response = await fetch(base + path)
  assert.equal(response.status, 200, path)
  return response
}
const discovery = await (await get('/api/discovery')).json()
assert.ok(discovery.endpoints.package.evidence)
const { search } = discovery.endpoints
const filters = new URLSearchParams({
  kind: 'library', includeThirdParty: 'false', verifiedFor: '0.0.25',
  capability: 'none', ffi: 'false', sort: 'az', per_page: '2'
})
for (const key of filters.keys()) assert.ok(search.parameters[key], key)
const page = await (await get(search.path + '?' + filters)).json()
assert.equal(page.snapshot_id, discovery.snapshot_id)
assert.equal(page.items.length, 2)
assert.ok(page.items.every(item =>
  item.official && item.kind === 'library' && item.verified_tag && item.ffi === false
))
const detail = async (id, version) => {
  const query = '?version=' + encodeURIComponent(version)
  const url = discovery.endpoints.package.path.replace('{id}', id) + query
  const data = await (await get(url)).json()
  assert.equal(data.snapshot_id, discovery.snapshot_id)
  assert.equal(data.package.versions.length, 1)
  const [record] = data.package.versions
  const html = await (await get('/package/' + id + query)).text()
  assert.ok(html.includes(record.sha))
  return { data, html, record }
}
const redis = await detail('redis', 'v0.0.26')
assert.equal(redis.record.tag, 'v0.0.26')
assert.ok(redis.record.documentation.signatures.length <= 12)
assert.ok(redis.html.includes('Public declarations'))
assert.ok(redis.html.includes(redis.record.documentation.license_heading))
assert.ok(redis.data.relations[0].transitive.some(row => row.id === 'tls'))
assert.ok(redis.data.context.examples.length <= 6)
assert.match(redis.html, /Type check passed/)
assert.ok(discovery.verified_compilers.includes('0.0.28'))
assert.ok(discovery.verified_compilers.includes('0.0.25'))
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'))
const allowed = JSON.parse(await readFile(new URL('../checks/daytona/allowlist.json', import.meta.url), 'utf8'))
const census = JSON.parse(await readFile(new URL('../data/census.json', import.meta.url), 'utf8'))
const repoIds = new Map(census.repositories.map(({ repo }) => [repo.full_name, repo.id]))
for (const id of allowed) {
  const pkg = catalog.packages.find(p => p.id === id)
  assert.ok(pkg, id)
  const manifest = [pkg.path, 'package.blood'].filter(Boolean).join('/')
  const hash = createHash('sha256').update(manifest).digest('hex').slice(0, 16)
  assert.equal(id, `gh-${repoIds.get(pkg.repo)}-${hash}`)
}
const pins = JSON.parse(await readFile(new URL('../checks/daytona/releases.json', import.meta.url), 'utf8'))
for (const compiler of ['0.0.28', ...pins.map(pin => pin.compiler)]) {
  assert.ok(discovery.verified_compilers.includes(compiler))
  const expected = new Set(catalog.packages
    .filter(p => p.official && p.versions.some(v => v.tag === 'v' + compiler))
    .map(p => p.id))
  const verified = new Set()
  for (let n = 1; n <= Math.ceil(expected.size / 25); n++) {
    const result = await (await get(search.path + '?verifiedFor=' + compiler + '&includeThirdParty=false&kind=all&per_page=25&page=' + n)).json()
    assert.equal(result.total, expected.size)
    for (const item of result.items) {
      assert.ok(item.official)
      assert.equal(item.verified_tag, 'v' + compiler)
      verified.add(item.id)
    }
  }
  assert.deepEqual(verified, expected)
}
const community = JSON.parse(await readFile(new URL('../data/community-checks.json', import.meta.url), 'utf8'))
for (const check of community) {
  const pkg = catalog.packages.find(p => p.id === check.id)
  assert.equal(pkg.official, false)
  const tag = pkg.versions.find(v => v.sha === check.sha).tag
  const { record, html } = await detail(pkg.id, tag)
  assert.deepEqual(record.compatibility, check)
  if (pkg.name === 'eventemitter' && pkg.repository_id === 1511881673) {
    assert.equal((await detail('eventemitter', tag)).data.package.id, pkg.id)
    assert.equal((await (await get('/api/v1/versions/eventemitter.json')).json()).id, pkg.id)
    assert.equal(record.previous_checks[0].status, 'resolution_failed')
    assert.equal(check.scope, 'library')
    assert.equal(check.with_tests_status, 'compiler_failed')
    assert.match(html, /Library only.+including tests failed/)
  }
  const result = await (await get(search.path + '?kind=all&verifiedFor=' + check.compiler + '&repo=' + pkg.repo)).json()
  const passed = check.status === 'passed'
  assert.equal(result.items.some(item => item.id === pkg.id && item.verified_tag === tag), passed)
  assert.ok(html.includes(passed ? 'Type check passed' : 'Type check failed'))
}
// Cross-check verified author search against exact catalog identities, including
// multiple workspace siblings with the same commit and release tag.
const byAuthor = new Map()
for (const check of community.filter(row => row.status === 'passed')) {
  const owner = catalog.packages.find(pkg => pkg.id === check.id).repo.split('/')[0]
  const key = new URLSearchParams({ author: owner, verifiedFor: check.compiler, kind: 'all', per_page: '25' }).toString()
  if (!byAuthor.has(key)) byAuthor.set(key, new Set())
  byAuthor.get(key).add(check.id)
}
for (const [query, expected] of byAuthor) {
  const found = new Set()
  for (let n = 1; n <= Math.ceil(expected.size / 25); n++) {
    const result = await (await get(search.path + '?' + query + '&page=' + n)).json()
    assert.equal(result.total, expected.size)
    for (const item of result.items) found.add(item.id)
  }
  assert.deepEqual(found, expected)
}
const terminal = await detail('ui.terminal', 'v0.0.28')
assert.equal(terminal.record.compatibility.compiler, '0.0.28')
assert.equal(terminal.record.compatibility.sha, terminal.record.sha)
assert.match(terminal.html, /Type check passed/)
const checked = await detail('csv', 'v0.0.25')
assert.equal(checked.record.compatibility.sha, checked.record.sha)
assert.equal(checked.record.compatibility.status, 'passed')
assert.match(checked.html, /Type check passed/)
for (const { html } of [checked, redis, terminal]) {
  assert.match(html, /Checked offline in an isolated Linux x86-64 sandbox\. Runtime behavior and safety are untested\./)
  assert.doesNotMatch(html, /Offline fixture only|Daytona/i)
}
const older = await detail('csv', 'v0.0.24')
assert.equal(older.record.compatibility, undefined)
assert.doesNotMatch(older.html, /Type check passed/)
const batatui = await detail('gh-1508632847-8872893bfa0e2851', 'v0.1.1')
assert.ok(batatui.html.includes('github:orhun/batatui@' + batatui.record.sha))
for (const path of ['/data/checks.json', '/data/official-checks.json', '/data/community-checks.json', '/data/census-cache/cursor.json']) {
  assert.equal((await fetch(base + path)).status, 404)
}
console.log('Verified pinned package evidence, isolation of verdicts, install target and private paths.')
