import assert from 'node:assert/strict'
import { projects } from '../cloudflare/submissions.mjs'

const host = 'example.org'
const path = 'https://' + host + '/api/v1/projects'
const submission = { name: 'Demo', url: 'https://example.org/demo', description: 'Example' }
const writes = []
const webhook = 'https://discord.com/api/webhooks/123/test-token'
const tasks = []
const messages = []
const ctx = { waitUntil: task => tasks.push(task) }
let discordResponse = () => Response.json({ id: '1234' })
const env = {
  DISCORD_WEBHOOK_URL: webhook,
  PROJECT_MODE: 'live', PROJECT_HOSTNAME: host,
  TURNSTILE_SITE_KEY: 'site-test', TURNSTILE_SECRET: 'test-only',
  PROJECT_LIMIT: { limit: async () => ({ success: true }) },
  SUBMISSIONS: { prepare: () => ({ bind: (...args) => ({ run() {
    writes.push(args)
    return { success: true, meta: { changes: 1 } }
  } }) }) },
}
const origin = async req => {
  assert.equal(req.headers.get('X-Bank-Storage'), 'd1')
  assert.equal(req.headers.has('X-Turnstile-Token'), false)
  return Response.json({ submission })
}
const attempt = (verdict = {}, overrides = {}, backend = origin) => projects(new Request(path, {
  method: 'POST', headers: { 'X-Turnstile-Token': 'token', 'X-Bank-Storage': 'spoof' },
}), { ...env, ...overrides }, backend, ctx, async (url, init) => {
  if (url === webhook + '?wait=true') {
    messages.push(init)
    return discordResponse()
  }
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
assert.deepEqual(await (await attempt({}, { DISCORD_WEBHOOK_URL: undefined })).json(), { accepted: true, stored: true })
assert.deepEqual(writes, [Object.values(submission)])
const duplicate = { prepare: () => ({ bind: () => ({ run: () => ({ success: true, meta: { changes: 0 } }) }) }) }
assert.equal((await attempt({}, { SUBMISSIONS: duplicate })).status, 202)
assert.equal(tasks.length, 0)
assert.equal(messages.length, 0)

assert.deepEqual(await (await attempt()).json(), { accepted: true, stored: true })
assert.equal(tasks.length, 1)
await tasks[0]
assert.equal(messages.length, 1)
assert.equal(messages[0].method, 'POST')
assert.equal(messages[0].redirect, 'manual')
const payload = JSON.parse(messages[0].body)
assert.deepEqual(payload.allowed_mentions, { parse: [] })
assert.equal(payload.flags, 4)
assert.equal(payload.embeds, undefined)
assert.equal(payload.content, 'New project submission\n```\nName: Demo\nDescription: Example\n```')
assert.ok(!messages[0].body.includes('token'))

const hostile = {
  ...submission, name: '**Demo**\n``` @everyone',
  description: '\\```\r\n[click](https://example.org)\u202e <@123>',
}
assert.equal((await attempt({}, {}, () => Response.json({ submission: hostile }))).status, 202)
await tasks[1]
assert.equal(JSON.parse(messages[1].body).content, [
  'New project submission', '```', "Name: **Demo** ''' @everyone",
  "Description: \\''' [click](https://example.org) <@123>", '```',
].join('\n'))

const warnings = []
const warn = console.warn
try {
  console.warn = (...args) => warnings.push(args)
  discordResponse = () => Response.json({ code: 123, message: webhook }, { status: 429 })
  assert.equal((await attempt()).status, 202)
  discordResponse = () => new Response(null, { status: 204 })
  assert.equal((await attempt()).status, 202)
  discordResponse = () => { throw Error(webhook) }
  assert.equal((await attempt()).status, 202)
  await Promise.all(tasks)
  assert.equal(warnings.length, 3)
  assert.ok(warnings.some(([, status, code]) => status === 429 && code === 123))
  assert.ok(warnings.some(([, status]) => status === 204))
  assert.ok(!JSON.stringify(warnings).includes(webhook))
} finally {
  console.warn = warn
}

await projects(new Request(path, {method: 'POST', headers: {'X-Bank-Storage':'d1'}}), {}, req => {
  assert.equal(req.headers.has('X-Bank-Storage'), false)
})
console.log('Project verification, isolation, failure and storage tests passed.')
