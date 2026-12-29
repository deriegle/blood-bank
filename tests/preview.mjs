import assert from 'node:assert/strict'
import { cleanup, config, eligible, previewName } from '../cloudflare/preview.mjs'

const repo = { full_name: 'deriegle/blood-bank' }
const user = { login: 'deriegle' }
const sha = 'c'.repeat(40)
const run = {
  event: 'pull_request', conclusion: 'success', actor: user, triggering_actor: user,
  head_repository: repo, head_sha: sha,
}
const pr = {
  state: 'open', user, head: { repo, sha }, base: { repo, ref: 'main' },
}
assert.ok(eligible(pr, run))
assert.ok(eligible(pr, { ...run, triggering_actor: undefined }))
for (const change of [
  { user: { login: 'someone-else' } }, { state: 'closed' },
  { head: { repo: { full_name: 'fork/blood-bank' }, sha } },
  { head: { repo, sha: 'd'.repeat(40) } }, { base: { repo, ref: 'other' } },
]) assert.ok(!eligible({ ...pr, ...change }, run))
for (const change of [
  { event: 'push' }, { conclusion: 'failure' }, { actor: { login: 'other' } },
  { triggering_actor: { login: 'other' } }, { head_repository: null },
]) assert.ok(!eligible(pr, { ...run, ...change }))

for (const id of ['main', '0', '../blood-bank', '1/2', '-3']) assert.throws(() => previewName(id))
const preview = config(17)
assert.equal(preview.name, 'blood-bank-pr-17')
assert.equal(preview.containers[0].name, 'blood-bank-pr-17-origin')
assert.equal(preview.workers_dev, true)
assert.equal(preview.routes, undefined)
assert.notEqual(preview.name, config(18).name)

const id = '12345678-1234-1234-1234-123456789abc'
const removed = []
const api = async (path, method) => {
  if (method === 'DELETE') return removed.push(path)
  assert.equal(path, '/containers/applications?name=blood-bank-pr-17-origin')
  return [{ name: 'blood-bank-origin', id: 'production' }, { name: preview.containers[0].name, id }]
}
await cleanup(17, api)
assert.deepEqual(removed, ['/workers/scripts/blood-bank-pr-17', '/containers/applications/' + id])
await assert.rejects(cleanup('main', api))
assert.equal(removed.length, 2)
console.log('Preview eligibility, naming and cleanup checks passed.')
