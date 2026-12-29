import assert from 'node:assert/strict'
import { projects } from '../cloudflare/submissions.mjs'

const host = 'example.org'
const path = 'https://' + host + '/api/v1/projects'
const submission = { name: 'Demo', url: 'https://example.org/demo', description: 'Example' }
const writes = []
const env = {
  PROJECT_MODE: 'live', PROJECT_HOSTNAME: host,
  TURNSTILE_SITE_KEY: 'site-test', TURNSTILE_SECRET: 'test-only',
  PROJECT_LIMIT: { limit: async () => ({ success: true }) },
  SUBMISSIONS: { prepare: () => ({ bind: (...args) => ({ run() {
    writes.push(args)
    return { success: true }
  } }) }) },
}
const origin = async req => {
  assert.equal(req.headers.get('X-Bank-Storage'), 'd1')
  assert.equal(req.headers.has('X-Turnstile-Token'), false)
  return Response.json({ submission })
}
const attempt = (verdict = {}, overrides = {}, backend = origin) => projects(new Request(path, {
  method: 'POST', headers: { 'X-Turnstile-Token': 'token', 'X-Bank-Storage': 'spoof' },
}), { ...env, ...overrides }, backend, async (url, init) => {
  assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
  assert.equal(init.body.get('response'), 'token')
  return Response.json({ success: true, hostname: host, action: 'suggest_project', ...verdict })
})
for (const bad of [{success: false}, {hostname: 'wrong'}, {action: 'other'}]) {
  assert.equal((await attempt(bad)).status, 403)
}
for (const partial of [{TURNSTILE_SECRET: ''}, {PROJECT_MODE: 'local'}, {SUBMISSIONS: null},
  {TURNSTILE_SITE_KEY: '1x00000000000000000000AA'}]) {
  assert.equal((await attempt({}, partial)).status, 503)
}
assert.equal((await attempt({}, {PROJECT_LIMIT: {limit: () => ({success: false})}})).status, 429)
assert.equal((await attempt({}, {}, () => new Response(null, { status: 400 }))).status, 400)
const dbError = await attempt({}, {SUBMISSIONS: {prepare() { throw Error('private data') }}})
assert.equal(dbError.status, 503)
assert.ok(!(await dbError.text()).includes('private data'))
assert.equal(writes.length, 0)
assert.deepEqual(await (await attempt()).json(), { accepted: true, stored: true })
assert.deepEqual(writes, [Object.values(submission)])
await projects(new Request(path, {method: 'POST', headers: {'X-Bank-Storage':'d1'}}), {}, req => {
  assert.equal(req.headers.has('X-Bank-Storage'), false)
})
console.log('Project verification, isolation, failure and storage tests passed.')
