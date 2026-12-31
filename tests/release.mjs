import assert from 'node:assert/strict'
import { releaseConfig } from '../cloudflare/release.mjs'

const env = {
  PROJECTS_DATABASE_ID: '11111111-2222-4333-8444-555555555555',
  TURNSTILE_SITE_KEY: '0x' + 'a'.repeat(22),
  TURNSTILE_SECRET: 'not-for-config',
}
for (const override of [
  { PROJECTS_DATABASE_ID: '' }, { PROJECTS_DATABASE_ID: '00000000-0000-0000-0000-000000000001' },
  { TURNSTILE_SITE_KEY: undefined }, { TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
]) assert.throws(() => releaseConfig({ ...env, ...override }))
const config = releaseConfig(env)
assert.equal(config.name, 'blood-bank')
assert.equal(config.env, undefined)
assert.equal(config.observability.redact_query_string, true)
assert.equal(config.observability.issues.enabled, false)
assert.equal(config.observability.logs.invocation_logs, true)
for (const signal of [config.observability.logs, config.observability.traces]) {
  assert.equal(signal.enabled, true)
  assert.equal(signal.head_sampling_rate, 1)
  assert.equal(signal.persist, true)
}
assert.equal(config.vars.PROJECT_MODE, 'live')
assert.equal(config.vars.TURNSTILE_SITE_KEY, env.TURNSTILE_SITE_KEY)
assert.equal(config.d1_databases[0].binding, 'SUBMISSIONS')
assert.equal(config.d1_databases[0].database_id, env.PROJECTS_DATABASE_ID)
assert.equal(config.ratelimits[0].name, 'PROJECT_LIMIT')
assert.ok(!JSON.stringify(config).includes(env.TURNSTILE_SECRET))
console.log('Production configuration checks passed.')
