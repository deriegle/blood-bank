import { readFileSync, writeFileSync } from 'node:fs'

// Keep production bindings out of the tracked config and exclude local test keys.
export function releaseConfig({ PROJECTS_DATABASE_ID: id, TURNSTILE_SITE_KEY: siteKey }) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id ?? '') || id.startsWith('00000000-0000-0000-0000-')) {
    throw new Error('Set PROJECTS_DATABASE_ID to the production D1 UUID.')
  }
  if (!/^0x[A-Za-z0-9_-]{20,64}$/.test(siteKey ?? '')) {
    throw new Error('Set TURNSTILE_SITE_KEY to a production widget site key.')
  }
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'))
  delete config.env
  config.d1_databases = [{ binding: 'SUBMISSIONS', database_name: 'blood-bank-projects', database_id: id }]
  config.ratelimits = [{ name: 'PROJECT_LIMIT', namespace_id: '1002', simple: { limit: 10, period: 60 } }]
  config.vars = { PROJECT_MODE: 'live', PROJECT_HOSTNAME: 'blood-bank.org', TURNSTILE_SITE_KEY: siteKey }
  config.secrets = { required: ['TURNSTILE_SECRET'] }
  return config
}

if (import.meta.main) {
  writeFileSync(new URL('../wrangler.release.json', import.meta.url),
    JSON.stringify(releaseConfig(process.env), null, 2), { mode: 0o600 })
}
