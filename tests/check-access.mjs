import assert from 'node:assert/strict'
import { checkAccess } from '../cloudflare/check-access.mjs'

const env = { CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'test-only' }
const reply = (body, status) => async () => Response.json(body, { status })
assert.equal(await checkAccess(env, reply({ success: true, result: {} }, 200)), null)
assert.equal(await checkAccess(env, reply({ errors: [{ code: 10000, message: 'private' }] }, 403)),
  'Cloudflare Containers access failed (HTTP 403, code 10000). Token verification inconclusive. Check the token and account ID.')
assert.equal(await checkAccess(env, reply({ errors: [{ code: 'private' }] }, 401)),
  'Cloudflare Containers access failed (HTTP 401). Token verification inconclusive. Check the token and account ID.')
assert.equal(await checkAccess(env, async () => { throw Error('private') }),
  'Cloudflare Containers access check could not reach the API.')
assert.equal(await checkAccess(env, async () => new Response('private', { status: 502 })),
  'Cloudflare Containers access failed (HTTP 502).')

for (const kind of ['account', 'user']) {
  const message = await checkAccess(env, async url => {
    const verify = url.endsWith('/tokens/verify')
    if (verify && url.includes('/user/') === (kind === 'user')) {
      return Response.json({ success: true, result: { status: 'active', id: 'private' } })
    }
    return Response.json({ errors: [{ code: 1000, message: 'private' }] }, { status: 401 })
  })
  assert.match(message, /HTTP 401, code 1000/)
  assert.ok(message.toLowerCase().includes(kind + ' token active'))
  assert.ok(!message.includes('private'))
}
