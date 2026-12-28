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
  await pickerChecks(page, root)
  await page.goto(new URL('designs/', root).href)
  const checkFrame = async (path) => {
    await page.waitForFunction(
      (path) => document.querySelector('iframe').contentWindow.location.href === new URL(path, location.origin).href,
      path,
    )
    await frame.locator('#search').waitFor()
    assert.equal(await page.locator('#open').getAttribute('href'), path)
  }
  await checkFrame('/spin/')
  await page.click('#phone')
  assert.equal(await page.locator('iframe').evaluate((el) => el.clientWidth), 390)
  for (const variant of ['flow', 'signal', 'spin-v2', 'spin-v3', 'conveyor', 'conveyor-v2', 'conveyor-v3', 'claw', 'claw-v2', 'claw-v3', 'flow-v2']) {
    await page.click('button[value="' + variant + '"]')
    await checkFrame(variant === 'signal' ? '/#/signal' : '/' + variant + '/')
    await page.reload()
    await checkFrame(variant === 'signal' ? '/#/signal' : '/' + variant + '/')
  }
  await page.setViewportSize({ width: 320, height: 768 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  console.log('Prototype landing pages and design review passed.')
}

async function pickerChecks(page, root) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const variant of ['spin-v2','spin-v3','conveyor','claw','conveyor-v2','claw-v2','conveyor-v3','claw-v3','flow-v2']) {
    await page.goto(new URL(variant+'/',root).href)
    for (const width of [320,390,768,1024,1440]) {
      await page.setViewportSize({width,height:860})
      await page.evaluate(() => document.fonts.ready)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
    }
    if (variant === 'spin-v3') {
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), 'dark')
    }
    if (variant !== 'flow-v2') {
      await page.locator('#result[href*="package/"]').waitFor()
      // Force the last slot, even on a partially filled final page.
      await page.evaluate(() => { Math.random = () => 0.99999999 })
      for (const include of [true,false]) {
        await page.locator('#third').setChecked(include)
        await page.locator('#spin:enabled').waitFor()
        const search = new URL('/api/v1/search?sort=az&per_page=8&includeThirdParty='+include,root)
        const {total_pages,total} = await (await page.request.get(search.href)).json()
        search.searchParams.set('page',total_pages)
        const last = (await (await page.request.get(search.href)).json()).items.at(-1)
        assert.ok((await page.locator('#pool').innerText()).includes(total.toLocaleString('en-US')))
        await page.locator('#spin').click()
        await page.waitForFunction(id => document.querySelector('#sample').hash === '#/package/'+encodeURIComponent(id),last.id)
        assert.ok((await page.locator('#result').innerText()).includes(last.repo))
        if (!include) assert.ok(last.official)
      }
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      if (variant.startsWith('spin-')) {
        await page.locator('#spin').click()
        await page.locator('#field:not([hidden])').waitFor({timeout:12000})
        await page.locator('#spin').click()
        await page.locator('#field[hidden]').waitFor({state:'attached'})
      } else if (/^(claw|conveyor)-v/.test(variant)) {
        const video = page.locator('#machine video')
        const chosen = await page.locator('#sample').getAttribute('href')
        const height = {'claw-v3':848, 'conveyor-v3':640}[variant] || 648
        assert.equal(await video.getAttribute('src'), null)
        await page.waitForFunction(() => document.querySelector('#machine img').naturalWidth === 960)
        assert.equal(await page.locator('#machine img').evaluate(el => el.naturalHeight),height)
        const bounds = await page.locator('#machine').boundingBox()
        assert.ok(Math.abs(bounds.height - bounds.width * height / 960) < 1)
        for (const skip of [true,false]) {
          await page.locator('#machine').press('Enter')
          await video.waitFor({timeout:8000})
          assert.ok(await video.evaluate((el,h) => el.videoWidth === 960 && el.videoHeight === h && el.muted,height))
          assert.ok(await page.locator('#third').isDisabled())
          if (skip) await page.locator('#spin').click()
          await video.waitFor({state:'hidden',timeout:8000})
          assert.equal(await page.locator('#sample').getAttribute('href'),chosen)
          assert.ok(await page.locator('#third').isEnabled())
        }
        if (variant.startsWith('claw-')) {
          await page.locator('#spin').click()
          await video.waitFor()
          assert.equal(await video.getAttribute('src'),'./return.webm')
          await page.locator('#spin').click()
        }
      } else {
        const canvas = page.locator('#machine canvas')
        assert.ok(await canvas.evaluate(el => el.width > 0 && el.height > 0))
        await page.locator('#machine').press('Enter')
        await page.locator('#machine.running').waitFor()
        assert.ok(await page.locator('#third').isDisabled())
        await page.locator('#spin').click()
        await page.locator('#result[href*="package/"]').waitFor()
        const chosen = await page.locator('#sample').getAttribute('href')
        await page.locator('#spin').click()
        await page.locator('#machine.running').waitFor()
        await page.locator('#machine.running').waitFor({state:'hidden',timeout:10000})
        assert.equal(await page.locator('#sample').getAttribute('href'),chosen)
        assert.equal(await page.locator('#state').innerText().then(s=>s.toLowerCase()),'selected')
        assert.ok(await page.locator('#third').isEnabled())
        await page.goto(new URL(variant+'/?v=1',root).href)
        await page.locator('#machine.classic:enabled').waitFor()
        assert.ok(await page.locator('#machine canvas').evaluate(el => !!el.getContext('2d')))
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
    } else {
      for (let i=0;i<5;i++) await page.locator('#pulse').press('Enter')
      await page.locator('#sample').waitFor()
      assert.equal(await page.locator('#score').innerText(),'5 / 5')
      assert.match(await page.locator('#sample').getAttribute('href'),/^\/#\/package\//)
      await page.locator('#tip').click()
      assert.equal(await page.locator('#score').innerText(),'1 / 5')
      assert.ok(await page.locator('#sample').isHidden())
      await page.locator('#pause').click()
      await page.evaluate(() => {
        const start = performance.now()
        try {
          for (let i=0;i<5;i++) {
            performance.now = () => start + i*60000/68
            document.querySelector('#pulse').click()
          }
        } finally { delete performance.now }
      })
      await page.locator('#sample').waitFor()
      assert.match(await page.locator('#feedback').innerText(),/500 \/ 500 points/)
      assert.equal(await page.evaluate(() => localStorage.getItem('flow.best')), '500')
    }
  }
  await page.goto(new URL('/#/package/http',root).href)
  const heart = page.locator('.star-repo')
  assert.equal(await heart.getAttribute('href'),'https://github.com/anomalyco/blood')
  assert.equal(await heart.getAttribute('target'),'_blank')
  await page.waitForFunction(() => document.querySelector('.star-repo img')?.naturalWidth > 0)
}
