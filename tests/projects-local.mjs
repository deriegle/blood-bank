import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:8790'
const path = base + '/api/v1/projects'
const project = {
  name: '  Local D1 test  ',
  url: 'https://example.org/test/' + crypto.randomUUID(),
  description: "A developer's demo with <tags> & Unicode ☀",
}
const post = (token, data = project) => fetch(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Turnstile-Token': token },
  body: JSON.stringify(data),
})
const config = await (await fetch(path + '/config')).json()
assert.deepEqual(config, { mode: 'local', siteKey: '1x00000000000000000000AA' })
assert.equal((await post('')).status, 403)
assert.equal((await post('invalid')).status, 403)
assert.equal((await post('XXXX.DUMMY.TOKEN.XXXX', { ...project, name: '' })).status, 400)

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(base + '/#/projects')
  const form = page.locator('#project-submission')
  await form.locator('button:enabled').waitFor({timeout: 20000})
  await form.scrollIntoViewIfNeeded()
  for (const [key, value] of Object.entries(project)) await form.locator('[name=' + key + ']').fill(value)
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === path, { timeout: 30000 }),
    form.locator('button').click({ timeout: 25000 }),
  ])
  assert.equal(response.status(), 202)
  assert.deepEqual(await response.json(), { accepted: true, stored: true })
  await form.getByText('Suggestion received', { exact: false }).waitFor()
  assert.equal(await form.locator('[name=name]').inputValue(), '')
  assert.equal(await page.locator('.project-card').count(), 6)
  const retry = await post('XXXX.DUMMY.TOKEN.XXXX', { ...project, name: 'Do not overwrite' })
  assert.equal(retry.status, 202)
  const result = execFileSync('node_modules/.bin/wrangler', [
    'd1', 'execute', 'SUBMISSIONS', '--env', 'local', '--local', '--json', '--command',
    "SELECT name, url, description, status FROM project_submissions WHERE url = '" + project.url + "'",
  ], { encoding: 'utf8' })
  assert.deepEqual(JSON.parse(result)[0].results, [{ ...project, name: project.name.trim(), status: 'pending' }])
  console.log('Local Turnstile, Blood validation, D1 persistence and duplicate protection passed.')
} finally {
  await browser.close()
}
