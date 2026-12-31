// Run locally with BANK_URL=http://127.0.0.1:4173 node tests/mobile-navigation.mjs
import assert from 'node:assert/strict'
import { chromium, devices, webkit } from 'playwright'

const base = process.env.BANK_URL || 'http://127.0.0.1:4173'
for (const engine of [webkit, chromium]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ ...devices['iPhone 13'], colorScheme: 'light' })
    const reloads = []
    let navigating = false
    // Routing disables the browser cache so a stylesheet reload cannot hide the flash.
    await page.route('**/*.css', async route => {
      if (navigating) {
        reloads.push(route.request().url())
        await new Promise(resolve => setTimeout(resolve, 200))
      }
      await route.continue()
    })
    await page.goto(base)
    await page.waitForSelector('#rotor.ready canvas')
    navigating = true
    await page.evaluate(() => {
      window.badFrames = []
      function sample() {
        const root = getComputedStyle(document.documentElement)
        const body = getComputedStyle(document.body)
        if (root.colorScheme !== 'dark' || body.backgroundColor !== 'rgb(14, 14, 16)' || body.margin !== '0px') {
          badFrames.push([location.pathname, root.colorScheme, body.backgroundColor, body.margin])
        }
        requestAnimationFrame(sample)
      }
      sample()
    })
    for (const path of ['/search', '/', '/projects', '/search', '/']) {
      await page.locator('nav a[href="' + path + '"]').tap()
      await page.waitForURL(new URL(path, base).href)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    }
    assert.deepEqual(await page.evaluate(() => badFrames), [])
    assert.deepEqual(reloads, [])
    console.log(engine.name(), 'kept the dark background without reloading CSS')
  } finally {
    await browser.close()
  }
}
