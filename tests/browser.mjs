import { previewChecks } from './previews.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { siteServer } from '../scripts/serve.mjs'

const browser = await chromium.launch()
const server = await siteServer('dist')
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const errors = []
try {
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] })
  page.setDefaultTimeout(4000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (
      !r.ok() &&
      r.status() !== 304 &&
      !new URL(r.url()).pathname.endsWith('/packages/missing.json')
    )
      errors.push(r.url())
  })
  const settled = () => page.waitForSelector('#cards:not([aria-busy])', { state: 'attached' })
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  const text = (s) => page.locator(s).innerText()
  const click = (s) => page.locator(s).click()
  const navigate = async (hash) => {
    await page.goto(base + '/' + hash)
    await page.waitForFunction((h) => location.hash === h, hash)
    await page.waitForTimeout(40)
  }
  await page.goto(base)
  await page.waitForSelector('.card')
  assert.equal(await page.locator('.card').count(), 12)
  const checkCopy = async () => {
    await click('.setup-box button')
    assert.equal(await clipboard(), await text('.setup-box code'))
  }
  await checkCopy()
  assert.ok((await clipboard()).includes(base + '/SKILL.md'))
  assert.equal(await page.locator('.agent button').count(), 1)
  const theme = () => page.locator('#theme').getAttribute('aria-pressed')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForSelector('#theme[aria-pressed="true"]')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForSelector('#theme[aria-pressed="false"]')
  await click('#theme')
  await page.reload()
  await page.waitForSelector('.card')
  assert.equal(await theme(), 'true')
  await checkCopy()
  const include = page.getByRole('checkbox', { name: 'Include third-party packages' })
  assert.equal(await include.isChecked(), false)
  await page.fill('#search', 'eventemitter')
  await settled()
  assert.equal(await page.locator('.card').count(), 0)
  await include.check()
  await settled()
  assert.equal(await text('.card:first-child h3'), 'eventemitter')
  await click('.card:first-child')
  await page.waitForSelector('#version')
  assert.match(
    await text('.block code'),
    /^blood pkg add github:R3DIANCE\/blood-eventemitter@[a-f0-9]{40} --path eventemitter --name eventemitter$/,
  )
  await click('header .logo')
  await page.waitForSelector('.card')
  await page.keyboard.press('/')
  await page.keyboard.type('redis')
  await settled()
  assert.equal(await text('.card:first-child h3'), 'redis')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#version')
  assert.equal(await text('h1'), 'redis')
  await click('.block button')
  assert.equal(await clipboard(), 'blood pkg add redis')
  await page.selectOption('#version', { index: 1 })
  await page.waitForFunction(
    () =>
      document.querySelector('#version')?.selectedIndex === 1 &&
      document
        .querySelector('.setup-box code')
        .textContent.includes(document.querySelector('#version').value),
  )
  const tag = await page.locator('#version').inputValue()
  const href = await page.getByText('View JSON ↗').getAttribute('href')
  assert.equal(href, '/api/v1/packages/redis.json?version=' + tag)
  const response = await fetch(base + href)
  const record = (await response.json()).package.versions.find((v) => v.tag === tag)
  await checkCopy()
  assert.ok((await clipboard()).includes('Install redis ' + tag))
  assert.ok((await clipboard()).includes(record.sha))
  assert.ok((await page.getByText('package.blood ↗').getAttribute('href')).includes(record.sha))
  await click('.chips a[href*="package/tls/"]')
  await page.waitForFunction(() => document.querySelector('h1')?.innerText === 'tls')
  assert.equal(await page.locator('#version').inputValue(), tag)
  await click('header .logo')
  await click('[data-query="ui"]')
  await settled()
  assert.equal(await text('.card:first-child h3'), 'ui')
  await page.fill('#search', '<script>broken</script>')
  await click('.empty button')
  await settled()
  await page.selectOption('#category', 'Databases')
  await settled()
  assert.equal(await page.locator('.card .meta').filter({ hasNotText: 'Databases' }).count(), 0)
  await page.selectOption('#category', '')
  await page.selectOption('#sort', 'az')
  await settled()
  const first = await text('.card:first-child h3')
  await click('[data-page="1"]')
  await settled()
  assert.notEqual(await text('.card:first-child h3'), first)
  await click('[data-page="-1"]')
  await settled()
  assert.equal(await text('.card:first-child h3'), first)
  await click('.agent a')
  await page.waitForSelector('.docs')
  await click('summary')
  await page.waitForFunction(() =>
    document.querySelector('#skill-preview')?.textContent.includes('name: blood-bank'),
  )
  assert.equal(await page.locator('a[href="/SKILL.md"]').count(), 1)
  assert.match(await (await fetch(base + '/SKILL.md')).text(), /name: blood-bank/)
  assert.equal(await text('#skill-preview'), await (await fetch(base + '/SKILL.md')).text())
  await click('nav a[href="#/api"]')
  await page.waitForSelector('a[href="/api/discovery"]')
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of [
      '#/',
      '#/packages',
      '#/package/ui.inbox.darwin',
      '#/package/redis',
      '#/agents',
      '#/api',
    ]) {
      await navigate(path)
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        path + ' at ' + width,
      )
      assert.ok(!(await text('main')).includes('Page not found'), path)
    }
  }
  await click('#theme')
  assert.equal(await theme(), 'false')
  await navigate('#/package/missing')
  assert.match(await text('h1'), /Page not found/)
  await previewChecks(page, base)
  assert.deepEqual(errors, [])
  console.log(
    'Browser checks passed for 5 widths, navigation, filtering, clipboard, revisions, dependencies, agent and API pages.',
  )
} finally {
  await browser.close()
  server.close()
}
