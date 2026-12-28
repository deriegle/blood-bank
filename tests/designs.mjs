import assert from 'node:assert/strict'

export async function designChecks(page, base) {
  const root = new URL('/', base)
  const variants = ['spin', 'flow']
  const frame = page.frameLocator('iframe')
  for (const variant of variants) {
    const url = new URL(variant + '/', root)
    await page.emulateMedia({ reducedMotion: variant === 'spin' ? 'reduce' : 'no-preference' })
    await page.goto(url.href)
    await page.locator('#search').waitFor()
    await page.locator('a[href*="#/package/"]').first().waitFor()
    assert.ok(await page.locator('a[href^="https://blood-lang.org"]').count())
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 860 })
      await page.evaluate(() => document.fonts.ready)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, url.href)
    }
    if (variant === 'spin') {
      const sample = page.locator('#sample')
      await page.locator('#rotor canvas').waitFor({ timeout: 12000 })
      const start = await sample.getAttribute('href')
      await page.locator('#rotor').press('ArrowRight')
      await page.waitForFunction(
        (url) => document.querySelector('#sample').getAttribute('href') !== url, start,
      )
      const current = await sample.getAttribute('href')
      await page.locator('#spin').click()
      await page.waitForFunction(
        (url) => document.querySelector('#sample').getAttribute('href') !== url, current,
      )
      assert.match(await sample.getAttribute('href'), /^\/#\/package\//)
    } else {
      const sample = page.locator('#sample')
      await page.locator('#heart.loaded').waitFor({ timeout: 12000 })
      await page.locator('#pulse').click()
      await sample.waitFor()
      const first = await sample.getAttribute('href')
      assert.match(first, /^\/#\/package\//)
      await page.locator('#pause').click()
      await page.getByRole('button', { name: 'Play motion' }).waitFor()
      await page.locator('#tip').click()
      assert.notEqual(await sample.getAttribute('href'), first)
    }
    await page.locator('button[data-copy]').first().click()
    const prompt = await page.evaluate(() => navigator.clipboard.readText())
    assert.ok(prompt.includes(root.origin + '/SKILL.md'), variant)
    await page.locator('#search').fill('redis')
    await page.locator('#search').press('Enter')
    await page.waitForURL(/\/#\/search\?.*q=redis/)
    assert.equal(new URL(page.url()).pathname, '/')
    await page.locator('a[href="#/package/redis"]').first().waitFor()
  }
  await page.goto(new URL('designs/', root).href)
  const checkFrame = async (path) => {
    await page.waitForFunction(
      (path) => document.querySelector('iframe').contentWindow.location.pathname === path,
      path,
    )
    await frame.locator('#search').waitFor()
    assert.equal(await page.locator('#open').getAttribute('href'), path)
  }
  await checkFrame('/spin/')
  await page.click('#phone')
  assert.equal(await page.locator('iframe').evaluate((el) => el.clientWidth), 390)
  for (const variant of ['flow', 'signal']) {
    await page.click('button[value="' + variant + '"]')
    await checkFrame(variant === 'signal' ? '/' : '/' + variant + '/')
    await page.reload()
    await checkFrame(variant === 'signal' ? '/' : '/' + variant + '/')
  }
  await page.setViewportSize({ width: 320, height: 768 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  console.log('Prototype landing pages and design review passed.')
}
