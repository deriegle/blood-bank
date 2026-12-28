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
    const result = await read('v1/search?sort=az&per_page=25&page=' + page)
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
