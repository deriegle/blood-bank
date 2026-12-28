import { test } from 'node:test'
import assert from 'node:assert/strict'
import worker from '../scripts/worker.mjs'
import catalog from '../data/catalog.json' with { type: 'json' }
const get = (path) => worker.fetch(new Request('https://blood-bank.org/api/' + path))
const read = async (path) => (await get(path)).json()

test('search is bounded and returns stable, non-overlapping pages of summaries', async () => {
  const discovery = await read('discovery')
  const seen = new Set()
  for (let page = 1; page <= Math.ceil(discovery.package_count / 25); page++) {
    const result = await read('v1/search?includeThirdParty=true&sort=az&per_page=25&page=' + page)
    assert.equal(result.snapshot_id, discovery.snapshot_id)
    assert.equal(result.total_pages, Math.ceil(discovery.package_count / 25))
    assert.ok(result.items.length <= 25)
    for (const item of result.items) {
      assert.ok(!seen.has(item.id))
      assert.ok(!item.versions)
      seen.add(item.id)
    }
  }
  assert.equal(seen.size, catalog.packages.length)
  assert.equal((await read('v1/search?q=HTTP')).items[0].name, 'http')
  assert.ok(
    (await read('v1/search?category=Databases')).items.every((x) => x.category === 'Databases'),
  )
  assert.deepEqual((await read('v1/search?page=9999')).items, [])
  for (const invalid of [
    'page=-1',
    'page=1.5',
    'per_page=26',
    'per_page=0',
    'sort=all',
    'limit=1000',
  ]) {
    assert.equal(get('v1/search?' + invalid).status, 400)
  }
  assert.equal(get('v1/index.json').status, 404)
})

test('every package has matching detail and version records', async () => {
  const { snapshot_id } = await read('discovery')
  const { packages } = catalog
  assert.ok(packages.some((p) => p.name === 'http'))
  for (const item of packages) {
    const detail = await read('v1/packages/' + item.id + '.json')
    const history = await read('v1/versions/' + item.id + '.json')
    assert.equal(detail.snapshot_id, snapshot_id)
    assert.equal(history.snapshot_id, snapshot_id)
    assert.deepEqual(detail.package, item)
    assert.deepEqual(history.versions, item.versions)
    assert.ok(item.description && item.category)
    if (item.official) {
      assert.equal(item.repo, 'anomalyco/blood')
      assert.ok(item.path.startsWith('pkg/'))
      for (const version of item.versions) {
        assert.match(version.tag, /^v\d+\.\d+\.\d+$/)
        assert.equal(typeof version.capabilities_declared, 'boolean')
        assert.equal(typeof version.ffi, 'boolean')
        if (version.release_url)
          assert.equal(
            version.release_url,
            'https://github.com/' + item.repo + '/releases/tag/' + version.tag,
          )
      }
    }
  }
})

test('source, stars and package metadata filters combine before pagination', async () => {
  const defaults = await read('v1/search')
  assert.equal(defaults.total, catalog.packages.filter(p => p.official).length)
  assert.deepEqual(await read('v1/search?includeThirdParty=false'), defaults)
  assert.equal((await read('v1/search?q=eventemitter')).total, 0)
  const mixed = await read('v1/search?includeThirdParty=true')
  assert.equal(mixed.total, catalog.packages.length)
  assert.ok(mixed.items.some(p => p.official))
  const { items, total } = await read('v1/search?includeThirdParty=true&q=eventemitter')
  assert.equal(total, 1)
  const [community] = items
  assert.equal(community.name, 'eventemitter')
  assert.equal(community.official, false)
  const path = 'v1/search?includeThirdParty=true&repo=r3diance/blood-eventemitter&ffi=false&category=Events&min_stars='
  assert.equal((await read(path + community.stars)).total, 1)
  assert.equal((await read(path + (community.stars + 1))).total, 0)
  const first = await read('v1/search?early=true&per_page=1&sort=stars')
  assert.ok(first.total > 1)
  assert.equal(first.items.length, 1)
  assert.ok(first.items[0].official && first.items[0].early)
  for (const query of [
    'includeThirdParty=yes',
    'min_stars=-1',
    'min_stars=0.5',
    'min_stars=1&min_stars=3',
    'ffi=1',
    'early=maybe',
    'repo=bad',
  ])
    assert.equal(get('v1/search?' + query).status, 400)
})

test('selected versions keep only their own relations and preserve navigation', async () => {
  const path = 'v1/packages/eventemitter.json'
  const full = await read(path)
  assert.equal(full.package.versions.length, 4)
  for (const version of ['v0.2.1', '0.2.1', 'latest']) {
    const one = await read(path + '?version=' + version)
    const expected = version === 'latest' ? 'v0.3.0' : 'v0.2.1'
    assert.deepEqual(
      one.package.versions.map((v) => v.tag),
      [expected],
    )
    assert.deepEqual(
      one.relations.map((v) => v.tag),
      [expected],
    )
    assert.deepEqual(one.available_tags, full.available_tags)
  }
  assert.equal(get(path + '?version=missing').status, 404)
  assert.equal(get(path + '?version=').status, 400)
  assert.equal(get(path + '?version=latest&version=v0.1.0').status, 400)
})
