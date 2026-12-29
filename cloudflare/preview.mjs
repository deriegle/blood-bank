import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

const repo = 'deriegle/blood-bank'
const owner = 'deriegle'

export function previewName(number) {
  if (!/^[1-9]\d{0,8}$/.test(String(number))) throw Error('Invalid pull request number')
  return 'blood-bank-pr-' + number
}

export function eligible(pr, run) {
  return pr.user?.login === owner && pr.head?.repo?.full_name === repo &&
    pr.base?.repo?.full_name === repo && pr.base.ref === 'main' &&
    pr.state === 'open' && run.event === 'pull_request' && run.conclusion === 'success' &&
    run.head_repository?.full_name === repo && run.actor?.login === owner &&
    (run.triggering_actor ?? run.actor)?.login === owner && pr.head.sha === run.head_sha &&
    /^[a-f0-9]{40}$/.test(run.head_sha)
}

export function config(number) {
  const name = previewName(number)
  return {
    name, main: './source/cloudflare/worker.js', compatibility_date: '2026-12-01',
    workers_dev: true, preview_urls: false,
    observability: { enabled: false, redact_query_string: true },
    version_metadata: { binding: 'VERSION' },
    containers: [{
      name: name + '-origin', class_name: 'BankOrigin', scheduling_policy: 'durable_object',
      images: { bank: { dockerfile: './source/Dockerfile', build_context: './source' } },
    }],
    durable_objects: { bindings: [{ name: 'BANK', class_name: 'BankOrigin' }] },
    exports: { BankOrigin: { type: 'durable-object', storage: 'sqlite' } },
  }
}

export async function cleanup(number, api) {
  const worker = previewName(number)
  const name = worker + '-origin'
  const apps = await api('/containers/applications?name=' + name, 'GET')
  const matches = apps.filter(app => app.name === name)
  if (matches.length > 1) throw Error('Ambiguous preview application')
  const id = matches[0]?.id
  if (matches.length && !/^[a-f0-9-]{36}$/i.test(id)) throw Error('Invalid application ID')
  // Noninteractive Wrangler deletion alone leaves the container application behind.
  await api('/workers/scripts/' + worker, 'DELETE')
  if (id) await api('/containers/applications/' + id, 'DELETE')
}

async function cloudflare(path, method) {
  const { CLOUDFLARE_ACCOUNT_ID: id, CLOUDFLARE_API_TOKEN: token } = process.env
  if (!/^[a-f0-9]{32}$/i.test(id) || !token) throw Error('Missing preview credentials')
  const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + id + path, {
    method, headers: { Authorization: 'Bearer ' + token }, redirect: 'error',
  })
  if (method === 'DELETE' && res.status === 404) return
  if (!res.ok) throw Error('Cloudflare preview request failed')
  if (method === 'GET') return (await res.json()).result
}

async function main() {
  const { PR_NUMBER: number, GITHUB_EVENT_PATH, GITHUB_TOKEN, GITHUB_OUTPUT } = process.env
  const name = previewName(number)
  const event = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8'))
  const response = await fetch('https://api.github.com/repos/' + repo + '/pulls/' + number, {
    headers: { Authorization: 'Bearer ' + GITHUB_TOKEN }, redirect: 'error',
  })
  if (!response.ok) throw Error('Could not verify PR')
  const pr = await response.json()
  if (pr.number !== Number(number)) throw Error('Unexpected PR')
  if (process.env.GITHUB_EVENT_NAME === 'pull_request_target') {
    if (event.action === 'closed' && pr.state === 'closed' && pr.user.login === owner &&
        pr.head.repo?.full_name === repo && pr.base.ref === 'main') await cleanup(number, cloudflare)
    return
  }
  if (!eligible(pr, event.workflow_run)) return
  writeFileSync('wrangler.preview.json', JSON.stringify(config(number)))
  appendFileSync(GITHUB_OUTPUT, 'sha=' + pr.head.sha + '\nname=' + name + '\n')
}

if (import.meta.main) main().catch(() => {
  console.error('Preview verification or cleanup failed. Check preview credentials and resources.')
  process.exitCode = 1
})
