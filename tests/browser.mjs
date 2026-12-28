import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const copyButton = 'button[data-copy]'
const resize = async (page, width) => {
  await page.setViewportSize({ width, height: 840 })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, page.url())
}

const browser = await chromium.launch()
const base = process.env.BANK_URL || 'http://127.0.0.1:4173'
const errors = []
try {
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] })
  page.setDefaultTimeout(4000)
  page.on('pageerror', (e) => errors.push(e.message))

  page.on('response', (response) => {
    if (!response.ok() && response.status() !== 304) errors.push(response.url())
  })
  const url = new URL('/', base).href
  const link = (id) => page.locator('a[href*="#/package/' + id + '"]').first()
  const check = page.locator('#includeThirdParty')
  const search = page.locator('#search')
  const version = page.locator('#version')
  await page.goto(url)
  await page.waitForSelector(copyButton)
  await page.waitForSelector('a[href*="#/package/"]')
  assert.ok(await page.locator('a[href^="https://blood-lang.org"]').count())
  assert.ok((await page.locator('a[href*="#/package/"]').count()) >= 3)
  assert.equal(await page.locator('a[href*="#/package/eventemitter"]').count(), 0)
  await page.locator(copyButton).first().click()
  assert.ok(
    (await page.evaluate(() => navigator.clipboard.readText())).includes(base + '/SKILL.md'),
  )
  for (const width of [320, 390, 768, 1024, 1440]) await resize(page, width)

  await search.fill('redis')
  assert.equal(page.url(), url)
  await search.press('Enter')
  await page.waitForURL(/#\/search\?.*q=redis/)
  await link('redis').waitFor()
  assert.equal(await check.isChecked(), false)
  await page.reload()
  await link('redis').waitFor()
  await resize(page, 390)
  await link('redis').click()
  await version.waitFor()
  await version.selectOption('v0.0.24')
  await page.waitForURL(/version=v0\.0\.24/)
  await page.reload()
  await version.waitFor()
  assert.equal(await version.inputValue(), 'v0.0.24')
  assert.match(await page.locator('body').innerText(), /blood pkg add redis/)
  await page.locator(copyButton).first().click()
  const installation = await page.evaluate(() => navigator.clipboard.readText())
  assert.ok(
    installation.includes('v0.0.24') && installation.includes('blood pkg add redis'),
  )
  const agent = page.getByRole('tab', { name: 'Agent', exact: true })
  const terminal = page.getByRole('tab', { name: 'Terminal' })
  assert.equal(await agent.getAttribute('aria-selected'), 'true')
  assert.equal(await page.locator(copyButton).count(), 1)
  await terminal.click()
  assert.equal(await page.locator('#install-panel code').textContent(), 'blood pkg add redis')
  await page.locator(copyButton).click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'blood pkg add redis')
  await terminal.press('ArrowLeft')
  assert.equal(await agent.getAttribute('aria-selected'), 'true')
  assert.equal(await page.locator('#install-panel code').textContent(), installation)
  for (const width of [320, 768, 1360]) await resize(page, width)
  await page.goto(url + '#/search?q=eventemitter')
  await check.waitFor()
  if (!(await check.isChecked())) await check.check()
  await link('eventemitter').waitFor()
  await page.goto(url + '#/search')
  await page.locator('a[rel="next"],a.next').first().click()
  await page.waitForURL(/page=2/)
  await page.waitForSelector('a[href*="#/package/"]')
  await page.locator('nav a[href="#/skill"]').click()
  await page.locator('main a[href="/SKILL.md"]').waitFor()
  await page.locator('.brand').click()
  await page.locator('#featured a').first().waitFor()
  await page.locator('main a[href="#/census"]').click()
  await page.locator('.census details').first().waitFor()
  await resize(page, 320)
  await page.locator('.census .next').click()
  await page.waitForURL(/census.*page=2/)
  await page.locator('.census #search').fill('wigglet')
  await page.locator('.census #search').press('Enter')
  await page.locator('.census summary').filter({ hasText: 'overjt/Wigglet' }).first().click()
  await page.locator('.census details[open] a[href*="/blob/HEAD/"]').waitFor()
  await resize(page, 1440)
  assert.deepEqual(errors, [])
  console.log('Website checks passed for five widths, search, pagination, revisions, install tabs and the skill.')
} finally {
  await browser.close()
}
