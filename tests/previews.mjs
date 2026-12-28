import assert from 'node:assert/strict'

const variants = ['studio', 'signal', 'atlas']
const copyButton = 'button[data-copy]'
const resize = async (page, width) => {
  await page.setViewportSize({ width, height: 840 })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, page.url())
}

async function preview(page, base, variant) {
  const url = base + '/' + variant + '/'
  const link = (id) => page.locator('a[href*="#/package/' + id + '"]').first()
  const check = page.locator('#includeThirdParty')
  const search = page.locator('#search')
  const version = page.locator('#version')
  await page.goto(url)
  await page.waitForSelector(copyButton)
  await page.waitForSelector('a[href*="#/package/"]')
  assert.ok(await page.locator('a[href^="https://blood-lang.org"]').count(), variant)
  assert.ok((await page.locator('a[href*="#/package/"]').count()) >= 3, variant)
  assert.equal(await page.locator('a[href*="#/package/eventemitter"]').count(), 0)
  await page.locator(copyButton).first().click()
  assert.ok(
    (await page.evaluate(() => navigator.clipboard.readText())).includes(base + '/SKILL.md'),
    variant,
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
    variant,
  )
  if (variant === 'signal') {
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
  }
  for (const width of [320, 768, 1360]) await resize(page, width)
  await page.goto(url + '#/search?q=eventemitter')
  await check.waitFor()
  if (!(await check.isChecked())) await check.check()
  await link('eventemitter').waitFor()
  await page.goto(url + '#/search')
  await page.locator('a[rel="next"],a.next').first().click()
  await page.waitForURL(/page=2/)
  await page.waitForSelector('a[href*="#/package/"]')
  console.log(variant + ' preview passed')
}

export async function previewChecks(page, base) {
  for (const variant of variants) await preview(page, base, variant)
  await page.goto(base + '/designs/')
  const panel = page.frameLocator('iframe')
  await panel.locator('#search').waitFor()
  await page.selectOption('#scene', '#/package/redis')
  await panel.locator('#version').waitFor()
  await panel.locator('#version').selectOption('v0.0.24')
  await page.waitForFunction(() => document.querySelector('#open').hash.includes('version=v0.0.24'))
  await page.click('#phone')
  assert.equal(await page.locator('iframe').evaluate((el) => el.clientWidth), 390)
  for (const variant of variants.slice(1)) {
    await page.click('button[value="' + variant + '"]')
    await page.waitForFunction(
      (name) =>
        document.querySelector('iframe').contentWindow.location.pathname === '/' + name + '/',
      variant,
    )
    await panel.locator('#version').waitFor()
    assert.equal(await panel.locator('#version').inputValue(), 'v0.0.24')
  }
  await page.selectOption('#scene', '')
  await panel.locator('#search').waitFor()
  await resize(page, 320)
  console.log('Design comparison page passed')
}
