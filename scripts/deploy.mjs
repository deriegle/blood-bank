import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const sha = /^[0-9a-f]{40}$/

async function probe(commit, request, log) {
  try {
    const response = await request('https://blood-bank.org/__release', {
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
    })
    if (![200, 409].includes(response.status)) return 'unavailable'
    const { worker, image, version } = await response.json()
    if (!sha.test(worker) || !(sha.test(image) || image === 'missing') ||
        !/^[0-9a-f-]{36}$/.test(version)) return 'unavailable'
    log(`Worker ${version} expects ${worker}, container reports ${image}`)
    if (worker !== commit) return 'waiting for the new Worker'
    if (image === commit && response.ok) return 'ready'
    if (image !== commit && response.status === 409) return 'stale'
  } catch {
    // A cold start or transient network failure is not evidence of a stale image.
  }
  return 'unavailable'
}

export async function deploy(commit, publish, { request = fetch, sleep = wait, log = console.log } = {}) {
  if (!sha.test(commit)) throw Error('Invalid release commit')
  log(`Deploying ${commit}`)
  for (let attempt = 1; attempt <= 2; attempt++) {
    await publish(commit)
    let stale = 0
    let result
    for (let i = 0; i < 12; i++) {
      if (i) await sleep(5000)
      result = await probe(commit, request, log)
      if (result === 'ready') return
      stale = result === 'stale' ? stale + 1 : 0
      if (stale === 3) break
    }
    if (stale < 3 || attempt === 2) throw Error(`Release check failed for ${commit}: ${result}`)
    log('::warning::Container release mismatch persisted. Redeploying once.')
  }
}

if (import.meta.main) {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  if (commit !== process.env.GITHUB_SHA) throw Error('Checkout differs from workflow commit')
  writeFileSync('web/release.txt', commit + '\n')
  await deploy(commit, revision => {
    try {
      // Provider output can include account identifiers and raw API responses.
      execFileSync('node_modules/.bin/wrangler', [
        'deploy', '--config', 'wrangler.release.json', '--var', 'RELEASE_SHA:' + revision,
        '--message', 'Blood Bank ' + revision,
      ], { stdio: 'ignore' })
    } catch {
      throw Error('Wrangler deployment failed. Raw deployment logs suppressed.')
    }
  })
}
