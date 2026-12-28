import assert from 'node:assert/strict'
import { checkAccess } from '../cloudflare/check-access.mjs'

const env = { CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'test-only' }
const reply = (body, status) => async () => Response.json(body, { status })
assert.equal(await checkAccess(env, reply({ success: true, result: {} }, 200)), null)
assert.equal(await checkAccess(env, reply({ errors: [{ code: 10000, message: 'private' }] }, 403)),
  'Cloudflare Containers access failed (HTTP 403, code 10000).')
assert.equal(await checkAccess(env, reply({ errors: [{ code: 'private' }] }, 401)),
  'Cloudflare Containers access failed (HTTP 401).')
assert.equal(await checkAccess(env, async () => { throw Error('private') }),
  'Cloudflare Containers access check could not reach the API.')
assert.equal(await checkAccess(env, async () => new Response('private', { status: 502 })),
  'Cloudflare Containers access failed (HTTP 502).')
