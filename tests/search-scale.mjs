// Local-only benchmark. Start a fresh Blood server for each corpus. Never write
// synthetic observations to the checkout or contact GitHub.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

// Count the original path heuristic separately from the current classifications.
async function audit(origin, visibleCount) {
  const flagged = {}
  const totals = {}
  const ids = new Set()
  for (let page = 1; ; page++) {
    const response = await fetch(origin + '/api/v1/search?kind=all&per_page=25&page=' + page)
    assert.ok(response.ok)
    const { items, total, total_pages } = await response.json()
    for (const { id, kind, path } of items) {
      assert.ok(!ids.has(id), 'Duplicate package across pages')
      ids.add(id)
      totals[kind] = (totals[kind] || 0) + 1
      if (/(^|\/)(examples?|demos?|tests?|bench|benchmarks?)(\/|$)/i.test(path)) {
        flagged[kind] = (flagged[kind] || 0) + 1
      }
    }
    if (page >= total_pages) {
      assert.equal(ids.size, total)
      break
    }
  }
  assert.equal((totals.library || 0) + (totals.unknown || 0), visibleCount)
  console.log({ totals, flagged })
}

async function trial(factor) {
  const dir = await mkdtemp(resolve(tmpdir(), 'bank-search-'))
  let child
  try {
    for (const file of ['web', 'skills']) await symlink(resolve(file), resolve(dir,file))
    await mkdir(resolve(dir, 'data'))
    for (const name of await readdir('data')) {
      if (name.endsWith('.json') && name !== 'census.json') await copyFile('data/' + name, resolve(dir, 'data', name))
    }
    const census = JSON.parse(await readFile('data/census.json', 'utf8'))
    const original = census.repositories.slice()
    let id = original.reduce((max, row) => Math.max(max, row.repo.id), 0)
    for (let i = 1; i < factor; i++) {
      for (const row of original) {
        const repo = { ...row.repo, id: ++id, full_name: 'copy' + i + '-' + row.repo.full_name }
        census.repositories.push({ ...row, repo })
      }
    }
    census.expected = census.repositories.length
    const json = JSON.stringify(census)
    await writeFile(resolve(dir, 'data/census.json'), json)
    const socket = createServer().listen(0, '127.0.0.1')
    await once(socket, 'listening')
    const { port } = socket.address()
    await new Promise(done => socket.close(done))
    const origin = 'http://127.0.0.1:' + port
    const start = performance.now()
    child = spawn(resolve('bank'), ['serve', String(port)], { cwd: dir, stdio: 'inherit' })
    const ready = await Promise.race([
      (async () => {
        while (child.exitCode === null && !child.signalCode && performance.now() - start < 30000) {
          const response = await fetch(origin + '/api/discovery', { signal: AbortSignal.timeout(3000) }).catch(() => null)
          if (response?.ok) return response.json()
          await sleep(10)
        }
      })(),
      once(child, 'exit').then(() => null)
    ])
    assert.ok(ready?.package_count, 'Local server did not become ready')
    const startupMs = Math.round(performance.now() - start)
    const queries = ['q=redis', 'q=sql', 'sort=az&per_page=8&page=12', '']
    if (ready.endpoints.search.parameters.capability) queries.push('capability=Net&ffi=false')
    const timings = []
    const rss = () => Number(execFileSync('ps', ['-p', String(child.pid), '-o', 'rss='], { encoding:'utf8' }).trim()) / 1024
    const rssSamples = [rss()]
    for (const query of queries) {
      const samples = []
      for (let i = 0; i < 51; i++) {
        const start = performance.now()
        const response = await fetch(origin + '/api/v1/search?' + query)
        const result = await response.json()
        assert.ok(response.ok && result.items.length <= 25)
        if (i) samples.push(performance.now() - start)
      }
      samples.sort((a,b) => a-b)
      timings.push({ query, p50Ms: +samples[24].toFixed(2), p95Ms: +samples[47].toFixed(2) })
      rssSamples.push(rss())
    }
    console.log({ censusMultiplier:factor, censusBytes: Buffer.byteLength(json), visiblePackages:ready.package_count,
      startupMs, maxSampledRssMiB:+Math.max(...rssSamples).toFixed(1) })
    console.table(timings)
    if (factor === 1 && ready.endpoints.search.parameters.kind) await audit(origin, ready.package_count)
  } finally {
    if (child?.pid && child.exitCode === null && !child.signalCode) {
      child.kill()
      await once(child, 'exit')
    }
    await rm(dir, { recursive: true, force: true })
  }
}

for (const factor of [1,10]) await trial(factor)
