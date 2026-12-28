import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from '../scripts/build.mjs'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'

test('every real package, version and manifest survives the static export', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const temp = await mkdtemp(join(tmpdir(), 'bb-export-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  for (const folder of ['web', 'skills', 'mcp', 'data'])
    await cp(join(root, folder), join(temp, folder), { recursive: true })
  const { snapshot_id } = await build(temp)
  const read = async (path) =>
    JSON.parse(await readFile(join(temp, 'dist/api/v1', path + '.json'), 'utf8'))
  const { packages } = await read('index')
  assert.ok(packages.some((p) => p.name === 'http'))
  for (const item of packages) {
    const detail = await read('packages/' + item.id)
    const history = await read('versions/' + item.id)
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
