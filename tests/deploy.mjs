import assert from 'node:assert/strict'
import { releaseHealth } from '../cloudflare/release-health.mjs'
import { deploy } from '../scripts/deploy.mjs'

const current = 'a'.repeat(40)
const previous = 'b'.repeat(40)
const version = '12345678-1234-1234-1234-123456789abc'

async function health(state) {
  if (state === 'timeout') throw Error('timeout')
  const worker = state === 'old-worker' ? previous : current
  const image = state === 'malformed' ? 'bad data' : state === 'ready' ? current : previous
  const status = state === 'missing' ? 404 : state === 'unavailable' ? 503 : 200
  return releaseHealth(request => {
    assert.equal(new URL(request.url).pathname, '/release.txt')
    return new Response(image + '\n', { status })
  }, { RELEASE_SHA: worker, VERSION: { id: version } })
}

const stale = await health('stale')
assert.equal(stale.status, 409)
assert.equal(stale.headers.get('Cache-Control'), 'no-store')
assert.deepEqual(await stale.json(), { worker: current, image: previous, version })
assert.equal((await health('unavailable')).status, 503)
assert.equal((await health('malformed')).status, 503)

const options = { sleep: async () => {}, log: () => {} }
for (const [sequence, expected, success] of [
  [['ready'], 1, true],
  [['stale', 'stale', 'ready'], 1, true],
  [['stale', 'stale', 'timeout', 'stale', 'ready'], 1, true],
  [['stale', 'stale', 'stale', 'ready'], 2, true],
  [['missing', 'missing', 'missing', 'ready'], 2, true],
  [['stale'], 2, false],
  [['old-worker'], 1, false],
  [['unavailable'], 1, false],
  [['malformed'], 1, false],
  [['timeout'], 1, false],
]) {
  let publishes = 0
  let index = 0
  const result = deploy(current, () => { publishes++ }, {
    ...options,
    request: () => health(sequence[Math.min(index++, sequence.length - 1)]),
  })
  if (success) await result
  else await assert.rejects(result, /Release check failed/)
  assert.equal(publishes, expected, sequence.join(','))
}
let attempts = 0
await assert.rejects(deploy(current, () => {
  attempts++
  throw Error('publish failed')
}, options), /publish failed/)
assert.equal(attempts, 1)
console.log('Release verification and bounded redeployment checks passed')
